import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import {
  initiatePaymentController,
  paymentCancelController,
  paymentFailController,
  paymentSuccessController,
} from "./payment.controller.js";
import {
  initiatePaymentValidation,
  paymentCallbackValidation,
  paymentRedirectValidation,
} from "./payment.validation.js";

export const paymentRouter = Router();

paymentRouter.post(
  "/initiate",
  requireAuth,
  requireRole("PATIENT"),
  validateRequest(initiatePaymentValidation),
  initiatePaymentController,
);
paymentRouter.post(
  "/success",
  validateRequest(paymentCallbackValidation),
  paymentSuccessController,
);
paymentRouter.get(
  "/success",
  validateRequest(paymentRedirectValidation),
  paymentSuccessController,
);
paymentRouter.post(
  "/fail",
  validateRequest(paymentCallbackValidation),
  paymentFailController,
);
paymentRouter.post(
  "/cancel",
  validateRequest(paymentCallbackValidation),
  paymentCancelController,
);
paymentRouter.get(
  "/cancel",
  validateRequest(paymentRedirectValidation),
  paymentCancelController,
);
