import type { Document } from "mongoose";

export interface IAITriage {
  patientId: string;
  symptoms: string;
  age?: number;
  gender?: "MALE" | "FEMALE" | "OTHER" | "PREFER_NOT_TO_SAY";
  responseType?: "triage" | "greeting" | "off_topic";
  userLanguage?: "bn" | "en";
  conversationalMessage?: string;
  severity?: "LOW" | "MODERATE" | "URGENT";
  summary?: string;
  recommendedDepartment?:
    | "Cardiology"
    | "Neurology"
    | "Pediatrics"
    | "Dermatology"
    | "Orthopedics"
    | "General Medicine"
    | "Obstetrics & Gynecology"
    | "Ophthalmology"
    | "Psychiatry"
    | "Endocrinology";
  summaryAdvice?: string;
  immediateAdvice?: string;
  suggestedDepartment?: string;
  reason?: string;
  precautionaryAdvice?: string;
  disclaimer: string;
  aiModel: string;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IAITriageDocument extends IAITriage, Document {}
