import { z } from "zod";

export const appointmentProgressStatuses = [
  "PENDING",
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
] as const;

const medicationSchema = z.object({
  name: z.string(),
  dosage: z.string(),
  timing: z.enum(["BEFORE_MEAL", "AFTER_MEAL"]),
  durationDays: z.number().int().positive(),
});

export const prescriptionRecordSchema = z.object({
  diagnosis: z.string(),
  notes: z.string(),
  medications: z.array(medicationSchema),
  recommendedTests: z.array(z.string()),
  advice: z.string(),
  followUpDate: z.string().optional(),
  issuedBy: z.string(),
  issuedAt: z.union([z.string(), z.date()]),
});

const queueAppointmentSchema = z
  .object({
    id: z.string().optional(),
    _id: z.string().optional(),
    patientId: z.string(),
    date: z.string(),
    startTime: z.string(),
    endTime: z.string(),
    fee: z.number(),
    currency: z.enum(["BDT", "USD"]),
    mode: z.enum(["ONLINE", "IN_PERSON"]),
    status: z.enum(appointmentProgressStatuses),
    attendanceStatus: z.enum(["ATTENDED", "NO_SHOW"]).optional(),
    paymentStatus: z.enum(["PENDING", "PAID", "FAILED", "CANCELLED"]).optional(),
    patient: z
      .object({
        id: z.string(),
        name: z.string(),
        email: z.string(),
        image: z.string().nullable().optional(),
        phoneNumber: z.string().nullable().optional(),
      })
      .nullable(),
    healthLog: z
      .object({
        symptoms: z.string(),
        age: z.number().nullable().optional(),
        gender: z
          .enum(["MALE", "FEMALE", "OTHER", "PREFER_NOT_TO_SAY"])
          .nullable()
          .optional(),
        severity: z.enum(["LOW", "MODERATE", "URGENT"]).optional(),
        recommendedDepartment: z.string().optional(),
        summary: z.string().optional(),
        immediateAdvice: z.string().optional(),
        suggestedDepartment: z.string().optional(),
        reason: z.string().optional(),
        precautionaryAdvice: z.string().optional(),
        disclaimer: z.string().optional(),
        createdAt: z.union([z.string(), z.date()]).optional(),
      })
      .nullable(),
    prescription: prescriptionRecordSchema.nullable().optional(),
  })
  .refine((appointment) => Boolean(appointment.id || appointment._id), {
    message: "Appointment ID is missing.",
  });

export type AppointmentStatus = (typeof appointmentProgressStatuses)[number];
export type PrescriptionRecord = z.infer<typeof prescriptionRecordSchema>;

type ParsedQueueAppointment = z.infer<typeof queueAppointmentSchema>;

export type QueueAppointment = Omit<ParsedQueueAppointment, "id" | "_id"> & {
  id: string;
};

export function parseOperatorQueue(payload: unknown): QueueAppointment[] {
  if (
    typeof payload !== "object" ||
    payload === null ||
    !("appointments" in payload) ||
    !Array.isArray(payload.appointments)
  ) {
    throw new Error("The appointments API returned an unsupported response.");
  }

  const parsed = z.array(queueAppointmentSchema).safeParse(payload.appointments);
  if (!parsed.success) {
    throw new Error("The appointments API returned invalid queue data.");
  }

  return parsed.data.map((appointment) => {
    const {
      id: appointmentId,
      _id: mongoId,
      ...details
    } = appointment;
    const id = appointmentId || mongoId;
    if (!id) {
      throw new Error("The appointments API returned an appointment without an ID.");
    }

    return { ...details, id };
  });
}
