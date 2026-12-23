import { createHash, randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { AppError } from "../../utils/AppError.js";
import { AppointmentModel } from "../appointment/appointment.model.js";
import { assertNoActiveDoctorBooking } from "../appointment/booking-collision.js";
import { Slot } from "../slot/slot.model.js";
import { UserModel } from "../user/user.model.js";
import { DoctorModel } from "../doctor/doctor.model.js";
import { DepartmentModel } from "../department/department.model.js";
import type Stripe from "stripe";
import { Payment } from "./payment.model.js";
import {
  getClientBaseUrl,
  getStripeClient,
  getStripeWebhookSecret,
} from "./stripe.config.js";
import type { IPaymentDocument, PaymentStatus } from "./payment.interface.js";

type CallbackBody = Record<string, unknown>;

function providerSelected(): "stripe" {
  if (!process.env.STRIPE_SECRET_KEY?.trim()) {
    throw new AppError("Stripe credentials are not configured.", 503);
  }
  return "stripe";
}

export function getActivePaymentMethod() {
  return providerSelected();
}

async function findAppointment(appointmentId: string, patientId: string) {
  if (!mongoose.isValidObjectId(appointmentId)) {
    throw new AppError("Invalid appointment id.", 400);
  }

  const appointment = await AppointmentModel.findById(appointmentId).lean();
  if (!appointment || appointment.patientId !== patientId) {
    throw new AppError("Appointment not found.", 404);
  }
  if (
    appointment.status !== "PENDING" ||
    appointment.paymentStatus === "PAID"
  ) {
    throw new AppError("This appointment is not eligible for payment.", 409);
  }
  await assertNoActiveDoctorBooking({
    doctorId: appointment.doctorId,
    date: appointment.date,
    startTime: appointment.startTime,
    excludeAppointmentId: appointment._id.toString(),
  });
  return appointment;
}

function readAmount(appointment: Record<string, unknown>): number {
  const raw = appointment.amount ?? appointment.totalAmount ?? appointment.fee;
  const amount = typeof raw === "number" ? raw : typeof raw === "string" ? Number(raw) : NaN;
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new AppError("The appointment has no valid payable amount.", 400);
  }
  return Math.round(amount * 100) / 100;
}

function readCurrency(appointment: Record<string, unknown>): string {
  const currency =
    typeof appointment.currency === "string"
      ? appointment.currency.toUpperCase()
      : "";
  if (currency !== "USD") {
    throw new AppError("The appointment has an unsupported currency.", 400);
  }
  return currency;
}

async function getPaymentCustomer(patientId: string) {
  const patient = await UserModel.findById(patientId).select("name email").lean();
  if (!patient || patient.banned) {
    throw new AppError("Patient account not found.", 404);
  }
  return { name: patient.name, email: patient.email };
}

