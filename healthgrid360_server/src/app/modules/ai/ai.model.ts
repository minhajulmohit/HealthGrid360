import { Schema, model, models } from "mongoose";
import type { IAITriageDocument } from "./ai.interface.js";

const aiTriageSchema = new Schema<IAITriageDocument>(
  {
    patientId: { type: String, required: true, index: true },
    symptoms: { type: String, required: true, maxlength: 2000 },
    age: { type: Number, min: 0, max: 120 },
    gender: {
      type: String,
      enum: ["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"],
    },
    responseType: {
      type: String,
      enum: ["triage", "greeting", "off_topic"],
    },
    userLanguage: {
      type: String,
      enum: ["bn", "en"],
    },
    conversationalMessage: { type: String, trim: true, maxlength: 2000 },
    severity: { type: String, enum: ["LOW", "MODERATE", "URGENT"] },
    summary: { type: String, trim: true, maxlength: 500 },
    recommendedDepartment: {
      type: String,
      enum: [
        "Cardiology",
        "Neurology",
        "Pediatrics",
        "Dermatology",
        "Orthopedics",
        "General Medicine",
        "Obstetrics & Gynecology",
        "Ophthalmology",
        "Psychiatry",
        "Endocrinology",
      ],
    },
    summaryAdvice: { type: String, trim: true, maxlength: 1000 },
    immediateAdvice: { type: String, trim: true, maxlength: 1000 },
    suggestedDepartment: { type: String },
    reason: { type: String, trim: true, maxlength: 500 },
    precautionaryAdvice: { type: String, trim: true, maxlength: 500 },
    disclaimer: { type: String, required: true },
    aiModel: { type: String, required: true },
  },
  { timestamps: true },
);

aiTriageSchema.index({ patientId: 1, createdAt: -1 });

export const AITriage =
  models.AITriage ||
  model<IAITriageDocument>("AITriage", aiTriageSchema);

export const AIModel = AITriage;
