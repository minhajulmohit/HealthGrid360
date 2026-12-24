import mongoose from "mongoose";
import type { AuthContext } from "../../interfaces/auth.js";
import { AppError } from "../../utils/AppError.js";
import type {
  AppointmentDocument,
  AttendanceStatus,
  AppointmentStatus,
  CreateAppointmentInput,
  CreateAppointmentPrescriptionInput,
} from "./appointment.interface.js";
import { AppointmentModel } from "./appointment.model.js";
import { assertNoActiveDoctorBooking } from "./booking-collision.js";
import { Slot } from "../slot/slot.model.js";
import { UserModel } from "../user/user.model.js";
import { AITriage } from "../ai/ai.model.js";
import { DoctorModel } from "../doctor/doctor.model.js";
import { DepartmentModel } from "../department/department.model.js";
import { PaymentModel } from "../payment/payment.model.js";
import {
  generateTransactionId,
  getClientBaseUrl,
  getStripeClient,
} from "../payment/stripe.config.js";

function isDuplicateKeyError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

function getDhakaDateTime() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return {
    date: `${value("year")}-${value("month")}-${value("day")}`,
    time: `${value("hour")}:${value("minute")}`,
  };
}

function assertSlotNotExpired(slot: { date: string; endTime: string }) {
  const now = getDhakaDateTime();
  if (
    slot.date < now.date ||
    (slot.date === now.date && slot.endTime <= now.time)
  ) {
    throw new AppError(
      "Expired slots cannot be booked. Choose an upcoming slot.",
      400,
    );
  }
}

async function releaseSlotCapacity(
  slotId: mongoose.Types.ObjectId,
  session?: mongoose.ClientSession,
) {
  const result = await Slot.updateOne(
    { _id: slotId, bookedCount: { $gt: 0 } },
    { $inc: { bookedCount: -1 } },
    session ? { session } : undefined,
  );
  if (result.modifiedCount !== 1) {
    throw new AppError("Slot capacity could not be restored.", 409);
  }
}

