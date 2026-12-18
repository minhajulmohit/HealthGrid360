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
  specialty: string;
  degrees: string;
  yearsExperience: number | null;
  defaultConsultationFee: number | null;
  accessibilityPreferences: AccessibilityPreferences;
}

export interface AccessibilityPreferences {
  isSoundEnabled: boolean;
  isSpeechEnabled: boolean;
  highContrast: boolean;
  reducedMotion: boolean;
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
  specialty?: string;
  degrees?: string;
  yearsExperience?: number | null;
  defaultConsultationFee?: number | null;
  accessibilityPreferences?: AccessibilityPreferences;
}