function getString(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

type InitiatePaymentOptions = {
  /**
   * Stripe idempotency key. When set, a retried call returns the same Checkout
   * Session and the same transaction id instead of creating a new payment.
   */
  idempotencyKey?: string;
};

function buildTransactionId(idempotencyKey?: string) {
  if (!idempotencyKey) return `HG360-${randomUUID()}`;
  const digest = createHash("sha256")
    .update(idempotencyKey)
    .digest("hex")
    .slice(0, 32)
    .toUpperCase();
  return `HG360-${digest}`;
}

async function stripeInitiate(
  appointmentId: string,
  patientId: string,
  options: InitiatePaymentOptions = {},
) {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) throw new AppError("Stripe credentials are not configured.", 503);
  const appointment = await findAppointment(appointmentId, patientId);
  const amount = readAmount(appointment);
  const currency = readCurrency(appointment);
  if (currency !== "USD") {
    throw new AppError("Stripe payments are available only in USD.", 400);
  }
  const customer = await getPaymentCustomer(patientId);
  const clientBaseUrl = getClientBaseUrl();
  const successUrl =
    process.env.STRIPE_SUCCESS_URL?.trim() ||
    process.env.PAYMENT_SUCCESS_URL?.trim() ||
    `${clientBaseUrl}/payment/success`;
  const cancelUrl =
    process.env.STRIPE_CANCEL_URL?.trim() ||
    process.env.PAYMENT_CANCEL_URL?.trim() ||
    `${clientBaseUrl}/payment/cancel`;

  try {
    const parsedSuccessUrl = new URL(successUrl);
    const parsedCancelUrl = new URL(cancelUrl);
    if (
      parsedSuccessUrl.protocol !== "https:" &&
      parsedSuccessUrl.protocol !== "http:"
    ) {
      throw new Error("Invalid success callback protocol.");
    }
    if (
      parsedCancelUrl.protocol !== "https:" &&
      parsedCancelUrl.protocol !== "http:"
    ) {
      throw new Error("Invalid cancel callback protocol.");
    }
  } catch {
    throw new AppError("Stripe callback URLs are invalid.", 503);
  }

  const idempotencyKey = options.idempotencyKey?.trim();
  const transactionId = buildTransactionId(idempotencyKey);
  const sessionParam = "session_id={CHECKOUT_SESSION_ID}";
  const successReturnUrl = `${successUrl}${successUrl.includes("?") ? "&" : "?"}${sessionParam}&tran_id=${encodeURIComponent(transactionId)}`;
  const cancelReturnUrl = `${cancelUrl}${cancelUrl.includes("?") ? "&" : "?"}${sessionParam}`;
  const body = new URLSearchParams({
    mode: "payment",
    success_url: successReturnUrl,
    cancel_url: cancelReturnUrl,
    "line_items[0][quantity]": "1",
    "line_items[0][price_data][currency]": currency.toLowerCase(),
    "line_items[0][price_data][unit_amount]": String(Math.round(amount * 100)),
    "line_items[0][price_data][product_data][name]": "HealthGrid360 appointment",
    customer_email: customer.email,
    "metadata[appointmentId]": appointmentId,
    "metadata[transactionId]": transactionId,
  });
  const requestBody = body
    .toString()
    .replace(/%7BCHECKOUT_SESSION_ID%7D/gi, "{CHECKOUT_SESSION_ID}");
  const response = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      authorization: `Bearer ${secret}`,
      "content-type": "application/x-www-form-urlencoded",
      ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
    },
    body: requestBody,
  });
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok || typeof data.id !== "string" || typeof data.url !== "string") {
    throw new AppError("Stripe did not issue a checkout session.", 502);
  }
  const existingPendingPayment = await Payment.findOne({
    appointmentId,
    provider: "stripe",
    status: { $in: ["UNPAID", "PENDING"] },
  }).sort({ createdAt: -1 });
  if (existingPendingPayment) {
    existingPendingPayment.providerTransactionId = transactionId;
    existingPendingPayment.stripeSessionId = data.id;
    existingPendingPayment.amount = amount;
    existingPendingPayment.currency = currency;
    existingPendingPayment.status = "PENDING";
    existingPendingPayment.providerPayload = { stripeSessionId: data.id };
    await existingPendingPayment.save();
  } else {
    await Payment.create({
      appointmentId,
      patientId,
      provider: "stripe",
      providerTransactionId: transactionId,
      stripeSessionId: data.id,
      amount,
      currency,
      status: "PENDING",
      providerPayload: { stripeSessionId: data.id },
    });
  }
  return { provider: "stripe", transactionId, gatewayUrl: data.url };
}

export async function initiatePaymentWithProvider(
  appointmentId: string,
  patientId: string,
  provider: "stripe",
  currency: "USD",
  options: InitiatePaymentOptions = {},
) {
  if (provider !== "stripe" || currency !== "USD") {
    throw new AppError("Only Stripe payments in USD are supported.", 400);
  }
  return stripeInitiate(appointmentId, patientId, options);
}

