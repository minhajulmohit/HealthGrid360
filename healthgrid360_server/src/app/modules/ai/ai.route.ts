import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { triageController } from "./ai.controller.js";
import { triageValidation } from "./ai.validation.js";

export const aiRouter = Router();

aiRouter.post(
  "/triage",
  requireAuth,
  requireRole("PATIENT"),
  validateRequest(triageValidation),
  triageController,
);
