import type { UserRole } from "../../interfaces/auth.js";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  image: string | null;
  city: string;
  clinicAffiliation: string | null;
  emailVerified: boolean;
  phoneNumber: string;
  dateOfBirth: string;
  age: number | null;
  gender: PatientGender | null;
  bloodGroup: BloodGroup | null;
  emergencyContactName: string;
  emergencyContactPhone: string;
  emergencyContactRelation: string;
  homeAddress: string;
  height: string;
  weight: string;
  knownAllergies: string;
  chronicConditions: string;
  currentMedications: string;
  pastSurgeries: string;
  notificationPreferences: NotificationPreferences;
  bio: string;
  medicalRegistrationNumber: string;
  bmdcCertificateUrl: string;
  specialty: string;
  degrees: string;
  yearsExperience: number | null;
  defaultConsultationFee: number | null;
  languagesSpoken: string;
  professionalLinks: ProfessionalLinks;
  videoIntroUrl: string;
  verificationStatus: VerificationStatus;
  accessibilityPreferences: AccessibilityPreferences;
}

export type PatientGender =
  | "FEMALE"
  | "MALE"
  | "OTHER"
  | "PREFER_NOT_TO_SAY";

export type BloodGroup =
  | "A+"
  | "A-"
  | "B+"
  | "B-"
  | "AB+"
  | "AB-"
  | "O+"
  | "O-";

export type VerificationStatus =
  | "NOT_SUBMITTED"
  | "PENDING"
  | "APPROVED"
  | "REJECTED";

export interface AccessibilityPreferences {
  isSoundEnabled: boolean;
  isSpeechEnabled: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
}

export interface NotificationPreferences {
  emailAppointmentReminders: boolean;
  smsAlerts: boolean;
  telehealthUpdates: boolean;
}

export interface ProfessionalLinks {
  linkedin: string;
  researchGate: string;
  website: string;
}

export interface UserListQuery {
  page: number;
  limit: number;
}

export interface UserListResponse {
  users: UserSummary[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface UserSummary {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  image: string | null;
  clinicAffiliation: string | null;
  emailVerified: boolean;
  isSuspended: boolean;
}

export interface UpdateUserProfileInput {
  name?: string;
  image?: string | null;
  city?: string;
  clinicAffiliation?: string;
  phoneNumber?: string;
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
  bmdcCertificateUrl?: string | null;
  specialty?: string;
  degrees?: string;
  yearsExperience?: number | null;
  defaultConsultationFee?: number | null;
  languagesSpoken?: string;
  professionalLinks?: ProfessionalLinks;
  videoIntroUrl?: string;
  accessibilityPreferences?: AccessibilityPreferences;
}