function getConfiguredProvider(): "stripe" | null {
  return process.env.STRIPE_SECRET_KEY?.trim() ? "stripe" : null;
}

export async function listPatientPayments(patientId: string) {
  const paymentRecords = await Payment.find({ patientId })
    .sort({ createdAt: -1 })
    .lean();
  const unpaidAppointments = await AppointmentModel.find({
    patientId,
    status: { $in: ["PENDING", "CONFIRMED", "IN_PROGRESS"] },
    paymentStatus: { $in: ["UNPAID", "PENDING"] },
  })
    .sort({ createdAt: -1 })
    .lean();
  const paymentAppointmentIds = new Set(
    paymentRecords.map(({ appointmentId }) => appointmentId),
  );
  const appointmentIds = [
    ...new Set(
      [
        ...paymentRecords.map(({ appointmentId }) => appointmentId),
        ...unpaidAppointments.map((appointment) => String(appointment._id)),
      ].filter((id) => mongoose.isValidObjectId(id)),
    ),
  ];
  const appointments =
    appointmentIds.length > 0
      ? await AppointmentModel.find({ _id: { $in: appointmentIds } }).lean()
      : [];
  const appointmentsById = new Map(
    appointments.map((appointment) => [String(appointment._id), appointment]),
  );
  const doctorIds = [
    ...new Set(appointments.map(({ doctorId }) => doctorId)),
  ];
  const doctorUserIds = doctorIds.filter((id) => mongoose.isValidObjectId(id));
  const [doctors, doctorUsers, patient] = await Promise.all([
    doctorIds.length > 0
      ? DoctorModel.find({ userId: { $in: doctorIds } })
          .select("userId name avatarUrl departmentId clinicAffiliation location bmdcNumber")
          .lean()
      : Promise.resolve([]),
    doctorUserIds.length > 0
      ? UserModel.find({ _id: { $in: doctorUserIds } })
          .select("_id image")
          .lean()
      : Promise.resolve([]),
    UserModel.findById(patientId).select("name image").lean(),
  ]);
  const departmentIds = [
    ...new Set(doctors.map(({ departmentId }) => departmentId.toString())),
  ];
  const departments =
    departmentIds.length > 0
      ? await DepartmentModel.find({ _id: { $in: departmentIds } })
          .select("_id name")
          .lean()
      : [];
  const doctorsById = new Map(doctors.map((doctor) => [doctor.userId, doctor]));
  const doctorUsersById = new Map(
    doctorUsers.map((user) => [user._id.toString(), user]),
  );
  const departmentsById = new Map(
    departments.map((department) => [
      department._id.toString(),
      department,
    ]),
  );
  const settledByCurrency = new Map<string, number>();
  let settledCount = 0;

  const recordsByAppointment = new Map<
    string,
    (typeof paymentRecords)[number]
  >();
  for (const payment of paymentRecords) {
    const current = recordsByAppointment.get(payment.appointmentId);
    if (!current) {
      recordsByAppointment.set(payment.appointmentId, payment);
      continue;
    }
    if (current.status !== "PAID" && payment.status === "PAID") {
      recordsByAppointment.set(payment.appointmentId, payment);
    }
  }

  const uniquePaymentRecords = [...recordsByAppointment.values()];
  const payments = uniquePaymentRecords.map((payment) => {
    const appointment = appointmentsById.get(payment.appointmentId);
    const doctor = appointment
      ? doctorsById.get(appointment.doctorId)
      : undefined;
    const doctorUser = appointment
      ? doctorUsersById.get(appointment.doctorId)
      : undefined;
    const department = doctor
      ? departmentsById.get(doctor.departmentId.toString())
      : undefined;

    if (payment.status === "PAID") {
      settledCount += 1;
      settledByCurrency.set(
        payment.currency,
        (settledByCurrency.get(payment.currency) || 0) + payment.amount,
      );
    }

    return {
      id: String(payment._id),
      appointmentId: payment.appointmentId,
      transactionId: payment.providerTransactionId,
      provider: payment.provider,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      createdAt: payment.createdAt,
      serviceCharge:
        appointment && Math.abs(payment.amount - appointment.fee) < 0.01
          ? 0
          : null,
      patient: patient
        ? { name: patient.name, avatarUrl: patient.image ?? null }
        : null,
      appointment: appointment
        ? {
            date: appointment.date,
            startTime: appointment.startTime,
            endTime: appointment.endTime,
            fee: appointment.fee,
            currency: appointment.currency,
            mode: appointment.mode,
            clinicAffiliation: appointment.clinicAffiliation,
            doctor: {
              name: doctor?.name || appointment.doctorName,
              avatarUrl: doctor?.avatarUrl || doctorUser?.image || null,
              specialty: department?.name || null,
              bmdcNumber: doctor?.bmdcNumber || null,
              clinicAffiliation:
                doctor?.clinicAffiliation ||
                appointment.clinicAffiliation ||
                null,
              location: doctor?.location || null,
            },
          }
        : null,
    };
  });

  for (const appointment of unpaidAppointments) {
    const appointmentId = String(appointment._id);
    if (paymentAppointmentIds.has(appointmentId)) continue;

    const doctor = doctorsById.get(appointment.doctorId);
    const doctorUser = doctorUsersById.get(appointment.doctorId);
    const department = doctor
        ? departmentsById.get(doctor.departmentId.toString())
        : undefined;
    const unpaidStatus = "UNPAID";

    payments.push({
        id: `appointment-${appointmentId}`,
        appointmentId,
        transactionId: `UNPAID-${appointmentId.slice(-8).toUpperCase()}`,
        provider: "stripe",
        amount: appointment.fee,
        currency: appointment.currency,
        status: unpaidStatus,
        createdAt: appointment.createdAt,
        serviceCharge: 0,
        patient: patient
          ? { name: patient.name, avatarUrl: patient.image ?? null }
          : null,
        appointment: {
          date: appointment.date,
          startTime: appointment.startTime,
          endTime: appointment.endTime,
          fee: appointment.fee,
          currency: appointment.currency,
          mode: appointment.mode,
          clinicAffiliation: appointment.clinicAffiliation,
          doctor: {
            name: doctor?.name || appointment.doctorName,
            avatarUrl: doctor?.avatarUrl || doctorUser?.image || null,
            specialty: department?.name || null,
            bmdcNumber: doctor?.bmdcNumber || null,
            clinicAffiliation:
              doctor?.clinicAffiliation ||
              appointment.clinicAffiliation ||
              null,
            location: doctor?.location || null,
          },
        },
    });
  }

  payments.sort(
    (left, right) =>
        new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  );

  return {
    payments,
    summary: {
      settledCount,
      settledByCurrency: [...settledByCurrency].map(([currency, amount]) => ({
        currency,
        amount,
      })),
    },
    activeProvider: getConfiguredProvider(),
  };
}

