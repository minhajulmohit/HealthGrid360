import type { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  handlePaymentFailure,
  handleSslSuccess,
  handleStripeSuccess,
  getActivePaymentMethod,
  initiatePayment,
  listPatientPayments,
} from "./payment.service.js";
import { AppError } from "../../utils/AppError.js";

export const initiatePaymentController = catchAsync(async (request: Request, response: Response) => {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  const result = await initiatePayment(request.body.appointmentId, request.auth.userId);
  sendResponse(response, 201, { success: true, data: result });
});

export const listMyPaymentsController = catchAsync(async (request: Request, response: Response) => {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  const result = await listPatientPayments(request.auth.userId);
  sendResponse(response, 200, result);
});

export const getPaymentMethodsController = catchAsync(async (_request: Request, response: Response) => {
  sendResponse(response, 200, { methods: [getActivePaymentMethod()] });
});

export const paymentSuccessController = catchAsync(async (request: Request, response: Response) => {
  const provider = (process.env.PAYMENT_PROVIDER || "").toLowerCase();
  const callbackBody =
    request.method === "GET" ? request.query : request.body;
  const payment = provider === "stripe"
    ? await handleStripeSuccess(callbackBody)
    : await handleSslSuccess(callbackBody);
  if (request.method === "GET" || provider === "sslcommerz") {
    response.redirect(303, `${process.env.CLIENT_URL || "http://localhost:3000"}/payment/success`);
    return;
  }
  sendResponse(response, 200, {
    success: true,
    transactionId: payment.providerTransactionId,
  });
});

export const paymentFailController = catchAsync(async (request: Request, response: Response) => {
  const callbackBody =
    request.method === "GET" ? request.query : request.body;
  const payment = await handlePaymentFailure(callbackBody, "FAILED");
  if (
    request.method === "GET" ||
    (process.env.PAYMENT_PROVIDER || "").toLowerCase() === "sslcommerz"
  ) {
    response.redirect(303, `${process.env.CLIENT_URL || "http://localhost:3000"}/payment/fail`);
    return;
  }
  sendResponse(response, 200, {
    success: true,
    transactionId: payment.providerTransactionId,
  });
});

export const paymentCancelController = catchAsync(async (request: Request, response: Response) => {
  const callbackBody =
    request.method === "GET" ? request.query : request.body;
  const payment = await handlePaymentFailure(callbackBody, "CANCELLED");
  if (
    request.method === "GET" ||
    (process.env.PAYMENT_PROVIDER || "").toLowerCase() === "sslcommerz"
  ) {
    response.redirect(303, `${process.env.CLIENT_URL || "http://localhost:3000"}/payment/cancel`);
    return;
  }
  sendResponse(response, 200, {
    success: true,
    transactionId: payment.providerTransactionId,
  });
});
