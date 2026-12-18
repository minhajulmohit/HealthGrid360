import { AppError } from "../../utils/AppError.js";
import type { AuthMeResponse } from "./auth.interface.js";

export function getAuthenticatedUser(
  auth: Express.Request["auth"],
): AuthMeResponse {
  if (!auth) {
    throw new AppError("Authentication required.", 401);
  }

  return {
    user: {
      id: auth.userId,
      email: auth.email,
      name: auth.doctorName,
      role: auth.role,
      clinicAffiliation: auth.clinicAffiliation,
    },
  };
}