async function setAppointmentStatus(
  appointmentId: string,
  status: "CONFIRMED" | "FAILED" | "CANCELLED",
) {
  if (!mongoose.isValidObjectId(appointmentId)) return;

  if (status === "FAILED") {
    await AppointmentModel.updateOne(
      { _id: appointmentId, status: "PENDING", paymentStatus: { $ne: "PAID" } },
      { $set: { paymentStatus: "FAILED" } },
    );
    return;
  }

  if (status === "CANCELLED") {
    const appointment = await AppointmentModel.findOneAndUpdate(
      { _id: appointmentId, status: "PENDING" },
      { $set: { paymentStatus: "CANCELLED", status: "CANCELLED" } },
      { new: true },
    );
    if (appointment) {
      await Slot.updateOne(
        { _id: appointment.slotId, bookedCount: { $gt: 0 } },
        { $inc: { bookedCount: -1 } },
      );
    }
    return;
  }

  const current = await AppointmentModel.findById(appointmentId);
  if (!current) throw new AppError("Appointment not found.", 404);
  if (current.paymentStatus === "PAID") return;
  if (current.status === "CANCELLED") {
    throw new AppError("A cancelled appointment cannot be paid.", 409);
  }

  const update =
    current.status === "PENDING"
      ? { paymentStatus: "PAID", status: "CONFIRMED" }
      : { paymentStatus: "PAID" };
  const appointment = await AppointmentModel.findOneAndUpdate(
    { _id: appointmentId, status: current.status, paymentStatus: { $ne: "PAID" } },
    { $set: update },
    { new: true },
  );
  if (appointment) return;

  const latest = await AppointmentModel.findById(appointmentId).lean();
  if (latest?.paymentStatus !== "PAID") {
    throw new AppError("Appointment could not be confirmed after payment.", 409);
  }
}

