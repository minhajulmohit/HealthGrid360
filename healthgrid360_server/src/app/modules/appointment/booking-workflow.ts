import { randomUUID } from "node:crypto";
import type { Client } from "@temporalio/client";
import type { AuthContext } from "../../interfaces/auth.js";
import { AppError } from "../../utils/AppError.js";
import type { CreateAppointmentInput } from "./appointment.interface.js";

const DEFAULT_NAMESPACE = "default";
const DEFAULT_TASK_QUEUE = "healthgrid360-booking";
const WORKFLOW_TYPE = "appointmentCheckoutWorkflow";
const WORKFLOW_TIMEOUT = "25 seconds";

export type BookingWorkflowResult = {
  url: string;
  transactionId: string;
  appointment: {
    _id: string;
    id: string;
    status: string;
    paymentStatus: string;
    fee: number;
    currency: string;
  };
};

let clientPromise: Promise<Client> | null = null;

/** Temporal booking runs only when a Temporal server address is configured. */
export function isTemporalBookingEnabled() {
  return Boolean(process.env.TEMPORAL_ADDRESS?.trim());
}

async function getTemporalClient(): Promise<Client> {
  if (!clientPromise) {
    clientPromise = (async () => {
      const { Client: TemporalClient, Connection } = await import(
        "@temporalio/client"
      );
      const address = process.env.TEMPORAL_ADDRESS?.trim();
      if (!address) {
        throw new Error("TEMPORAL_ADDRESS is not configured.");
      }
      const apiKey = process.env.TEMPORAL_API_KEY?.trim();
      const connection = await Connection.connect({
        address,
        ...(apiKey ? { tls: true, apiKey } : {}),
      });
      return new TemporalClient({
        connection,
        namespace: process.env.TEMPORAL_NAMESPACE?.trim() || DEFAULT_NAMESPACE,
      });
    })().catch((error: unknown) => {
      clientPromise = null;
      throw error;
    });
  }
  return clientPromise;
}

function readWorkflowPayload(result: unknown): BookingWorkflowResult {
  const record = result as {
    appointment?: { appointmentId?: unknown; status?: unknown; paymentStatus?: unknown; fee?: unknown; currency?: unknown };
    checkout?: { gatewayUrl?: unknown; transactionId?: unknown };
  } | null;
  const appointment = record?.appointment;
  const checkout = record?.checkout;
  if (
    !appointment ||
    typeof appointment.appointmentId !== "string" ||
    !checkout ||
    typeof checkout.gatewayUrl !== "string" ||
    typeof checkout.transactionId !== "string"
  ) {
    throw new Error("Temporal booking workflow returned an unexpected result.");
  }
  return {
    url: checkout.gatewayUrl,
    transactionId: checkout.transactionId,
    appointment: {
      _id: appointment.appointmentId,
      id: appointment.appointmentId,
      status: typeof appointment.status === "string" ? appointment.status : "PENDING",
      paymentStatus:
        typeof appointment.paymentStatus === "string"
          ? appointment.paymentStatus
          : "PENDING",
      fee: typeof appointment.fee === "number" ? appointment.fee : 0,
      currency: typeof appointment.currency === "string" ? appointment.currency : "USD",
    },
  };
}

/** Finds an AppError that an activity sent back through the workflow failure. */
function readWorkflowAppError(error: unknown): AppError | null {
  let current: unknown = error;
  for (let depth = 0; depth < 6 && current; depth += 1) {
    if (current instanceof AppError) return current;
    if (typeof current !== "object" || current === null) return null;
    const record = current as {
      type?: unknown;
      name?: unknown;
      message?: unknown;
      statusCode?: unknown;
      details?: unknown;
      cause?: unknown;
    };
    if (record.type === "AppError" || record.name === "AppError") {
      const details = Array.isArray(record.details) ? record.details : [];
      const statusCode =
        typeof record.statusCode === "number"
          ? record.statusCode
          : typeof details[0] === "number"
            ? details[0]
            : 400;
      const message =
        typeof record.message === "string" && record.message
          ? record.message
          : "Booking request was rejected.";
      return new AppError(message, statusCode);
    }
    current = record.cause;
  }
  return null;
}

/** Books the slot and starts Stripe Checkout through the Temporal workflow. */
export async function runBookingWorkflow(
  input: CreateAppointmentInput,
  auth: AuthContext,
): Promise<BookingWorkflowResult> {
  const client = await getTemporalClient();
  const workflowId = `appointment-checkout-${input.slotId}-${randomUUID()}`;
  const appointment: Record<string, string> = { slotId: input.slotId };
  if (input.doctorId) appointment.doctorId = input.doctorId;
  if (input.date) appointment.date = input.date;
  if (input.patientNotes) appointment.patientNotes = input.patientNotes;
  if (input.symptomsLog) appointment.symptomsLog = input.symptomsLog;

  let result: unknown;
  try {
    result = await client.workflow.execute(WORKFLOW_TYPE, {
      taskQueue:
        process.env.TEMPORAL_TASK_QUEUE?.trim() || DEFAULT_TASK_QUEUE,
      workflowId,
      workflowExecutionTimeout: WORKFLOW_TIMEOUT,
      args: [{ patientId: auth.userId, appointment }],
    });
  } catch (error) {
    const appError = readWorkflowAppError(error);
    if (appError) throw appError;
    throw error;
  }
  return readWorkflowPayload(result);
}
