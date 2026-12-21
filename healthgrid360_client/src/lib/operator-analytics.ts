import { z } from "zod";

export const analyticsTransactionSchema = z.object({
  id: z.string(),
  transactionId: z.string(),
  patientId: z.string(),
  patientName: z.string(),
  patientImage: z.string().nullable(),
  mode: z.enum(["ONLINE", "IN_PERSON"]),
  provider: z.enum(["sslcommerz", "stripe"]),
  amount: z.number(),
  currency: z.string(),
  status: z.enum(["PENDING", "PAID", "FAILED", "CANCELLED"]),
  createdAt: z.string(),
  appointmentDate: z.string(),
  startTime: z.string(),
  endTime: z.string(),
});

export const operatorAnalyticsSchema = z.object({
  range: z.object({ fromDate: z.string(), toDate: z.string() }),
  metrics: z.object({
    grossRevenue: z.array(
      z.object({ currency: z.string(), amount: z.number() }),
    ),
    previousGrossRevenue: z.array(
      z.object({ currency: z.string(), amount: z.number() }),
    ),
    revenueChangePercent: z.number().nullable(),
    totalAppointmentVolume: z.number(),
    completedConsultations: z.number(),
    averageCompletedFeeBdt: z.number(),
    averagePatientRating: z.number().nullable(),
    patientRatingCount: z.number(),
    escrowAwaitingCompletion: z.array(
      z.object({ currency: z.string(), amount: z.number() }),
    ),
    upcomingBookedSlots: z.number(),
    repeatRatePercent: z.number(),
    repeatRateChangePoints: z.number(),
    uniquePatients: z.number(),
    repeatPatients: z.number(),
  }),
  revenueTrend: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      revenue: z.number(),
      revenueByCurrency: z.object({
        BDT: z.number(),
        USD: z.number(),
      }),
      consultations: z.number(),
    }),
  ),
  revenueByMode: z.array(
    z.object({
      mode: z.enum(["ONLINE", "IN_PERSON"]),
      revenue: z.number(),
    }),
  ),
  slotEfficiency: z.array(
    z.object({
      key: z.string(),
      label: z.string(),
      appointments: z.number(),
      capacity: z.number(),
      booked: z.number(),
      efficiencyPercent: z.number(),
    }),
  ),
  transactions: z.array(analyticsTransactionSchema),
});

export type AnalyticsTransaction = z.infer<
  typeof analyticsTransactionSchema
>;
export type OperatorAnalytics = z.infer<typeof operatorAnalyticsSchema>;
