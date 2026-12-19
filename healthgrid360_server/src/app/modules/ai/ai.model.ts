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
    suggestedDepartment: { type: String, required: true },
    reason: { type: String, trim: true, maxlength: 500, default: "" },
    severity: { type: String, enum: ["LOW", "MODERATE", "URGENT"] },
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