export async function bookAppointmentWithStripe(
  input: CreateAppointmentInput,
  auth: AuthContext,
) {
  const slotId = new mongoose.Types.ObjectId(input.slotId);
  const slot = await Slot.findById(slotId);
  if (!slot) {
    throw new AppError("Slot not found.", 404);
  }
  assertSlotNotExpired(slot);

  // Validate optional client-supplied doctorId/date against the authoritative slot record.
  if (input.doctorId && input.doctorId !== slot.doctorId) {
    throw new AppError("Requested doctor does not match this slot.", 400);
  }
  if (input.date && input.date !== slot.date) {
    throw new AppError("Requested date does not match this slot.", 400);
  }

  const fee = Number(slot.fee);
  if (!Number.isFinite(fee) || fee <= 0) {
    throw new AppError("The selected slot does not have a valid consultation fee.", 400);
  }
  if (slot.currency !== "USD") {
    throw new AppError(
      "Stripe booking requires a USD-priced slot.",
      400,
    );
  }

  const doctor = await DoctorModel.findOne({
    userId: slot.doctorId,
    verificationStatus: "APPROVED",
    isSuspended: { $ne: true },
  })
    .select("userId name clinicAffiliation bmdcNumber")
    .lean();
  if (!doctor) {
    throw new AppError("This specialist is not currently accepting bookings.", 409);
  }

  // Check whether this patient already has a record for the same slot.
  const existingForPatient = await AppointmentModel.findOne({
    patientId: auth.userId,
    slotId,
  });
  await assertNoActiveDoctorBooking({
    doctorId: slot.doctorId,
    date: slot.date,
    startTime: slot.startTime,
  });
  if (
    existingForPatient &&
    (existingForPatient.paymentStatus === "PAID" ||
      existingForPatient.status === "CONFIRMED")
  ) {
    throw new AppError(
      "You already have a confirmed booking for this time slot.",
      409,
    );
  }

  const needsCapacityIncrement =
    !existingForPatient || existingForPatient.status === "CANCELLED";

  if (needsCapacityIncrement) {
    const reserved = await Slot.findOneAndUpdate(
      {
        _id: slotId,
        isAvailable: true,
        $expr: { $lt: ["$bookedCount", "$capacity"] },
      },
      { $inc: { bookedCount: 1 } },
      { new: true },
    );
    if (!reserved) {
      throw new AppError("This slot is unavailable or fully booked.", 400);
    }
  }

  const transactionId = generateTransactionId();
  const doctorDisplayName = doctor.name || slot.doctorName || "Specialist";
  let appointment: AppointmentDocument | null = null;
  let createdNewAppointment = false;

  try {
    await assertNoActiveDoctorBooking({
      doctorId: slot.doctorId,
      date: slot.date,
      startTime: slot.startTime,
    });

    if (existingForPatient) {
      existingForPatient.doctorName = doctorDisplayName;
      existingForPatient.clinicAffiliation =
        slot.clinicAffiliation || doctor.clinicAffiliation || "";
      existingForPatient.date = slot.date;
      existingForPatient.startTime = slot.startTime;
      existingForPatient.endTime = slot.endTime;
      existingForPatient.fee = fee;
      existingForPatient.currency = "USD";
      existingForPatient.mode = slot.mode;
      existingForPatient.patientNotes = input.patientNotes ?? "";
      existingForPatient.symptomsLog = input.symptomsLog ?? "";
      existingForPatient.status = "PENDING";
      existingForPatient.paymentStatus = "UNPAID";
      existingForPatient.transactionId = transactionId;
      existingForPatient.stripeSessionId = undefined;
      existingForPatient.attendanceStatus = undefined;
      existingForPatient.patientRating = undefined;
      existingForPatient.patientRatedAt = undefined;
      existingForPatient.prescription = undefined;
      appointment = await existingForPatient.save();
    } else {
      appointment = await AppointmentModel.create({
        patientId: auth.userId,
        slotId,
        doctorId: slot.doctorId,
        doctorName: doctorDisplayName,
        clinicAffiliation:
          slot.clinicAffiliation || doctor.clinicAffiliation || "",
        date: slot.date,
        startTime: slot.startTime,
        endTime: slot.endTime,
        fee,
        currency: "USD",
        mode: slot.mode,
        patientNotes: input.patientNotes ?? "",
        symptomsLog: input.symptomsLog ?? "",
        status: "PENDING",
        paymentStatus: "UNPAID",
        transactionId,
      });
      createdNewAppointment = true;
    }

    if (!appointment) {
      throw new AppError("Failed to prepare pending appointment record.", 500);
    }

    const patient = await UserModel.findById(auth.userId)
      .select("email")
      .lean();
    const stripe = getStripeClient();
    const clientUrl = getClientBaseUrl();

    const session = await stripe.checkout.sessions.create({
      mode: "payment",
      customer_email: patient?.email || undefined,
      line_items: [
        {
          price_data: {
            currency: "usd",
            product_data: {
              name: `Consultation with ${doctorDisplayName}`,
            },
            unit_amount: Math.round(fee * 100),
          },
          quantity: 1,
        },
      ],
      metadata: {
        appointmentId: appointment._id.toString(),
        transactionId,
      },
      success_url: `${clientUrl}/payment/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${clientUrl}/payment/cancel?session_id={CHECKOUT_SESSION_ID}`,
    });

    if (!session.url) {
      throw new AppError("Stripe did not return a checkout session URL.", 502);
    }

    appointment.stripeSessionId = session.id;
    await appointment.save();

    await PaymentModel.create({
      appointmentId: appointment._id.toString(),
      patientId: auth.userId,
      provider: "stripe",
      providerTransactionId: transactionId,
      stripeSessionId: session.id,
      amount: fee,
      currency: "USD",
      status: "UNPAID",
      providerPayload: {
        stripeSessionId: session.id,
        checkoutUrl: session.url,
      },
    });

    return {
      url: session.url,
      transactionId,
      appointment,
    };
  } catch (error) {
    // Roll back any newly created pending appointment and slot lock on failure.
    if (createdNewAppointment && appointment?._id) {
      await AppointmentModel.deleteOne({ _id: appointment._id }).catch(() => null);
    }
    if (needsCapacityIncrement) {
      await releaseSlotCapacity(slotId).catch(() => null);
    }

    if (isDuplicateKeyError(error)) {
      throw new AppError("This slot booking collided with an existing record.", 409);
    }
    if (error instanceof AppError) throw error;
    const message =
      error instanceof Error
        ? error.message
        : "Unable to initialize Stripe Checkout session.";
    throw new AppError(message, 502);
  }
}

