import { z } from "zod";

const imageSchema = z
  .string()
  .url()
  .max(2048)
  .refine(
    (value) => value.startsWith("https://") || value.startsWith("http://"),
    "Image URL must use HTTP or HTTPS.",
  )
  .nullable();

const accessibilityPreferencesSchema = z
  .object({
    isSoundEnabled: z.boolean(),
    isSpeechEnabled: z.boolean(),
    highContrast: z.boolean(),
    reducedMotion: z.boolean(),
  })
  .strict();

export const updateUserProfileSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      image: imageSchema.optional(),
      clinicAffiliation: z.string().trim().max(200).optional(),
      phoneNumber: z.string().trim().max(32).optional(),
      bio: z.string().trim().max(1600).optional(),
      medicalRegistrationNumber: z.string().trim().min(1).max(80).optional(),
      specialty: z.string().trim().min(1).max(100).optional(),
      degrees: z.string().trim().min(1).max(300).optional(),
      yearsExperience: z.number().int().min(0).max(80).nullable().optional(),
      defaultConsultationFee: z
        .number()
        .min(0)
        .max(1000000)
        .nullable()
        .optional(),
      accessibilityPreferences: accessibilityPreferencesSchema.optional(),
    })
    .strict()
    .refine((value) => Object.keys(value).length > 0, {
      message: "At least one profile field is required.",
    }),
});

export const listUsersSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(25),
  }),
});
