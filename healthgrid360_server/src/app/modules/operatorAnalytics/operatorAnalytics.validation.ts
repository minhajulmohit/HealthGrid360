import { z } from "zod";

export const operatorAnalyticsQueryValidation = z.object({
  query: z
    .object({
      fromDate: z.iso.date(),
      toDate: z.iso.date(),
      allTime: z.enum(["true", "false"]).optional(),
    })
    .refine(({ fromDate, toDate }) => fromDate <= toDate, {
      message: "fromDate must be on or before toDate.",
    })
    .refine(
      ({ fromDate, toDate, allTime }) =>
        allTime === "true" ||
        (Date.parse(`${toDate}T00:00:00.000Z`) -
          Date.parse(`${fromDate}T00:00:00.000Z`)) /
          86_400_000 <=
        365,
      { message: "The analytics date range cannot exceed 366 days." },
    ),
});
