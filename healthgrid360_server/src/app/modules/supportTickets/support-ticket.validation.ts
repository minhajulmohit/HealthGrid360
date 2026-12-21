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

export const updateSupportTicketStatusSchema = z.object({
  params: z.object({
    ticketId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid ticket identifier."),
  }),
  body: z
    .object({
      status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]),
    })
    .strict(),
});

export type CreateSupportTicketInput = z.infer<
  typeof createSupportTicketSchema
>["body"];

export type UpdateSupportTicketStatusInput = z.infer<
  typeof updateSupportTicketStatusSchema
>["body"];
