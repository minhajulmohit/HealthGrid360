import { z } from "zod";

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Invalid identifier.");

const queryNumber = (minimum: number, maximum: number) =>
  z.coerce.number().finite().min(minimum).max(maximum);

export const doctorSearchValidation = z.object({
  query: z.object({
    department: z.string().trim().min(1).optional(),
    minFee: queryNumber(0, 1_000_000).optional(),
    maxFee: queryNumber(0, 1_000_000).optional(),
    location: z.string().trim().min(1).max(160).optional(),
    rating: queryNumber(0, 5).optional(),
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
    experienceYears: z.number().finite().min(0).max(80),
    consultationFee: z.number().finite().min(0).max(1_000_000),
    location: z.string().trim().min(1).max(160),
    bio: z.string().trim().max(2000).optional(),
    bmdcNumber: z.string().trim().min(1).max(80).optional(),
    avatarUrl: z.string().url().max(2048).optional(),
    clinicAffiliation: z.string().trim().max(200).optional(),
  }),
});
