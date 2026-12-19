import { GoogleGenAI, Type } from "@google/genai";
import { AppError } from "../../utils/AppError.js";
import { AITriage } from "./ai.model.js";
import {
  TRIAGE_DISCLAIMER,
  triageResultSchema,
} from "./ai.validation.js";

interface TriageInput {
  symptoms: string;
  age?: number;
  gender?: string;
}

export async function triageSymptoms(
  patientId: string,
  input: TriageInput,
) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new AppError("Gemini AI triage is not configured.", 503);
  }

  const model = process.env.GEMINI_MODEL || "gemini-1.5-flash";
  const prompt = [
    input.age !== undefined ? `Patient age: ${input.age}` : "",
    input.gender ? `Patient gender: ${input.gender}` : "",
    `Reported symptoms: ${input.symptoms}`,
  ]
    .filter(Boolean)
    .join("\n");

  let response;
  try {
    const ai = new GoogleGenAI({ apiKey });
    response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: [
          "You are HealthGrid 360's medical symptom triage assistant. Provide preliminary guidance only, never a diagnosis.",
          "Assess reported physical symptoms and return exactly one severity: LOW, MODERATE, or URGENT.",
          "If symptoms could indicate a medical emergency, are severe, sudden, or rapidly worsening, classify them as URGENT and advise immediate professional/emergency care. Do not falsely reassure.",
          "Do not prescribe medication, dosage, or treatment. Advice must be concise and precautionary.",
          "Choose exactly one recommended department from: Cardiology, Neurology, Pediatrics, Dermatology, Orthopedics, General Medicine. Use General Medicine when the symptoms do not clearly point to one of the other listed specialties.",
          `The disclaimer must be exactly: ${TRIAGE_DISCLAIMER}`,
          "Return only the structured JSON response matching the supplied schema.",
        ].join(" "),
        temperature: 0.2,
        maxOutputTokens: 400,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            severity: {
              type: Type.STRING,
              enum: ["LOW", "MODERATE", "URGENT"],
            },
            summary: { type: Type.STRING },
            recommendedDepartment: {
              type: Type.STRING,
              enum: [
                "Cardiology",
                "Neurology",
                "Pediatrics",
                "Dermatology",
                "Orthopedics",
                "General Medicine",
              ],
            },
            immediateAdvice: { type: Type.STRING },
            disclaimer: { type: Type.STRING, enum: [TRIAGE_DISCLAIMER] },
          },
          required: [
            "severity",
            "summary",
            "recommendedDepartment",
            "immediateAdvice",
            "disclaimer",
          ],
          propertyOrdering: [
            "severity",
            "summary",
            "recommendedDepartment",
            "immediateAdvice",
            "disclaimer",
          ],
        },
      },
    });
  } catch {
    throw new AppError("Gemini triage service is unavailable.", 503);
  }

  if (response.promptFeedback?.blockReason) {
    throw new AppError("The triage request was rejected by safety filters.", 422);
  }

  const text = response.text?.trim();
  if (!text) throw new AppError("Gemini returned no triage result.", 502);

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AppError("Gemini returned an invalid triage result.", 502);
  }

  const result = triageResultSchema.safeParse(parsed);
  if (!result.success) {
    throw new AppError("Gemini returned an invalid triage result.", 502);
  }

  await AITriage.create({
    patientId,
    symptoms: input.symptoms,
    age: input.age,
    gender: input.gender,
    ...result.data,
    aiModel: model,
  });

  return result.data;
}
