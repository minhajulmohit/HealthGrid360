"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CalendarX,
  Check,
  Clock3,
  CreditCard,
  Download,
  FileText,
  LoaderCircle,
  MapPin,
  MoreVertical,
  RefreshCw,
  Search,
  Star,
  Stethoscope,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTab } from "@/components/ui/tabs";
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import { getDashboardHomePath } from "@/lib/dashboard-routes";
import { downloadPaymentInvoicePdf } from "@/lib/pdf/invoiceGenerator";
import type { PatientPayment } from "@/lib/patient-payments";
import { formatCurrency } from "@/lib/utils/formatCurrency";

const appointmentStatusSchema = z.enum([
  "PENDING",
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
  "CANCELLED",
]);

const prescriptionSchema = z.object({
  diagnosis: z.string(),
  notes: z.string().optional(),
  medications: z.array(
    z.object({
      name: z.string(),
      dosage: z.string(),
      timing: z.enum(["BEFORE_MEAL", "AFTER_MEAL"]),
      durationDays: z.number(),
    }),
  ),
  recommendedTests: z.array(z.string()),
  advice: z.string().optional(),
  followUpDate: z.string().optional(),
  issuedAt: z.string().optional(),
});

const appointmentSchema = z
  .object({
    id: z.string().optional(),
    _id: z.string().optional(),
    doctorId: z.string(),
    doctorName: z.string(),
    clinicAffiliation: z.string().optional(),
    date: z.string(),
    startTime: z.string(),
    endTime: z.string(),
    fee: z.number(),
    currency: z.literal("USD"),
    mode: z.enum(["ONLINE", "IN_PERSON"]),
    status: appointmentStatusSchema,
    patientRating: z.number().int().min(1).max(5).optional(),
    paymentStatus: z
      .enum(["UNPAID", "PENDING", "PAID", "FAILED", "CANCELLED"])
      .optional(),
    transactionId: z.string().nullable().optional(),
    videoRoomUrl: z.string().nullable().optional(),
    createdAt: z.string().optional(),
    doctor: z
      .object({
        name: z.string(),
        avatarUrl: z.string().nullable().optional(),
        specialty: z.string().optional(),
        degrees: z.string().optional(),
        bmdcNumber: z.string().nullable().optional(),
        clinicAffiliation: z.string().optional(),
        location: z.string().optional(),
      })
      .optional(),
    prescription: prescriptionSchema.nullable().optional(),
  })
  .refine((appointment) => Boolean(appointment.id || appointment._id), {
    message: "Appointment id is missing.",
  })
  .transform(({ id, _id, ...appointment }) => ({
    ...appointment,
    id: id ?? _id ?? "",
  }));

const appointmentResponseSchema = z.object({
  appointments: z.array(appointmentSchema),
});

type Appointment = z.infer<typeof appointmentSchema>;
type AppointmentStatus = z.infer<typeof appointmentStatusSchema>;
type TabFilter =
  | "ALL"
  | "UPCOMING"
  | "UNPAID"
  | "COMPLETED"
  | "CANCELLED";