async function setPaymentStatus(
  payment: IPaymentDocument,
  status: PaymentStatus,
  payload?: Record<string, unknown>,
) {
  if (payment.status !== status) {
    if (payment.status !== "PENDING" && payment.status !== "UNPAID") {
      throw new AppError(
        `Payment cannot transition from ${payment.status} to ${status}.`,
        409,
      );
    }

    const update: Record<string, unknown> = { status };
    if (payload) {
      update.providerPayload = {
        ...(payment.providerPayload || {}),
        ...payload,
      };
    }
    const updated = await Payment.findOneAndUpdate(
      { _id: payment._id, status: { $in: ["PENDING", "UNPAID"] } },
      { $set: update },
      { new: true, runValidators: true },
    );
    if (!updated) {
      const current = await Payment.findById(payment._id);
      if (!current || current.status !== status) {
        throw new AppError("Payment status changed; reload and try again.", 409);
      }
      payment.status = current.status;
      payment.providerPayload = current.providerPayload;
    } else {
      payment.status = updated.status;
      payment.providerPayload = updated.providerPayload;
    }
  }

  if (status === "PAID") await setAppointmentStatus(payment.appointmentId, "CONFIRMED");
  if (status === "FAILED") await setAppointmentStatus(payment.appointmentId, "FAILED");
  if (status === "CANCELLED") await setAppointmentStatus(payment.appointmentId, "CANCELLED");
}

export async function handlePaymentFailure(callbackBody: CallbackBody, status: "FAILED" | "CANCELLED") {
  const provider = "stripe";
  let transactionId = getString(callbackBody.tran_id);
  const sessionId = getString(callbackBody.session_id);
  if (!sessionId) throw new AppError("Missing Stripe checkout session id.", 400);
  let session = await retrieveStripeSession(sessionId);
  if (session.payment_status === "paid") {
    throw new AppError("A paid Stripe session cannot be marked as failed.", 409);
  }
  if (session.status === "open") {
    session = await expireStripeSession(sessionId);
  }
  if (session.status !== "expired") {
    throw new AppError("Stripe has not confirmed an expired checkout session.", 409);
  }
  const metadata = session.metadata as Record<string, unknown> | undefined;
  transactionId = getString(metadata?.transactionId);
  if (!transactionId) throw new AppError("Missing payment transaction id.", 400);
  const payment = await Payment.findOne({ providerTransactionId: transactionId, provider });
  if (!payment) throw new AppError("Payment transaction not found.", 404);
  if (
    provider === "stripe" &&
    payment.providerPayload?.stripeSessionId !== getString(callbackBody.session_id)
  ) {
    throw new AppError("Stripe checkout session does not match the payment.", 400);
  }
  await setPaymentStatus(payment, status, { callback: callbackBody });
  return payment;
}

async function retrieveStripeSession(sessionId: string) {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) throw new AppError("Stripe credentials are not configured.", 503);
  const response = await fetch(`https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}`, {
    headers: { authorization: `Bearer ${secret}` },
  });
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok) throw new AppError("Could not verify the Stripe checkout session.", 502);
  return data;
}

