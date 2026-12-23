import { z } from "zod";

const MAX_RANGE_DAYS = 365;

export const operatorAnalyticsQueryValidation = z.object({
  query: z
    .object({
      fromDate: z.iso.date().optional(),
      toDate: z.iso.date().optional(),
      allTime: z.enum(["true", "false"]).optional(),
    })
    .refine(({ fromDate, toDate }) => {
      if (!fromDate || !toDate) return true;
      if (fromDate > toDate) return false;
      const from = new Date(fromDate);
      const to = new Date(toDate);
      const diffDays = (to.getTime() - from.getTime()) / (1000 * 60 * 60 * 24);
      return diffDays <= MAX_RANGE_DAYS;
    }, { message: "fromDate must be on or before toDate and within 365 days." }),
});
