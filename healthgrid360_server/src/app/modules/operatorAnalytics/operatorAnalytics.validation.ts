import { z } from "zod";

export const operatorAnalyticsQueryValidation = z.object({
  query: z
    .object({
      fromDate: z.iso.date().optional(),
      toDate: z.iso.date().optional(),
      allTime: z.enum(["true", "false"]).optional(),
    })
    .refine(({ fromDate, toDate }) =>
      !fromDate || !toDate || fromDate <= toDate,
      { message: "fromDate must be on or before toDate." },
    ),
});
