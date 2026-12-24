import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { requireActiveOperator } from "../../middlewares/operatorAccess.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import {
  getAppointments,
  getMyAppointments,
  getOperatorQueue,
  patchAppointmentAttendance,
  patchAppointmentCancellation,
  patchAppointmentPrescription,
  patchAppointmentStatus,
  patchOperatorAppointmentCancellation,
  postAppointmentRating,
  postAppointment,
  postBookAppointment,
} from "./appointment.controller.js";
import {
  appointmentIdValidation,
  appointmentAttendanceValidation,
  appointmentPrescriptionValidation,
  appointmentRatingValidation,
  createAppointmentValidation,
  operatorAppointmentCancellationValidation,
  updateAppointmentStatusValidation,
} from "./appointment.validation.js";

export const appointmentRouter = Router();

appointmentRouter.get(
  "/",
  requireAuth,
  requireRole("PATIENT", "OPERATOR", "ADMIN"),
  getAppointments,
);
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
appointmentRouter.post(
  "/:id/rate",
  requireAuth,
  requireRole("PATIENT"),
  validateRequest(appointmentRatingValidation),
  postAppointmentRating,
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
  "/:id/attendance",
  requireAuth,
  requireRole("OPERATOR"),
  requireActiveOperator,
  validateRequest(appointmentAttendanceValidation),
  patchAppointmentAttendance,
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
