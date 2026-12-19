import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { requireActiveOperator } from "../../middlewares/operatorAccess.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import {
  createDoctorController,
  doctorProfileController,
  pendingDoctorsController,
  searchDoctorsController,
  approveDoctorController,
  topRatedDoctorsController,
  submitDoctorForVerificationController,
} from "./doctor.controller.js";
import {
  createDoctorValidation,
  doctorIdValidation,
  doctorSearchValidation,
  pendingDoctorQueryValidation,
} from "./doctor.validation.js";

export const doctorRouter = Router();

doctorRouter.post(
  "/verification-request",
  requireAuth,
  requireRole("OPERATOR"),
  submitDoctorForVerificationController,
);
doctorRouter.get(
  "/verification/pending",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(pendingDoctorQueryValidation),
  pendingDoctorsController,
);
doctorRouter.get(
  "/",
  validateRequest(doctorSearchValidation),
  searchDoctorsController,
);
doctorRouter.get(
  "/public",
  validateRequest(doctorSearchValidation),
  searchDoctorsController,
);
doctorRouter.get("/top-rated", topRatedDoctorsController);
doctorRouter.get(
  "/:id",
  validateRequest(doctorIdValidation),
  doctorProfileController,
);
doctorRouter.post(
  "/",
  requireAuth,
  requireRole("ADMIN", "OPERATOR"),
  requireActiveOperator,
  validateRequest(createDoctorValidation),
  createDoctorController,
);
doctorRouter.patch(
  "/:id/verify",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(doctorIdValidation),
  approveDoctorController,
);