async function expireStripeSession(sessionId: string) {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) throw new AppError("Stripe credentials are not configured.", 503);
  const response = await fetch(
    `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(sessionId)}/expire`,
    {
      method: "POST",
      headers: { authorization: `Bearer ${secret}` },
    },
  );
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok) {
    throw new AppError("Could not expire the Stripe checkout session.", 502);
  }
  return data;
}

export async function handleStripeSuccess(body: CallbackBody) {
  const sessionId = getString(body.session_id);
  if (!sessionId) throw new AppError("Missing Stripe checkout session id.", 400);
  const session = await retrieveStripeSession(sessionId);
  const metadata = session.metadata as Record<string, unknown> | undefined;
  const transactionId = getString(metadata?.transactionId);
  if (!transactionId) throw new AppError("Stripe transaction metadata is missing.", 400);
  const payment = await Payment.findOne({ providerTransactionId: transactionId, provider: "stripe" });
  if (!payment) throw new AppError("Payment transaction not found.", 404);
  if (payment.providerPayload?.stripeSessionId !== sessionId) {
    throw new AppError("Stripe checkout session does not match the payment.", 400);
  }
  if (session.payment_status !== "paid" || session.status !== "complete") {
    throw new AppError("Stripe checkout session is not paid.", 400);
  }
  const amountTotal = typeof session.amount_total === "number" ? session.amount_total / 100 : NaN;
  const currency = getString(session.currency)?.toUpperCase();
  if (!Number.isFinite(amountTotal) ||
      Math.abs(amountTotal - payment.amount) > 0.01 ||
      currency !== payment.currency) {
    throw new AppError("Stripe payment amount or currency does not match the recorded payment.", 400);
  }
  await setPaymentStatus(payment, "PAID", { callback: body, stripeSession: session });
  return payment;
}

/**
 * Idempotently marks a Stripe-paid appointment and its Payment record as PAID & CONFIRMED.
 */
async function markStripeSessionPaid(session: Stripe.Checkout.Session) {
  const appointmentId = getString(session.metadata?.appointmentId);
  const transactionId = getString(session.metadata?.transactionId);
  const sessionId = session.id;

  let appointment =
    appointmentId && mongoose.isValidObjectId(appointmentId)
      ? await AppointmentModel.findById(appointmentId)
      : null;

  if (!appointment && transactionId) {
    appointment = await AppointmentModel.findOne({ transactionId });
  }
  if (!appointment && sessionId) {
    appointment = await AppointmentModel.findOne({ stripeSessionId: sessionId });
  }

  let payment = transactionId
    ? await Payment.findOne({
        providerTransactionId: transactionId,
        provider: "stripe",
      })
    : null;

  if (!payment && sessionId) {
    payment = await Payment.findOne({ stripeSessionId: sessionId });
  }
  if (!payment && appointment) {
    payment = await Payment.findOne({
      appointmentId: appointment._id.toString(),
      provider: "stripe",
    }).sort({ createdAt: -1 });
  }

  if (payment && payment.status !== "PAID") {
    payment.status = "PAID";
    payment.stripeSessionId = sessionId;
    payment.providerPayload = {
      ...(payment.providerPayload || {}),
      stripeSessionId: sessionId,
      stripePaymentStatus: session.payment_status,
      stripePaymentIntent:
        typeof session.payment_intent === "string"
          ? session.payment_intent
          : session.payment_intent?.id,
      amountTotal: session.amount_total,
      verifiedAt: new Date().toISOString(),
    };
    await payment.save();
  } else if (!payment && appointment) {
    const fallbackTxn =
      transactionId ||
      appointment.transactionId ||
      `TXN-${Date.now()}-${sessionId.slice(-6).toUpperCase()}`;
    const amount =
      typeof session.amount_total === "number"
        ? Math.round(session.amount_total) / 100
        : appointment.fee;
    payment = await Payment.create({
      appointmentId: appointment._id.toString(),
      patientId: appointment.patientId,
      provider: "stripe",
      providerTransactionId: fallbackTxn,
      stripeSessionId: sessionId,
      amount,
      currency: (session.currency || "usd").toUpperCase(),
      status: "PAID",
      providerPayload: {
        stripeSessionId: sessionId,
        stripePaymentStatus: session.payment_status,
        verifiedAt: new Date().toISOString(),
      },
    });
  }

  if (appointment) {
    const nextStatus =
      appointment.status === "PENDING" ? "CONFIRMED" : appointment.status;
    appointment.paymentStatus = "PAID";
    appointment.status = nextStatus;
    appointment.stripeSessionId = sessionId;
    if (!appointment.transactionId && transactionId) {
      appointment.transactionId = transactionId;
    }
    await appointment.save();
  }

  return { appointment, payment };
}

