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
      provider: z.enum(["stripe", "sslcommerz"]).optional(),
      search: z.string().trim().max(120).optional(),
    })
    .refine(
      ({ fromDate, toDate }) =>
        !fromDate || !toDate || fromDate <= toDate,
      { message: "fromDate must be on or before toDate." },
    ),
});
