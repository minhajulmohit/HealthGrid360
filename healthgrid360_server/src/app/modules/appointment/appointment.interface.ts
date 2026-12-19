import type { Document, Types } from "mongoose";
import type { SlotCurrency, SlotMode } from "../slot/slot.interface.js";

export type AppointmentStatus =
  | "PENDING"
  | "CONFIRMED"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

export type PaymentStatus = "PENDING" | "PAID" | "FAILED" | "CANCELLED";

export interface PrescriptionMedication {
  name: string;
  dosage: string;
  timing: "BEFORE_MEAL" | "AFTER_MEAL";
  durationDays: number;
}

export interface AppointmentPrescription {
  diagnosis: string;
  notes: string;
  medications: PrescriptionMedication[];
  recommendedTests: string[];
  advice: string;
  followUpDate?: string;
  issuedBy: string;
  issuedAt: Date;
}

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
  patientNotes?: string;
  symptomsLog?: string;
  status: AppointmentStatus;
  paymentStatus?: PaymentStatus;
  prescription?: AppointmentPrescription;
  createdAt: Date;
}

export interface CreateAppointmentInput {
  slotId: string;
  patientNotes?: string;
  symptomsLog?: string;
}

export type CreateAppointmentPrescriptionInput = Omit<
  AppointmentPrescription,
  "issuedBy" | "issuedAt"
>;