/**
 * Handles expired Stripe Checkout sessions by cancelling unpaid pending bookings
 * and restoring slot capacity so no seats remain stranded.
 */
async function markStripeSessionExpired(session: Stripe.Checkout.Session) {
  const appointmentId = getString(session.metadata?.appointmentId);
  const transactionId = getString(session.metadata?.transactionId);

  if (transactionId) {
    await Payment.updateOne(
      {
        providerTransactionId: transactionId,
        status: { $in: ["UNPAID", "PENDING"] },
      },
      { $set: { status: "CANCELLED" } },
    );
  }

  if (appointmentId && mongoose.isValidObjectId(appointmentId)) {
    const cancelled = await AppointmentModel.findOneAndUpdate(
      {
        _id: appointmentId,
        status: "PENDING",
        paymentStatus: { $in: ["UNPAID", "PENDING"] },
      },
      { $set: { status: "CANCELLED", paymentStatus: "CANCELLED" } },
      { new: true },
    );
    if (cancelled) {
      await Slot.updateOne(
        { _id: cancelled.slotId, bookedCount: { $gt: 0 } },
        { $inc: { bookedCount: -1 } },
      );
    }
  }
}

/**
 * Verifies the raw Stripe webhook payload signature and processes checkout events.
 */
export async function handleStripeWebhook(
  rawBody: Buffer,
  signature: string | undefined,
) {
  if (!signature) {
    throw new AppError("Missing Stripe-Signature header.", 400);
  }
  const webhookSecret = getStripeWebhookSecret();
  const stripe = getStripeClient();

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(rawBody, signature, webhookSecret);
  } catch (error) {
    const message =
      error instanceof Error
        ? `Webhook signature verification failed: ${error.message}`
        : "Webhook signature verification failed.";
    throw new AppError(message, 400);
  }

  if (event.type === "checkout.session.completed") {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status === "paid") {
      await markStripeSessionPaid(session);
      return { received: true, eventType: event.type, updated: true };
    }
    return { received: true, eventType: event.type, updated: false };
  }

  if (event.type === "checkout.session.expired") {
    const session = event.data.object as Stripe.Checkout.Session;
    await markStripeSessionExpired(session);
    return { received: true, eventType: event.type, updated: true };
  }

  return { received: true, eventType: event.type, updated: false };
}

/**
 * Retrieves a Stripe Checkout session directly from Stripe and confirms payment
 * status in MongoDB when payment_status === 'paid'.
 */
