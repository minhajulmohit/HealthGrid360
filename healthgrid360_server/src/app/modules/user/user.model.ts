import mongoose, { Schema } from "mongoose";
import type { UserRole } from "../../interfaces/auth.js";
import type {
  AccessibilityPreferences,
  BloodGroup,
  NotificationPreferences,
  PatientGender,
  ProfessionalLinks,
} from "./user.interface.js";

export interface UserDocument extends mongoose.Document<mongoose.Types.ObjectId> {
  name: string;
  email: string;
  phoneNumber?: string;
  city?: string;
  officeLocation?: string;
  department?: string;
  dateOfBirth?: string;
  age?: number | null;
  gender?: PatientGender | null;
  bloodGroup?: BloodGroup | null;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  emergencyContactRelation?: string;
  homeAddress?: string;
  height?: string;
  weight?: string;
  knownAllergies?: string;
  chronicConditions?: string;
  currentMedications?: string;
  pastSurgeries?: string;
  notificationPreferences?: NotificationPreferences;
  bio?: string;
  medicalRegistrationNumber?: string;
  bmdcCertificateUrl?: string;
  specialty?: string;
  degrees?: string;
  yearsExperience?: number | null;
  defaultConsultationFee?: number | null;
  languagesSpoken?: string;
  professionalLinks?: ProfessionalLinks;
  videoIntroUrl?: string;
  accessibilityPreferences?: AccessibilityPreferences;
  wishlist?: string[];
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
    city: { type: String, default: "", trim: true, maxlength: 100 },
    officeLocation: { type: String, default: "", maxlength: 160 },
    department: { type: String, default: "", maxlength: 120 },
    dateOfBirth: { type: String, default: "", maxlength: 32 },
    age: { type: Number, min: 0, max: 130, default: null },
    gender: {
      type: String,
      enum: ["FEMALE", "MALE", "OTHER", "PREFER_NOT_TO_SAY"],
      default: null,
    },
    bloodGroup: {
      type: String,
      enum: ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"],
      default: null,
    },
    emergencyContactName: { type: String, default: "", maxlength: 120 },
    emergencyContactPhone: { type: String, default: "", maxlength: 32 },
    emergencyContactRelation: { type: String, default: "", maxlength: 80 },
    homeAddress: { type: String, default: "", maxlength: 500 },
    height: { type: String, default: "", maxlength: 32 },
    weight: { type: String, default: "", maxlength: 32 },
    knownAllergies: { type: String, default: "", maxlength: 2000 },
    chronicConditions: { type: String, default: "", maxlength: 2000 },
    currentMedications: { type: String, default: "", maxlength: 2000 },
    pastSurgeries: { type: String, default: "", maxlength: 2000 },
    notificationPreferences: {
      type: new Schema<NotificationPreferences>(
        {
          emailAppointmentReminders: { type: Boolean, default: true },
          smsAlerts: { type: Boolean, default: false },
          telehealthUpdates: { type: Boolean, default: true },
        },
        { _id: false },
      ),
      default: undefined,
    },
    bio: { type: String, default: "", maxlength: 1600 },
    medicalRegistrationNumber: { type: String, default: "", maxlength: 80 },
    bmdcCertificateUrl: { type: String, default: "", maxlength: 2048 },
    specialty: { type: String, default: "", maxlength: 100 },
    degrees: { type: String, default: "", maxlength: 300 },
    yearsExperience: { type: Number, min: 0, max: 80, default: null },
    defaultConsultationFee: { type: Number, min: 0, max: 1000000, default: null },
    languagesSpoken: { type: String, default: "", maxlength: 200 },
    professionalLinks: {
      type: new Schema<ProfessionalLinks>(
        {
          linkedin: { type: String, default: "", maxlength: 2048 },
          researchGate: { type: String, default: "", maxlength: 2048 },
          website: { type: String, default: "", maxlength: 2048 },
        },
        { _id: false },
      ),
      default: undefined,
    },
    videoIntroUrl: { type: String, default: "", maxlength: 2048 },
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
    wishlist: { type: [String], default: [] },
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
