import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { getMyAppointments } from "../appointment/appointment.controller.js";
import { getMyProfile, patchMyProfile } from "./user.controller.js";
import { updateUserProfileSchema } from "./user.validation.js";

export const patientRouter = Router();

patientRouter.get(
  "/profile",
  requireAuth,
  requireRole("PATIENT"),
  catchAsync(getMyProfile),
);

patientRouter.patch(
  "/profile",
  requireAuth,
  requireRole("PATIENT"),
  validateRequest(updateUserProfileSchema),
  catchAsync(patchMyProfile),
);

patientRouter.get(
  "/appointments",
  requireAuth,
  requireRole("PATIENT"),
  getMyAppointments,
);
