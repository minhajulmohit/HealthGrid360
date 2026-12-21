import { z } from "zod";

const departmentReferenceSchema = z.union([
  z.string(),
  z.object({ name: z.string(), slug: z.string().optional() }).passthrough(),
]);

export const publicDoctorSchema = z.object({
  _id: z.string(),
  userId: z.string(),
  name: z.string(),
  departmentId: departmentReferenceSchema.nullable().optional(),
  qualifications: z.array(z.string()),
  experienceYears: z.number().optional(),
  currency: z.enum(["USD", "BDT"]).default("USD"),
  rating: z.number().nonnegative().nullable().optional(),
  averageRating: z.number().min(0).max(5).nullable().optional(),
  reviewCount: z.number().int().nonnegative().optional(),
  consultationFee: z.number(),
  location: z.string().optional(),
  bio: z.string().nullable().optional(),
  bmdcNumber: z.string().nullable().optional(),
  avatarUrl: z.string().nullable().optional(),
  clinicAffiliation: z.string().nullable().optional(),
  isVerified: z.boolean().optional(),
  verificationStatus: z.enum(["PENDING", "APPROVED", "REJECTED"]).optional(),
  availableModes: z.array(z.enum(["ONLINE", "IN_PERSON"])).default([]),
});

export const publicDoctorsResponseSchema = z.object({
  doctors: z.array(publicDoctorSchema),
  pagination: z.object({
    skip: z.number().int().nonnegative(),
    limit: z.number().int().positive(),
    total: z.number().int().nonnegative(),
  }),
});

export type PublicDoctor = z.infer<typeof publicDoctorSchema>;
