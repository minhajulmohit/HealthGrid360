import type { Request, Response } from "express";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  handlePaymentFailure,
  handleSslSuccess,
  handleStripeSuccess,
  handleStripeWebhook,
  getActivePaymentMethod,
  initiatePaymentWithProvider,
  initiatePayment,
  listPatientPayments,
  verifyPaymentReturn,
  verifyStripeCheckoutSession,
} from "./payment.service.js";
import { AppError } from "../../utils/AppError.js";

export const initiatePaymentController = catchAsync(async (request: Request, response: Response) => {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  const result = await initiatePayment(request.body.appointmentId, request.auth.userId);
  sendResponse(response, 201, { success: true, data: result });
});

export const initiateStripePaymentController = catchAsync(async (request: Request, response: Response) => {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  const result = await initiatePaymentWithProvider(
    request.body.appointmentId,
    request.auth.userId,
    "stripe",
    request.body.currency,
  );
  sendResponse(response, 201, { success: true, data: result });
});

export const initiateSslCommerzPaymentController = catchAsync(async (request: Request, response: Response) => {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  const result = await initiatePaymentWithProvider(
    request.body.appointmentId,
    request.auth.userId,
    "sslcommerz",
    request.body.currency,
  );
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

function getClientPaymentReturnUrl(
  page: "success" | "fail" | "cancel",
  paymentTransactionId: string,
  sessionId?: string,
) {
  const url = new URL(
    `/payment/${page}`,
    process.env.CLIENT_URL || "http://localhost:3000",
  );
  url.searchParams.set("tran_id", paymentTransactionId);
  if (sessionId) url.searchParams.set("session_id", sessionId);
  return url.toString();
}

export const paymentSuccessController = catchAsync(async (request: Request, response: Response) => {
  const callbackBody =
    request.method === "GET" ? request.query : request.body;
  const sessionId =
    typeof callbackBody.session_id === "string" ? callbackBody.session_id : undefined;
  const payment = sessionId
    ? await handleStripeSuccess(callbackBody)
    : await handleSslSuccess(callbackBody);
  if (request.method === "GET" || !sessionId) {
    response.redirect(
      303,
      getClientPaymentReturnUrl("success", payment.providerTransactionId, sessionId),
    );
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
    typeof callbackBody.session_id !== "string"
  ) {
    response.redirect(
      303,
      getClientPaymentReturnUrl(
        "fail",
        payment.providerTransactionId,
        typeof callbackBody.session_id === "string"
          ? callbackBody.session_id
          : undefined,
      ),
    );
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
    typeof callbackBody.session_id !== "string"
  ) {
    response.redirect(
      303,
      getClientPaymentReturnUrl(
        "cancel",
        payment.providerTransactionId,
        typeof callbackBody.session_id === "string"
          ? callbackBody.session_id
          : undefined,
      ),
    );
    return;
  }
  sendResponse(response, 200, {
    success: true,
    transactionId: payment.providerTransactionId,
  });
});

export const stripeWebhookController = catchAsync(async (request: Request, response: Response) => {
  const signature = request.headers["stripe-signature"];
  const sigHeader = Array.isArray(signature) ? signature[0] : signature;
  const rawBody = Buffer.isBuffer(request.body)
    ? request.body
    : Buffer.from(
        typeof request.body === "string"
          ? request.body
          : JSON.stringify(request.body ?? {}),
      );
  const result = await handleStripeWebhook(rawBody, sigHeader);
  sendResponse(response, 200, result);
});

export const verifyStripeController = catchAsync(async (request: Request, response: Response) => {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  const sessionId =
    typeof request.query.session_id === "string"
      ? request.query.session_id.trim()
      : "";
  if (!sessionId) throw new AppError("Missing session_id query parameter.", 400);
  const result = await verifyStripeCheckoutSession(sessionId, {
    userId: request.auth.userId,
    role: request.auth.role,
  });
  sendResponse(response, 200, result);
});

export const verifyPaymentReturnController = catchAsync(async (request: Request, response: Response) => {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  const sessionId =
    typeof request.query.session_id === "string"
      ? request.query.session_id.trim()
      : undefined;
  const transactionId =
    typeof request.query.tran_id === "string"
      ? request.query.tran_id.trim()
      : typeof request.query.transaction_id === "string"
        ? request.query.transaction_id.trim()
        : undefined;
  const result = await verifyPaymentReturn(
    { sessionId, transactionId },
    { userId: request.auth.userId, role: request.auth.role },
  );
  sendResponse(response, 200, { success: true, data: result });
});
