import type { Document } from "mongoose";

export interface IAITriage {
  patientId: string;
  symptoms: string;
  age?: number;
  gender?: "MALE" | "FEMALE" | "OTHER" | "PREFER_NOT_TO_SAY";
  suggestedDepartment: string;
  reason?: string;
  severity?: "LOW" | "MODERATE" | "URGENT";
  precautionaryAdvice?: string;
  disclaimer: string;
  aiModel: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IAITriageDocument extends IAITriage, Document {}
