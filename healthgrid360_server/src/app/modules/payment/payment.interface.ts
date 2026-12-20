import type { Document } from "mongoose";

export type PaymentProvider = "sslcommerz" | "stripe";
export type PaymentStatus =
  | "UNPAID"
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "CANCELLED";

export interface IPayment {
  appointmentId: string;
  patientId: string;
  provider: PaymentProvider;
  providerTransactionId: string;
  stripeSessionId?: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  providerPayload?: Record<string, unknown>;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface IPaymentDocument extends IPayment, Document {}