export async function createAppointment(
  input: CreateAppointmentInput,
  auth: AuthContext,
) {
  const slotId = new mongoose.Types.ObjectId(input.slotId);
  const candidateSlot = await Slot.findById(slotId);
  if (!candidateSlot) throw new AppError("Slot not found.", 404);
  assertSlotNotExpired(candidateSlot);
  const existingForPatient = await AppointmentModel.findOne({
    patientId: auth.userId,
    slotId,
  })
    .select("_id status")
    .lean();
  await assertNoActiveDoctorBooking({
    doctorId: candidateSlot.doctorId,
    date: candidateSlot.date,
    startTime: candidateSlot.startTime,
  });

  const slot = await Slot.findOneAndUpdate(
    {
      _id: slotId,
      isAvailable: true,
      $expr: { $lt: ["$bookedCount", "$capacity"] },
    },
    { $inc: { bookedCount: 1 } },
    { new: true },
  );
  if (!slot) {
    const existing = await Slot.exists({ _id: slotId });
    if (!existing) throw new AppError("Slot not found.", 404);
    throw new AppError("This slot is unavailable or fully booked.", 409);
  }

  try {
    await assertNoActiveDoctorBooking({
      doctorId: slot.doctorId,
      date: slot.date,
      startTime: slot.startTime,
    });

    const activeDoctor = await DoctorModel.exists({
      isSuspended: { $ne: true },
      userId: slot.doctorId,
      verificationStatus: "APPROVED",
    });
    if (!activeDoctor) {
      throw new AppError("This specialist is not currently accepting bookings.", 409);
    }

    if (existingForPatient) {
      if (existingForPatient.status !== "CANCELLED") {
        throw new AppError("You already have an active booking for this slot.", 409);
      }

      const rebookedAppointment = await AppointmentModel.findOneAndUpdate(
        { _id: existingForPatient._id, status: "CANCELLED" },
        {
          $set: {
            doctorId: slot.doctorId,
            doctorName: slot.doctorName,
            clinicAffiliation: slot.clinicAffiliation,
            date: slot.date,
            startTime: slot.startTime,
            endTime: slot.endTime,
            fee: slot.fee,
            currency: slot.currency,
            mode: slot.mode,
            patientNotes: input.patientNotes ?? "",
            symptomsLog: input.symptomsLog ?? "",
            status: "PENDING",
            paymentStatus: "PENDING",
          },
          $unset: {
            attendanceStatus: 1,
            patientRating: 1,
            patientRatedAt: 1,
            prescription: 1,
            transactionId: 1,
            stripeSessionId: 1,
          },
        },
        { new: true, runValidators: true },
      );
      if (!rebookedAppointment) {
        throw new AppError("Appointment changed while booking; please retry.", 409);
      }
      return rebookedAppointment;
    }

    return await AppointmentModel.create({
      patientId: auth.userId,
      slotId,
      doctorId: slot.doctorId,
      doctorName: slot.doctorName,
      clinicAffiliation: slot.clinicAffiliation,
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      fee: slot.fee,
      currency: slot.currency,
      mode: slot.mode,
      patientNotes: input.patientNotes ?? "",
      symptomsLog: input.symptomsLog ?? "",
      status: "PENDING",
      paymentStatus: "PENDING",
    });
  } catch (error) {
    try {
      await releaseSlotCapacity(slotId);
    } catch {
      throw new AppError(
        "Booking failed and slot capacity could not be restored.",
        500,
      );
    }

    if (isDuplicateKeyError(error)) {
      throw new AppError(
        "This doctor already has an active appointment at this time.",
        409,
      );
    }
    throw error;
  }
}

