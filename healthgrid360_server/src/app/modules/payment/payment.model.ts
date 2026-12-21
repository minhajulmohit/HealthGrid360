import { Schema, model, models } from "mongoose";
import type { IPaymentDocument } from "./payment.interface.js";

const paymentSchema = new Schema<IPaymentDocument>(
  {
    appointmentId: { type: String, required: true, index: true },
    patientId: { type: String, required: true, index: true },
    provider: { type: String, enum: ["stripe"], required: true, default: "stripe" },
    providerTransactionId: { type: String, required: true, unique: true },
    stripeSessionId: { type: String, trim: true, index: true, sparse: true },
    amount: { type: Number, required: true, min: 0 },
    currency: {
      type: String,
      enum: ["USD"],
      required: true,
      uppercase: true,
      default: "USD",
    },
    status: {
      type: String,
      enum: ["UNPAID", "PENDING", "PAID", "FAILED", "CANCELLED"],
      default: "UNPAID",
      index: true,
    },
    providerPayload: { type: Schema.Types.Mixed },
  },
  { timestamps: true },
);

paymentSchema.index({ appointmentId: 1, status: 1 });
paymentSchema.index({ patientId: 1, createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: -1 });
paymentSchema.index({ createdAt: -1 });

export const Payment =
  models.Payment ||
  model<IPaymentDocument>("Payment", paymentSchema);

export const PaymentModel = Payment;
