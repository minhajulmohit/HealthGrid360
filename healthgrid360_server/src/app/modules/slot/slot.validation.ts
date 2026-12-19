import { z } from "zod";

const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

const dateSchema = z.string().regex(datePattern).refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}, "Enter a valid calendar date.");

export const getDoctorSlotsValidation = z.object({
  params: z.object({ doctorId: z.string().min(1) }),
});

const slotScheduleSchema = z
  .object({
    date: dateSchema,
    startTime: z.string().regex(timePattern),
    endTime: z.string().regex(timePattern),
    fee: z.number().finite().positive(),
    currency: z.enum(["BDT", "USD"]),
    mode: z.enum(["ONLINE", "IN_PERSON"]),
    capacity: z.number().int().min(1).max(100),
  })
  .refine((value) => value.startTime < value.endTime, {
    path: ["endTime"],
    message: "End time must be later than start time.",
  });

export const createSlotValidation = z.object({ body: slotScheduleSchema });

export const slotIdValidation = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
});

export const updateSlotValidation = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: z.object({ isAvailable: z.boolean() }),
});

export const updateSlotScheduleValidation = z.object({
  params: z.object({ id: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: slotScheduleSchema,
});
