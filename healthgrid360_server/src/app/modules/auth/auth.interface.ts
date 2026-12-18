import type { UserRole } from "../../interfaces/auth.js";

export interface AuthenticatedUserResponse {
  id: string;
  email: string;
  name: string | null;
  role: UserRole;
  clinicAffiliation: string | null;
}

export interface AuthMeResponse {
  user: AuthenticatedUserResponse;
}
