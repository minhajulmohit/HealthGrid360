import { z } from "zod";

export const patientPaymentSchema = z.object({
  id: z.string(),
  appointmentId: z.string(),
  transactionId: z.string(),
  provider: z.enum(["stripe", "sslcommerz"]),
  amount: z.number(),
  currency: z.enum(["USD", "BDT"]),
  status: z.enum([
    "UNPAID",
    "PENDING",
    "PAID",
    "FAILED",
    "CANCELLED",
    "REFUNDED",
  ]),
  createdAt: z.string(),
  serviceCharge: z.number().nullable(),
  patient: z
    .object({
      name: z.string(),
      avatarUrl: z.string().nullable(),
    })
    .nullable(),
  appointment: z
    .object({
      date: z.string(),
      startTime: z.string(),
      endTime: z.string(),
      fee: z.number(),
      currency: z.enum(["USD", "BDT"]),
      mode: z.enum(["ONLINE", "IN_PERSON"]),
      clinicAffiliation: z.string().nullable(),
      doctor: z
        .object({
          name: z.string(),
          avatarUrl: z.string().nullable(),
          specialty: z.string().nullable(),
          bmdcNumber: z.string().nullable().optional(),
          clinicAffiliation: z.string().nullable(),
          location: z.string().nullable(),
        })
        .nullable(),
    })
    .nullable(),
});

export const patientPaymentsResponseSchema = z.object({
  payments: z.array(patientPaymentSchema),
  summary: z.object({
    settledCount: z.number(),
    settledByCurrency: z.array(
      z.object({
        currency: z.string(),
        amount: z.number(),
      }),
    ),
  }),
  activeProvider: z.enum(["stripe", "sslcommerz"]).nullable(),
});

export type PatientPayment = z.infer<typeof patientPaymentSchema>;
export type PatientPaymentsResponse = z.infer<
  typeof patientPaymentsResponseSchema
>;
