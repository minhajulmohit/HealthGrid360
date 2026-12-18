import { z } from "zod";

const departmentSchema = z.union([
  z.string(),
  z.object({ name: z.string(), slug: z.string().optional() }).passthrough(),
]);

export const adminDoctorSchema = z.object({
  _id: z.string(),
  userId: z.string(),
  name: z.string(),
  email: z.string().email().nullable(),
  phoneNumber: z.string().nullable(),
  departmentId: departmentSchema.nullable(),
  qualifications: z.array(z.string()),
  experienceYears: z.number().optional(),
  consultationFee: z.number(),
  location: z.string().optional(),
  bio: z.string().nullable().optional(),
  bmdcNumber: z.string().nullable().optional(),
  bmdcCertificateUrl: z.string().url().nullable(),
  avatarUrl: z.string().url().nullable(),
  isVerified: z.boolean(),
  isSuspended: z.boolean(),
  verificationStatus: z.enum(["PENDING", "APPROVED", "REJECTED"]),
  rejectionReason: z.string().nullable().optional(),
  createdAt: z.string(),
});

export const adminDoctorsResponseSchema = z.object({
  doctors: z.array(adminDoctorSchema),
  stats: z.object({
    pendingVerifications: z.number().int().nonnegative(),
    verifiedActive: z.number().int().nonnegative(),
    suspended: z.number().int().nonnegative(),
    registered: z.number().int().nonnegative(),
  }),
  pagination: z.object({
    page: z.number().int().positive(),
    limit: z.number().int().positive(),
    total: z.number().int().nonnegative(),
    pages: z.number().int().nonnegative(),
  }),
});

export type AdminDoctor = z.infer<typeof adminDoctorSchema>;
export type AdminDoctorStatus = AdminDoctor["verificationStatus"];
export type AdminDoctorList = z.infer<typeof adminDoctorsResponseSchema>;
export type AdminDoctorStats = AdminDoctorList["stats"];
export type { MedicalDepartment as AdminDepartment } from "@/lib/departments";
