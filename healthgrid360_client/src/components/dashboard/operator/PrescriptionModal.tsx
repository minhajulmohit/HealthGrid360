"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  CheckCircle2,
  ClipboardPlus,
  Download,
  LoaderCircle,
  Plus,
  Trash2,
} from "lucide-react";
import { useFieldArray, useForm, type FieldErrors } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api-client";
import {
  prescriptionRecordSchema,
  type PrescriptionRecord,
  type QueueAppointment,
} from "@/lib/operator-queue";

const medicationFormSchema = z.object({
  name: z.string().trim().min(1, "Enter a medicine name.").max(120),
  dosage: z.string().trim().min(1, "Enter the dosage.").max(80),
  timing: z.enum(["BEFORE_MEAL", "AFTER_MEAL"]),
  durationDays: z.coerce
    .number()
    .int("Use a whole number of days.")
    .min(1, "Duration must be at least one day.")
    .max(365, "Duration cannot exceed one year."),
});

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

const followUpDateError = "Please select a valid future follow-up date.";

const prescriptionFormSchema = z.object({
  diagnosis: z.string().trim().min(1, "Enter a clinical diagnosis.").max(2000),
  notes: z.string().trim().max(4000),
  medications: z.array(medicationFormSchema).max(20),
  recommendedTests: z.array(z.string().trim().min(1).max(120)).max(30),
  advice: z.string().trim().max(4000),
  followUpDate: z
    .string()
    .optional()
    .refine((value) => {
      if (!value) return true;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const date = new Date(`${value}T00:00:00.000Z`);
      return (
        !Number.isNaN(date.getTime()) &&
        date.toISOString().slice(0, 10) === value &&
        value > getDhakaToday()
      );
    }, followUpDateError),
});

type PrescriptionFormInput = z.input<typeof prescriptionFormSchema>;
type PrescriptionFormValues = z.output<typeof prescriptionFormSchema>;
type PrescriptionTab = "diagnosis" | "medications" | "advice";

type PrescriptionModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  appointment: QueueAppointment | null;
  doctorName: string;
  onIssued: (appointmentId: string, prescription: PrescriptionRecord) => void;
};

const defaultValues: PrescriptionFormInput = {
  diagnosis: "",
  notes: "",
  medications: [],
  recommendedTests: [],
  advice: "",
  followUpDate: "",
};

function getApiMessage(payload: unknown, fallback: string) {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "message" in payload &&
    typeof payload.message === "string"
  ) {
    const message = payload.message
      .replace(/^body\.followUpDate:\s*/i, "")
      .trim();
    return message || fallback;
  }
  return fallback;
}

function FieldError({ children }: { children?: string }) {
  if (!children) return null;
  return <p className="mt-1 text-xs text-rose-600 dark:text-rose-400">{children}</p>;
}

