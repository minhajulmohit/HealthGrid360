import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import {
  initiatePaymentController,
  getPaymentMethodsController,
  listMyPaymentsController,
  paymentCancelController,
  paymentFailController,
  paymentSuccessController,
  verifyStripeController,
} from "./payment.controller.js";
import {
  initiatePaymentValidation,
  paymentCallbackValidation,
  paymentRedirectValidation,
  verifyStripeValidation,
} from "./payment.validation.js";

export const paymentRouter = Router();

paymentRouter.get(
  "/my-payments",
  requireAuth,
  requireRole("PATIENT"),
  listMyPaymentsController,
);
paymentRouter.get(
  "/methods",
  requireAuth,
  requireRole("PATIENT"),
  getPaymentMethodsController,
);
paymentRouter.get(
  "/verify-stripe",
  requireAuth,
  requireRole("PATIENT", "ADMIN"),
  validateRequest(verifyStripeValidation),
  verifyStripeController,
);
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
