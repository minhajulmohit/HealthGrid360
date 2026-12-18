export type UserRole = "PATIENT" | "OPERATOR" | "ADMIN";

export interface AuthContext {
  userId: string;
  email: string;
  doctorId: string;
  doctorName: string | null;
  clinicAffiliation: string | null;
  role: UserRole;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthContext;
    }
  }
}
