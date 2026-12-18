import mongoose from "mongoose";
import type { AuthContext } from "../../interfaces/auth.js";
import { AppError } from "../../utils/AppError.js";
import { DoctorModel } from "../doctor/doctor.model.js";
import type { CreateSlotInput } from "./slot.interface.js";
import { Slot } from "./slot.model.js";
import { assertOperatorCanCreateSlots } from "./slotAccess.service.js";

export async function listDoctorSlots(doctorId: string) {
  const activeDoctor = await DoctorModel.exists({
    userId: doctorId,
    isSuspended: { $ne: true },
    verificationStatus: "APPROVED",
  });
  if (!activeDoctor) return [];
  return Slot.find({ doctorId }).sort({ date: 1, startTime: 1 }).lean();
}

export async function createSlot(input: CreateSlotInput, auth: AuthContext) {
  await assertOperatorCanCreateSlots(auth.userId);

  if (input.date < new Date().toISOString().slice(0, 10)) {
    throw new AppError("Consultation date cannot be in the past.", 400);
  }

  const collision = await Slot.exists({
    doctorId: auth.doctorId,
    date: input.date,
    isAvailable: true,
    startTime: { $lt: input.endTime },
    endTime: { $gt: input.startTime },
  });
  if (collision) {
    throw new AppError(
      "This time overlaps an active consultation slot.",
      409,
    );
  }

  return Slot.create({
    ...input,
    doctorId: auth.doctorId,
    doctorName: auth.doctorName || "",
    clinicAffiliation: auth.clinicAffiliation || "",
  });
}

export async function setSlotAvailability(
  id: string,
  isAvailable: boolean,
  auth: AuthContext,
) {
  const filter: Record<string, unknown> = {
    _id: new mongoose.Types.ObjectId(id),
    doctorId: auth.doctorId,
  };
  if (!isAvailable) filter.bookedCount = 0;

  const slot = await Slot.findOneAndUpdate(
    filter,
    { $set: { isAvailable } },
    { new: true, runValidators: true },
  );
  if (slot) return slot;

  const ownedSlot = await Slot.exists({
    _id: new mongoose.Types.ObjectId(id),
    doctorId: auth.doctorId,
  });
  if (!ownedSlot) throw new AppError("Slot not found.", 404);
  if (!isAvailable) {
    throw new AppError("A slot with existing bookings cannot be paused.", 409);
  }
  throw new AppError("Slot could not be updated.", 409);
}

export async function deleteSlot(id: string, auth: AuthContext) {
  const slot = await Slot.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(id),
    doctorId: auth.doctorId,
    bookedCount: 0,
  });
  if (slot) return;

  const ownedSlot = await Slot.exists({
    _id: new mongoose.Types.ObjectId(id),
    doctorId: auth.doctorId,
  });
  if (!ownedSlot) throw new AppError("Slot not found.", 404);
  throw new AppError("A slot with existing bookings cannot be deleted.", 409);
}
