import mongoose, { Schema } from "mongoose";
import type { UserRole } from "../../interfaces/auth.js";

export interface UserDocument extends mongoose.Document<string> {
  name: string;
  email: string;
  phoneNumber?: string;
  role: UserRole;
  image?: string | null;
  clinicAffiliation?: string;
  emailVerified: boolean;
  banned?: boolean;
}

const userSchema = new Schema<UserDocument>(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: {
      type: String,
      enum: ["PATIENT", "OPERATOR", "ADMIN"],
      default: "PATIENT",
    },
    image: { type: String, default: null },
    clinicAffiliation: { type: String, default: "" },
    emailVerified: { type: Boolean, default: false },
    banned: { type: Boolean, default: false },
  },
  {
    collection: "user",
    strict: false,
    versionKey: false,
  },
);

userSchema.index({ email: 1 }, { unique: true });

export const UserModel =
  mongoose.models.HealthGridUser ||
  mongoose.model<UserDocument>("HealthGridUser", userSchema, "user");
