import { z } from "zod";

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Invalid identifier.");

const queryNumber = (minimum: number, maximum: number) =>
  z.coerce.number().finite().min(minimum).max(maximum);

const httpUrl = z
  .string()
  .url()
  .max(2048)
  .refine(
    (value) => value.startsWith("https://") || value.startsWith("http://"),
    "URL must use HTTP or HTTPS.",
  );

const videoIntroUrl = httpUrl.refine((value) => {
  try {
    const hostname = new URL(value).hostname.toLowerCase();
    return [
      "youtube.com",
      "www.youtube.com",
      "m.youtube.com",
      "youtu.be",
      "vimeo.com",
      "www.vimeo.com",
      "player.vimeo.com",
    ].includes(hostname);
  } catch {
    return false;
  }
}, "Use a valid YouTube or Vimeo URL.");

export const doctorSearchValidation = z.object({
  query: z.object({
    search: z.string().trim().min(1).max(120).optional(),
    page: z.coerce.number().int().min(1).max(1_000_000).optional(),
    mode: z.enum(["ONLINE", "IN_PERSON"]).optional(),
    topRated: z
      .enum(["true", "false"])
      .transform((value) => value === "true")
      .optional(),
    department: z.string().trim().min(1).optional(),
    minFee: queryNumber(0, 1_000_000).optional(),
    maxFee: queryNumber(0, 1_000_000).optional(),
    location: z.string().trim().min(1).max(160).optional(),
    rating: queryNumber(0, 5).optional(),
    sortBy: z.enum(["fee", "rating"]).optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
    skip: z.coerce.number().int().min(0).max(1_000_000).default(0),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }).refine(
    (query) =>
      query.minFee === undefined ||
      query.maxFee === undefined ||
      query.minFee <= query.maxFee,
    { path: ["maxFee"], message: "maxFee must be greater than or equal to minFee." },
  ),
});

export const doctorIdValidation = z.object({
  params: z.object({ id: objectIdSchema }),
});

export const pendingDoctorQueryValidation = z.object({
  query: z.object({
    skip: z.coerce.number().int().min(0).max(1_000_000).default(0),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});

export const createDoctorValidation = z.object({
  body: z.object({
    userId: z.string().trim().min(1).max(200).optional(),
    name: z.string().trim().min(1).max(120),
    departmentId: objectIdSchema,
    qualifications: z.array(z.string().trim().min(1).max(120)).min(1).max(20),
    phoneNumber: z.string().trim().max(32).optional(),
    experienceYears: z.number().finite().min(0).max(80).optional(),
    consultationFee: z.number().finite().min(0).max(1_000_000),
    currency: z.enum(["USD", "BDT"]).optional(),
    location: z.string().trim().max(160).optional(),
    bio: z.string().trim().max(2000).optional(),
    bmdcNumber: z.string().trim().min(1).max(80).optional(),
    bmdcCertificateUrl: httpUrl.optional(),
    avatarUrl: httpUrl.optional(),
    clinicAffiliation: z.string().trim().max(200).optional(),
    languagesSpoken: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    professionalLinks: z
      .object({
        linkedin: httpUrl.optional(),
        researchGate: httpUrl.optional(),
        website: httpUrl.optional(),
      })
      .strict()
      .optional(),
    videoIntroUrl: videoIntroUrl.optional(),
  }),
});
