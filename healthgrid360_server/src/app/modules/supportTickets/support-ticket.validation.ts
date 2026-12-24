import { z } from "zod";

export const createSupportTicketSchema = z.object({
  body: z
    .object({
      name: z
        .string({ error: "Please enter your name." })
        .trim()
        .min(2, "Please enter your name.")
        .max(120, "Name is too long."),
      email: z
        .string({ error: "Please enter your email address." })
        .trim()
        .email("Please enter a valid email address.")
        .max(254, "Email address is too long."),
      subject: z
        .string({ error: "Please enter a subject." })
        .trim()
        .min(3, "Please enter a subject.")
        .max(160, "Subject is too long."),
      message: z
        .string({ error: "Please enter your message." })
        .trim()
        .min(10, "Message must be at least 10 characters.")
        .max(5000, "Message is too long."),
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
