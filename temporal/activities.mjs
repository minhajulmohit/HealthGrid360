// Activities wrap the HealthGrid360 server's existing exported functions.
// Temporal saves every activity input and result in workflow history, so the
// wrappers pass only IDs and booking fields: no email, token or password hash.
import mongoose from 'mongoose';
import { ApplicationFailure } from '@temporalio/activity';
import {
  createAppointment as createAppointmentRecord,
} from '../healthgrid360_server/src/app/modules/appointment/appointment.service.ts';
import { AppointmentModel } from '../healthgrid360_server/src/app/modules/appointment/appointment.model.ts';
import {
  getActivePaymentMethod as detectActivePaymentMethod,
  initiatePaymentWithProvider as initiateStripePayment,
} from '../healthgrid360_server/src/app/modules/payment/payment.service.ts';
import { isReusableAppointment } from './booking-safety.mjs';

function appointmentSummary(record) {
  return {
    appointmentId: String(record._id),
    status: record.status,
    paymentStatus: record.paymentStatus,
    fee: record.fee,
    currency: record.currency,
  };
}

// Sends server validation errors back to the caller with their HTTP status
// instead of retrying a request that will not succeed.
function toActivityError(error) {
  if (error?.name === 'AppError') {
    return ApplicationFailure.nonRetryable(
      error.message,
      'AppError',
      typeof error.statusCode === 'number' ? [error.statusCode] : [],
    );
  }
  return error;
}

// Returns the patient's still-active appointment for this slot, if one exists.
async function findReusableAppointment({ patientId, slotId }) {
  if (!mongoose.isValidObjectId(patientId) || !mongoose.isValidObjectId(slotId)) {
    return null;
  }
  const record = await AppointmentModel.findOne({ patientId, slotId })
    .sort({ createdAt: -1 })
    .lean();
  return isReusableAppointment(record, { patientId, slotId }) ? record : null;
}

// Step 1: creates the PENDING appointment and reserves slot capacity in MongoDB.
// Safe to retry: if the appointment already exists, it is reused, not duplicated.
export async function createAppointment({ patientId, appointment, idempotencyKey }) {
  const slotId = appointment.slotId;
  const existing = await findReusableAppointment({ patientId, slotId });
  if (existing) {
    return { ...appointmentSummary(existing), reused: true, idempotencyKey };
  }

  try {
    // createAppointment reads only auth.userId from the auth context.
    const record = await createAppointmentRecord(appointment, { userId: patientId });
    return { ...appointmentSummary(record), reused: false, idempotencyKey };
  } catch (error) {
    // A concurrent attempt can create the booking first. Reuse that record
    // instead of failing the whole workflow on a 409 collision.
    if (error?.statusCode === 409 || error?.status === 409) {
      const concurrent = await findReusableAppointment({ patientId, slotId });
      if (concurrent) {
        return { ...appointmentSummary(concurrent), reused: true, idempotencyKey };
      }
    }
    throw toActivityError(error);
  }
}

// Step 2: checks that Stripe is configured on the server.
export async function getActivePaymentMethod() {
  try {
    return detectActivePaymentMethod();
  } catch (error) {
    throw toActivityError(error);
  }
}

// Step 3: creates the Stripe Checkout Session and the PENDING payment record.
// The idempotency key makes a retry return the same session, not a second one.
export async function initiatePaymentWithProvider({
  appointmentId,
  patientId,
  idempotencyKey,
}) {
  if (!idempotencyKey) {
    throw new Error('initiatePaymentWithProvider needs an idempotency key.');
  }
  try {
    return await initiateStripePayment(appointmentId, patientId, 'stripe', 'USD', {
      idempotencyKey,
    });
  } catch (error) {
    throw toActivityError(error);
  }
}
