import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { requireActiveOperator } from "../../middlewares/operatorAccess.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import {
  getDoctorSlots,
  getSlots,
  getSlotAccessStatus,
  patchSlot,
  patchSlotSchedule,
  postSlot,
  removeSlot,
} from "./slot.controller.js";
import {
  createSlotValidation,
  getDoctorSlotsValidation,
  slotIdValidation,
  updateSlotScheduleValidation,
  updateSlotValidation,
} from "./slot.validation.js";

export const slotRouter = Router();

slotRouter.get(
  "/",
  requireAuth,
  requireRole("PATIENT", "OPERATOR", "ADMIN"),
  getSlots,
);
slotRouter.get(
  "/access",
  requireAuth,
  requireRole("OPERATOR"),
  getSlotAccessStatus,
);
slotRouter.get(
  "/doctor/:doctorId",
  validateRequest(getDoctorSlotsValidation),
  getDoctorSlots,
);
slotRouter.post(
  "/",
  requireAuth,
  requireRole("OPERATOR"),
  requireActiveOperator,
  validateRequest(createSlotValidation),
  postSlot,
);
slotRouter.patch(
  "/:id/schedule",
  requireAuth,
  requireRole("OPERATOR"),
  requireActiveOperator,
  validateRequest(updateSlotScheduleValidation),
  patchSlotSchedule,
);
slotRouter.patch(
  "/:id",
  requireAuth,
  requireRole("OPERATOR"),
  requireActiveOperator,
  validateRequest(updateSlotValidation),
  patchSlot,
);
slotRouter.delete(
  "/:id",
  requireAuth,
  requireRole("OPERATOR"),
  requireActiveOperator,
  validateRequest(slotIdValidation),
  removeSlot,
);
