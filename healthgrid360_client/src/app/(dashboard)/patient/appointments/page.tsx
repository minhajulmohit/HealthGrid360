"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  FileText,
  LoaderCircle,
  MapPin,
  RefreshCw,
  Stethoscope,
  Video,
  X,
} from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTab } from "@/components/ui/tabs";
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import { getDashboardHomePath } from "@/lib/dashboard-routes";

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
    currency: z.enum(["BDT", "USD"]),
    mode: z.enum(["ONLINE", "IN_PERSON"]),
    status: appointmentStatusSchema,
    paymentStatus: z
      .enum(["UNPAID", "PENDING", "PAID", "FAILED", "CANCELLED"])
      .optional(),
    transactionId: z.string().nullable().optional(),
    videoRoomUrl: z.string().nullable().optional(),
    doctor: z
      .object({
        name: z.string(),
        avatarUrl: z.string().nullable().optional(),
        specialty: z.string().optional(),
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
type AppointmentFilter = "ALL" | AppointmentStatus;

const filters: { value: AppointmentFilter; label: string }[] = [
  { value: "ALL", label: "All appointments" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "PENDING", label: "Pending approval" },
  { value: "IN_PROGRESS", label: "In progress" },
  { value: "COMPLETED", label: "Completed" },
  { value: "CANCELLED", label: "Cancelled" },
];

const statusLabels: Record<AppointmentStatus, string> = {
  PENDING: "Pending",
  CONFIRMED: "Confirmed",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  CANCELLED: "Cancelled",
};

const statusClasses: Record<AppointmentStatus, string> = {
  PENDING:
    "border-amber-400/25 bg-amber-400/10 text-amber-700 dark:text-amber-300",
  CONFIRMED:
    "border-emerald-400/25 bg-emerald-400/10 text-emerald-700 dark:text-emerald-300",
  IN_PROGRESS:
    "border-violet-400/25 bg-violet-400/10 text-violet-700 dark:text-violet-300",
  COMPLETED:
    "border-cyan-400/25 bg-cyan-400/10 text-cyan-700 dark:text-cyan-300",
  CANCELLED:
    "border-rose-400/25 bg-rose-400/10 text-rose-700 dark:text-rose-300",
};

function getErrorMessage(error: unknown) {
  if (error instanceof ApiFetchError) return error.message;
  return error instanceof Error
    ? error.message
    : "Something went wrong while loading your appointments.";
}

async function getResponseError(response: Response) {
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

function formatDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return value;
  const date = new Date(2000, 0, 1, hours, minutes);
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

function formatFee(fee: number, currency: Appointment["currency"]) {
  if (currency === "BDT") {
    return `৳${new Intl.NumberFormat("en-BD", {
      maximumFractionDigits: 2,
    }).format(fee)}`;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(fee);
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
}

function getSafeVideoUrl(value: string | null | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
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
          className="gap-0 rounded-2xl border border-slate-200/70 bg-white/80 py-0 dark:border-slate-800 dark:bg-slate-900/70"
        >
          <CardHeader className="flex-row items-center gap-4 p-5">
            <Skeleton className="size-14 shrink-0 rounded-full" />
            <div className="flex-1 space-y-2">
              <Skeleton className="h-4 w-40 max-w-full" />
              <Skeleton className="h-3 w-28 max-w-full" />
            </div>
            <Skeleton className="h-6 w-20 rounded-full" />
          </CardHeader>
          <CardContent className="space-y-4 p-5 pt-0">
            <Skeleton className="h-16 w-full rounded-xl" />
            <Skeleton className="h-10 w-full rounded-lg" />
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
            <DialogTitle>Digital prescription</DialogTitle>
            <DialogDescription>
              {appointment
                ? `For ${appointment.doctor?.name || appointment.doctorName} · ${formatDate(appointment.date)}`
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
            <p className="mt-3 text-sm font-medium">Prescription not available</p>
            <p className="mt-1 text-sm text-muted-foreground">
              No digital prescription has been added for this appointment yet.
            </p>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function PatientAppointmentsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sessionIdParam = searchParams.get("session_id")?.trim() || null;
  const statusParam = searchParams.get("status")?.trim() || null;
  const handledRedirectRef = useRef<string | null>(null);
  const { data: session, isPending: sessionPending } = useSession();
  const role = session?.user?.role;
  const isPatient = role === "PATIENT";
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerifyingStripe, setIsVerifyingStripe] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [filter, setFilter] = useState<AppointmentFilter>("ALL");
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [prescriptionAppointment, setPrescriptionAppointment] =
    useState<Appointment | null>(null);
  const [retryAttempt, setRetryAttempt] = useState(0);

  const loadAppointments = useCallback(
    async (showLoading = true, signal?: AbortSignal) => {
      if (showLoading) setIsLoading(true);
      setLoadError(null);
      try {
        const response = await apiFetch("/api/appointments/my-appointments", {
          signal,
        });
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

  useEffect(() => {
    if (sessionPending || !isPatient) return;
    const redirectKey = `${statusParam ?? ""}:${sessionIdParam ?? ""}`;
    if (!statusParam && !sessionIdParam) return;
    if (handledRedirectRef.current === redirectKey) return;
    handledRedirectRef.current = redirectKey;

    if (statusParam === "cancelled" && !sessionIdParam) {
      toast.info(
        "Stripe checkout was cancelled. Your slot is not confirmed until payment completes.",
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
          toast.success(
            "Stripe payment verified! Your appointment is confirmed.",
          );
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

  const filteredAppointments = useMemo(
    () =>
      filter === "ALL"
        ? appointments
        : appointments.filter((appointment) => appointment.status === filter),
    [appointments, filter],
  );

  const counts = useMemo(() => {
    const values: Record<AppointmentFilter, number> = {
      ALL: appointments.length,
      PENDING: 0,
      CONFIRMED: 0,
      IN_PROGRESS: 0,
      COMPLETED: 0,
      CANCELLED: 0,
    };
    for (const appointment of appointments) {
      values[appointment.status] += 1;
    }
    return values;
  }, [appointments]);

  async function cancelAppointment(appointment: Appointment) {
    setCancellingId(appointment.id);
    try {
      const response = await apiFetch(
        `/api/appointments/${encodeURIComponent(appointment.id)}/cancel`,
        { method: "PATCH" },
      );
      if (!response.ok) {
        throw new Error(await getResponseError(response));
      }

      setAppointments((current) =>
        current.map((item) =>
          item.id === appointment.id
            ? { ...item, status: "CANCELLED" }
            : item,
        ),
      );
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
    <main className="mx-auto w-full max-w-7xl space-y-7 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <header className="relative overflow-hidden rounded-3xl border border-teal-900/10 bg-gradient-to-br from-teal-950 via-slate-950 to-cyan-950 px-6 py-7 text-white shadow-xl shadow-teal-950/10 sm:px-8 sm:py-9">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(to_right,rgba(148,163,184,.22)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,.22)_1px,transparent_1px)] [background-size:28px_28px]"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <Badge className="mb-4 border-teal-300/20 bg-teal-300/10 text-teal-100">
              <CalendarDays aria-hidden="true" />
              Patient care
            </Badge>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              My Scheduled Appointments
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-300 sm:text-base">
              Track your upcoming telehealth video consultations and clinic
              visits.
            </p>
          </div>
          <Link
            href="/doctors"
            className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-lg bg-teal-400 px-4 py-2 text-sm font-semibold text-teal-950 transition hover:bg-teal-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-teal-950 sm:self-auto"
          >
            Find a doctor
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      <section aria-label="Appointment list">
        <Tabs
          value={filter}
          onValueChange={(value) => {
            if (filters.some((item) => item.value === value)) {
              setFilter(value as AppointmentFilter);
            }
          }}
        >
          <TabsList
            aria-label="Filter appointments by status"
            className="h-auto flex-wrap justify-start gap-1.5 overflow-x-auto border-0 bg-transparent p-0 dark:bg-transparent"
          >
            {filters.map((item) => (
              <TabsTab
                key={item.value}
                value={item.value}
                className="min-h-10 flex-none gap-2 border border-slate-200 bg-white px-3 text-xs shadow-sm data-[active]:border-teal-500/40 data-[active]:bg-teal-50 data-[active]:text-teal-900 dark:border-slate-800 dark:bg-slate-900 dark:data-[active]:bg-teal-950 dark:data-[active]:text-teal-100 sm:text-sm"
              >
                {item.label}
                <span className="rounded-full bg-slate-100 px-1.5 py-0.5 text-[10px] tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {counts[item.value]}
                </span>
              </TabsTab>
            ))}
          </TabsList>
        </Tabs>

        <div className="mt-5">
          {isVerifyingStripe && (
            <div
              role="status"
              className="mb-4 flex items-center gap-3 rounded-2xl border border-indigo-400/30 bg-indigo-500/10 px-4 py-3 text-sm text-indigo-200 backdrop-blur-xl"
            >
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              <span>Verifying your Stripe payment in real time…</span>
            </div>
          )}

          {waitingForAccess || isLoading ? (
            <AppointmentSkeleton />
          ) : loadError && appointments.length === 0 ? (
            <Card className="rounded-2xl border border-rose-300/40 bg-rose-50/70 py-0 dark:border-rose-900/50 dark:bg-rose-950/20">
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
                  className="mt-5"
                  onClick={() => setRetryAttempt((attempt) => attempt + 1)}
                >
                  <RefreshCw aria-hidden="true" />
                  Try again
                </Button>
              </CardContent>
            </Card>
          ) : loadError ? (
            <div
              role="status"
              className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm"
            >
              <span>{loadError} Showing your last loaded appointments.</span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setRetryAttempt((attempt) => attempt + 1)}
              >
                <RefreshCw aria-hidden="true" />
                Retry
              </Button>
            </div>
          ) : null}

          {!waitingForAccess &&
            !isLoading &&
            !loadError &&
            appointments.length === 0 && (
              <Card className="rounded-2xl border border-slate-200/70 bg-white/80 py-0 text-center dark:border-slate-800 dark:bg-slate-900/70">
                <CardContent className="flex flex-col items-center px-6 py-14">
                  <div className="flex size-14 items-center justify-center rounded-2xl bg-teal-500/10 text-teal-700 dark:text-teal-300">
                    <CalendarX className="size-7" aria-hidden="true" />
                  </div>
                  <h2 className="mt-5 text-lg font-semibold">
                    No Appointments Found
                  </h2>
                  <p className="mt-2 max-w-md text-sm text-muted-foreground">
                    You haven&apos;t scheduled a consultation yet. Find a
                    specialist to get started.
                  </p>
                  <Link
                    href="/doctors"
                    className="mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2"
                  >
                    + Search &amp; Book A Doctor
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                </CardContent>
              </Card>
            )}

          {!isLoading && appointments.length > 0 && filteredAppointments.length === 0 && (
            <Card className="rounded-2xl border border-slate-200/70 bg-white/70 py-0 text-center dark:border-slate-800 dark:bg-slate-900/60">
              <CardContent className="px-6 py-12">
                <CalendarX
                  className="mx-auto size-8 text-muted-foreground"
                  aria-hidden="true"
                />
                <h2 className="mt-3 text-base font-semibold">
                  No {filters.find((item) => item.value === filter)?.label.toLowerCase()} found
                </h2>
                <p className="mt-1 text-sm text-muted-foreground">
                  Try another status filter to see your appointments.
                </p>
              </CardContent>
            </Card>
          )}

          {!isLoading && filteredAppointments.length > 0 && (
            <div className="grid gap-4 lg:grid-cols-2">
              <AnimatePresence mode="popLayout">
                {filteredAppointments.map((appointment, index) => {
                  const doctorName =
                    appointment.doctor?.name || appointment.doctorName;
                  const videoUrl = getSafeVideoUrl(appointment.videoRoomUrl);
                  const isCancelling = cancellingId === appointment.id;

                  return (
                    <motion.div
                      key={appointment.id}
                      layout
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.18, delay: index * 0.025 }}
                    >
                      <Card className="h-full rounded-2xl border border-slate-200/70 bg-white/90 py-0 shadow-sm shadow-slate-950/[0.03] transition hover:border-teal-500/30 hover:shadow-md dark:border-slate-800 dark:bg-slate-900/75">
                        <CardHeader className="flex-row items-start justify-between gap-4 p-5 pb-4">
                          <div className="flex min-w-0 items-center gap-3">
                            <Avatar size="lg" className="size-14 ring-2 ring-teal-500/10">
                              {appointment.doctor?.avatarUrl && (
                                <AvatarImage
                                  src={appointment.doctor.avatarUrl}
                                  alt={`${doctorName} profile`}
                                />
                              )}
                              <AvatarFallback className="bg-teal-500/10 font-semibold text-teal-800 dark:text-teal-200">
                                {getInitials(doctorName)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <CardTitle className="truncate text-base font-semibold">
                                {doctorName}
                              </CardTitle>
                              <p className="mt-1 flex items-center gap-1.5 text-sm text-muted-foreground">
                                <Stethoscope
                                  className="size-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                <span className="truncate">
                                  {appointment.doctor?.specialty || "Specialist"}
                                </span>
                              </p>
                            </div>
                          </div>
                          <Badge
                            className={`shrink-0 border ${statusClasses[appointment.status]}`}
                          >
                            {statusLabels[appointment.status]}
                          </Badge>
                        </CardHeader>

                        <CardContent className="space-y-4 px-5 pb-5">
                          <div className="grid gap-3 rounded-xl border border-slate-200/70 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/50 sm:grid-cols-2">
                            <div className="flex items-start gap-2.5">
                              <CalendarDays
                                className="mt-0.5 size-4 shrink-0 text-teal-700 dark:text-teal-300"
                                aria-hidden="true"
                              />
                              <div>
                                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                  Date
                                </p>
                                <p className="mt-1 text-sm font-medium">
                                  {formatDate(appointment.date)}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-start gap-2.5">
                              <Clock3
                                className="mt-0.5 size-4 shrink-0 text-teal-700 dark:text-teal-300"
                                aria-hidden="true"
                              />
                              <div>
                                <p className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
                                  Time
                                </p>
                                <p className="mt-1 text-sm font-medium">
                                  {formatTime(appointment.startTime)} -{" "}
                                  {formatTime(appointment.endTime)}
                                </p>
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <Badge
                              className={
                                appointment.mode === "ONLINE"
                                  ? "border-cyan-500/20 bg-cyan-500/10 text-cyan-800 dark:text-cyan-200"
                                  : "border-emerald-500/20 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
                              }
                            >
                              {appointment.mode === "ONLINE" ? (
                                <Video aria-hidden="true" />
                              ) : (
                                <Building2 aria-hidden="true" />
                              )}
                              {appointment.mode === "ONLINE"
                                ? "Telehealth video"
                                : "In-person clinic"}
                            </Badge>
                            <span className="text-sm font-semibold">
                              {formatFee(appointment.fee, appointment.currency)}
                            </span>
                            {appointment.paymentStatus && (
                              <Badge
                                className={
                                  appointment.paymentStatus === "PAID"
                                    ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                                    : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                                }
                              >
                                {appointment.paymentStatus === "PAID"
                                  ? "PAID"
                                  : appointment.paymentStatus === "CANCELLED"
                                    ? "CANCELLED"
                                    : appointment.paymentStatus === "FAILED"
                                      ? "FAILED"
                                      : "UNPAID"}
                              </Badge>
                            )}
                          </div>

                          {(appointment.doctor?.clinicAffiliation ||
                            appointment.doctor?.location ||
                            appointment.clinicAffiliation) && (
                            <p className="flex items-center gap-2 text-xs text-muted-foreground">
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

                          <div className="flex flex-wrap gap-2 border-t border-slate-200/70 pt-4 dark:border-slate-800">
                            {appointment.status === "PENDING" && (
                              <Button
                                type="button"
                                variant="outline"
                                className="border-rose-400/40 text-rose-700 hover:bg-rose-50 hover:text-rose-800 dark:text-rose-300 dark:hover:bg-rose-950/40"
                                disabled={Boolean(cancellingId)}
                                onClick={() => void cancelAppointment(appointment)}
                              >
                                {isCancelling ? (
                                  <LoaderCircle
                                    className="animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <X aria-hidden="true" />
                                )}
                                {isCancelling
                                  ? "Cancelling..."
                                  : "Cancel appointment"}
                              </Button>
                            )}

                            {appointment.status === "CONFIRMED" &&
                              appointment.mode === "ONLINE" &&
                              (videoUrl ? (
                                <a
                                  href={videoUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex min-h-9 items-center justify-center gap-2 rounded-lg bg-cyan-600 px-3 py-2 text-sm font-medium text-white transition hover:bg-cyan-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-500 focus-visible:ring-offset-2"
                                >
                                  <Video className="size-4" aria-hidden="true" />
                                  Join video call
                                  <ArrowUpRight
                                    className="size-3.5"
                                    aria-hidden="true"
                                  />
                                </a>
                              ) : (
                                <Button
                                  type="button"
                                  disabled
                                  title="A secure video room link has not been added to this appointment."
                                  className="bg-cyan-600/70 text-white"
                                >
                                  <Video aria-hidden="true" />
                                  Video link not ready
                                </Button>
                              ))}

                            {appointment.status === "COMPLETED" && (
                              <Button
                                type="button"
                                variant="outline"
                                onClick={() =>
                                  setPrescriptionAppointment(appointment)
                                }
                              >
                                <FileText aria-hidden="true" />
                                View digital prescription
                              </Button>
                            )}

                            {appointment.status === "CANCELLED" && (
                              <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                                <Check
                                  className="size-4 text-rose-500"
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
        </div>
      </section>

      <PrescriptionDialog
        appointment={prescriptionAppointment}
        onClose={() => setPrescriptionAppointment(null)}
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
