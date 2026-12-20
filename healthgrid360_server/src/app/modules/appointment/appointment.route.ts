import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { requireActiveOperator } from "../../middlewares/operatorAccess.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import {
  getMyAppointments,
  getOperatorQueue,
  patchAppointmentCancellation,
  patchAppointmentPrescription,
  patchAppointmentStatus,
  patchOperatorAppointmentCancellation,
  postAppointment,
  postBookAppointment,
} from "./appointment.controller.js";
import {
  appointmentIdValidation,
  appointmentPrescriptionValidation,
  createAppointmentValidation,
  operatorAppointmentCancellationValidation,
  updateAppointmentStatusValidation,
} from "./appointment.validation.js";

export const appointmentRouter = Router();

appointmentRouter.post(
  "/",
  requireAuth,
  requireRole("PATIENT"),
  validateRequest(createAppointmentValidation),
  postAppointment,
);
appointmentRouter.post(
  "/book",
  requireAuth,
  requireRole("PATIENT"),
  validateRequest(createAppointmentValidation),
  postBookAppointment,
);
appointmentRouter.get(
  "/my-appointments",
  requireAuth,
  requireRole("PATIENT"),
  getMyAppointments,
);
appointmentRouter.get(
  "/operator-queue",
  requireAuth,
  requireRole("OPERATOR"),
  requireActiveOperator,
  getOperatorQueue,
);
appointmentRouter.patch(
  "/:id/status",
  requireAuth,
  requireRole("OPERATOR"),
  requireActiveOperator,
  validateRequest(updateAppointmentStatusValidation),
  patchAppointmentStatus,
);
appointmentRouter.patch(
  "/:id/prescription",
  requireAuth,
  requireRole("OPERATOR"),
  requireActiveOperator,
  validateRequest(appointmentPrescriptionValidation),
  patchAppointmentPrescription,
);
appointmentRouter.patch(
  "/:id/operator-cancel",
  requireAuth,
  requireRole("OPERATOR"),
  requireActiveOperator,
  validateRequest(operatorAppointmentCancellationValidation),
  patchOperatorAppointmentCancellation,
);
appointmentRouter.patch(
  "/:id/cancel",
  requireAuth,
  requireRole("PATIENT"),
  validateRequest(appointmentIdValidation),
  patchAppointmentCancellation,
);
