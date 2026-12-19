import { z } from "zod";

export const departmentListResponseSchema = z.object({
  departments: z.array(
    z.object({
      _id: z.string(),
      name: z.string(),
      slug: z.string(),
      description: z.string().optional(),
      doctorCount: z.number().int().nonnegative().optional(),
    }),
  ),
});

export type MedicalDepartment = z.infer<
  typeof departmentListResponseSchema
>["departments"][number];
