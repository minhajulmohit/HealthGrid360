import type { RequestHandler } from "express";
import { AppError } from "../utils/AppError.js";
import { DoctorModel } from "../modules/doctor/doctor.model.js";

export const requireActiveOperator: RequestHandler = async (
  request,
  _response,
  next,
) => {
  if (request.auth?.role !== "OPERATOR") {
    next();
    return;
  }

  try {
    const doctor = await DoctorModel.findOne({ userId: request.auth.userId })
      .select("isSuspended")
      .lean();
    if (doctor?.isSuspended) {
      throw new AppError(
        "Your specialist account is suspended. Contact an administrator.",
        403,
      );
    }
    next();
  } catch (error) {
    next(error);
  }
};
