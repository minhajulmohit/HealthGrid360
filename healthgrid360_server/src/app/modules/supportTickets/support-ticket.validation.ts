import { z } from "zod";

export const createSupportTicketSchema = z.object({
  body: z
    .object({
      name: z.string().trim().min(2).max(120),
      email: z.string().trim().email().max(254),
      subject: z.string().trim().min(3).max(160),
      message: z.string().trim().min(10).max(5000),
      website: z.string().max(500).optional(),
    })
    .strict(),
});

export type CreateSupportTicketInput = z.infer<
  typeof createSupportTicketSchema
>["body"];