export async function listPatientAppointments(patientId: string) {
  const appointments = await AppointmentModel.find({ patientId })
    .sort({ createdAt: -1 })
    .lean();
  if (appointments.length === 0) return [];

  const doctorIds = [...new Set(appointments.map(({ doctorId }) => doctorId))];
  const userIds = doctorIds.filter((doctorId) =>
    mongoose.isValidObjectId(doctorId),
  );
  const [doctors, users] = await Promise.all([
    DoctorModel.find({ userId: { $in: doctorIds } })
      .select("userId name avatarUrl departmentId clinicAffiliation location")
      .lean(),
    userIds.length > 0
      ? UserModel.find({ _id: { $in: userIds } })
          .select("_id image")
          .lean()
      : Promise.resolve([]),
  ]);
  const departmentIds = [
    ...new Set(doctors.map(({ departmentId }) => departmentId.toString())),
  ];
  const departments =
    departmentIds.length > 0
      ? await DepartmentModel.find({ _id: { $in: departmentIds } })
          .select("_id name")
          .lean()
      : [];
  const doctorsById = new Map(doctors.map((doctor) => [doctor.userId, doctor]));
  const usersById = new Map(
    users.map((user) => [user._id.toString(), user]),
  );
  const departmentsById = new Map(
    departments.map((department) => [
      department._id.toString(),
      department,
    ]),
  );

  return appointments.map((appointment) => {
    const doctor = doctorsById.get(appointment.doctorId);
    const user = usersById.get(appointment.doctorId);
    const department = doctor
      ? departmentsById.get(doctor.departmentId.toString())
      : undefined;

    return {
      ...appointment,
      doctor: {
        id: appointment.doctorId,
        name: doctor?.name || appointment.doctorName,
        avatarUrl: doctor?.avatarUrl || user?.image || null,
        specialty: department?.name || "Specialist",
        clinicAffiliation:
          doctor?.clinicAffiliation || appointment.clinicAffiliation || "",
        location: doctor?.location || "",
      },
    };
  });
}

export async function listAllAppointments(page = 1, limit = 50) {
  const skip = (page - 1) * limit;
  const [appointments, total] = await Promise.all([
    AppointmentModel.find({})
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    AppointmentModel.countDocuments({}),
  ]);
  return { appointments, total, page, limit };
}

export async function listOperatorQueue(doctorId: string) {
  const appointments = await AppointmentModel.find({ doctorId })
    .sort({ date: 1, startTime: 1 })
    .lean();
  if (appointments.length === 0) return [];

  const patientIds = [...new Set(appointments.map(({ patientId }) => patientId))];
  const latestAppointmentAt = appointments.reduce((latest, appointment) => {
    const appointmentAt = new Date(
      `${appointment.date}T${appointment.startTime}:00+06:00`,
    );
    return !Number.isNaN(appointmentAt.getTime()) && appointmentAt > latest
      ? appointmentAt
      : latest;
  }, new Date(0));
  const [patients, triageRecords] = await Promise.all([
    UserModel.find({ _id: { $in: patientIds } })
      .select("_id name email image phoneNumber")
      .lean(),
    AITriage.find({
      patientId: { $in: patientIds },
      createdAt: { $lte: latestAppointmentAt },
    })
      .sort({ createdAt: -1 })
      .lean(),
  ]);
  const patientsById = new Map(
    patients.map((patient) => [String(patient._id), patient]),
  );

  return appointments.map((appointment) => {
    const patient = patientsById.get(appointment.patientId);
    const appointmentAt = new Date(
      `${appointment.date}T${appointment.startTime}:00+06:00`,
    );
    const triage = triageRecords.find(
      (record) =>
        record.patientId === appointment.patientId &&
        record.createdAt &&
        record.createdAt <= appointmentAt &&
        (!appointment.symptomsLog ||
          record.summary === appointment.symptomsLog),
    );

    return {
      ...appointment,
      patient: patient
        ? {
            id: String(patient._id),
            name: patient.name,
            email: patient.email,
            image: patient.image ?? null,
            phoneNumber:
              typeof patient.phoneNumber === "string"
                ? patient.phoneNumber
                : null,
          }
        : null,
      healthLog: triage || appointment.symptomsLog
        ? {
            symptoms: triage?.symptoms ?? "",
            age: triage?.age,
            gender: triage?.gender,
            severity: triage?.severity,
            recommendedDepartment:
              triage?.recommendedDepartment ?? triage?.suggestedDepartment ?? "",
            summary:
              appointment.symptomsLog ||
              triage?.summary ||
              triage?.reason ||
              "",
            immediateAdvice:
              triage?.immediateAdvice ?? triage?.precautionaryAdvice ?? "",
            disclaimer:
              triage?.disclaimer ??
              "AI guidance is preliminary and does not replace professional medical evaluation.",
            createdAt: triage?.createdAt,
          }
        : null,
    };
  });
}

