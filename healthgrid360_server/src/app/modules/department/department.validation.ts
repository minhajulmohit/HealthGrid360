import { z } from "zod";

export const createDepartmentValidation = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),
    slug: z
      .string()
      .trim()
      .toLowerCase()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
      .max(120)
      .optional(),
    description: z.string().trim().max(1000).optional(),
    icon: z.string().trim().max(100).optional(),
  }),
});
