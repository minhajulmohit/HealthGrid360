// Pure helpers that keep a retried booking safe to repeat.
// No imports, so the workflow and the test can both use them.

// An appointment in one of these states already holds the patient's slot, so a
// retry must reuse it instead of creating a second booking.
export const REUSABLE_APPOINTMENT_STATUSES = ['PENDING', 'CONFIRMED'];

// One key per workflow run. Temporal reuses the same workflow ID on retry, so
// the key is stable across attempts and different across bookings.
export function appointmentIdempotencyKey(workflowId) {
  return `${workflowId}:appointment`;
}

export function paymentIdempotencyKey(workflowId) {
  return `${workflowId}:payment`;
}

// True when the found record is the same patient's still-active booking for the
// same slot.
export function isReusableAppointment(record, { patientId, slotId }) {
  if (!record) return false;
  if (!REUSABLE_APPOINTMENT_STATUSES.includes(record.status)) return false;
  return record.patientId === patientId && String(record.slotId) === String(slotId);
}
