import { z } from "zod";

export const createAppointmentValidation = z.object({
  body: z.object({
    slotId: z.string().regex(/^[a-f\d]{24}$/i),
  }),
});

export const appointmentIdValidation = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
});

export const updateAppointmentStatusValidation = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: z.object({ status: z.enum(["CONFIRMED", "COMPLETED"]) }),
});
