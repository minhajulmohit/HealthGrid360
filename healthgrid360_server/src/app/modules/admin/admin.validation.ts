import { z } from "zod";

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
      status: z.enum(["PENDING", "PAID", "FAILED", "CANCELLED"]).optional(),
    })
    .refine(
      ({ fromDate, toDate }) =>
        !fromDate || !toDate || fromDate <= toDate,
      { message: "fromDate must be on or before toDate." },
    ),
});
