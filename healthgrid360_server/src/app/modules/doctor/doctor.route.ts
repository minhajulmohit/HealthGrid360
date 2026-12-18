import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import {
  createDoctorController,
  doctorProfileController,
  pendingDoctorsController,
  searchDoctorsController,
  toggleDoctorVerificationController,
  topRatedDoctorsController,
} from "./doctor.controller.js";
import {
  createDoctorValidation,
  doctorIdValidation,
  doctorSearchValidation,
  pendingDoctorQueryValidation,
} from "./doctor.validation.js";

export const doctorRouter = Router();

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
  validateRequest(createDoctorValidation),
  createDoctorController,
);
doctorRouter.patch(
  "/:id/verify",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(doctorIdValidation),
  toggleDoctorVerificationController,
);
