import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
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
import { getSslCommerzConfig } from "./sslcommerz.config.js";
import { getStripeClient, getStripeWebhookSecret } from "./stripe.config.js";
import type { IPaymentDocument, PaymentStatus } from "./payment.interface.js";

type CallbackBody = Record<string, unknown>;

function providerSelected(): "sslcommerz" | "stripe" {
  const provider = (process.env.PAYMENT_PROVIDER || "").toLowerCase();
  if (provider === "sslcommerz" || provider === "stripe") return provider;
  if (process.env.STRIPE_SECRET_KEY?.trim()) return "stripe";
  throw new AppError("PAYMENT_PROVIDER must be sslcommerz or stripe.", 503);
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
  if (currency !== "BDT" && currency !== "USD") {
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

function md5(value: string) {
  return createHash("md5").update(value).digest("hex");
}

async function sslInitiate(appointmentId: string, patientId: string) {
  const config = getSslCommerzConfig();
  if (!config) throw new AppError("SSLCommerz payment credentials are not configured.", 503);
  const appointment = await findAppointment(appointmentId, patientId);
  const amount = readAmount(appointment);
  const currency = readCurrency(appointment);
  if (currency !== "BDT") {
    throw new AppError("SSLCommerz payments are available only in BDT.", 400);
  }
  const successUrl = process.env.SSLCOMMERZ_SUCCESS_URL || process.env.PAYMENT_SUCCESS_URL;
  const failUrl = process.env.SSLCOMMERZ_FAIL_URL || process.env.PAYMENT_FAIL_URL;
  const cancelUrl = process.env.SSLCOMMERZ_CANCEL_URL || process.env.PAYMENT_CANCEL_URL;
  if (!successUrl || !failUrl || !cancelUrl) {
    throw new AppError("SSLCommerz callback URLs are not configured.", 503);
  }
  const customer = await getPaymentCustomer(patientId);
  const transactionId = `HG360-${randomUUID()}`;
  const payment = await Payment.create({
    appointmentId,
    patientId,
    provider: "sslcommerz",
    providerTransactionId: transactionId,
    amount,
    currency: "BDT",
    status: "PENDING",
  });

  const body = new URLSearchParams({
    store_id: config.storeId,
    store_passwd: config.storePassword,
    total_amount: amount.toFixed(2),
    currency: "BDT",
    tran_id: transactionId,
    success_url: successUrl,
    fail_url: failUrl,
    cancel_url: cancelUrl,
    cus_name: customer.name,
    cus_email: customer.email,
  });
  const response = await fetch(`${config.baseUrl}/gwprocess/v4/api.php`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body,
  });
  if (!response.ok) throw new AppError("SSLCommerz initiation request failed.", 502);
  const data = await response.json() as Record<string, unknown>;
  if (typeof data.status !== "string" || data.status !== "SUCCESS" ||
      typeof data.GatewayPageURL !== "string") {
    await Payment.findByIdAndUpdate(payment._id, { status: "FAILED" });
    throw new AppError("SSLCommerz did not issue a payment session.", 502);
  }
  await Payment.findByIdAndUpdate(payment._id, {
    providerPayload: { session: data },
  });
  return { provider: "sslcommerz", transactionId, gatewayUrl: data.GatewayPageURL };
}

async function stripeInitiate(appointmentId: string, patientId: string) {
  const secret = process.env.STRIPE_SECRET_KEY;
  if (!secret) throw new AppError("Stripe credentials are not configured.", 503);
  const appointment = await findAppointment(appointmentId, patientId);
  const amount = readAmount(appointment);
  const currency = readCurrency(appointment);
  if (currency !== "USD") {
    throw new AppError("Stripe payments are available only in USD.", 400);
  }
  const customer = await getPaymentCustomer(patientId);
  const successUrl = process.env.STRIPE_SUCCESS_URL || process.env.PAYMENT_SUCCESS_URL;
  const cancelUrl = process.env.STRIPE_CANCEL_URL || process.env.PAYMENT_CANCEL_URL;
  if (!successUrl || !cancelUrl) throw new AppError("Stripe callback URLs are not configured.", 503);

  const transactionId = `HG360-${randomUUID()}`;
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
    },
    body: requestBody,
  });
  const data = await response.json() as Record<string, unknown>;
  if (!response.ok || typeof data.id !== "string" || typeof data.url !== "string") {
    throw new AppError("Stripe did not issue a checkout session.", 502);
  }
  await Payment.create({
    appointmentId,
    patientId,
    provider: "stripe",
    providerTransactionId: transactionId,
    amount,
    currency,
    status: "PENDING",
    providerPayload: { stripeSessionId: data.id },
  });
  return { provider: "stripe", transactionId, gatewayUrl: data.url };
}

