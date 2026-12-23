import { proxyActivities, workflowInfo } from '@temporalio/workflow';
import {
  appointmentIdempotencyKey,
  paymentIdempotencyKey,
} from './booking-safety.mjs';

// Workflow code must be deterministic: no network, files, database or LLM
// calls. Every step that touches MongoDB or Stripe is an activity.
const { createAppointment, getActivePaymentMethod, initiatePaymentWithProvider } =
  proxyActivities({
    // Above the slowest run of the step it covers (Stripe session creation).
    startToCloseTimeout: '2 minutes',
    retry: {
      initialInterval: '1 second',
      backoffCoefficient: 2,
      maximumAttempts: 5,
    },
  });

/**
 * Books a consultation slot and starts Stripe Checkout for it.
 *
 * Input: { patientId, appointment: { slotId, doctorId?, date?, patientNotes?, symptomsLog? } }
 *
 * Every attempt of this run uses the same two idempotency keys, so a retry or a
 * crashed worker resumes with one appointment and one Stripe session.
 */
export async function appointmentCheckoutWorkflow(input) {
  const { workflowId } = workflowInfo();

  const appointment = await createAppointment({
    patientId: input.patientId,
    appointment: input.appointment,
    idempotencyKey: appointmentIdempotencyKey(workflowId),
  });
  const provider = await getActivePaymentMethod();
  const checkout = await initiatePaymentWithProvider({
    appointmentId: appointment.appointmentId,
    patientId: input.patientId,
    idempotencyKey: paymentIdempotencyKey(workflowId),
  });
  return { appointment, provider, checkout };
}
