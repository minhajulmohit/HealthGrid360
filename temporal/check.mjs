// Tests the workflow on a local Temporal server with stand-in activities that
// call no real service. The first attempt of one step fails on purpose.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { TestWorkflowEnvironment } from '@temporalio/testing';
import { Worker } from '@temporalio/worker';
import { TASK_QUEUE, WORKFLOW_TYPE } from './shared.mjs';
import {
  appointmentIdempotencyKey,
  isReusableAppointment,
  paymentIdempotencyKey,
} from './booking-safety.mjs';

const workflowArgs = [
  {
    patientId: 'patient-1',
    appointment: {
      slotId: 'slot-1',
      doctorId: 'doctor-1',
      date: '2026-12-24',
      patientNotes: 'First consultation',
    },
  },
];

async function withLocalServer(run) {
  const env = await TestWorkflowEnvironment.createLocal({
    server: {
      executable: { type: 'cached-download', version: 'v1.10.1' },
      startupTimeout: '1 minute',
    },
  });
  try {
    return await run(env);
  } finally {
    await env.teardown();
  }
}

async function runWorkflow(env, activities, workflowId) {
  const worker = await Worker.create({
    connection: env.nativeConnection,
    taskQueue: TASK_QUEUE,
    workflowsPath: fileURLToPath(new URL('./workflows.mjs', import.meta.url)),
    activities,
  });

  return worker.runUntil(
    env.client.workflow.execute(WORKFLOW_TYPE, {
      taskQueue: TASK_QUEUE,
      workflowId,
      args: workflowArgs,
    }),
  );
}

test('appointmentCheckoutWorkflow retries a failed step and completes', async () => {
  await withLocalServer(async (env) => {
    let createAppointmentCalls = 0;
    let paymentCalls = 0;

    const activities = {
      async createAppointment() {
        createAppointmentCalls += 1;
        return {
          appointmentId: 'appointment-1',
          status: 'PENDING',
          paymentStatus: 'PENDING',
          fee: 60,
          currency: 'USD',
          reused: false,
        };
      },
      async getActivePaymentMethod() {
        return 'stripe';
      },
      async initiatePaymentWithProvider() {
        paymentCalls += 1;
        if (paymentCalls === 1) {
          throw new Error('Stripe API temporarily unavailable');
        }
        return {
          provider: 'stripe',
          transactionId: 'HG360-check-1',
          gatewayUrl: 'https://checkout.stripe.com/c/pay/test-session',
        };
      },
    };

    const result = await runWorkflow(env, activities, 'check-appointment-checkout');

    assert.equal(paymentCalls, 2, 'initiatePaymentWithProvider must run twice');
    assert.equal(createAppointmentCalls, 1);
    assert.equal(result.appointment.appointmentId, 'appointment-1');
    assert.equal(result.provider, 'stripe');
    assert.equal(
      result.checkout.gatewayUrl,
      'https://checkout.stripe.com/c/pay/test-session',
    );
  });
});

test('a retry sends the same idempotency keys to both steps', async () => {
  await withLocalServer(async (env) => {
    const appointmentKeys = [];
    const paymentKeys = [];
    let createCalls = 0;

    const activities = {
      async createAppointment({ idempotencyKey }) {
        createCalls += 1;
        appointmentKeys.push(idempotencyKey);
        if (createCalls === 1) {
          throw new Error('MongoDB connection dropped');
        }
        return {
          appointmentId: 'appointment-1',
          status: 'PENDING',
          paymentStatus: 'PENDING',
          fee: 60,
          currency: 'USD',
          reused: false,
        };
      },
      async getActivePaymentMethod() {
        return 'stripe';
      },
      async initiatePaymentWithProvider({ idempotencyKey }) {
        paymentKeys.push(idempotencyKey);
        return {
          provider: 'stripe',
          transactionId: 'HG360-check-1',
          gatewayUrl: 'https://checkout.stripe.com/c/pay/test-session',
        };
      },
    };

    await runWorkflow(env, activities, 'check-keys-1');

    assert.equal(appointmentKeys.length, 2);
    assert.equal(appointmentKeys[0], appointmentKeys[1]);
    assert.deepEqual(paymentKeys, ['check-keys-1:payment']);
    assert.equal(appointmentKeys[0], 'check-keys-1:appointment');
  });
});

test('keys differ per workflow run and between the two steps', () => {
  assert.equal(appointmentIdempotencyKey('wf-1'), 'wf-1:appointment');
  assert.equal(paymentIdempotencyKey('wf-1'), 'wf-1:payment');
  assert.notEqual(
    appointmentIdempotencyKey('wf-1'),
    appointmentIdempotencyKey('wf-2'),
  );
});

test('isReusableAppointment reuses only the same active booking', () => {
  const booking = {
    patientId: 'patient-1',
    slotId: 'slot-1',
    status: 'PENDING',
  };
  const target = { patientId: 'patient-1', slotId: 'slot-1' };

  assert.equal(isReusableAppointment(booking, target), true);
  assert.equal(isReusableAppointment({ ...booking, status: 'CONFIRMED' }, target), true);
  assert.equal(isReusableAppointment(null, target), false);
  assert.equal(isReusableAppointment({ ...booking, status: 'CANCELLED' }, target), false);
  assert.equal(isReusableAppointment({ ...booking, status: 'COMPLETED' }, target), false);
  assert.equal(
    isReusableAppointment(booking, { patientId: 'patient-2', slotId: 'slot-1' }),
    false,
  );
  assert.equal(
    isReusableAppointment(booking, { patientId: 'patient-1', slotId: 'slot-2' }),
    false,
  );
});
