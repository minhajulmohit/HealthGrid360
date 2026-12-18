import mongoose, { Schema } from "mongoose";
import type { Doctor } from "./doctor.interface.js";

const doctorSchema = new Schema<Doctor>(
  {
    userId: { type: String, required: true, trim: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    departmentId: {
      type: Schema.Types.ObjectId,
      ref: "Department",
      required: true,
      index: true,
    },
    qualifications: {
      type: [{ type: String, trim: true, maxlength: 120 }],
      required: true,
      validate: {
        validator: (qualifications: string[]) => qualifications.length > 0,
        message: "At least one qualification is required.",
      },
    },
    experienceYears: { type: Number, required: true, min: 0, max: 80 },
    consultationFee: { type: Number, required: true, min: 0 },
    location: { type: String, required: true, trim: true, maxlength: 160 },
    bio: { type: String, trim: true, maxlength: 2000 },
    bmdcNumber: { type: String, trim: true, sparse: true, unique: true },
    avatarUrl: { type: String, trim: true },
    clinicAffiliation: { type: String, trim: true, maxlength: 200 },
    rating: { type: Number, min: 0, max: 5, default: 0 },
    reviewCount: { type: Number, min: 0, default: 0 },
    isVerified: { type: Boolean, default: false, index: true },
    verificationStatus: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
  },
  { timestamps: true },
);

doctorSchema.index({ rating: -1, reviewCount: -1 });
doctorSchema.index({ location: 1 });

export const DoctorModel =
  mongoose.models.Doctor || mongoose.model<Doctor>("Doctor", doctorSchema);
