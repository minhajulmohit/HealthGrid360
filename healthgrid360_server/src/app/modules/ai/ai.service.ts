import { GoogleGenAI, Type } from "@google/genai";
import { AppError } from "../../utils/AppError.js";
import { AITriage } from "./ai.model.js";
import {
  TRIAGE_DISCLAIMER,
  aiConversationalResultSchema,
  triageResultSchema,
} from "./ai.validation.js";

interface TriageHistoryItem {
  role: "user" | "assistant";
  text: string;
}

interface TriageInput {
  symptoms: string;
  age?: number;
  gender?: string;
  history?: TriageHistoryItem[];
}

const DEPARTMENTS = [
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
] as const;

export async function triageSymptoms(
  patientId: string,
  input: TriageInput,
) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new AppError("Gemini AI triage is not configured.", 503);
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const historyBlock = input.history?.length
    ? [
        "Recent conversation context:",
        ...input.history.map(
          (item) => `${item.role === "user" ? "Patient" : "Assistant"}: ${item.text}`,
        ),
      ].join("\n")
    : "";

  const prompt = [
    input.age !== undefined ? `Patient age: ${input.age}` : "",
    input.gender ? `Patient gender: ${input.gender}` : "",
    historyBlock,
    `Latest patient message: ${input.symptoms}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  let response;
  try {
    const ai = new GoogleGenAI({ apiKey });
    response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        systemInstruction: [
          "You are HealthGrid 360 AI Health Assistant. Provide preliminary triage guidance only, never a medical diagnosis.",
          "LANGUAGE DETECTION: Detect whether the patient's latest message is in Bengali ('bn', including Bengali script or Romanized Bengali/Banglish) or English ('en'). Set userLanguage to 'bn' or 'en' accordingly, and write ALL conversationalMessage, summary, summaryAdvice, and immediateAdvice text in that exact detected language (natural, empathetic Bengali for 'bn'; clear, warm English for 'en').",
          "INTENT CLASSIFICATION (responseType):",
          "1. 'greeting': If the message is a greeting or casual polite inquiry (e.g., 'Hi', 'Hello', 'Hey', 'Good morning', 'কেমন আছো?', 'কেমন আছেন?', 'হ্যালো', 'আসসালামু আলাইকুম'), respond warmly and professionally in the patient's language, introduce yourself as HealthGrid 360 AI Health Assistant, and gently invite them to describe any symptoms they are experiencing.",
          "2. 'off_topic': If the message is unrelated to health, medicine, or symptoms (e.g., coding, weather, politics, recipes, general trivia), politely explain in the patient's language that you are a healthcare triage assistant and redirect them back to sharing health concerns or symptoms.",
          "3. 'triage': If the message describes physical or mental health symptoms, pain, discomfort, or asks for symptom guidance, evaluate the symptoms and provide:",
          "- severity: exactly one of 'LOW', 'MODERATE', or 'URGENT'. Classify severe, sudden, chest-related, breathing, neurological emergency, or rapidly worsening symptoms as 'URGENT' and advise immediate emergency care without false reassurance.",
          `- recommendedDepartment: choose the single best-matching department from ${DEPARTMENTS.join(", ")}. Use 'General Medicine' when symptoms do not clearly map to a more specific specialty.`,
          "- conversationalMessage: a warm, clear, empathetic response in the patient's language summarizing your preliminary guidance.",
          "- summary: concise clinical symptom summary in the patient's language (under 500 characters).",
          "- summaryAdvice & immediateAdvice: concise precautionary self-care or next-step guidance in the patient's language. Never prescribe medications, dosages, or definitive treatments.",
          `The disclaimer field must always be exactly: ${TRIAGE_DISCLAIMER}`,
          "Return only valid JSON matching the supplied schema.",
        ].join(" "),
        temperature: 0.2,
        maxOutputTokens: 1024,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            responseType: {
              type: Type.STRING,
              enum: ["triage", "greeting", "off_topic"],
            },
            userLanguage: {
              type: Type.STRING,
              enum: ["bn", "en"],
            },
            conversationalMessage: { type: Type.STRING },
            severity: {
              type: Type.STRING,
              enum: ["LOW", "MODERATE", "URGENT"],
            },
            summary: { type: Type.STRING },
            recommendedDepartment: {
              type: Type.STRING,
              enum: [...DEPARTMENTS],
            },
            summaryAdvice: { type: Type.STRING },
            immediateAdvice: { type: Type.STRING },
            disclaimer: { type: Type.STRING, enum: [TRIAGE_DISCLAIMER] },
          },
          required: [
            "responseType",
            "userLanguage",
            "conversationalMessage",
            "disclaimer",
          ],
          propertyOrdering: [
            "responseType",
            "userLanguage",
            "conversationalMessage",
            "severity",
            "recommendedDepartment",
            "summary",
            "summaryAdvice",
            "immediateAdvice",
            "disclaimer",
          ],
        },
      },
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    console.error(`Gemini triage request failed (model=${model}):`, detail);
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

  if (typeof parsed !== "object" || parsed === null) {
    throw new AppError("Gemini returned an invalid triage result.", 502);
  }

  const raw = parsed as Record<string, unknown>;
  const responseType = raw.responseType;

  if (responseType === "greeting" || responseType === "off_topic") {
    const conversational = aiConversationalResultSchema.safeParse({
      responseType,
      userLanguage: raw.userLanguage,
      conversationalMessage: raw.conversationalMessage,
      disclaimer: TRIAGE_DISCLAIMER,
    });
    if (!conversational.success) {
      throw new AppError("Gemini returned an invalid conversational result.", 502);
    }

    await AITriage.create({
      patientId,
      symptoms: input.symptoms,
      age: input.age,
      gender: input.gender,
      ...conversational.data,
      aiModel: model,
    });

    return conversational.data;
  }

  const adviceText =
    typeof raw.summaryAdvice === "string" && raw.summaryAdvice.trim()
      ? raw.summaryAdvice.trim()
      : typeof raw.immediateAdvice === "string"
        ? raw.immediateAdvice.trim()
        : "";
  const immediateText =
    typeof raw.immediateAdvice === "string" && raw.immediateAdvice.trim()
      ? raw.immediateAdvice.trim()
      : adviceText;

  const triageCandidate = {
    responseType: "triage" as const,
    userLanguage: raw.userLanguage === "bn" ? "bn" : "en",
    conversationalMessage:
      typeof raw.conversationalMessage === "string" &&
      raw.conversationalMessage.trim()
        ? raw.conversationalMessage.trim()
        : typeof raw.summary === "string"
          ? raw.summary.trim()
          : "",
    severity: raw.severity,
    summary: raw.summary,
    recommendedDepartment: raw.recommendedDepartment,
    summaryAdvice: adviceText,
    immediateAdvice: immediateText,
    disclaimer: TRIAGE_DISCLAIMER,
  };

  const result = triageResultSchema.safeParse(triageCandidate);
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
