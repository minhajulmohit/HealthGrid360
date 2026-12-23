# Temporal workflow: appointment booking and Stripe checkout

## Plan: the process and its steps

HealthGrid360's most failure-prone multi-step process is the patient booking flow in
`healthgrid360_client/src/components/doctors/SlotBookingModal.tsx` (`handleProceedToPayment`):
the patient picks a slot, the app creates the appointment, then asks the server for a
Stripe Checkout Session and redirects the patient to pay. It writes to MongoDB
(slot capacity and the appointment) and calls the Stripe API.

The activities call the server's existing exported functions:

1. `createAppointment` (`healthgrid360_server/src/app/modules/appointment/appointment.service.ts`) -
   writes the PENDING appointment and reserves slot capacity. Retries absorb transient
   MongoDB/network errors, such as a dropped connection or a replica-set failover.
2. `getActivePaymentMethod` (`healthgrid360_server/src/app/modules/payment/payment.service.ts`) -
   checks that Stripe is configured on the server. Retries absorb a short configuration
   or restart window.
3. `initiatePaymentWithProvider` (`healthgrid360_server/src/app/modules/payment/payment.service.ts`) -
   creates the Stripe Checkout Session and the PENDING payment record. Retries absorb
   transient Stripe API errors (5xx, timeouts, rate limits).

## What Temporal does

When a step fails, Temporal retries it. When the process crashes, the workflow resumes from the last saved step instead of starting over. Temporal calls this durable execution, and it is open source (MIT).

In this repository the steps are called activities. Temporal saves the input and result of
each activity in the workflow history. The workflow runs them in order on one task queue.

## Files

- `workflows.mjs` - the workflow `appointmentCheckoutWorkflow`. It runs the three
  activities in order through `proxyActivities` with a retry policy (1 second initial
  interval, backoff coefficient 2, 5 maximum attempts, 2 minute start-to-close timeout).
  Workflow code is deterministic: it imports only `@temporalio/workflow`.
- `activities.mjs` - the activities that call the existing server functions. Wrappers pass
  only IDs and booking fields, so no email, token or password hash is saved in history.
- `worker.mjs` - the worker. It loads `healthgrid360_server/.env`, connects to MongoDB with
  the server's `connectDatabase`, connects with `NativeConnection.connect`, and creates a
  worker with `Worker.create` on the `healthgrid360-booking` task queue.
- `start.mjs` - the starter. It creates a `Client`, starts one workflow with
  `client.workflow.execute`, and prints its result.
- `server.mjs` - a local Temporal dev server on port 7233 with the Web UI on port 8233.
  History is kept in memory only. It is for development only.
- `check.mjs` - the `node:test` tests. They start a local Temporal server, run the workflow
  with stand-in activities that call no real service, and check that a failed step is
  retried, that every retry sends the same idempotency key, and that the reuse rule works.
- `shared.mjs` - the task queue name and workflow type name.
- `booking-safety.mjs` - the pure helpers: the two idempotency keys and the
  `isReusableAppointment` rule.

## How to run it

Use three terminals at the repository root:

```powershell
npm run temporal:server
npm run temporal:worker
npm run temporal:start -- <slotId> <patientId> [doctorId] [date] [patientNotes]
```

Then open http://localhost:8233 and select the workflow `appointmentCheckoutWorkflow`.
It shows each step, its result and any retries.

`temporal:start` runs the real steps and their API calls. The worker needs
`healthgrid360_server/.env` (MongoDB connection and `STRIPE_SECRET_KEY`), a running
MongoDB, and the server's indexes. With a live Stripe key it creates a real Stripe
Checkout Session. `slotId` is an existing slot's `_id` and `patientId` is the patient
user's `_id`.

Run the test without any real service:

```powershell
npm run temporal:test
```

## Safety of a retry

A retry can repeat a step, so both writing steps are safe to repeat:

- **Step 1 `createAppointment`** first looks for an active (`PENDING` or `CONFIRMED`)
  appointment of the same patient for the same slot. If it exists, the activity returns it
  with `reused: true` and does not create a second booking. If the server still answers
  `409` (a concurrent attempt won the race), the activity looks the record up once more and
  reuses it. So one workflow run holds one appointment.
- **Step 3 `initiatePaymentWithProvider`** sends a Stripe `Idempotency-Key` header. The key
  is `<workflowId>:payment`, so a retry returns the same Checkout Session instead of a
  second one. The transaction ID is a hash of the same key, so the Stripe session metadata
  and the local `Payment` record always match.
- **Step 2 `getActivePaymentMethod`** only reads configuration, so a retry changes nothing.

The keys come from `booking-safety.mjs`. They use the Temporal workflow ID, which stays the
same for every attempt of one run.

The server function now takes an optional fifth argument,
`initiatePaymentWithProvider(appointmentId, patientId, "stripe", "USD", { idempotencyKey })`.
A call without it behaves as before: a random `HG360-<uuid>` transaction ID and no
`Idempotency-Key` header. Existing callers are unchanged.

Two separate `temporal:start` runs are two different bookings: each run has its own
workflow ID and its own keys. To repeat a booking that was already cancelled, start a new
run.

## Is it wired into the booking API?

Yes. The live booking action in `SlotBookingModal` sends one request to
`POST /api/appointments/book`. The route calls `bookAppointmentWithStripe` in
`healthgrid360_server/src/app/modules/appointment/appointment.service.ts`, which runs this
workflow through `healthgrid360_server/src/app/modules/appointment/booking-workflow.ts`
when `TEMPORAL_ADDRESS` is set.

- The workflow result is mapped to the existing response shape `{ url, transactionId, appointment }`,
  so the patient is redirected to Stripe Checkout as before.
- Server validation errors from an activity are sent back as `AppError` with their HTTP status
  (for example `409`) and are not retried.
- When `TEMPORAL_ADDRESS` is empty, or the Temporal server or worker is not reachable, the
  route logs a warning and falls back to the direct server booking path. So live booking keeps
  working while Temporal is off or down.

To use the workflow in live booking, run a Temporal server with persistence (Temporal Cloud
or a self-hosted server), run `npm run temporal:worker` next to the API, and set
`TEMPORAL_ADDRESS`, `TEMPORAL_NAMESPACE`, `TEMPORAL_TASK_QUEUE`, and `TEMPORAL_API_KEY`
(for Temporal Cloud) on the API server. The in-memory dev server from `temporal:server` loses
history on restart, so use it only for local development.

Learn to write your own workflow with Temporal's TypeScript tutorials:
https://learn.temporal.io/getting_started/typescript/