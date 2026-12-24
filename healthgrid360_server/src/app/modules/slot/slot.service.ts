import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import type { AuthContext } from "../../interfaces/auth.js";
import { AppError } from "../../utils/AppError.js";
import { DoctorModel } from "../doctor/doctor.model.js";
import type {
  CreateSlotInput,
  UpdateSlotScheduleInput,
} from "./slot.interface.js";
import { Slot, SlotScheduleLock } from "./slot.model.js";
import { assertOperatorCanCreateSlots } from "./slotAccess.service.js";

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

async function withScheduleLock<T>(
  doctorId: string,
  date: string,
  operation: () => Promise<T>,
): Promise<T> {
  const key = `${doctorId}:${date}`;
  const token = randomUUID();
  const now = new Date();

  try {
    const lock = await SlotScheduleLock.findOneAndUpdate(
      {
        key,
        $or: [{ expiresAt: { $lte: now } }, { token }],
      },
      {
        $set: {
          token,
          expiresAt: new Date(now.getTime() + 60_000),
        },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ).lean();
    if (!lock || lock.token !== token) {
      throw new AppError("The slot schedule is busy. Please retry.", 409);
    }
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError("The slot schedule is busy. Please retry.", 409);
    }
    throw error;
  }

  try {
    return await operation();
  } finally {
    await SlotScheduleLock.deleteOne({ key, token });
  }
}

function assertNoSlotCollision(
  doctorId: string,
  date: string,
  startTime: string,
  endTime: string,
  excludedSlotId?: mongoose.Types.ObjectId,
) {
  return Slot.exists({
    ...(excludedSlotId ? { _id: { $ne: excludedSlotId } } : {}),
    doctorId,
    date,
    startTime: { $lt: endTime },
    endTime: { $gt: startTime },
  });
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

function assertSlotStartsInFuture(date: string, startTime: string) {
  const now = getDhakaDateTime();
  if (date < now.date || (date === now.date && startTime <= now.time)) {
    throw new AppError("Consultation slot must start in the future.", 400);
  }
}

export async function listDoctorSlots(doctorId: string) {
  const activeDoctor = await DoctorModel.exists({
    userId: doctorId,
    isSuspended: { $ne: true },
    verificationStatus: "APPROVED",
  });
  if (!activeDoctor) return [];
  return Slot.find({ doctorId, currency: "USD" })
    .sort({ date: 1, startTime: 1 })
    .lean();
}

export async function listSlotsForAuth(auth: AuthContext) {
  if (auth.role === "OPERATOR") {
    return Slot.find({ doctorId: auth.doctorId }).sort({ date: 1, startTime: 1 }).lean();
  }
  if (auth.role === "ADMIN") {
    return Slot.find({}).sort({ date: 1, startTime: 1 }).limit(500).lean();
  }
  return Slot.find({
    isAvailable: true,
    currency: "USD",
    $expr: { $lt: ["$bookedCount", "$capacity"] },
  })
    .sort({ date: 1, startTime: 1 })
    .lean();
}

export async function createSlot(input: CreateSlotInput, auth: AuthContext) {
  await assertOperatorCanCreateSlots(auth.userId);
  assertSlotStartsInFuture(input.date, input.startTime);

  return withScheduleLock(auth.doctorId, input.date, async () => {
    if (
      await assertNoSlotCollision(
        auth.doctorId,
        input.date,
        input.startTime,
        input.endTime,
      )
    ) {
      throw new AppError("This time overlaps an existing consultation slot.", 409);
    }

    return Slot.create({
      ...input,
      doctorId: auth.doctorId,
      doctorName: auth.doctorName || "",
      clinicAffiliation: auth.clinicAffiliation || "",
    });
  });
}

export async function updateSlotSchedule(
  id: string,
  input: UpdateSlotScheduleInput,
  auth: AuthContext,
) {
  await assertOperatorCanCreateSlots(auth.userId);
  assertSlotStartsInFuture(input.date, input.startTime);

  return withScheduleLock(auth.doctorId, input.date, async () => {
    const current = await Slot.findOne({
      _id: new mongoose.Types.ObjectId(id),
      doctorId: auth.doctorId,
    });
    if (!current) throw new AppError("Slot not found.", 404);
    if (current.bookedCount > 0) {
      throw new AppError("A slot with existing bookings cannot be rescheduled.", 409);
    }

    if (
      await assertNoSlotCollision(
        auth.doctorId,
        input.date,
        input.startTime,
        input.endTime,
        current._id,
      )
    ) {
      throw new AppError("This time overlaps an existing consultation slot.", 409);
    }

    const updated = await Slot.findOneAndUpdate(
      { _id: current._id, doctorId: auth.doctorId, bookedCount: 0 },
      { $set: input },
      { new: true, runValidators: true },
    );
    if (!updated) {
      throw new AppError("Slot changed while it was being edited. Reload and retry.", 409);
    }
    return updated;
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
