import mongoose, { Schema } from "mongoose";
import type { AppointmentDocument } from "./appointment.interface.js";

const prescriptionMedicationSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    dosage: { type: String, required: true, trim: true, maxlength: 80 },
    timing: {
      type: String,
      enum: ["BEFORE_MEAL", "AFTER_MEAL"],
      required: true,
    },
    durationDays: { type: Number, required: true, min: 1, max: 365 },
  },
  { _id: false },
);

const prescriptionSchema = new Schema(
  {
    diagnosis: { type: String, required: true, trim: true, maxlength: 2000 },
    notes: { type: String, trim: true, maxlength: 4000, default: "" },
    medications: { type: [prescriptionMedicationSchema], default: [] },
    recommendedTests: {
      type: [{ type: String, trim: true, maxlength: 120 }],
      default: [],
    },
    advice: { type: String, trim: true, maxlength: 4000, default: "" },
    followUpDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/ },
    issuedBy: { type: String, required: true },
    issuedAt: { type: Date, required: true },
  },
  { _id: false },
);

const appointmentSchema = new Schema<AppointmentDocument>(
  {
    patientId: { type: String, required: true },
    slotId: {
      type: Schema.Types.ObjectId,
      ref: "Slot",
      required: true,
    },
    doctorId: { type: String, required: true },
    doctorName: { type: String, default: "" },
    clinicAffiliation: { type: String, default: "" },
    date: { type: String, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    fee: { type: Number, required: true, min: 0.01 },
    currency: {
      type: String,
      enum: ["USD"],
      required: true,
      default: "USD",
    },
    mode: { type: String, enum: ["ONLINE", "IN_PERSON"], required: true },
    patientNotes: { type: String, trim: true, maxlength: 2000, default: "" },
    symptomsLog: { type: String, trim: true, maxlength: 500, default: "" },
    status: {
      type: String,
      enum: ["PENDING", "CONFIRMED", "IN_PROGRESS", "COMPLETED", "CANCELLED"],
      default: "PENDING",
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ["UNPAID", "PENDING", "PAID", "FAILED", "CANCELLED"],
      default: "UNPAID",
      required: false,
    },
    attendanceStatus: {
      type: String,
      enum: ["ATTENDED", "NO_SHOW"],
      default: undefined,
    },
    patientRating: { type: Number, min: 1, max: 5, default: undefined },
    patientRatedAt: { type: Date, default: undefined },
    transactionId: {
      type: String,
      trim: true,
      unique: true,
      sparse: true,
    },
    stripeSessionId: {
      type: String,
      trim: true,
      index: true,
      sparse: true,
    },
    prescription: { type: prescriptionSchema, default: undefined },
  },
  { timestamps: true, autoIndex: false },
);

appointmentSchema.pre("validate", function () {
  if (
    this.isModified("patientRating") &&
    this.patientRating !== undefined &&
    this.status !== "COMPLETED"
  ) {
    this.invalidate(
      "patientRating",
      "Only completed appointments can be rated.",
    );
  }
});

appointmentSchema.pre("findOneAndUpdate", async function () {
  const update = this.getUpdate();
  if (!update || Array.isArray(update)) return;

  const updateRecord = update as Record<string, unknown>;
  const set = (updateRecord.$set as Record<string, unknown> | undefined) ??
    updateRecord;
  if (set.patientRating === undefined && set.patientRatedAt === undefined) {
    return;
  }

  if (set.status !== undefined) {
    if (set.status !== "COMPLETED") {
      throw new Error("Only completed appointments can be rated.");
    }
    return;
  }

  const filter = this.getFilter() as Record<string, unknown>;
  if (filter.status === "COMPLETED") return;

  const current = (await this.model
    .findOne(this.getFilter())
    .select("status")
    .lean()) as { status?: string } | null;
  if (current && current.status !== "COMPLETED") {
    throw new Error("Only completed appointments can be rated.");
  }
});

appointmentSchema.index({ patientId: 1, slotId: 1 }, { unique: true });
appointmentSchema.index({ doctorId: 1, date: 1, slotId: 1 });
appointmentSchema.index({ doctorId: 1, status: 1, date: 1, startTime: 1 });
appointmentSchema.index(
  { doctorId: 1, date: 1, startTime: 1 },
  {
    name: "unique_active_doctor_appointment_time",
    unique: true,
    partialFilterExpression: {
      status: {
        $in: ["PENDING", "CONFIRMED", "IN_PROGRESS", "COMPLETED"],
      },
    },
  },
);
appointmentSchema.index({ patientId: 1, createdAt: -1 });

export const AppointmentModel =
  mongoose.models.Appointment ||
  mongoose.model<AppointmentDocument>("Appointment", appointmentSchema);
