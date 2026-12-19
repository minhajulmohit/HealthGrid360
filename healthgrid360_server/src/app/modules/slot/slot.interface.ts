import type { Document } from "mongoose";

export type SlotMode = "ONLINE" | "IN_PERSON";
export type SlotCurrency = "BDT" | "USD";

export interface SlotDocument extends Document {
  doctorId: string;
  doctorName: string;
  clinicAffiliation: string;
  date: string;
  startTime: string;
  endTime: string;
  fee: number;
  currency: SlotCurrency;
  mode: SlotMode;
  capacity: number;
  bookedCount: number;
  isAvailable: boolean;
}

export interface CreateSlotInput {
  date: string;
  startTime: string;
  endTime: string;
  fee: number;
  currency: SlotCurrency;
  mode: SlotMode;
  capacity: number;
}

export type UpdateSlotScheduleInput = CreateSlotInput;
