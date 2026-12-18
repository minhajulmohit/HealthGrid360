import mongoose from "mongoose";
import type { AuthContext } from "../../interfaces/auth.js";
import { AppError } from "../../utils/AppError.js";
import type {
  AppointmentStatus,
  CreateAppointmentInput,
} from "./appointment.interface.js";
import { AppointmentModel } from "./appointment.model.js";
import { Slot } from "../slot/slot.model.js";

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
  return AppointmentModel.find({ doctorId, status: { $ne: "CANCELLED" } })
    .sort({ date: 1, startTime: 1 })
    .lean();
}

export async function updateAppointmentStatus(
  id: string,
  nextStatus: "CONFIRMED" | "COMPLETED",
  auth: AuthContext,
) {
  const appointment = await AppointmentModel.findOne({
    _id: new mongoose.Types.ObjectId(id),
    doctorId: auth.doctorId,
  });
  if (!appointment) throw new AppError("Appointment not found.", 404);

  const allowedNextStatus: Record<string, AppointmentStatus[]> = {
    PENDING: ["CONFIRMED"],
    CONFIRMED: ["COMPLETED"],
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
