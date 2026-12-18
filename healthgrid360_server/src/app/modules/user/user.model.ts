import mongoose, { Schema } from "mongoose";
import type { UserRole } from "../../interfaces/auth.js";
import type { AccessibilityPreferences } from "./user.interface.js";

export interface UserDocument extends mongoose.Document<mongoose.Types.ObjectId> {
  name: string;
  email: string;
  phoneNumber?: string;
  bio?: string;
  medicalRegistrationNumber?: string;
  specialty?: string;
  degrees?: string;
  yearsExperience?: number | null;
  defaultConsultationFee?: number | null;
  accessibilityPreferences?: AccessibilityPreferences;
  role: UserRole;
  image?: string | null;
  clinicAffiliation?: string;
  emailVerified: boolean;
  banned?: boolean;
}

const userSchema = new Schema<UserDocument>(
  {
    _id: { type: Schema.Types.ObjectId },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: {
      type: String,
      enum: ["PATIENT", "OPERATOR", "ADMIN"],
      default: "PATIENT",
    },
    image: { type: String, default: null },
    phoneNumber: { type: String, default: "" },
    bio: { type: String, default: "", maxlength: 1600 },
    medicalRegistrationNumber: { type: String, default: "", maxlength: 80 },
    specialty: { type: String, default: "", maxlength: 100 },
    degrees: { type: String, default: "", maxlength: 300 },
    yearsExperience: { type: Number, min: 0, max: 80, default: null },
    defaultConsultationFee: { type: Number, min: 0, max: 1000000, default: null },
    accessibilityPreferences: {
      type: new Schema<AccessibilityPreferences>(
        {
          isSoundEnabled: { type: Boolean, default: false },
          isSpeechEnabled: { type: Boolean, default: false },
          highContrast: { type: Boolean, default: false },
          reducedMotion: { type: Boolean, default: false },
        },
        { _id: false },
      ),
      default: undefined,
    },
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
