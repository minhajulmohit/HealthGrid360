import { AppError } from "../../utils/AppError.js";
import { AITriage } from "./ai.model.js";

export const TRIAGE_DISCLAIMER =
  "This is general informational triage assistance, not a medical diagnosis or a substitute for professional medical care.";

export const EMERGENCY_DISCLAIMER =
  "If symptoms are severe, rapidly worsening, or indicate a medical emergency, call emergency services or go to the nearest emergency department immediately.";

interface TriageInput {
  symptoms: string;
  age?: number;
  gender?: string;
}

interface GeminiContent {
  candidates?: Array<{
    content?: {
      parts?: Array<{ text?: string }>;
    };
  }>;
  promptFeedback?: { blockReason?: string };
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
    "You are a healthcare triage assistant.",
    "Classify the patient's information into at most one likely medical department.",
    "Use only a short department name (for example: Cardiology, Dermatology, General Medicine, Neurology, Emergency).",
    "Do not diagnose, prescribe medication, or claim certainty.",
    "Respond as JSON only: {\"suggestedDepartment\":\"Department\",\"reason\":\"short reason\"}",
    `Symptoms: ${input.symptoms}`,
    input.age !== undefined ? `Age: ${input.age}` : "",
    input.gender ? `Gender: ${input.gender}` : "",
  ].filter(Boolean).join("\n");

  let response: Response;
  try {
    response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-goog-api-key": apiKey,
        },
        body: JSON.stringify({
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: {
            temperature: 0.2,
            maxOutputTokens: 200,
            responseMimeType: "application/json",
          },
          safetySettings: [
            { category: "HARM_CATEGORY_HARASSMENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
            { category: "HARM_CATEGORY_HATE_SPEECH", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
            { category: "HARM_CATEGORY_SEXUALLY_EXPLICIT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
            { category: "HARM_CATEGORY_DANGEROUS_CONTENT", threshold: "BLOCK_MEDIUM_AND_ABOVE" },
          ],
        }),
      },
    );
  } catch {
    throw new AppError("Gemini triage service is unavailable.", 503);
  }

  const data = await response.json() as GeminiContent;
  if (!response.ok) {
    throw new AppError("Gemini triage service request failed.", 502);
  }
  if (data.promptFeedback?.blockReason) {
    throw new AppError("The triage request was rejected by safety filters.", 422);
  }

  const text = data.candidates?.[0]?.content?.parts
    ?.map((part) => part.text || "")
    .join("")
    .trim();
  if (!text) throw new AppError("Gemini returned no triage result.", 502);

  let parsed: { suggestedDepartment?: unknown; reason?: unknown };
  try {
    parsed = JSON.parse(text) as { suggestedDepartment?: unknown; reason?: unknown };
  } catch {
    throw new AppError("Gemini returned an invalid triage result.", 502);
  }

  const suggestedDepartment =
    typeof parsed.suggestedDepartment === "string"
      ? parsed.suggestedDepartment.trim().slice(0, 80)
      : "";
  if (!suggestedDepartment) {
    throw new AppError("Gemini returned no suggested department.", 502);
  }
  const reason =
    typeof parsed.reason === "string"
      ? parsed.reason.trim().slice(0, 500)
      : "";

  await AITriage.create({
    patientId,
    symptoms: input.symptoms,
    age: input.age,
    gender: input.gender,
    suggestedDepartment,
    reason,
    disclaimer: `${TRIAGE_DISCLAIMER} ${EMERGENCY_DISCLAIMER}`,
    aiModel: model,
  });

  return {
    suggestedDepartment,
    reason,
    disclaimer: TRIAGE_DISCLAIMER,
    emergencyDisclaimer: EMERGENCY_DISCLAIMER,
  };
}