function formatIssuedAt(value: string | Date) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date not available";
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function PrescriptionModal({
  open,
  onOpenChange,
  appointment,
  doctorName,
  onIssued,
}: PrescriptionModalProps) {
  const [activeTab] = useState<PrescriptionTab>("diagnosis");
  const [issuedPrescription, setIssuedPrescription] =
    useState<PrescriptionRecord | null>(appointment?.prescription ?? null);
  const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<PrescriptionFormInput, unknown, PrescriptionFormValues>({
    resolver: zodResolver(prescriptionFormSchema),
    defaultValues,
  });
  const { fields, append, remove } = useFieldArray({
    control,
    name: "medications",
  });

  async function issuePrescription(values: PrescriptionFormValues) {
    if (!appointment) return;

    try {
      const response = await apiFetch(
        `/api/appointments/${encodeURIComponent(appointment.id)}/prescription`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...values,
            followUpDate: values.followUpDate?.trim() || undefined,
          }),
        },
      );
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          getApiMessage(payload, `Could not issue prescription (HTTP ${response.status}).`),
        );
      }

      const appointmentPayload =
        typeof payload === "object" && payload !== null && "appointment" in payload
          ? payload.appointment
          : null;
      const recordPayload =
        typeof appointmentPayload === "object" &&
        appointmentPayload !== null &&
        "prescription" in appointmentPayload
          ? appointmentPayload.prescription
          : null;
      const parsed = prescriptionRecordSchema.safeParse(recordPayload);
      if (!parsed.success) {
        throw new Error("The server saved the prescription but returned invalid receipt data.");
      }

      setIssuedPrescription(parsed.data);
      onIssued(appointment.id, parsed.data);
      toast.success("Prescription issued successfully!");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not issue this prescription. Please try again.",
      );
    }
  }

  function showValidationToast(formErrors: FieldErrors<PrescriptionFormInput>) {
    const followUpMessage = formErrors.followUpDate?.message;
    if (followUpMessage) toast.error(followUpMessage);
  }

  const patientName =
    appointment?.patient?.name || "Patient profile unavailable";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        {issuedPrescription ? (
          <div className="space-y-5">
            <div className="flex items-start gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300">
                <CheckCircle2 className="size-5" aria-hidden="true" />
              </div>
              <div>
                <DialogTitle>Digital prescription issued</DialogTitle>
                <DialogDescription className="mt-1">
                  The signed-in operator saved this prescription to the appointment.
                </DialogDescription>
              </div>
            </div>

            <article
              data-print-prescription
              className="rounded-2xl border border-slate-200 bg-white p-5 text-slate-900 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 sm:p-7"
            >
              <header className="flex flex-col justify-between gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-start dark:border-slate-700">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">
                    HealthGrid 360 · Digital prescription
                  </p>
                  <h3 className="mt-2 text-xl font-semibold">{issuedPrescription.diagnosis}</h3>
                </div>
                <Badge
                  variant="outline"
                  className="w-fit border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                >
                  Issued
                </Badge>
              </header>

              <dl className="grid gap-3 border-b border-slate-200 py-4 text-sm sm:grid-cols-2 dark:border-slate-700">
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Patient</dt>
                  <dd className="mt-1 font-medium">{patientName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Prescribed by</dt>
                  <dd className="mt-1 font-medium">{doctorName}</dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Consultation</dt>
                  <dd className="mt-1 font-medium">
                    {appointment?.date} · {appointment?.startTime}–{appointment?.endTime}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-500 dark:text-slate-400">Issued</dt>
                  <dd className="mt-1 font-medium">
                    {formatIssuedAt(issuedPrescription.issuedAt)}
                  </dd>
                </div>
              </dl>

              {issuedPrescription.notes && (
                <section className="border-b border-slate-200 py-4 dark:border-slate-700">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Clinical notes
                  </h4>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-6">
                    {issuedPrescription.notes}
                  </p>
                </section>
              )}

              <section className="border-b border-slate-200 py-4 dark:border-slate-700">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Medication
                </h4>
                {issuedPrescription.medications.length > 0 ? (
                  <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                    {issuedPrescription.medications.map((medicine, index) => (
                      <li
                        key={`${medicine.name}-${index}`}
                        className="flex flex-col justify-between gap-1 py-2 text-sm sm:flex-row"
                      >
                        <span className="font-medium">
                          {medicine.name} · {medicine.dosage}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400">
                          {medicine.timing === "BEFORE_MEAL"
                            ? "Before meal"
                            : "After meal"}{" "}
                          · {medicine.durationDays} days
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                    No medication prescribed.
                  </p>
                )}
              </section>

              {(issuedPrescription.recommendedTests.length > 0 ||
                issuedPrescription.advice ||
                issuedPrescription.followUpDate) && (
                <section className="py-4">
                  <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    Tests &amp; advice
                  </h4>
                  {issuedPrescription.recommendedTests.length > 0 && (
                    <p className="mt-2 text-sm">
                      Recommended tests: {issuedPrescription.recommendedTests.join(", ")}
                    </p>
                  )}
                  {issuedPrescription.advice && (
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6">
                      {issuedPrescription.advice}
                    </p>
                  )}
                  {issuedPrescription.followUpDate && (
                    <p className="mt-2 text-sm">
                      Follow-up: {issuedPrescription.followUpDate}
                    </p>
                  )}
                </section>
              )}
            </article>

            <div className="flex flex-col-reverse justify-end gap-2 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Close
              </Button>
              <Button
                type="button"
                onClick={() => window.print()}
                className="gap-2 bg-teal-700 text-white hover:bg-teal-600 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              >
                <Download className="size-4" aria-hidden="true" />
                Print / Save as PDF
              </Button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex items-start gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-400/20 dark:bg-violet-400/10 dark:text-violet-300">
                <ClipboardPlus className="size-5" aria-hidden="true" />
              </div>
              <div>
                <DialogTitle>Prescription &amp; consultation notes</DialogTitle>
                <DialogDescription className="mt-1">
                  For {patientName}. The prescription is saved to this appointment.
                </DialogDescription>
              </div>
            </div>

            <form
              onSubmit={handleSubmit(issuePrescription, showValidationToast)}
              className="mt-5 space-y-4"
              noValidate
            >
              <Tabs
                defaultValue={activeTab}
              >
                <TabsList aria-label="Prescription sections">
                  <TabsTab value="diagnosis">Diagnosis &amp; notes</TabsTab>
                  <TabsTab value="medications">Medications</TabsTab>
                  <TabsTab value="advice">Tests &amp; advice</TabsTab>
                </TabsList>

                <TabsPanel value="diagnosis" className="space-y-4 pt-5">
                  <label className="block space-y-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
                    Clinical diagnosis
                    <Textarea
                      rows={3}
                      placeholder="Enter your clinical diagnosis"
                      aria-invalid={Boolean(errors.diagnosis)}
                      {...register("diagnosis")}
                    />
                    <FieldError>{errors.diagnosis?.message}</FieldError>
                  </label>
                  <label className="block space-y-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
                    Doctor notes
                    <Textarea
                      rows={5}
                      placeholder="Document consultation findings and notes"
                      aria-invalid={Boolean(errors.notes)}
                      {...register("notes")}
                    />
                    <FieldError>{errors.notes?.message}</FieldError>
                  </label>
                </TabsPanel>

                <TabsPanel value="medications" className="space-y-4 pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Rx medication list
                      </h3>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        Add only medications appropriate to your clinical judgment.
                      </p>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={fields.length >= 20}
                      onClick={() =>
                        append({
                          name: "",
                          dosage: "",
                          timing: "AFTER_MEAL",
                          durationDays: 5,
                        })
                      }
                      className="gap-1.5"
                    >
                      <Plus className="size-3.5" aria-hidden="true" />
                      Add medicine
                    </Button>
                  </div>

                  {fields.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      No medication added. You can issue notes without medication.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {fields.map((field, index) => (
                        <div
                          key={field.id}
                          className="grid gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-800 sm:grid-cols-2"
                        >
                          <label className="space-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                            Medicine name
                            <Input
                              placeholder="Medicine"
                              aria-invalid={Boolean(errors.medications?.[index]?.name)}
                              {...register(`medications.${index}.name`)}
                            />
                            <FieldError>
                              {errors.medications?.[index]?.name?.message}
                            </FieldError>
                          </label>
                          <label className="space-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                            Dosage
                            <Input
                              placeholder="e.g. 1-0-1"
                              aria-invalid={Boolean(errors.medications?.[index]?.dosage)}
                              {...register(`medications.${index}.dosage`)}
                            />
                            <FieldError>
                              {errors.medications?.[index]?.dosage?.message}
                            </FieldError>
                          </label>
                          <label className="space-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                            Timing
                            <Select {...register(`medications.${index}.timing`)}>
                              <option value="BEFORE_MEAL">Before meal</option>
                              <option value="AFTER_MEAL">After meal</option>
                            </Select>
                          </label>
                          <div className="flex items-end gap-2">
                            <label className="flex-1 space-y-1 text-xs font-medium text-slate-600 dark:text-slate-300">
                              Duration (days)
                              <Input
                                type="number"
                                min={1}
                                max={365}
                                step={1}
                                inputMode="numeric"
                                aria-invalid={Boolean(
                                  errors.medications?.[index]?.durationDays,
                                )}
                                {...register(`medications.${index}.durationDays`)}
                              />
                              <FieldError>
                                {errors.medications?.[index]?.durationDays?.message}
                              </FieldError>
                            </label>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              aria-label={`Remove medication ${index + 1}`}
                              onClick={() => remove(index)}
                              className="mb-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                            >
                              <Trash2 className="size-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </TabsPanel>

                <TabsPanel value="advice" className="space-y-4 pt-5">
                  <fieldset className="space-y-2">
                    <legend className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Recommended tests
                    </legend>
                    <div className="flex flex-wrap gap-3">
                      {["Blood test", "ECG"].map((test) => (
                        <label
                          key={test}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 dark:border-slate-800 dark:text-slate-300"
                        >
                          <input
                            type="checkbox"
                            value={test}
                            className="size-4 accent-teal-600"
                            {...register("recommendedTests")}
                          />
                          {test}
                        </label>
                      ))}
                    </div>
                  </fieldset>
                  <label className="block space-y-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
                    Advice
                    <Textarea
                      rows={4}
                      placeholder="Provide care instructions and recommendations"
                      aria-invalid={Boolean(errors.advice)}
                      {...register("advice")}
                    />
                    <FieldError>{errors.advice?.message}</FieldError>
                  </label>
                  <label className="block max-w-xs space-y-1.5 text-sm font-medium text-slate-700 dark:text-slate-300">
                    Follow-up date
                    <Input
                      type="date"
                      aria-invalid={Boolean(errors.followUpDate)}
                      {...register("followUpDate")}
                    />
                    <FieldError>{errors.followUpDate?.message}</FieldError>
                  </label>
                </TabsPanel>
              </Tabs>

              <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting || !appointment}
                  className="gap-2 bg-teal-700 text-white hover:bg-teal-600 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                >
                  {isSubmitting ? (
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <CheckCircle2 className="size-4" aria-hidden="true" />
                  )}
                  {isSubmitting
                    ? "Issuing prescription…"
                    : "Issue Digital Prescription"}
                </Button>
              </div>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