export async function initiatePayment(appointmentId: string, patientId: string) {
  return providerSelected() === "sslcommerz"
    ? sslInitiate(appointmentId, patientId)
    : stripeInitiate(appointmentId, patientId);
}

export async function initiatePaymentWithProvider(
  appointmentId: string,
  patientId: string,
  provider: "stripe" | "sslcommerz",
  currency: "USD" | "BDT",
) {
  const expectedCurrency = provider === "stripe" ? "USD" : "BDT";
  if (currency !== expectedCurrency) {
    throw new AppError(
      `${provider === "stripe" ? "Stripe" : "SSLCommerz"} requires ${expectedCurrency}.`,
      400,
    );
  }
  return provider === "stripe"
    ? stripeInitiate(appointmentId, patientId)
    : sslInitiate(appointmentId, patientId);
}

function getConfiguredProvider(): "sslcommerz" | "stripe" | null {
  const provider = (process.env.PAYMENT_PROVIDER || "").toLowerCase();
  if (provider === "sslcommerz" || provider === "stripe") return provider;
  return process.env.STRIPE_SECRET_KEY?.trim() ? "stripe" : null;
}

export async function listPatientPayments(patientId: string) {
  const paymentRecords = await Payment.find({ patientId })
    .sort({ createdAt: -1 })
    .lean();
  const appointmentIds = [
    ...new Set(
      paymentRecords
        .map(({ appointmentId }) => appointmentId)
        .filter((id) => mongoose.isValidObjectId(id)),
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

  const payments = paymentRecords.map((payment) => {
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

function verifySslSign(body: CallbackBody, password: string) {
  const verifyKey = getString(body.verify_key);
  const verifySign = getString(body.verify_sign);
  if (!verifyKey || !verifySign) return false;

  const values: Record<string, string> = {};
  for (const key of verifyKey.split(",")) {
    const value = getString(body[key.trim()]);
    if (value !== undefined) values[key.trim()] = value;
  }
  const sorted = Object.keys(values).sort();
  let source = md5(password);
  for (const key of sorted) source += `&${key}=${values[key]}`;
  const expected = md5(source);
  try {
    const a = Buffer.from(expected);
    const b = Buffer.from(verifySign);
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export async function handleSslSuccess(body: CallbackBody) {
  const config = getSslCommerzConfig();
  if (!config) throw new AppError("SSLCommerz payment credentials are not configured.", 503);
  const transactionId = getString(body.tran_id);
  const validationId = getString(body.val_id);
  if (!transactionId) throw new AppError("Missing SSLCommerz transaction id.", 400);
  if (!verifySslSign(body, config.storePassword)) {
    throw new AppError("SSLCommerz callback signature is invalid.", 400);
  }

  const payment = await Payment.findOne({ providerTransactionId: transactionId, provider: "sslcommerz" });
  if (!payment) throw new AppError("Payment transaction not found.", 404);
  if (!validationId) throw new AppError("Missing SSLCommerz validation id.", 400);

  const query = new URLSearchParams({
    store_id: config.storeId,
    store_passwd: config.storePassword,
    val_id: validationId,
  });
  const response = await fetch(`${config.baseUrl}/validator/api/validationserverAPI.php?${query}`, {
    headers: { accept: "application/json" },
  });
  if (!response.ok) throw new AppError("Could not validate payment with SSLCommerz.", 502);
  const data = await response.json() as Record<string, unknown>;
  const status = getString(data.status)?.toUpperCase();
  const validatedTranId = getString(data.tran_id);
  const amount = Number(data.amount);
  const currency = getString(data.currency)?.toUpperCase();
  if (status !== "VALID" && status !== "VALIDATED") {
    await setPaymentStatus(payment, "FAILED", { callback: body, validation: data });
    throw new AppError("SSLCommerz did not confirm a successful payment.", 400);
  }
  if (validatedTranId !== transactionId ||
      !Number.isFinite(amount) ||
      Math.abs(amount - payment.amount) > 0.01 ||
      currency !== payment.currency) {
    throw new AppError("SSLCommerz payment validation does not match the recorded payment.", 400);
  }
  await setPaymentStatus(payment, "PAID", { callback: body, validation: data });
  return payment;
}

export async function handlePaymentFailure(callbackBody: CallbackBody, status: "FAILED" | "CANCELLED") {
  const provider = getString(callbackBody.session_id) ? "stripe" : "sslcommerz";
  let transactionId = getString(callbackBody.tran_id);

  if (provider === "sslcommerz") {
    const config = getSslCommerzConfig();
    if (!config) throw new AppError("SSLCommerz payment credentials are not configured.", 503);
    if (!verifySslSign(callbackBody, config.storePassword)) {
      throw new AppError("SSLCommerz callback signature is invalid.", 400);
    }
  } else {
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
  }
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