const TAB_FILTERS: { value: TabFilter; label: string }[] = [
  { value: "ALL", label: "All Appointments" },
  { value: "UPCOMING", label: "Upcoming" },
  { value: "UNPAID", label: "Unpaid" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

const STATUS_BADGE_CONFIG: Record<
  AppointmentStatus,
  { label: string; emoji: string; className: string }
> = {
  CONFIRMED: {
    label: "CONFIRMED",
    emoji: "🟢",
    className:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  PENDING: {
    label: "PENDING",
    emoji: "🟡",
    className:
      "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300",
  },
  IN_PROGRESS: {
    label: "IN PROGRESS",
    emoji: "🟢",
    className:
      "border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-500/35 dark:bg-teal-500/15 dark:text-teal-300",
  },
  COMPLETED: {
    label: "COMPLETED",
    emoji: "🔵",
    className:
      "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300",
  },
  CANCELLED: {
    label: "CANCELLED",
    emoji: "🔴",
    className:
      "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300",
  },
};

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiFetchError) return error.message;
  return error instanceof Error
    ? error.message
    : "Something went wrong while loading your appointments.";
}

async function getResponseError(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (
    typeof body === "object" &&
    body !== null &&
    "message" in body &&
    typeof body.message === "string"
  ) {
    return body.message;
  }
  return `Request failed (${response.status}). Please try again.`;
}

function formatDate(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatTime(value: string): string {
  const [hours, minutes] = value.split(":").map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return value;
  const date = new Date(2000, 0, 1, hours, minutes);
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function getInitials(name: string): string {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "DR"
  );
}

function getSafeVideoUrl(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function toInvoicePayload(
  appointment: Appointment,
  patientName: string,
): PatientPayment {
  return {
    id: appointment.id,
    appointmentId: appointment.id,
    transactionId:
      appointment.transactionId || `TXN-${appointment.id.slice(-8).toUpperCase()}`,
    provider: "stripe",
    amount: appointment.fee,
    currency: appointment.currency,
    status: appointment.paymentStatus === "PAID" ? "PAID" : "UNPAID",
    createdAt: appointment.createdAt || `${appointment.date}T00:00:00.000Z`,
    serviceCharge: null,
    patient: {
      name: patientName,
      avatarUrl: null,
    },
    appointment: {
      date: appointment.date,
      startTime: appointment.startTime,
      endTime: appointment.endTime,
      fee: appointment.fee,
      currency: appointment.currency,
      mode: appointment.mode,
      clinicAffiliation:
        appointment.doctor?.clinicAffiliation ||
        appointment.clinicAffiliation ||
        null,
      doctor: {
        name: appointment.doctor?.name || appointment.doctorName,
        avatarUrl: appointment.doctor?.avatarUrl ?? null,
        specialty: appointment.doctor?.specialty ?? null,
        bmdcNumber: appointment.doctor?.bmdcNumber ?? null,
        clinicAffiliation:
          appointment.doctor?.clinicAffiliation ||
          appointment.clinicAffiliation ||
          null,
        location: appointment.doctor?.location ?? null,
      },
    },
  };
}

function AppointmentSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading appointments"
      className="grid gap-4 lg:grid-cols-2"
    >
      {Array.from({ length: 4 }, (_, index) => (
        <Card
          key={index}
          className="gap-0 rounded-2xl border border-slate-200 bg-white/90 py-0 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60"
        >
          <CardHeader className="flex-row items-center gap-4 p-5">
            <Skeleton className="size-14 shrink-0 rounded-full bg-slate-200 dark:bg-slate-800" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-40 max-w-full bg-slate-200 dark:bg-slate-800" />
              <Skeleton className="h-3 w-28 max-w-full bg-slate-200 dark:bg-slate-800" />
            </div>
            <Skeleton className="h-6 w-24 rounded-full bg-slate-200 dark:bg-slate-800" />
          </CardHeader>
          <CardContent className="space-y-4 p-5 pt-0">
            <Skeleton className="h-16 w-full rounded-xl bg-slate-200 dark:bg-slate-800" />
            <Skeleton className="h-10 w-full rounded-lg bg-slate-200 dark:bg-slate-800" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function PrescriptionDialog({
  appointment,
  onClose,
}: {
  appointment: Appointment | null;
  onClose: () => void;
}) {
  const prescription = appointment?.prescription;

  return (
    <Dialog
      open={Boolean(appointment)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-2xl">
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <DialogTitle>Prescription &amp; Consultation Summary</DialogTitle>
            <DialogDescription>
              {appointment
                ? `With ${appointment.doctor?.name || appointment.doctorName} · ${formatDate(appointment.date)}`
                : "Prescription details"}
            </DialogDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close prescription"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </Button>
        </div>

        {prescription ? (
          <div className="mt-5 space-y-5">
            <section className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
              <h3 className="text-sm font-semibold">Diagnosis</h3>
              <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                {prescription.diagnosis}
              </p>
            </section>

            {prescription.medications.length > 0 && (
              <section>
                <h3 className="text-sm font-semibold">Medications</h3>
                <ul className="mt-2 divide-y divide-border rounded-xl border border-border">
                  {prescription.medications.map((medication, index) => (
                    <li
                      key={`${medication.name}-${index}`}
                      className="flex flex-col gap-1 p-3 text-sm sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div>
                        <p className="font-medium">{medication.name}</p>
                        <p className="text-muted-foreground">
                          {medication.dosage}
                        </p>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {medication.timing === "BEFORE_MEAL"
                          ? "Before meals"
                          : "After meals"}{" "}
                        · {medication.durationDays} days
                      </p>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {prescription.recommendedTests.length > 0 && (
              <section>
                <h3 className="text-sm font-semibold">Recommended tests</h3>
                <ul className="mt-2 list-inside list-disc space-y-1 text-sm text-muted-foreground">
                  {prescription.recommendedTests.map((test, index) => (
                    <li key={`${test}-${index}`}>{test}</li>
                  ))}
                </ul>
              </section>
            )}

            {prescription.notes && (
              <section>
                <h3 className="text-sm font-semibold">Doctor&apos;s notes</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                  {prescription.notes}
                </p>
              </section>
            )}

            {prescription.advice && (
              <section>
                <h3 className="text-sm font-semibold">Advice</h3>
                <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">
                  {prescription.advice}
                </p>
              </section>
            )}

            <div className="flex flex-wrap justify-between gap-3 border-t border-border pt-4 text-xs text-muted-foreground">
              <span>
                Follow-up:{" "}
                {prescription.followUpDate
                  ? formatDate(prescription.followUpDate)
                  : "Not specified"}
              </span>
              {prescription.issuedAt && (
                <span>Issued {formatDate(prescription.issuedAt.slice(0, 10))}</span>
              )}
            </div>
          </div>
        ) : (
          <div className="mt-5 rounded-xl border border-dashed border-border p-6 text-center">
            <FileText
              className="mx-auto size-8 text-muted-foreground"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm font-medium">
              Prescription not available yet
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              Your specialist has not published a digital prescription for this
              visit yet.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function RatingDialog({
  appointment,
  rating,
  isSubmitting,
  onRatingChange,
  onSubmit,
  onClose,
}: {
  appointment: Appointment | null;
  rating: number;
  isSubmitting: boolean;
  onRatingChange: (rating: number) => void;
  onSubmit: () => void;
  onClose: () => void;
}) {
  const doctorName =
    appointment?.doctor?.name || appointment?.doctorName || "your specialist";

  return (
    <Dialog
      open={Boolean(appointment)}
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <DialogContent className="max-w-md">
        <div className="space-y-2">
          <DialogTitle>Rate your consultation</DialogTitle>
          <DialogDescription>
            Share your experience with {doctorName}.
          </DialogDescription>
        </div>
        <div
          className="mt-5 flex justify-center gap-2"
          role="radiogroup"
          aria-label="Consultation rating"
        >
          {[1, 2, 3, 4, 5].map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={rating === value}
              onClick={() => onRatingChange(value)}
              className="rounded-lg p-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <Star
                className={`size-8 ${
                  value <= rating
                    ? "fill-amber-400 text-amber-400"
                    : "text-slate-300 dark:text-slate-600"
                }`}
                aria-hidden="true"
              />
              <span className="sr-only">{value} star{value === 1 ? "" : "s"}</span>
            </button>
          ))}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
            Later
          </Button>
          <Button type="button" disabled={isSubmitting} onClick={onSubmit}>
            {isSubmitting ? (
              <LoaderCircle className="mr-2 size-4 animate-spin" aria-hidden="true" />
            ) : (
              <Star className="mr-2 size-4" aria-hidden="true" />
            )}
            {isSubmitting ? "Submitting..." : "Submit Rating"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CancelAppointmentDialog({
  appointment,
  isCancelling,
  onConfirm,
  onClose,
}: {
  appointment: Appointment | null;
  isCancelling: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const doctorName =
    appointment?.doctor?.name || appointment?.doctorName || "this doctor";

  return (
    <Dialog
      open={Boolean(appointment)}
      onOpenChange={(open) => {
        if (!open && !isCancelling) onClose();
      }}
    >
      <DialogContent className="max-w-md">
        <div className="space-y-2">
          <DialogTitle>Cancel Appointment?</DialogTitle>
          <DialogDescription>
            Are you sure you want to cancel your scheduled visit with{" "}
            <span className="font-medium text-foreground">{doctorName}</span>
            {appointment
              ? ` on ${formatDate(appointment.date)} at ${formatTime(appointment.startTime)}`
              : ""}
            ? This action cannot be undone.
          </DialogDescription>
        </div>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={isCancelling}
            onClick={onClose}
          >
            Keep Appointment
          </Button>
          <Button
            type="button"
            disabled={isCancelling}
            onClick={onConfirm}
            className="gap-2 bg-rose-600 text-white hover:bg-rose-500"
          >
            {isCancelling ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <X className="size-4" aria-hidden="true" />
            )}
            <span>{isCancelling ? "Cancelling..." : "Confirm Cancel"}</span>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function VideoMeetingDialog({
  appointment,
  onClose,
}: {
  appointment: Appointment | null;
  onClose: () => void;
}) {
  const doctorName =
    appointment?.doctor?.name || appointment?.doctorName || "your specialist";

  return (
    <Dialog
      open={Boolean(appointment)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-md">
        <div className="space-y-2">
          <DialogTitle className="flex items-center gap-2">
            <Video className="size-5 text-cyan-600 dark:text-cyan-400" />
            Telehealth Video Room
          </DialogTitle>
          <DialogDescription>
            Your consultation with{" "}
            <span className="font-medium text-foreground">{doctorName}</span>{" "}
            is scheduled for{" "}
            {appointment
              ? `${formatDate(appointment.date)} at ${formatTime(appointment.startTime)}`
              : "this slot"}
            . The secure WebRTC meeting link will activate when the doctor opens
            the room.
          </DialogDescription>
        </div>

        <div className="mt-5 flex justify-end">
          <Button type="button" onClick={onClose}>
            Got it
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PatientAppointmentsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sessionIdParam = searchParams.get("session_id")?.trim() || null;
  const statusParam = searchParams.get("status")?.trim().toLowerCase() || null;
  const handledRedirectRef = useRef<string | null>(null);

  const { data: session, isPending: sessionPending } = useSession();
  const role = session?.user?.role;
  const isPatient = role === "PATIENT";

  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerifyingStripe, setIsVerifyingStripe] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [tabFilter, setTabFilter] = useState<TabFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [payingId, setPayingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Appointment | null>(null);
  const [ratingTarget, setRatingTarget] = useState<Appointment | null>(null);
  const [ratingValue, setRatingValue] = useState(5);
  const [isSubmittingRating, setIsSubmittingRating] = useState(false);
  const [prescriptionAppointment, setPrescriptionAppointment] =
    useState<Appointment | null>(null);
  const [videoInfoAppointment, setVideoInfoAppointment] =
    useState<Appointment | null>(null);
  const [retryAttempt, setRetryAttempt] = useState(0);

  const loadAppointments = useCallback(
    async (showLoading = true, signal?: AbortSignal) => {
      if (showLoading) setIsLoading(true);
      setLoadError(null);
      try {
        let response = await apiFetch("/api/patient/appointments", { signal });
        if (response.status === 404) {
          response = await apiFetch("/api/appointments/my-appointments", {
            signal,
          });
        }
        if (!response.ok) {
          throw new Error(await getResponseError(response));
        }

        const payload: unknown = await response.json();
        const result = appointmentResponseSchema.safeParse(payload);
        if (!result.success) {
          throw new Error(
            "The appointments response was invalid. Please refresh and try again.",
          );
        }
        setAppointments(result.data.appointments);
      } catch (error) {
        if (signal?.aborted) return;
        setLoadError(getErrorMessage(error));
      } finally {
        if (showLoading && !signal?.aborted) setIsLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (sessionPending) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    if (!isPatient) {
      router.replace(getDashboardHomePath(role) || "/login");
    }
  }, [isPatient, role, router, session, sessionPending]);

  // Real-time Stripe Session Sync (?status=success&session_id=...)
  useEffect(() => {
    if (sessionPending || !isPatient) return;
    const redirectKey = `${statusParam ?? ""}:${sessionIdParam ?? ""}`;
    if (!statusParam && !sessionIdParam) return;
    if (handledRedirectRef.current === redirectKey) return;
    handledRedirectRef.current = redirectKey;

    if (statusParam === "cancelled" && !sessionIdParam) {
      toast.info(
        "Stripe checkout was cancelled. Complete payment to confirm your appointment.",
      );
      router.replace(pathname || "/dashboard/patient/appointments");
      return;
    }

    if (!sessionIdParam) return;
    let cancelled = false;
    async function verifyRedirectPayment() {
      setIsVerifyingStripe(true);
      try {
        const response = await apiFetch(
          `/api/payments/verify-stripe?session_id=${encodeURIComponent(sessionIdParam!)}`,
        );
        if (!response.ok) {
          throw new Error(await getResponseError(response));
        }
        if (!cancelled) {
          toast.success("Appointment Confirmed & Paid Successfully!");
          await loadAppointments(false);
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(getErrorMessage(error));
        }
      } finally {
        if (!cancelled) {
          setIsVerifyingStripe(false);
          router.replace(pathname || "/dashboard/patient/appointments");
        }
      }
    }

    void verifyRedirectPayment();
    return () => {
      cancelled = true;
    };
  }, [
    isPatient,
    loadAppointments,
    pathname,
    router,
    sessionIdParam,
    sessionPending,
    statusParam,
  ]);

  useEffect(() => {
    if (sessionPending || !isPatient) return;
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => void loadAppointments(true, controller.signal),
      0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isPatient, loadAppointments, retryAttempt, sessionPending]);

  const counts = useMemo(() => {
    const values: Record<TabFilter, number> = {
      ALL: appointments.length,
      UPCOMING: 0,
      UNPAID: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    };
    for (const appointment of appointments) {
      if (
        appointment.status !== "CANCELLED" &&
        (appointment.paymentStatus === "UNPAID" ||
          appointment.paymentStatus === "PENDING")
      ) {
        values.UNPAID += 1;
      }
      if (
        appointment.paymentStatus === "PAID" &&
        (appointment.status === "CONFIRMED" ||
          appointment.status === "IN_PROGRESS")
      ) {
        values.UPCOMING += 1;
      } else if (appointment.status === "COMPLETED") {
        values.COMPLETED += 1;
      } else if (appointment.status === "CANCELLED") {
        values.CANCELLED += 1;
      }
    }
    return values;
  }, [appointments]);

  const filteredAppointments = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLocaleLowerCase();

    return appointments.filter((appointment) => {
      const matchesTab =
        tabFilter === "ALL" ||
        (tabFilter === "UPCOMING" &&
          appointment.paymentStatus === "PAID" &&
          (appointment.status === "CONFIRMED" ||
            appointment.status === "IN_PROGRESS")) ||
        (tabFilter === "UNPAID" &&
          appointment.status !== "CANCELLED" &&
          (appointment.paymentStatus === "UNPAID" ||
            appointment.paymentStatus === "PENDING")) ||
        (tabFilter === "COMPLETED" && appointment.status === "COMPLETED") ||
        (tabFilter === "CANCELLED" && appointment.status === "CANCELLED");

      const doctorName = (
        appointment.doctor?.name || appointment.doctorName
      ).toLocaleLowerCase();
      const specialty = (
        appointment.doctor?.specialty || ""
      ).toLocaleLowerCase();
      const formattedDate = formatDate(appointment.date).toLocaleLowerCase();

      const matchesSearch =
        !normalizedQuery ||
        doctorName.includes(normalizedQuery) ||
        specialty.includes(normalizedQuery) ||
        appointment.date.toLocaleLowerCase().includes(normalizedQuery) ||
        formattedDate.includes(normalizedQuery);

      return matchesTab && matchesSearch;
    });
  }, [appointments, searchQuery, tabFilter]);

  async function handleCompletePayment(appointment: Appointment) {
    setPayingId(appointment.id);
    try {
      const response = await apiFetch("/api/payments/stripe/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId: appointment.id, currency: "USD" }),
      });

      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          typeof body === "object" &&
          body !== null &&
          "message" in body &&
          typeof body.message === "string"
            ? body.message
            : "Could not initiate Stripe Checkout.";
        throw new Error(message);
      }

      const payloadData =
        typeof body === "object" && body !== null && "data" in body
          ? (body.data as Record<string, unknown>)
          : (body as Record<string, unknown> | null);

      const checkoutUrl =
        (typeof payloadData?.gatewayUrl === "string" &&
          payloadData.gatewayUrl) ||
        (typeof payloadData?.checkoutUrl === "string" &&
          payloadData.checkoutUrl) ||
        (typeof payloadData?.gatewayPageUrl === "string" &&
          payloadData.gatewayPageUrl) ||
        (typeof payloadData?.url === "string" && payloadData.url) ||
        null;

      if (!checkoutUrl) {
        throw new Error("Payment gateway did not return a checkout URL.");
      }

      window.location.assign(checkoutUrl);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setPayingId(null);
    }
  }

  async function handleSubmitRating() {
    if (!ratingTarget) return;
    setIsSubmittingRating(true);
    try {
      const response = await apiFetch(
        `/api/appointments/${encodeURIComponent(ratingTarget.id)}/rate`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ rating: ratingValue }),
        },
      );
      if (!response.ok) {
        throw new Error(await getResponseError(response));
      }
      setAppointments((current) =>
        current.map((item) =>
          item.id === ratingTarget.id
            ? { ...item, patientRating: ratingValue }
            : item,
        ),
      );
      setRatingTarget(null);
      toast.success("Your consultation rating was submitted.");
      await loadAppointments(false);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setIsSubmittingRating(false);
    }
  }

  async function handleConfirmCancel() {
    if (!cancelTarget) return;
    const target = cancelTarget;
    setCancellingId(target.id);
    try {
      const response = await apiFetch(
        `/api/appointments/${encodeURIComponent(target.id)}/cancel`,
        { method: "PATCH" },
      );
      if (!response.ok) {
        throw new Error(await getResponseError(response));
      }

      setAppointments((current) =>
        current.map((item) =>
          item.id === target.id ? { ...item, status: "CANCELLED" } : item,
        ),
      );
      setCancelTarget(null);
      toast.success("Appointment cancelled successfully!");
      await loadAppointments(false);
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setCancellingId(null);
    }
  }

  const waitingForAccess = sessionPending || (!session && !loadError);

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* 1. Page Header */}
      <header className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-teal-50 via-white to-cyan-50 px-6 py-7 text-slate-900 shadow-sm shadow-slate-900/5 dark:border-slate-800 dark:from-slate-950 dark:via-slate-900 dark:to-teal-950 dark:text-white dark:shadow-xl dark:shadow-teal-950/15 sm:px-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(to_right,rgba(148,163,184,.25)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,.25)_1px,transparent_1px)] [background-size:28px_28px]"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <Badge className="mb-3 border-teal-200 bg-teal-100/80 text-teal-800 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
              <CalendarDays className="size-3.5" aria-hidden="true" />
              HealthGrid 360 · Patient Care
            </Badge>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              My Appointments
            </h1>
            <p className="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-300">
              Manage your upcoming visits, past records, and telehealth
              consultations.
            </p>
          </div>
          <Link
            href="/doctors"
            className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 dark:bg-teal-400 dark:text-teal-950 dark:hover:bg-teal-300 dark:focus-visible:ring-white dark:focus-visible:ring-offset-slate-950 sm:self-auto"
          >
            Book New Appointment
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      {/* Filter Tabs & Search Bar */}
      <section aria-label="Appointment filters" className="space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <Tabs
            value={tabFilter}
            onValueChange={(value) => setTabFilter(value as TabFilter)}
          >
            <TabsList
              aria-label="Filter appointments by status"
              className="h-auto w-full flex-wrap justify-start gap-1.5 rounded-2xl border border-slate-200 bg-slate-100/90 p-1.5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 lg:w-auto"
            >
              {TAB_FILTERS.map((item) => (
                <TabsTab
                  key={item.value}
                  value={item.value}
                  className="flex-none gap-2 rounded-xl px-3.5 py-2 text-xs font-medium sm:text-sm"
                >
                  <span>{item.label}</span>
                  <span className="rounded-full bg-slate-200/80 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {counts[item.value]}
                  </span>
                </TabsTab>
              ))}
            </TabsList>
          </Tabs>

          <div className="flex items-center gap-2">
            <div className="relative w-full sm:w-72">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search Doctor, Specialty, or Date..."
                aria-label="Search Doctor, Specialty, or Date"
                className="pl-9"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              size="icon"
              disabled={isLoading}
              onClick={() => setRetryAttempt((attempt) => attempt + 1)}
              aria-label="Refresh appointments"
              className="size-10 shrink-0 rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw
                className={`size-4 ${isLoading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
            </Button>
          </div>
        </div>

        {/* Real-time Stripe Verification Banner */}
        {isVerifyingStripe && (
          <div
            role="status"
            className="flex items-center gap-3 rounded-2xl border border-indigo-300 bg-indigo-50 px-4 py-3 text-sm text-indigo-800 backdrop-blur-xl dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-200"
          >
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            <span>Verifying your Stripe payment in real time…</span>
          </div>
        )}

        {/* Loading, Error, Empty, or Appointment Cards Grid */}
        {waitingForAccess || isLoading ? (
          <AppointmentSkeleton />
        ) : loadError && appointments.length === 0 ? (
          <Card className="rounded-2xl border border-rose-300 bg-rose-50/80 py-0 dark:border-rose-900/50 dark:bg-rose-950/20">
            <CardContent
              role="alert"
              className="flex flex-col items-center px-6 py-12 text-center"
            >
              <AlertCircle
                className="size-9 text-rose-600 dark:text-rose-400"
                aria-hidden="true"
              />
              <h2 className="mt-4 text-lg font-semibold">
                Couldn&apos;t load your appointments
              </h2>
              <p className="mt-2 max-w-lg text-sm text-muted-foreground">
                {loadError}
              </p>
              <Button
                type="button"
                className="mt-5 gap-2"
                onClick={() => setRetryAttempt((attempt) => attempt + 1)}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                Try again
              </Button>
            </CardContent>
          </Card>
        ) : filteredAppointments.length === 0 ? (
          <Card className="rounded-3xl border border-slate-200 bg-white/90 py-0 text-center backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
            <CardContent className="flex flex-col items-center px-6 py-14">
              <div className="flex size-14 items-center justify-center rounded-2xl border border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-400/20 dark:bg-teal-500/10 dark:text-teal-300">
                <CalendarX className="size-7" aria-hidden="true" />
              </div>
              <h2 className="mt-5 text-lg font-semibold text-slate-900 dark:text-white">
                No Appointments Found
              </h2>
              <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
                {appointments.length === 0
                  ? "You haven't scheduled a consultation yet. Book a specialist visit to get started."
                  : "No appointments match the selected tab or search query."}
              </p>
              <Button
                render={<Link href="/doctors" />}
                className="mt-5 gap-2 rounded-xl bg-teal-600 text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              >
                <span>Book New Appointment</span>
                <ArrowUpRight className="size-4" aria-hidden="true" />
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            <AnimatePresence mode="popLayout">
              {filteredAppointments.map((appointment, index) => {
                const doctorName =
                  appointment.doctor?.name || appointment.doctorName;
                const statusBadge = STATUS_BADGE_CONFIG[appointment.status];
                const videoUrl = getSafeVideoUrl(appointment.videoRoomUrl);
                const isOnline = appointment.mode === "ONLINE";
                const isPaid = appointment.paymentStatus === "PAID";
                const isUnpaidOrPending =
                  appointment.paymentStatus === "UNPAID" ||
                  appointment.paymentStatus === "PENDING" ||
                  (!appointment.paymentStatus &&
                    appointment.status === "PENDING");
                const isUpcoming =
                  appointment.paymentStatus === "PAID" &&
                  (appointment.status === "CONFIRMED" ||
                    appointment.status === "IN_PROGRESS");
                const isPaying = payingId === appointment.id;

                return (
                  <motion.div
                    key={appointment.id}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -8 }}
                    transition={{ duration: 0.18, delay: index * 0.025 }}
                  >
                    <Card className="h-full rounded-3xl border border-slate-200 bg-white/90 py-0 text-slate-900 shadow-sm backdrop-blur-xl transition hover:border-teal-400/40 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
                      <CardHeader className="flex-row items-start justify-between gap-3 p-5 pb-4">
                        <div className="flex min-w-0 items-center gap-3.5">
                          <Avatar
                            size="lg"
                            className="size-14 border border-teal-200 ring-2 ring-teal-500/10 dark:border-teal-500/25"
                          >
                            {appointment.doctor?.avatarUrl && (
                              <AvatarImage
                                src={appointment.doctor.avatarUrl}
                                alt={`${doctorName} profile`}
                              />
                            )}
                            <AvatarFallback className="bg-teal-50 font-semibold text-teal-800 dark:bg-teal-500/15 dark:text-teal-200">
                              {getInitials(doctorName)}
                            </AvatarFallback>
                          </Avatar>
                          <div className="min-w-0">
                            <CardTitle className="truncate text-base font-semibold text-slate-900 dark:text-white">
                              {doctorName}
                            </CardTitle>
                            {appointment.doctor?.degrees && (
                              <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                                {appointment.doctor.degrees}
                              </p>
                            )}
                            <Badge className="mt-1.5 gap-1 border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-teal-800 dark:border-teal-500/30 dark:bg-teal-500/15 dark:text-teal-200">
                              <Stethoscope
                                className="size-3"
                                aria-hidden="true"
                              />
                              {appointment.doctor?.specialty || "Specialist"}
                            </Badge>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <Badge
                            className={`gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusBadge.className}`}
                          >
                            <span aria-hidden="true">{statusBadge.emoji}</span>
                            {statusBadge.label}
                          </Badge>

                          {isUpcoming && (
                            <DropdownMenu>
                              <DropdownMenuTrigger
                                aria-label={`More actions for ${doctorName}`}
                                className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                              >
                                <MoreVertical className="size-4" />
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="end">
                                <DropdownMenuItem
                                  variant="destructive"
                                  onClick={() => setCancelTarget(appointment)}
                                >
                                  <X className="size-4" aria-hidden="true" />
                                  Cancel Appointment
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          )}
                        </div>
                      </CardHeader>

                      <CardContent className="space-y-4 px-5 pb-5">
                        {/* Visit Details */}
                        <div className="grid gap-3 rounded-2xl border border-slate-200 bg-slate-50/80 p-3.5 dark:border-slate-800 dark:bg-slate-950/50 sm:grid-cols-2">
                          <div className="flex items-start gap-2.5">
                            <CalendarDays
                              className="mt-0.5 size-4 shrink-0 text-teal-600 dark:text-teal-300"
                              aria-hidden="true"
                            />
                            <div>
                              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                Scheduled Date
                              </p>
                              <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                                {formatDate(appointment.date)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-start gap-2.5">
                            <Clock3
                              className="mt-0.5 size-4 shrink-0 text-teal-600 dark:text-teal-300"
                              aria-hidden="true"
                            />
                            <div>
                              <p className="text-[11px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                                Time Slot
                              </p>
                              <p className="mt-0.5 text-sm font-medium text-slate-900 dark:text-slate-100">
                                {formatTime(appointment.startTime)} -{" "}
                                {formatTime(appointment.endTime)}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Visit Mode, Fee & Payment Badge */}
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <Badge
                            className={
                              isOnline
                                ? "gap-1.5 border border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-500/25 dark:bg-cyan-500/10 dark:text-cyan-200"
                                : "gap-1.5 border border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-200"
                            }
                          >
                            {isOnline ? (
                              <Video className="size-3.5" aria-hidden="true" />
                            ) : (
                              <Building2
                                className="size-3.5"
                                aria-hidden="true"
                              />
                            )}
                            {isOnline
                              ? "Telehealth Video Call"
                              : "In-Person Chamber Visit"}
                          </Badge>

                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white">
                              {formatCurrency(appointment.fee, {
                                currency: appointment.currency,
                              })}
                            </span>
                            <Badge
                              className={
                                isPaid
                                  ? "border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                                  : "border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                              }
                            >
                              {isPaid ? "PAID" : "UNPAID"}
                            </Badge>
                          </div>
                        </div>

                        {/* Clinic / Location */}
                        {(appointment.doctor?.clinicAffiliation ||
                          appointment.doctor?.location ||
                          appointment.clinicAffiliation) && (
                          <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                            <MapPin
                              className="size-3.5 shrink-0"
                              aria-hidden="true"
                            />
                            <span className="truncate">
                              {[
                                appointment.doctor?.clinicAffiliation ||
                                  appointment.clinicAffiliation,
                                appointment.doctor?.location,
                              ]
                                .filter(Boolean)
                                .join(" · ")}
                            </span>
                          </p>
                        )}

                        {/* 3. Contextual Action Buttons */}
                        <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-4 dark:border-slate-800">
                          {/* Upcoming + Telehealth + CONFIRMED => Join Video Call */}
                          {appointment.status === "CONFIRMED" &&
                            isOnline &&
                            (videoUrl ? (
                              <a
                                href={videoUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex min-h-9 items-center justify-center gap-2 rounded-xl bg-cyan-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-cyan-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500"
                              >
                                <Video className="size-4" aria-hidden="true" />
                                Join Video Call
                                <ArrowUpRight
                                  className="size-3.5"
                                  aria-hidden="true"
                                />
                              </a>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                onClick={() =>
                                  setVideoInfoAppointment(appointment)
                                }
                                className="gap-1.5 rounded-xl bg-cyan-600 text-white hover:bg-cyan-500"
                              >
                                <Video className="size-4" aria-hidden="true" />
                                Join Video Call
                              </Button>
                            ))}

                          {/* UNPAID / PENDING => Complete Payment */}
                          {isUnpaidOrPending &&
                            appointment.status !== "CANCELLED" && (
                              <Button
                                type="button"
                                size="sm"
                                disabled={isPaying}
                                onClick={() =>
                                  void handleCompletePayment(appointment)
                                }
                                className="gap-1.5 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400"
                              >
                                {isPaying ? (
                                  <LoaderCircle
                                    className="size-3.5 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <CreditCard
                                    className="size-3.5"
                                    aria-hidden="true"
                                  />
                                )}
                                <span>
                                  {isPaying
                                    ? "Redirecting..."
                                    : "Complete Payment"}
                                </span>
                              </Button>
                            )}

                          {/* PAID / COMPLETED => Download PDF Invoice */}
                          {(isPaid || appointment.status === "COMPLETED") && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                downloadPaymentInvoicePdf(
                                  toInvoicePayload(
                                    appointment,
                                    session?.user?.name || "Patient",
                                  ),
                                );
                                toast.success("Invoice PDF downloaded!");
                              }}
                              className="gap-1.5 rounded-xl border-slate-200 bg-white text-slate-700 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-teal-500/40 dark:hover:bg-teal-500/15"
                            >
                              <Download
                                className="size-3.5"
                                aria-hidden="true"
                              />
                              Download PDF Invoice
                            </Button>
                          )}

                          {/* COMPLETED => View Prescription / Summary */}
                          {appointment.status === "COMPLETED" && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() =>
                                setPrescriptionAppointment(appointment)
                              }
                              className="gap-1.5 rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                            >
                              <FileText
                                className="size-3.5"
                                aria-hidden="true"
                              />
                              View Prescription / Summary
                            </Button>
                          )}

                          {appointment.status === "COMPLETED" &&
                            !appointment.patientRating && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setRatingValue(5);
                                  setRatingTarget(appointment);
                                }}
                                className="gap-1.5 rounded-xl border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                              >
                                <Star className="size-3.5" aria-hidden="true" />
                                Rate Consultation
                              </Button>
                            )}

                          {/* Cancel Appointment (for PENDING / CONFIRMED) */}
                          {(appointment.status === "PENDING" ||
                            appointment.status === "CONFIRMED") && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={Boolean(cancellingId)}
                              onClick={() => setCancelTarget(appointment)}
                              className="gap-1.5 rounded-xl border-rose-200 bg-rose-50/50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
                            >
                              <X className="size-3.5" aria-hidden="true" />
                              Cancel Appointment
                            </Button>
                          )}

                          {appointment.status === "CANCELLED" && (
                            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                              <Check
                                className="size-3.5 text-rose-500"
                                aria-hidden="true"
                              />
                              This appointment was cancelled.
                            </span>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </section>

      <PrescriptionDialog
        appointment={prescriptionAppointment}
        onClose={() => setPrescriptionAppointment(null)}
      />

      <RatingDialog
        appointment={ratingTarget}
        rating={ratingValue}
        isSubmitting={isSubmittingRating}
        onRatingChange={setRatingValue}
        onSubmit={() => void handleSubmitRating()}
        onClose={() => setRatingTarget(null)}
      />

      <CancelAppointmentDialog
        appointment={cancelTarget}
        isCancelling={Boolean(cancellingId)}
        onConfirm={() => void handleConfirmCancel()}
        onClose={() => setCancelTarget(null)}
      />

      <VideoMeetingDialog
        appointment={videoInfoAppointment}
        onClose={() => setVideoInfoAppointment(null)}
      />
    </main>
  );
}

export default function PatientAppointmentsPage() {
  return (
    <Suspense fallback={<AppointmentSkeleton />}>
      <PatientAppointmentsContent />
    </Suspense>
  );
}
