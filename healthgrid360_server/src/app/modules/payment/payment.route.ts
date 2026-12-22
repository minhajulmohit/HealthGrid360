import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import {
  initiateStripePaymentController,
  getPaymentMethodsController,
  listMyPaymentsController,
  paymentCancelController,
  paymentFailController,
  paymentSuccessController,
  verifyPaymentReturnController,
  verifyStripeController,
} from "./payment.controller.js";
import {
  initiateStripePaymentValidation,
  paymentRedirectValidation,
  verifyPaymentReturnValidation,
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
paymentRouter.get(
  "/verify",
  requireAuth,
  requireRole("PATIENT", "ADMIN"),
  validateRequest(verifyPaymentReturnValidation),
  verifyPaymentReturnController,
);
paymentRouter.post(
  "/stripe/create-checkout-session",
  requireAuth,
  requireRole("PATIENT"),
  validateRequest(initiateStripePaymentValidation),
  initiateStripePaymentController,
);
paymentRouter.get(
  "/success",
  validateRequest(paymentRedirectValidation),
  paymentSuccessController,
);
paymentRouter.get(
  "/cancel",
  validateRequest(paymentRedirectValidation),
  paymentCancelController,
);
paymentRouter.post(
  "/fail",
  validateRequest(paymentRedirectValidation),
  paymentFailController,
);
