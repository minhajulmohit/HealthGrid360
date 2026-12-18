import { z } from "zod";

export const triageValidation = z.object({
  body: z.object({
    symptoms: z.string()
      .trim()
      .min(2, "Symptoms must contain at least 2 characters")
      .max(2000, "Symptoms must not exceed 2000 characters"),
    age: z.number().int().min(0).max(120).optional(),
    gender: z.enum([
      "MALE",
      "FEMALE",
      "OTHER",
      "PREFER_NOT_TO_SAY",
    ]).optional(),
  }).strict(),
  params: z.object({}).optional(),
  query: z.object({}).optional(),
});
