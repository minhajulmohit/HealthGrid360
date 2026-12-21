import mongoose, { Schema } from "mongoose";
import type { SlotDocument } from "./slot.interface.js";

const slotSchema = new Schema<SlotDocument>(
  {
    doctorId: { type: String, required: true, index: true },
    doctorName: { type: String, default: "", trim: true },
    clinicAffiliation: { type: String, default: "", trim: true },
    date: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    startTime: {
      type: String,
      required: true,
      match: /^(?:[01]\d|2[0-3]):[0-5]\d$/,
    },
    endTime: {
      type: String,
      required: true,
      match: /^(?:[01]\d|2[0-3]):[0-5]\d$/,
    },
    fee: { type: Number, required: true, min: 0.01 },
    currency: { type: String, enum: ["USD"], required: true, default: "USD", immutable: true },
    mode: { type: String, enum: ["ONLINE", "IN_PERSON"], required: true },
    capacity: { type: Number, required: true, min: 1, max: 100 },
    bookedCount: { type: Number, default: 0, min: 0 },
    isAvailable: { type: Boolean, default: true },
  },
  { timestamps: true },
);

slotSchema.index({ doctorId: 1, date: 1, isAvailable: 1, startTime: 1 });
slotSchema.index({ doctorId: 1, date: 1, startTime: 1, endTime: 1 });

export const Slot =
  mongoose.models.Slot || mongoose.model<SlotDocument>("Slot", slotSchema);

const slotScheduleLockSchema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    token: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

export const SlotScheduleLock =
  mongoose.models.SlotScheduleLock ||
  mongoose.model("SlotScheduleLock", slotScheduleLockSchema);
