import { z } from "zod";

const departmentIdParams = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, "Invalid department identifier."),
});

const departmentSlugSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Invalid department slug.")
  .max(120);

export const createDepartmentValidation = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(100),
    slug: departmentSlugSchema.optional(),
    description: z.string().trim().max(1000).optional(),
    icon: z.string().trim().max(100).optional(),
  }),
});

export const updateDepartmentValidation = z.object({
  params: departmentIdParams,
  body: z
    .object({
      name: z.string().trim().min(2).max(100).optional(),
      slug: departmentSlugSchema.optional(),
      description: z.string().trim().max(1000).optional(),
      icon: z.string().trim().max(100).optional(),
    })
    .refine((body) => Object.keys(body).length > 0, {
      message: "Provide at least one field to update.",
    }),
});

export const deleteDepartmentValidation = z.object({
  params: departmentIdParams,
});
