import mongoose from "mongoose";
import type { AuthContext } from "../../interfaces/auth.js";
import { AppError } from "../../utils/AppError.js";
import type {
  AppointmentStatus,
  CreateAppointmentInput,
  CreateAppointmentPrescriptionInput,
} from "./appointment.interface.js";
import { AppointmentModel } from "./appointment.model.js";
import { Slot } from "../slot/slot.model.js";
import { UserModel } from "../user/user.model.js";
import { AITriage } from "../ai/ai.model.js";
import { DoctorModel } from "../doctor/doctor.model.js";

function isDuplicateKeyError(error: unknown) {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

async function releaseSlotCapacity(slotId: mongoose.Types.ObjectId) {
  await Slot.updateOne(
    { _id: slotId, bookedCount: { $gt: 0 } },
    { $inc: { bookedCount: -1 } },
  );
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
  return AppointmentModel.find({ patientId }).sort({ createdAt: -1 }).lean();
}

export async function listOperatorQueue(doctorId: string) {
  const appointments = await AppointmentModel.find({ doctorId })
    .sort({ date: 1, startTime: 1 })
    .lean();
  if (appointments.length === 0) return [];

  const patientIds = [...new Set(appointments.map(({ patientId }) => patientId))];
  const [patients, triageRecords] = await Promise.all([
    UserModel.find({ _id: { $in: patientIds } })
      .select("_id name email image phoneNumber")
      .lean(),
    AITriage.aggregate([
      { $match: { patientId: { $in: patientIds } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: "$patientId", record: { $first: "$$ROOT" } } },
    ]),
  ]);
  const patientsById = new Map(
    patients.map((patient) => [String(patient._id), patient]),
  );
  const triageByPatientId = new Map(
    triageRecords.map(({ _id, record }) => [String(_id), record]),
  );

  return appointments.map((appointment) => {
    const patient = patientsById.get(appointment.patientId);
    const triage = triageByPatientId.get(appointment.patientId);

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
      healthLog: triage
        ? {
            symptoms: triage.symptoms,
            age: triage.age,
            gender: triage.gender,
            suggestedDepartment: triage.suggestedDepartment,
            reason: triage.reason ?? "",
            disclaimer: triage.disclaimer,
            createdAt: triage.createdAt,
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

export async function cancelAppointment(id: string, patientId: string) {
  const appointmentId = new mongoose.Types.ObjectId(id);
  const appointment = await AppointmentModel.findOneAndUpdate(
    { _id: appointmentId, patientId, status: "PENDING" },
    { $set: { status: "CANCELLED", paymentStatus: "CANCELLED" } },
    { new: true },
  );
  if (appointment) {
    await releaseSlotCapacity(appointment.slotId);
    return appointment;
  }

  const ownedAppointment = await AppointmentModel.exists({
    _id: appointmentId,
    patientId,
  });
  if (!ownedAppointment) throw new AppError("Appointment not found.", 404);
  throw new AppError("Only pending appointments can be cancelled.", 409);
}
