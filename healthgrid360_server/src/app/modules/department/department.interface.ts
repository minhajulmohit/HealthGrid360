import type { HydratedDocument } from "mongoose";

export interface Department {
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  isActive: boolean;
}

export type DepartmentDocument = HydratedDocument<Department>;

export interface CreateDepartmentInput {
  name: string;
  slug?: string;
  description?: string;
  icon?: string;
}

export interface UpdateDepartmentInput {
  name?: string;
  slug?: string;
  description?: string;
  icon?: string;
}
