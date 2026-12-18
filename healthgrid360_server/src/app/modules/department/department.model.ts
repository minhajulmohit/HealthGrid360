import mongoose, { Schema } from "mongoose";
import type { Department } from "./department.interface.js";

const departmentSchema = new Schema<Department>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      unique: true,
      maxlength: 120,
    },
    description: { type: String, trim: true, maxlength: 1000 },
    icon: { type: String, trim: true, maxlength: 100 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true },
);

export const DepartmentModel =
  mongoose.models.Department ||
  mongoose.model<Department>("Department", departmentSchema);
