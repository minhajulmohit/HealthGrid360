import { z } from "zod";

export const notificationIdValidation = z.object({
  params: z.object({
    id: z.string().regex(/^[a-f\d]{24}$/i, "Invalid notification identifier."),
  }),
});
