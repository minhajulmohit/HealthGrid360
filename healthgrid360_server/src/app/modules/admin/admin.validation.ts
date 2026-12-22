import { z } from "zod";

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "Invalid doctor identifier.");

export const doctorDirectoryQuerySchema = z.object({
  query: z.object({
    search: z.string().trim().max(120).optional(),
    department: z.string().trim().min(1).max(120).optional(),
    status: z.enum(["ALL", "PENDING", "APPROVED", "REJECTED", "SUSPENDED"]).default("ALL"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});

export const userDirectoryQuerySchema = z.object({
  query: z.object({
    search: z.string().trim().max(120).optional(),
    role: z.enum(["ALL", "PATIENT", "OPERATOR", "ADMIN"]).default("ALL"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});

export const userRoleUpdateSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({ role: z.enum(["PATIENT", "OPERATOR", "ADMIN"]) }),
});

export const userSuspensionUpdateSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({ isSuspended: z.boolean() }),
});

export const doctorVerificationUpdateSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z
    .object({
      status: z.enum(["APPROVED", "REJECTED"]),
      rejectionReason: z.string().trim().max(1000).optional(),
    })
    .refine(
      ({ status, rejectionReason }) =>
        status !== "REJECTED" || Boolean(rejectionReason?.trim()),
      {
        path: ["rejectionReason"],
        message: "A rejection reason is required.",
      },
    ),
});

export const doctorSuspensionUpdateSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({ isSuspended: z.boolean() }),
});

export const doctorBadgeUpdateSchema = z.object({
  params: z.object({ id: objectIdSchema }),
  body: z.object({ isVerified: z.boolean() }),
});

const adminPlatformSettingsSchema = z
  .object({
    maintenanceMode: z.boolean().optional(),
  })
  .strict();

export const adminProfileUpdateSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(1).max(120).optional(),
      image: z
        .string()
        .url()
        .max(2048)
        .refine(
          (value) => value.startsWith("https://") || value.startsWith("http://"),
          "Image URL must use HTTP or HTTPS.",
        )
        .nullable()
        .optional(),
      phoneNumber: z.string().trim().max(32).optional(),
      officeLocation: z.string().trim().max(160).optional(),
      department: z.string().trim().max(120).optional(),
      settings: adminPlatformSettingsSchema.optional(),
    })
    .strict()
    .refine((body) => Object.keys(body).length > 0, {
      message: "At least one admin profile setting is required.",
    }),
});

const rangeFields = {
  fromDate: z.iso.date().optional(),
  toDate: z.iso.date().optional(),
};

export const analyticsQuerySchema = z.object({
  query: z
    .object(rangeFields)
    .refine(
      ({ fromDate, toDate }) =>
        !fromDate || !toDate || fromDate <= toDate,
      { message: "fromDate must be on or before toDate." },
    ),
});

export const transactionsQuerySchema = z.object({
  query: z
    .object({
      ...rangeFields,
      page: z.coerce.number().int().min(1).default(1),
      limit: z.coerce.number().int().min(1).max(100).default(25),
      status: z
        .enum(["UNPAID", "PENDING", "PAID", "FAILED", "CANCELLED"])
        .optional(),
      provider: z.literal("stripe").optional(),
      search: z.string().trim().max(120).optional(),
    })
    .refine(
      ({ fromDate, toDate }) =>
        !fromDate || !toDate || fromDate <= toDate,
      { message: "fromDate must be on or before toDate." },
    ),
});