export async function verifyStripeCheckoutSession(
  sessionId: string,
  requester: { userId: string; role: string },
) {
  const stripe = getStripeClient();
  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.retrieve(sessionId);
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Could not retrieve Stripe checkout session.";
    throw new AppError(message, 400);
  }

  if (session.payment_status !== "paid") {
    throw new AppError(
      `Payment is not completed yet (status: ${session.payment_status}).`,
      400,
    );
  }

  // Ownership check for patient requests to avoid exposing another user's appointment.
  const metaAppointmentId = getString(session.metadata?.appointmentId);
  if (
    requester.role === "PATIENT" &&
    metaAppointmentId &&
    mongoose.isValidObjectId(metaAppointmentId)
  ) {
    const existing = await AppointmentModel.findById(metaAppointmentId)
      .select("patientId")
      .lean();
    if (existing && existing.patientId !== requester.userId) {
      throw new AppError("You do not have permission to verify this payment.", 403);
    }
  }

  const { appointment, payment } = await markStripeSessionPaid(session);
  if (!appointment) {
    throw new AppError(
      "Matching appointment record was not found for this Stripe session.",
      404,
    );
  }

  return {
    verified: true,
    sessionId: session.id,
    paymentStatus: appointment.paymentStatus,
    status: appointment.status,
    appointment,
    payment,
  };
}

export async function verifyPaymentReturn(
  query: { sessionId?: string; transactionId?: string },
  requester: { userId: string; role: string },
) {
  if (query.sessionId) {
    const session = await retrieveStripeSession(query.sessionId);
    const metadata = session.metadata as Record<string, unknown> | undefined;
    const transactionId = getString(metadata?.transactionId);
    if (!transactionId) {
      throw new AppError("Stripe transaction metadata is missing.", 400);
    }

    let payment = await Payment.findOne({
      providerTransactionId: transactionId,
      provider: "stripe",
    });
    if (!payment || payment.providerPayload?.stripeSessionId !== query.sessionId) {
      throw new AppError("Stripe checkout session does not match a payment.", 404);
    }
    if (requester.role === "PATIENT" && payment.patientId !== requester.userId) {
      throw new AppError("You do not have permission to verify this payment.", 403);
    }

    if (session.payment_status === "paid" && session.status === "complete") {
      await verifyStripeCheckoutSession(query.sessionId, requester);
      payment = await Payment.findById(payment._id);
      if (!payment) throw new AppError("Payment transaction not found.", 404);
    } else if (
      session.status === "expired" &&
      (payment.status === "PENDING" || payment.status === "UNPAID")
    ) {
      await setPaymentStatus(payment, "CANCELLED", {
        stripeSessionId: query.sessionId,
        verifiedAt: new Date().toISOString(),
      });
    }

    const appointment = await AppointmentModel.findById(payment.appointmentId).lean();
    if (!appointment) throw new AppError("Appointment record was not found.", 404);
    return {
      verified: payment.status === "PAID",
      transactionId: payment.providerTransactionId,
      provider: payment.provider,
      amount: payment.amount,
      currency: payment.currency,
      paymentStatus: payment.status,
      appointmentId: String(appointment._id),
      appointmentStatus: appointment.status,
      doctorName: appointment.doctorName || "Specialist",
    };
  }

  if (!query.transactionId) {
    throw new AppError("A Stripe session or payment transaction id is required.", 400);
  }

  const payment = await Payment.findOne({
    providerTransactionId: query.transactionId,
  });
  if (!payment) throw new AppError("Payment transaction not found.", 404);
  if (requester.role === "PATIENT" && payment.patientId !== requester.userId) {
    throw new AppError("You do not have permission to verify this payment.", 403);
  }

  if (
    payment.provider === "stripe" &&
    (payment.status === "PENDING" || payment.status === "UNPAID") &&
    typeof payment.providerPayload?.stripeSessionId === "string"
  ) {
    return verifyPaymentReturn(
      { sessionId: payment.providerPayload.stripeSessionId },
      requester,
    );
  }

  const appointment = await AppointmentModel.findById(payment.appointmentId).lean();
  if (!appointment) throw new AppError("Appointment record was not found.", 404);
  return {
    verified: payment.status === "PAID",
    transactionId: payment.providerTransactionId,
    provider: payment.provider,
    amount: payment.amount,
    currency: payment.currency,
    paymentStatus: payment.status,
    appointmentId: String(appointment._id),
    appointmentStatus: appointment.status,
    doctorName: appointment.doctorName || "Specialist",
  };
}
