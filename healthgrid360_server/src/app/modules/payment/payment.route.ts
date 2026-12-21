import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import {
  initiatePaymentController,
  initiateStripePaymentController,
  initiateSslCommerzPaymentController,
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
  initiateSslCommerzPaymentValidation,
  initiatePaymentValidation,
  paymentCallbackValidation,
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
  "/stripe",
  requireAuth,
  requireRole("PATIENT"),
  validateRequest(initiateStripePaymentValidation),
  initiateStripePaymentController,
);
paymentRouter.post(
  "/sslcommerz",
  requireAuth,
  requireRole("PATIENT"),
  validateRequest(initiateSslCommerzPaymentValidation),
  initiateSslCommerzPaymentController,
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