export async function updateAppointmentStatus(
  id: string,
  nextStatus: "CONFIRMED" | "IN_PROGRESS" | "COMPLETED",
  auth: AuthContext,
) {
  const appointment = await AppointmentModel.findOne({
    _id: new mongoose.Types.ObjectId(id),
    doctorId: auth.doctorId,
  });
  if (!appointment) throw new AppError("Appointment not found.", 404);

  const allowedNextStatus: Record<string, AppointmentStatus[]> = {
    PENDING: ["CONFIRMED", "IN_PROGRESS"],
    CONFIRMED: ["IN_PROGRESS", "COMPLETED"],
    IN_PROGRESS: ["COMPLETED"],
  };
  if (!allowedNextStatus[appointment.status]?.includes(nextStatus)) {
    throw new AppError(
      `Appointment cannot transition from ${appointment.status} to ${nextStatus}.`,
      409,
    );
  }

  const scheduledStart = new Date(
    `${appointment.date}T${appointment.startTime}:00+06:00`,
  );
  const scheduledEnd = new Date(
    `${appointment.date}T${appointment.endTime}:00+06:00`,
  );
  if (
    Number.isNaN(scheduledStart.getTime()) ||
    Number.isNaN(scheduledEnd.getTime())
  ) {
    throw new AppError("Appointment schedule is invalid.", 409);
  }

  const now = new Date();
  if (nextStatus === "IN_PROGRESS" && now.getTime() < scheduledStart.getTime()) {
    throw new AppError(
      "Consultation can only be started at or after the scheduled start time.",
      409,
    );
  }
  if (nextStatus === "IN_PROGRESS" && now.getTime() >= scheduledEnd.getTime()) {
    throw new AppError(
      "The consultation time has ended. Complete the appointment instead.",
      409,
    );
  }
  if (nextStatus === "COMPLETED" && now.getTime() < scheduledEnd.getTime()) {
    throw new AppError(
      "Consultation can only be completed after the scheduled end time.",
      409,
    );
  }

  const updated = await AppointmentModel.findOneAndUpdate(
    {
      _id: appointment._id,
      doctorId: auth.doctorId,
      status: appointment.status,
    },
    { $set: { status: nextStatus } },
    { new: true, runValidators: true },
  );
  if (!updated) {
    throw new AppError("Appointment status changed; reload and try again.", 409);
  }
  if (nextStatus === "COMPLETED") {
    await recalculateDoctorRating(updated.doctorId);
  }
  return updated;
}

export async function setAppointmentAttendance(
  id: string,
  attendanceStatus: AttendanceStatus,
  doctorId: string,
) {
  const appointment = await AppointmentModel.findOne({
    _id: new mongoose.Types.ObjectId(id),
    doctorId,
  });
  if (!appointment) throw new AppError("Appointment not found.", 404);
  if (
    !["CONFIRMED", "IN_PROGRESS", "COMPLETED"].includes(appointment.status)
  ) {
    throw new AppError(
      "Attendance can only be recorded for confirmed appointments.",
      409,
    );
  }

  const scheduledStart = new Date(
    `${appointment.date}T${appointment.startTime}:00+06:00`,
  );
  if (Number.isNaN(scheduledStart.getTime())) {
    throw new AppError("Appointment schedule is invalid.", 409);
  }
  if (Date.now() < scheduledStart.getTime()) {
    throw new AppError(
      "Attendance can only be recorded at or after the scheduled start time.",
      409,
    );
  }

  appointment.attendanceStatus = attendanceStatus;
  await appointment.save();
  return appointment;
}

async function recalculateDoctorRating(doctorId: string) {
  const [ratingSummary] = await AppointmentModel.aggregate<{
    averageRating: number;
    reviewCount: number;
  }>([
    {
      $match: {
        doctorId,
        status: "COMPLETED",
        patientRating: { $gte: 1, $lte: 5 },
      },
    },
    {
      $group: {
        _id: null,
        averageRating: { $avg: "$patientRating" },
        reviewCount: { $sum: 1 },
      },
    },
    {
      $project: {
        _id: 0,
        averageRating: { $round: ["$averageRating", 2] },
        reviewCount: 1,
      },
    },
  ]);

  const averageRating = ratingSummary?.averageRating ?? 0;
  const reviewCount = ratingSummary?.reviewCount ?? 0;
  const doctorUpdate = await DoctorModel.updateOne(
    { userId: doctorId },
    {
      $set: {
        averageRating,
        rating: averageRating,
        reviewCount,
      },
    },
    { runValidators: true },
  );
  if (doctorUpdate.matchedCount !== 1) {
    throw new AppError(
      "Doctor profile could not be updated with the rating summary.",
      500,
    );
  }

  return { averageRating, reviewCount };
}

