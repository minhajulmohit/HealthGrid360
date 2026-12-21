"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  CalendarDays,
  CalendarClock,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  RefreshCw,
  Search,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { PatientQueueTable } from "@/components/dashboard/operator/PatientQueueTable";
import { PrescriptionModal } from "@/components/dashboard/operator/PrescriptionModal";
import { SymptomLogModal } from "@/components/dashboard/operator/SymptomLogModal";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import {
  appointmentProgressStatuses,
  parseOperatorQueue,
  type AppointmentStatus,
  type PrescriptionRecord,
  type QueueAppointment,
} from "@/lib/operator-queue";
import { getDashboardHomePath } from "@/lib/dashboard-routes";
import { downloadConsultationNotePdf } from "@/lib/operator-consultation-pdf";

type DatePreset = "TODAY" | "TOMORROW" | "CUSTOM";
type QueueStatusFilter =
  | "ALL"
  | "PENDING"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";
type QueueModeFilter = "ALL" | "ONLINE" | "IN_PERSON";
type LoadError = { title: string; message: string };

function localDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const part = (type: "year" | "month" | "day") =>
    parts.find((value) => value.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function nextLocalDate(dateValue: string, days: number) {
  const date = new Date(`${dateValue}T12:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return localDate(date);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function getApiError(response: Response, fallback: string) {
  const payload: unknown = await response.json().catch(() => null);
  if (isRecord(payload) && typeof payload.message === "string") {
    return payload.message;
  }
  return `${fallback} (HTTP ${response.status}).`;
}

function getLoadError(error: unknown): LoadError {
  if (error instanceof ApiFetchError) {
    const titles: Record<ApiFetchError["code"], string> = {
      AUTHENTICATION: "Session verification failed",
      CONFIGURATION: "Backend configuration issue",
      NETWORK: "Backend is unavailable",
    };
    return { title: titles[error.code], message: error.message };
  }

  return {
    title: "Could not load the patient queue",
    message:
      error instanceof Error
        ? error.message
        : "Please try again. No sample appointments are shown.",
  };
}

async function fetchOperatorQueue(signal?: AbortSignal) {
  const response = await apiFetch("/api/appointments/operator-queue", {
    signal,
  });
  if (!response.ok) {
    throw new Error(await getApiError(response, "Could not load appointments"));
  }
  const payload: unknown = await response.json();
  return parseOperatorQueue(payload);
}

function getQueueStatus(status: AppointmentStatus) {
  if (status === "CONFIRMED") return "PENDING";
  return status;
}

export default function PatientQueuePage() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = useSession();
  const user = session?.user;
  const isOperator = user?.role === "OPERATOR";
  const doctorName = user?.name?.trim() || "Doctor";

  const [today, setToday] = useState("");
  const [appointments, setAppointments] = useState<QueueAppointment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const [syncWarning, setSyncWarning] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [updatingAppointmentId, setUpdatingAppointmentId] = useState("");
  const [updatingAttendanceAppointmentId, setUpdatingAttendanceAppointmentId] =
    useState("");
  const [cancellingAppointmentId, setCancellingAppointmentId] = useState("");
  const [appointmentToCancel, setAppointmentToCancel] =
    useState<QueueAppointment | null>(null);
  const [search, setSearch] = useState("");
  const [datePreset, setDatePreset] = useState<DatePreset>("TODAY");
  const [customDate, setCustomDate] = useState("");
  const [fromTime, setFromTime] = useState("");
  const [toTime, setToTime] = useState("");
  const [modeFilter, setModeFilter] = useState<QueueModeFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<QueueStatusFilter>("ALL");
  const [symptomAppointment, setSymptomAppointment] =
    useState<QueueAppointment | null>(null);
  const [prescriptionAppointment, setPrescriptionAppointment] =
    useState<QueueAppointment | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setToday(localDate()), 0);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (sessionPending) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    if (!isOperator) {
      router.replace(getDashboardHomePath(user?.role) || "/login");
    }
  }, [isOperator, router, session, sessionPending, user?.role]);

  useEffect(() => {
    if (sessionPending || !isOperator) return;

    let active = true;
    let isFetching = false;
    let hasLoaded = false;
    const controller = new AbortController();

    async function refreshQueue() {
      if (isFetching) return;
      isFetching = true;
      try {
        const loadedAppointments = await fetchOperatorQueue(controller.signal);
        if (!active) return;
        hasLoaded = true;
        setAppointments(loadedAppointments);
        setLoadError(null);
        setSyncWarning("");
      } catch (error: unknown) {
        if (!active || controller.signal.aborted) return;
        const currentError = getLoadError(error);
        if (hasLoaded) {
          setSyncWarning(currentError.message);
        } else {
          setAppointments([]);
          setLoadError(currentError);
        }
      } finally {
        isFetching = false;
        if (active) setIsLoading(false);
      }
    }

    void refreshQueue();
    const interval = window.setInterval(() => void refreshQueue(), 15_000);
    window.addEventListener("focus", refreshQueue);

    return () => {
      active = false;
      controller.abort();
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshQueue);
    };
  }, [isOperator, loadAttempt, sessionPending]);

  const tomorrow = today ? nextLocalDate(today, 1) : "";
  const selectedDate =
    datePreset === "TODAY"
      ? today
      : datePreset === "TOMORROW"
        ? tomorrow
        : customDate;

  const todayAppointments = useMemo(
    () =>
      appointments.filter(
        (appointment) =>
          appointment.date.slice(0, 10) === today &&
          appointment.status !== "CANCELLED",
      ),
    [appointments, today],
  );
  const stats = useMemo(
    () => ({
      total: todayAppointments.length,
      waiting: todayAppointments.filter(
        (appointment) =>
          appointment.status === "PENDING" ||
          appointment.status === "CONFIRMED",
      ).length,
      inProgress: todayAppointments.filter(
        (appointment) => appointment.status === "IN_PROGRESS",
      ).length,
      completed: todayAppointments.filter(
        (appointment) => appointment.status === "COMPLETED",
      ).length,
    }),
    [todayAppointments],
  );

  const filteredAppointments = useMemo(() => {
    const query = search.trim().toLowerCase();
    return appointments.filter((appointment) => {
      const patient = appointment.patient;
      const matchesSearch =
        !query ||
        patient?.name.toLowerCase().includes(query) ||
        patient?.phoneNumber?.toLowerCase().includes(query);
      const matchesDate =
        !selectedDate || appointment.date.slice(0, 10) === selectedDate;
      const matchesMode =
        modeFilter === "ALL" || appointment.mode === modeFilter;
      const matchesTime =
        (!fromTime || appointment.endTime > fromTime) &&
        (!toTime || appointment.startTime < toTime);
      const matchesStatus =
        statusFilter === "ALL" ||
        getQueueStatus(appointment.status) === statusFilter;
      return (
        matchesSearch &&
        matchesDate &&
        matchesMode &&
        matchesTime &&
        matchesStatus
      );
    });
  }, [appointments, fromTime, modeFilter, search, selectedDate, statusFilter, toTime]);

  async function updateAppointmentStatus(
    appointmentId: string,
    status: AppointmentStatus,
  ) {
    if (!appointmentProgressStatuses.includes(status)) return;
    setUpdatingAppointmentId(appointmentId);
    try {
      const response = await apiFetch(
        `/api/appointments/${encodeURIComponent(appointmentId)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          isRecord(payload) && typeof payload.message === "string"
            ? payload.message
            : `Could not update consultation status (HTTP ${response.status}).`,
        );
      }

      const responseSchema = z.object({
        appointment: z.object({
          status: z.enum(appointmentProgressStatuses),
        }),
      });
      const parsed = responseSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error("The server returned an invalid status update.");
      }
      const updatedStatus = parsed.data.appointment.status;
      setAppointments((current) =>
        current.map((appointment) =>
          appointment.id === appointmentId
            ? { ...appointment, status: updatedStatus }
            : appointment,
        ),
      );
      toast.success(
        updatedStatus === "IN_PROGRESS"
          ? "Consultation started."
          : updatedStatus === "COMPLETED"
            ? "Consultation marked as completed."
            : "Appointment updated.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not update this appointment.",
      );
    } finally {
      setUpdatingAppointmentId("");
    }
  }

  async function toggleAttendance(appointment: QueueAppointment) {
    const nextStatus =
      appointment.attendanceStatus === "ATTENDED" ? "NO_SHOW" : "ATTENDED";
    setUpdatingAttendanceAppointmentId(appointment.id);
    try {
      const response = await apiFetch(
        `/api/appointments/${encodeURIComponent(appointment.id)}/attendance`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status: nextStatus }),
        },
      );
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          isRecord(payload) && typeof payload.message === "string"
            ? payload.message
            : `Could not update attendance (HTTP ${response.status}).`,
        );
      }

      const parsed = z
        .object({
          appointment: z.object({
            attendanceStatus: z.enum(["ATTENDED", "NO_SHOW"]),
          }),
        })
        .safeParse(payload);
      if (!parsed.success) {
        throw new Error("The server returned an invalid attendance update.");
      }

      setAppointments((current) =>
        current.map((item) =>
          item.id === appointment.id
            ? {
                ...item,
                attendanceStatus: parsed.data.appointment.attendanceStatus,
              }
            : item,
        ),
      );
      toast.success(
        parsed.data.appointment.attendanceStatus === "ATTENDED"
          ? "Attendance marked as attended."
          : "Attendance marked as no-show.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not update attendance.",
      );
    } finally {
      setUpdatingAttendanceAppointmentId("");
    }
  }

  function retryQueueLoad() {
    setIsLoading(true);
    setLoadError(null);
    setLoadAttempt((attempt) => attempt + 1);
  }

  async function cancelSelectedAppointment() {
    if (!appointmentToCancel) return;
    const appointmentId = appointmentToCancel.id;
    setCancellingAppointmentId(appointmentId);
    try {
      const response = await apiFetch(
        `/api/appointments/${encodeURIComponent(appointmentId)}/operator-cancel`,
        { method: "PATCH" },
      );
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(
          isRecord(payload) && typeof payload.message === "string"
            ? payload.message
            : `Could not cancel appointment (HTTP ${response.status}).`,
        );
      }
      const parsed = z
        .object({ appointment: z.object({ status: z.literal("CANCELLED") }) })
        .safeParse(payload);
      if (!parsed.success) {
        throw new Error("The server returned an invalid cancellation response.");
      }
      setAppointments((current) =>
        current.map((appointment) =>
          appointment.id === appointmentId
            ? {
                ...appointment,
                status: "CANCELLED",
                paymentStatus:
                  appointment.paymentStatus === "PENDING"
                    ? "CANCELLED"
                    : appointment.paymentStatus,
              }
            : appointment,
        ),
      );
      setAppointmentToCancel(null);
      toast.success("Unpaid appointment cancelled.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not cancel appointment.",
      );
    } finally {
      setCancellingAppointmentId("");
    }
  }

  function handlePrescriptionIssued(
    appointmentId: string,
    prescription: PrescriptionRecord,
  ) {
    setAppointments((current) =>
      current.map((appointment) =>
        appointment.id === appointmentId
          ? { ...appointment, prescription }
          : appointment,
      ),
    );
  }

  const currentDateLabel = today
    ? new Intl.DateTimeFormat("en", {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      }).format(new Date(`${today}T12:00:00.000Z`))
    : "Today";

  if (sessionPending || !session || !isOperator) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <LoaderCircle
            className="size-5 animate-spin text-teal-600 dark:text-teal-300"
            aria-hidden="true"
          />
          Verifying operator access…
        </div>
      </div>
    );
  }

  const statCards = [
    {
      label: "Scheduled today",
      value: stats.total,
      hint: "Appointments today",
      icon: CalendarDays,
      color: "text-slate-700 dark:text-slate-200",
      iconColor: "text-slate-600 dark:text-slate-300",
    },
    {
      label: "Waiting / pending",
      value: stats.waiting,
      hint: "Awaiting consultation",
      icon: Clock3,
      color: "text-amber-700 dark:text-amber-300",
      iconColor: "text-amber-700 dark:text-amber-300",
    },
    {
      label: "In consultation",
      value: stats.inProgress,
      hint: "Currently in progress",
      icon: Activity,
      color: "text-cyan-700 dark:text-cyan-300",
      iconColor: "text-cyan-700 dark:text-cyan-300",
    },
    {
      label: "Completed",
      value: stats.completed,
      hint: "Consultations completed",
      icon: CheckCircle2,
      color: "text-emerald-700 dark:text-emerald-300",
      iconColor: "text-emerald-700 dark:text-emerald-300",
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1480px] space-y-6">
      <motion.header
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"
      >
        <div>
          <Badge
            variant="outline"
            className="mb-3 gap-1.5 border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200"
          >
            <UsersRound className="size-3.5" aria-hidden="true" />
            Operator workspace
          </Badge>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
            Patient Consultation Queue
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Welcome, {doctorName}. Review today’s schedule and manage each
            consultation securely.
          </p>
        </div>
        <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
          <CalendarDays className="size-4 text-teal-700 dark:text-teal-300" aria-hidden="true" />
          {currentDateLabel}
        </div>
      </motion.header>

      <section
        aria-label="Today's queue statistics"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {statCards.map(({ label, value, hint, icon: Icon, color, iconColor }, index) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.04, duration: 0.2 }}
          >
            <Card className="border border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
              <CardContent className="flex items-center justify-between p-4 sm:p-5">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {label}
                  </p>
                  <p className={`mt-2 text-3xl font-semibold tracking-tight ${color}`}>
                    {isLoading ? <Skeleton className="h-9 w-12" /> : loadError ? "—" : value}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {hint}
                  </p>
                </div>
                <div className="flex size-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70">
                  <Icon className={`size-5 ${iconColor}`} aria-hidden="true" />
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </section>

      <Card className="border border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
        <CardHeader className="gap-1 border-b border-slate-100 pb-4 dark:border-slate-800">
          <CardTitle className="text-base text-slate-900 dark:text-slate-100">
            Queue filters
          </CardTitle>
          <CardDescription className="text-slate-500 dark:text-slate-400">
            Find appointments by patient, date, time range, mode, or progress.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-4">
          <label className="block space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            Search patient
            <span className="relative block">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Name or phone number"
                aria-label="Search patients by name or phone number"
                className="pl-9"
              />
            </span>
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            Appointment date
            <Select
              value={datePreset}
              onChange={(event) => {
                const value = event.target.value as DatePreset;
                setDatePreset(value);
                if (value === "CUSTOM" && !customDate) setCustomDate(today);
              }}
              aria-label="Filter appointments by date"
            >
              <option value="TODAY">Today</option>
              <option value="TOMORROW">Tomorrow</option>
              <option value="CUSTOM">Pick custom date</option>
            </Select>
            {datePreset === "CUSTOM" && (
              <Input
                type="date"
                value={customDate}
                onChange={(event) => setCustomDate(event.target.value)}
                aria-label="Choose a custom appointment date"
              />
            )}
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            Consultation mode
            <Select
              value={modeFilter}
              onChange={(event) =>
                setModeFilter(event.target.value as QueueModeFilter)
              }
              aria-label="Filter appointments by consultation mode"
            >
              <option value="ALL">All modes</option>
              <option value="ONLINE">Telehealth video</option>
              <option value="IN_PERSON">In-person clinic visit</option>
            </Select>
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            Progress status
            <Select
              value={statusFilter}
              onChange={(event) =>
                setStatusFilter(event.target.value as QueueStatusFilter)
              }
              aria-label="Filter appointments by progress status"
            >
              <option value="ALL">All statuses</option>
              <option value="PENDING">Pending</option>
              <option value="IN_PROGRESS">In progress</option>
              <option value="COMPLETED">Completed</option>
              <option value="CANCELLED">Cancelled</option>
            </Select>
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            From time
            <Input
              type="time"
              value={fromTime}
              onChange={(event) => setFromTime(event.target.value)}
              aria-label="Filter appointments ending after this time"
            />
          </label>
          <label className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            To time
            <Input
              type="time"
              value={toTime}
              onChange={(event) => setToTime(event.target.value)}
              aria-label="Filter appointments starting before this time"
            />
          </label>
        </CardContent>
      </Card>

      {syncWarning && !loadError && (
        <p
          role="status"
          className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/5 dark:text-amber-200"
        >
          Live refresh failed: {syncWarning}. Showing the last loaded queue.
        </p>
      )}

      {loadError && !isLoading && (
        <Card
          role="alert"
          className="border border-rose-200 bg-rose-50/80 dark:border-rose-400/20 dark:bg-rose-500/5"
        >
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                <AlertCircle className="size-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-semibold text-rose-900 dark:text-rose-200">
                  {loadError.title}
                </p>
                <p className="mt-1 break-words text-sm text-rose-800 dark:text-rose-200/80">
                  {loadError.message}
                </p>
                <p className="mt-2 text-xs text-rose-700/80 dark:text-rose-200/60">
                  Queue information is not available. No sample patient data is shown.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={retryQueueLoad}
              className="shrink-0 gap-2 border-rose-300 bg-white text-rose-800 hover:bg-rose-100 dark:border-rose-400/30 dark:bg-slate-950 dark:text-rose-200 dark:hover:bg-rose-500/10"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Retry connection
            </Button>
          </CardContent>
        </Card>
      )}

      <Card className="overflow-hidden border border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
        <CardHeader className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
          <div className="space-y-1">
            <CardTitle className="text-base text-slate-900 dark:text-slate-100">
              Patient queue
            </CardTitle>
            <CardDescription className="text-slate-500 dark:text-slate-400">
              {loadError
                ? "Live appointments could not be loaded."
                : `${filteredAppointments.length} ${
                    filteredAppointments.length === 1
                      ? "appointment"
                      : "appointments"
                  } matching the selected filters.`}
            </CardDescription>
          </div>
          {!loadError && (
            <Badge
              variant="outline"
              className="w-fit border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200"
            >
              {isLoading ? "Syncing live queue" : `${appointments.length} live records`}
            </Badge>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div
              className="space-y-3 p-4 sm:p-5"
              aria-label="Loading patient queue"
            >
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-20 w-full" />
              ))}
            </div>
          ) : loadError ? null : (
            <PatientQueueTable
              appointments={filteredAppointments}
              updatingAppointmentId={updatingAppointmentId}
              onStatusChange={(appointmentId, status) =>
                void updateAppointmentStatus(appointmentId, status)
              }
              onViewSymptoms={setSymptomAppointment}
              onPrescribe={setPrescriptionAppointment}
              onCancel={setAppointmentToCancel}
              updatingAttendanceAppointmentId={updatingAttendanceAppointmentId}
              onAttendanceToggle={(appointment) =>
                void toggleAttendance(appointment)
              }
              onDownloadNote={(appointment) =>
                downloadConsultationNotePdf(appointment, doctorName)
              }
            />
          )}
        </CardContent>
      </Card>

      {symptomAppointment && (
        <SymptomLogModal
          open
          onOpenChange={(open) => {
            if (!open) setSymptomAppointment(null);
          }}
          patientName={
            symptomAppointment.patient?.name || "Patient profile unavailable"
          }
          healthLog={symptomAppointment.healthLog}
        />
      )}
      {prescriptionAppointment && (
        <PrescriptionModal
          open
          onOpenChange={(open) => {
            if (!open) setPrescriptionAppointment(null);
          }}
          appointment={prescriptionAppointment}
          doctorName={doctorName}
          onIssued={handlePrescriptionIssued}
        />
      )}
      <Dialog
        open={Boolean(appointmentToCancel)}
        onOpenChange={(open) => {
          if (!open && !cancellingAppointmentId) setAppointmentToCancel(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogTitle>Cancel this appointment?</DialogTitle>
          <DialogDescription className="mt-2">
            {appointmentToCancel
              ? `Cancel ${appointmentToCancel.patient?.name || "this patient's"} appointment on ${appointmentToCancel.date} at ${appointmentToCancel.startTime}? Only unpaid pending or confirmed appointments can be cancelled.`
              : "Only unpaid pending or confirmed appointments can be cancelled."}
          </DialogDescription>
          <div className="mt-6 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={Boolean(cancellingAppointmentId)}
              onClick={() => setAppointmentToCancel(null)}
            >
              Keep appointment
            </Button>
            <Button
              type="button"
              disabled={Boolean(cancellingAppointmentId)}
              onClick={() => void cancelSelectedAppointment()}
              className="gap-2 bg-rose-700 text-white hover:bg-rose-600"
            >
              {cancellingAppointmentId ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <CalendarClock className="size-4" aria-hidden="true" />
              )}
              Cancel appointment
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
