import mongoose, { Schema } from "mongoose";
import type { AppointmentDocument } from "./appointment.interface.js";

const appointmentSchema = new Schema<AppointmentDocument>(
  {
    patientId: { type: String, required: true },
    slotId: {
      type: Schema.Types.ObjectId,
      ref: "Slot",
      required: true,
    },
    doctorId: { type: String, required: true },
    doctorName: { type: String, default: "" },
    clinicAffiliation: { type: String, default: "" },
    date: { type: String, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    fee: { type: Number, required: true, min: 0.01 },
    currency: { type: String, enum: ["BDT", "USD"], required: true },
    mode: { type: String, enum: ["ONLINE", "IN_PERSON"], required: true },
    status: {
      type: String,
      enum: ["PENDING", "CONFIRMED", "COMPLETED", "CANCELLED"],
      default: "PENDING",
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ["PENDING", "PAID", "FAILED", "CANCELLED"],
      default: "PENDING",
      required: false,
    },
  },
  { timestamps: true },
);

appointmentSchema.index({ patientId: 1, slotId: 1 }, { unique: true });
appointmentSchema.index({ doctorId: 1, status: 1, date: 1, startTime: 1 });
appointmentSchema.index({ patientId: 1, createdAt: -1 });

export const AppointmentModel =
  mongoose.models.Appointment ||
  mongoose.model<AppointmentDocument>("Appointment", appointmentSchema);