export async function rateCompletedAppointment(
  id: string,
  rating: number,
  patientId: string,
) {
  const appointmentId = new mongoose.Types.ObjectId(id);
  const updatedAppointment = await AppointmentModel.findOneAndUpdate(
    {
      _id: appointmentId,
      patientId,
      status: "COMPLETED",
      patientRating: { $exists: false },
    },
    {
      $set: {
        patientRating: rating,
        patientRatedAt: new Date(),
      },
    },
    { new: true, runValidators: true },
  );
  if (updatedAppointment) {
    await recalculateDoctorRating(updatedAppointment.doctorId);
    return updatedAppointment;
  }

  const existingAppointment = await AppointmentModel.findOne({
    _id: appointmentId,
    patientId,
  })
    .select("status patientRating")
    .lean();
  if (!existingAppointment) {
    throw new AppError("Appointment not found.", 404);
  }
  if (existingAppointment.status !== "COMPLETED") {
    throw new AppError("Only completed consultations can be rated.", 409);
  }
  throw new AppError("This consultation has already been rated.", 409);
}

export async function issueAppointmentPrescription(
  id: string,
  input: CreateAppointmentPrescriptionInput,
  auth: AuthContext,
) {
  const appointment = await AppointmentModel.findOne({
    _id: new mongoose.Types.ObjectId(id),
    doctorId: auth.doctorId,
  });
  if (!appointment) throw new AppError("Appointment not found.", 404);
  if (appointment.status !== "IN_PROGRESS") {
    throw new AppError(
      "A prescription can only be issued during an active consultation.",
      409,
    );
  }

  appointment.prescription = {
    ...input,
    issuedBy: auth.doctorId,
    issuedAt: new Date(),
  };
  await appointment.save();
  return appointment;
}

async function cancelOwnedAppointment(
  id: string,
  ownerFilter: { patientId?: string; doctorId?: string },
  allowedStatuses: AppointmentStatus[],
) {
  const appointmentId = new mongoose.Types.ObjectId(id);
  const session = await mongoose.startSession();
  let updatedAppointment: AppointmentDocument | null = null;

  try {
    await session.withTransaction(async () => {
      const current = await AppointmentModel.findOne({
        _id: appointmentId,
        ...ownerFilter,
      }).session(session);
      if (!current) throw new AppError("Appointment not found.", 404);
      if (!allowedStatuses.includes(current.status)) {
        throw new AppError(`Appointment cannot be cancelled from ${current.status}.`, 409);
      }

      const activePayment = await PaymentModel.exists({
        appointmentId: appointmentId.toString(),
        status: "PAID",
      }).session(session);
      if (current.paymentStatus === "PAID" || activePayment) {
        throw new AppError(
          "Appointments with a paid payment require the refund workflow before cancellation.",
          409,
        );
      }

      updatedAppointment = await AppointmentModel.findOneAndUpdate(
        {
          _id: appointmentId,
          ...ownerFilter,
          status: { $in: allowedStatuses },
          paymentStatus: { $ne: "PAID" },
        },
        {
          $set: {
            status: "CANCELLED",
            ...(current.paymentStatus === "PENDING" ||
            current.paymentStatus === "UNPAID"
              ? { paymentStatus: "CANCELLED" }
              : {}),
          },
          $unset: {
            patientRating: 1,
            patientRatedAt: 1,
          },
        },
        { new: true, session, runValidators: true },
      );
      if (!updatedAppointment) {
        throw new AppError("Appointment changed; reload and retry.", 409);
      }

      await PaymentModel.updateMany(
        {
          appointmentId: appointmentId.toString(),
          status: { $in: ["UNPAID", "PENDING"] },
        },
        { $set: { status: "CANCELLED" } },
      ).session(session);

      await releaseSlotCapacity(current.slotId, session);
    });
  } finally {
    await session.endSession();
  }

  if (!updatedAppointment) {
    throw new AppError("Appointment could not be cancelled.", 500);
  }
  return updatedAppointment;
}

export async function cancelAppointment(id: string, patientId: string) {
  return cancelOwnedAppointment(id, { patientId }, ["PENDING"]);
}

export async function cancelOperatorAppointment(id: string, doctorId: string) {
  return cancelOwnedAppointment(id, { doctorId }, ["PENDING", "CONFIRMED"]);
}
