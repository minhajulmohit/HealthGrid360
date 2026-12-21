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

const notificationPreferencesSchema = z
  .object({
    emailAppointmentReminders: z.boolean(),
    smsAlerts: z.boolean(),
    telehealthUpdates: z.boolean(),
  })
  .strict();

const optionalHttpUrl = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return url.protocol === "https:" || url.protocol === "http:";
    } catch {
      return false;
    }
  }, "Enter a valid HTTP or HTTPS URL.");

const professionalLinksSchema = z
  .object({
    linkedin: optionalHttpUrl,
    researchGate: optionalHttpUrl,
    website: optionalHttpUrl,
  })
  .strict();

const videoIntroUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((value) => {
    if (!value) return true;
    try {
      const url = new URL(value);
      return (
        (url.protocol === "https:" || url.protocol === "http:") &&
        [
          "youtube.com",
          "www.youtube.com",
          "m.youtube.com",
          "youtu.be",
          "vimeo.com",
          "www.vimeo.com",
          "player.vimeo.com",
        ].includes(url.hostname.toLowerCase())
      );
    } catch {
      return false;
    }
  }, "Use a valid YouTube or Vimeo URL.");

export const updateUserProfileSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      image: imageSchema.optional(),
      city: z.string().trim().max(100).optional(),
      clinicAffiliation: z.string().trim().max(200).optional(),
      phoneNumber: z.string().trim().max(32).optional(),
      dateOfBirth: z.string().trim().max(32).optional(),
      age: z.number().int().min(0).max(130).nullable().optional(),
      gender: z
        .enum(["FEMALE", "MALE", "OTHER", "PREFER_NOT_TO_SAY"])
        .nullable()
        .optional(),
      bloodGroup: z
        .enum(["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"])
        .nullable()
        .optional(),
      emergencyContactName: z.string().trim().max(120).optional(),
      emergencyContactPhone: z.string().trim().max(32).optional(),
      emergencyContactRelation: z.string().trim().max(80).optional(),
      homeAddress: z.string().trim().max(500).optional(),
      height: z.string().trim().max(32).optional(),
      weight: z.string().trim().max(32).optional(),
      knownAllergies: z.string().trim().max(2000).optional(),
      chronicConditions: z.string().trim().max(2000).optional(),
      currentMedications: z.string().trim().max(2000).optional(),
      pastSurgeries: z.string().trim().max(2000).optional(),
      notificationPreferences: notificationPreferencesSchema.optional(),
      bio: z.string().trim().max(1600).optional(),
      medicalRegistrationNumber: z.string().trim().max(80).optional(),
      bmdcCertificateUrl: z
        .string()
        .url()
        .max(2048)
        .refine(
          (value) => value.startsWith("https://"),
          "Certificate URL must use HTTPS.",
        )
        .nullable()
        .optional(),
      specialty: z.string().trim().max(100).optional(),
      degrees: z.string().trim().max(300).optional(),
      yearsExperience: z.number().int().min(0).max(80).nullable().optional(),
      defaultConsultationFee: z
        .number()
        .min(0)
        .max(1000000)
        .nullable()
        .optional(),
      languagesSpoken: z.string().trim().max(200).optional(),
      professionalLinks: professionalLinksSchema.optional(),
      videoIntroUrl: videoIntroUrlSchema.optional(),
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
