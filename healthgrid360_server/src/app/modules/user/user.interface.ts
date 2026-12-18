import type { UserRole } from "../../interfaces/auth.js";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  image: string | null;
  clinicAffiliation: string | null;
  emailVerified: boolean;
}

export interface UserListQuery {
  page: number;
  limit: number;
}

export interface UserListResponse {
  users: UserProfile[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}

export interface UpdateUserProfileInput {
  name?: string;
  image?: string | null;
  clinicAffiliation?: string;
}
