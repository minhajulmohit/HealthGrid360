import { AppError } from "../../utils/AppError.js";
import { DoctorModel } from "../doctor/doctor.model.js";
import { checkProfileCompleteness } from "../user/profileCompleteness.js";
import { UserModel } from "../user/user.model.js";

export async function getOperatorSlotAccess(userId: string) {
  const user = await UserModel.findById(userId).lean();
  if (!user || user.banned || user.role !== "OPERATOR") {
    throw new AppError("Operator profile not found.", 404);
  }

  const completeness = checkProfileCompleteness(user);
  const doctor = await DoctorModel.findOne({ userId }).select(
    "isSuspended verificationStatus",
  );
  const verificationStatus = !doctor
    ? "NOT_SUBMITTED"
    : doctor.verificationStatus || "PENDING";

  return {
    ...completeness,
    verificationStatus,
    isSuspended: doctor?.isSuspended === true,
  };
}

export async function assertOperatorCanCreateSlots(userId: string) {
  const access = await getOperatorSlotAccess(userId);
  if (access.isSuspended) {
    throw new AppError(
      "Your specialist account is suspended. Contact an administrator.",
      403,
    );
  }
  if (!access.isComplete) {
    throw new AppError(
      `Profile incomplete. Missing: ${access.missingFields.join(", ")}.`,
      403,
    );
  }
  if (access.verificationStatus === "NOT_SUBMITTED") {
    throw new AppError(
      "Submit your profile for Admin verification before creating slots.",
      403,
    );
  }
  if (access.verificationStatus !== "APPROVED") {
    throw new AppError("Your medical credentials are still under review.", 403);
  }
}
