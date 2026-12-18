import type { UserRole } from "../../interfaces/auth.js";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  image: string | null;
  clinicAffiliation: string | null;
  emailVerified: boolean;
  phoneNumber: string;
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
}

export interface UpdateUserProfileInput {
  name?: string;
  image?: string | null;
  clinicAffiliation?: string;
  phoneNumber?: string;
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
