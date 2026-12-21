import { z } from "zod";

export const togglePatientWishlistValidation = z.object({
  body: z.object({
    doctorId: z.string().regex(/^[a-f\d]{24}$/i, "Invalid doctor id."),
  }).strict(),
  params: z.object({}).optional(),
  query: z.object({}).optional(),
});
