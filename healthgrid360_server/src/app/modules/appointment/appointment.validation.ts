import { z } from "zod";

function getDhakaToday() {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return `${value("year")}-${value("month")}-${value("day")}`;
}

export const createAppointmentValidation = z.object({
  body: z.object({
    slotId: z.string().regex(/^[a-f\d]{24}$/i),
    doctorId: z.string().trim().min(1).max(128).optional(),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    patientNotes: z.string().trim().max(2000).optional(),
    symptomsLog: z.string().trim().max(500).optional(),
  }),
});

export const appointmentIdValidation = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
});

export const operatorAppointmentCancellationValidation =
  appointmentIdValidation;

export const updateAppointmentStatusValidation = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: z.object({ status: z.enum(["CONFIRMED", "IN_PROGRESS", "COMPLETED"]) }),
});

export const appointmentAttendanceValidation = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: z.object({ status: z.enum(["ATTENDED", "NO_SHOW"]) }),
});

export const appointmentRatingValidation = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: z.object({ rating: z.number().int().min(1).max(5) }),
});

const prescriptionMedicationValidation = z.object({
  name: z.string().trim().min(1).max(120),
  dosage: z.string().trim().min(1).max(80),
  timing: z.enum(["BEFORE_MEAL", "AFTER_MEAL"]),
  durationDays: z.number().int().min(1).max(365),
});

export const appointmentPrescriptionValidation = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: z.object({
    diagnosis: z.string().trim().min(1).max(2000),
    notes: z.string().trim().max(4000),
    medications: z.array(prescriptionMedicationValidation).max(20),
    recommendedTests: z.array(z.string().trim().min(1).max(120)).max(30),
    advice: z.string().trim().max(4000),
    followUpDate: z
      .string()
      .trim()
      .optional()
      .transform((value) => value || undefined)
      .refine((value) => {
        if (!value) return true;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
        const date = new Date(`${value}T00:00:00.000Z`);
        return (
          !Number.isNaN(date.getTime()) &&
          date.toISOString().slice(0, 10) === value &&
          value > getDhakaToday()
        );
      }, "Please select a valid future follow-up date."),
  }),
});
