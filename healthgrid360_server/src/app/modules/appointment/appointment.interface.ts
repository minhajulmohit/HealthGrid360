import type { Document, Types } from "mongoose";
import type { SlotCurrency, SlotMode } from "../slot/slot.interface.js";

export type AppointmentStatus =
  | "PENDING"
  | "CONFIRMED"
  | "COMPLETED"
  | "CANCELLED";

export type PaymentStatus = "PENDING" | "PAID" | "FAILED" | "CANCELLED";

export interface AppointmentDocument extends Document {
  patientId: string;
  slotId: Types.ObjectId;
  doctorId: string;
  doctorName: string;
  clinicAffiliation: string;
  date: string;
  startTime: string;
  endTime: string;
  fee: number;
  currency: SlotCurrency;
  mode: SlotMode;
  status: AppointmentStatus;
  paymentStatus?: PaymentStatus;
  createdAt: Date;
}

export interface CreateAppointmentInput {
  slotId: string;
}
