import mongoose from "mongoose";
import type { AuthContext } from "../../interfaces/auth.js";
import { AppError } from "../../utils/AppError.js";
import type {
  AppointmentDocument,
  AppointmentStatus,
  CreateAppointmentInput,
  CreateAppointmentPrescriptionInput,
} from "./appointment.interface.js";
import { AppointmentModel } from "./appointment.model.js";
import { Slot } from "../slot/slot.model.js";
import { UserModel } from "../user/user.model.js";
import { AITriage } from "../ai/ai.model.js";
import { DoctorModel } from "../doctor/doctor.model.js";
import { DepartmentModel } from "../department/department.model.js";
import { PaymentModel } from "../payment/payment.model.js";

function isDuplicateKeyError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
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

export async function createAppointment(
  input: CreateAppointmentInput,
  auth: AuthContext,
) {
  const slotId = new mongoose.Types.ObjectId(input.slotId);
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
    const activeDoctor = await DoctorModel.exists({
      isSuspended: { $ne: true },
      userId: slot.doctorId,
      verificationStatus: "APPROVED",
    });
    if (!activeDoctor) {
      throw new AppError("This specialist is not currently accepting bookings.", 409);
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
      throw new AppError("You have already booked this slot.", 409);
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
  return updated;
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
        status: { $in: ["PENDING", "PAID"] },
      }).session(session);
      if (current.paymentStatus === "PAID" || activePayment) {
        throw new AppError(
          "Appointments with an active or paid payment require the payment or refund workflow before cancellation.",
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
            ...(current.paymentStatus === "PENDING"
              ? { paymentStatus: "CANCELLED" }
              : {}),
          },
        },
        { new: true, session, runValidators: true },
      );
      if (!updatedAppointment) {
        throw new AppError("Appointment changed; reload and retry.", 409);
      }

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
