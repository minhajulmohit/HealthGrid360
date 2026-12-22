"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  RefreshCw,
  Stethoscope,
  UsersRound,
  Video,
  WalletCards,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import {
  operatorAnalyticsSchema,
  type OperatorAnalytics,
} from "@/lib/operator-analytics";
import {
  parseOperatorQueue,
  type QueueAppointment,
} from "@/lib/operator-queue";
import { getDashboardHomePath } from "@/lib/dashboard-routes";

type OverviewError = {
  title: string;
  message: string;
};

function getBusinessDate(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const read = (type: "year" | "month" | "day") =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${read("year")}-${read("month")}-${read("day")}`;
}

function formatTime(value: string) {
  const match = /(?:^|T)([01]\d|2[0-3]):([0-5]\d)/.exec(value);
  if (!match) return value;
  const hour = Number(match[1]);
  return `${String(hour % 12 || 12).padStart(2, "0")}:${match[2]} ${hour >= 12 ? "PM" : "AM"}`;
}

function formatDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en", {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function formatMoney(amount: number) {
  return `$${new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 2,
  }).format(amount)} USD`;
}

function getError(error: unknown): OverviewError {
  if (error instanceof ApiFetchError) {
    const titles: Record<ApiFetchError["code"], string> = {
      AUTHENTICATION: "Session verification failed",
      CONFIGURATION: "Backend configuration issue",
      NETWORK: "Backend is unavailable",
    };
    return { title: titles[error.code], message: error.message };
  }
  return {
    title: "Could not load live data",
    message:
      error instanceof Error
        ? error.message
        : "Please try again. No sample dashboard data is shown.",
  };
}

async function loadTodayQueue() {
  const response = await apiFetch("/api/appointments/operator-queue");
  if (!response.ok) {
    throw new Error(`Could not load appointments (HTTP ${response.status}).`);
  }
  return parseOperatorQueue(await response.json());
}

async function loadTodayAnalytics(date: string): Promise<OperatorAnalytics> {
  const query = new URLSearchParams({ fromDate: date, toDate: date });
  const response = await apiFetch(`/api/operator-analytics?${query}`);
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(`Could not load today's earnings (HTTP ${response.status}).`);
  }
  const parsed = operatorAnalyticsSchema.safeParse(
    typeof payload === "object" && payload !== null && "analytics" in payload
      ? payload.analytics
      : null,
  );
  if (!parsed.success) {
    throw new Error("The analytics API returned invalid financial data.");
  }
  return parsed.data;
}

function appointmentCounts(appointments: QueueAppointment[]) {
  const todaysAppointments = appointments.filter(
    (appointment) =>
      appointment.status !== "CANCELLED" &&
      appointment.status !== "COMPLETED",
  );
  return {
    scheduled: appointments.filter(
      (appointment) => appointment.status !== "CANCELLED",
    ).length,
    waiting: appointments.filter(
      (appointment) =>
        appointment.status === "PENDING" ||
        appointment.status === "CONFIRMED",
    ).length,
    inProgress: appointments.filter(
      (appointment) => appointment.status === "IN_PROGRESS",
    ).length,
    completed: appointments.filter(
      (appointment) => appointment.status === "COMPLETED",
    ).length,
    next: todaysAppointments.slice(0, 4),
  };
}

export default function OperatorOverviewPage() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = useSession();
  const user = session?.user;
  const isOperator = user?.role === "OPERATOR";
  const doctorName = user?.name?.trim() || "Specialist";

  const [today, setToday] = useState("");
  const [appointments, setAppointments] = useState<QueueAppointment[]>([]);
  const [todayAnalytics, setTodayAnalytics] =
    useState<OperatorAnalytics | null>(null);
  const [queueError, setQueueError] = useState<OverviewError | null>(null);
  const [analyticsError, setAnalyticsError] =
    useState<OverviewError | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setToday(getBusinessDate()), 0);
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
    if (sessionPending || !isOperator || !today) return;
    let active = true;

    void Promise.allSettled([loadTodayQueue(), loadTodayAnalytics(today)])
      .then(([queueResult, analyticsResult]) => {
        if (!active) return;
        if (queueResult.status === "fulfilled") {
          setAppointments(
            queueResult.value.filter(
              (appointment) => appointment.date.slice(0, 10) === today,
            ),
          );
          setQueueError(null);
        } else {
          setAppointments([]);
          setQueueError(getError(queueResult.reason));
        }

        if (analyticsResult.status === "fulfilled") {
          setTodayAnalytics(analyticsResult.value);
          setAnalyticsError(null);
        } else {
          setTodayAnalytics(null);
          setAnalyticsError(getError(analyticsResult.reason));
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isOperator, loadAttempt, sessionPending, today]);

  const counts = useMemo(
    () => appointmentCounts(appointments),
    [appointments],
  );
  const todaysDateLabel = today ? formatDate(today) : "Today";
  const earnings =
    todayAnalytics?.metrics.grossRevenue.find(
      (item) => item.currency.toUpperCase() === "USD",
    )?.amount ??
    todayAnalytics?.metrics.grossRevenue[0]?.amount ??
    0;

  function retryOverview() {
    setIsLoading(true);
    setLoadAttempt((attempt) => attempt + 1);
  }

  if (sessionPending || !session || !isOperator) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
          <LoaderCircle
            className="size-5 animate-spin text-teal-600 dark:text-teal-300"
            aria-hidden="true"
          />
          Verifying specialist access…
        </div>
      </div>
    );
  }

  const statCards = [
    {
      label: "Scheduled today",
      value: counts.scheduled,
      icon: CalendarDays,
      color: "text-slate-800 dark:text-slate-100",
      iconColor: "text-slate-600 dark:text-slate-300",
    },
    {
      label: "Waiting / pending",
      value: counts.waiting,
      icon: Clock3,
      color: "text-amber-700 dark:text-amber-300",
      iconColor: "text-amber-700 dark:text-amber-300",
    },
    {
      label: "In consultation",
      value: counts.inProgress,
      icon: Activity,
      color: "text-cyan-700 dark:text-cyan-300",
      iconColor: "text-cyan-700 dark:text-cyan-300",
    },
    {
      label: "Completed",
      value: counts.completed,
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
            <Stethoscope className="size-3.5" aria-hidden="true" />
            Specialist workspace
          </Badge>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
            Welcome back, {doctorName}
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Here’s your practice overview for {todaysDateLabel}.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={retryOverview}
          disabled={isLoading}
          className="gap-2"
        >
          <RefreshCw
            className={`size-4 ${isLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          Refresh overview
        </Button>
      </motion.header>

      {(queueError || analyticsError) && (
        <Card
          role="alert"
          className="border border-amber-300 bg-amber-50/80 dark:border-amber-400/20 dark:bg-amber-400/5"
        >
          <CardContent className="flex items-start gap-3 p-4">
            <AlertCircle
              className="mt-0.5 size-5 shrink-0 text-amber-700 dark:text-amber-300"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="font-semibold text-amber-900 dark:text-amber-200">
                {queueError?.title || analyticsError?.title}
              </p>
              <p className="mt-1 break-words text-sm text-amber-800 dark:text-amber-200/80">
                {queueError?.message || analyticsError?.message}
              </p>
              <p className="mt-1 text-xs text-amber-800/80 dark:text-amber-200/60">
                Only live records are shown; no sample appointments or earnings are used.
              </p>
            </div>
          </CardContent>
        </Card>
      )}

      <section
        aria-label="Today's practice overview"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        {statCards.map(({ label, value, icon: Icon, color, iconColor }, index) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.04, duration: 0.2 }}
          >
            <Card className="border border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {label}
                  </p>
                  <p className={`mt-2 text-3xl font-semibold tracking-tight ${color}`}>
                    {isLoading ? <Skeleton className="h-9 w-12" /> : queueError ? "—" : value}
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

      <div className="grid gap-5 xl:grid-cols-[1.4fr_0.8fr]">
        <Card className="border border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
          <CardHeader className="flex flex-row items-start justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
            <div className="space-y-1">
              <CardTitle className="text-base text-slate-900 dark:text-slate-100">
                Today’s consultation schedule
              </CardTitle>
              <CardDescription>
                Your next patient appointments and their current status.
              </CardDescription>
            </div>
            <Link
              href="/dashboard/operator/queue"
              className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-teal-700 hover:text-teal-800 dark:text-teal-300 dark:hover:text-teal-200"
            >
              Open queue
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Link>
          </CardHeader>
          <CardContent className="p-4 sm:p-5">
            {isLoading ? (
              <div className="space-y-3">
                {Array.from({ length: 3 }, (_, index) => (
                  <Skeleton key={index} className="h-[68px] w-full" />
                ))}
              </div>
            ) : queueError ? null : counts.next.length > 0 ? (
              <div className="space-y-2.5">
                {counts.next.map((appointment) => (
                  <div
                    key={appointment.id}
                    className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white/70 p-3 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-slate-950/30"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex size-10 shrink-0 flex-col items-center justify-center rounded-lg border border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200">
                        <span className="text-[10px] font-semibold leading-none">
                          {formatTime(appointment.startTime).split(" ")[1]}
                        </span>
                        <span className="mt-1 text-xs font-bold leading-none">
                          {formatTime(appointment.startTime).slice(0, 5)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                          {appointment.patient?.name || "Patient profile unavailable"}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                          {appointment.mode === "ONLINE" ? (
                            <Video className="size-3.5 text-cyan-600 dark:text-cyan-300" aria-hidden="true" />
                          ) : (
                            <UsersRound className="size-3.5 text-emerald-600 dark:text-emerald-300" aria-hidden="true" />
                          )}
                          {appointment.mode === "ONLINE" ? "Telehealth" : "In-person"}
                          <span aria-hidden="true">·</span>
                          {formatTime(appointment.endTime)}
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant="outline"
                      className={
                        appointment.status === "IN_PROGRESS"
                          ? "w-fit border-cyan-500/25 bg-cyan-500/10 text-cyan-800 dark:text-cyan-300"
                          : appointment.status === "COMPLETED"
                            ? "w-fit border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                            : "w-fit border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                      }
                    >
                      {appointment.status === "IN_PROGRESS"
                        ? "In progress"
                        : appointment.status === "CONFIRMED"
                          ? "Scheduled"
                          : appointment.status === "COMPLETED"
                            ? "Completed"
                            : "Pending"}
                    </Badge>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-slate-300 px-5 py-10 text-center dark:border-slate-700">
                <CalendarDays
                  className="mx-auto size-8 text-slate-400"
                  aria-hidden="true"
                />
                <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
                  No upcoming consultations today.
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  New patient bookings will appear in your queue.
                </p>
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
          <CardHeader className="border-b border-slate-100 pb-4 dark:border-slate-800">
            <CardTitle className="text-base text-slate-900 dark:text-slate-100">
              Today’s earnings
            </CardTitle>
            <CardDescription>
              Verified USD payments recorded for today.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-3xl font-semibold tracking-tight text-emerald-700 dark:text-emerald-300">
                  {isLoading ? (
                    <Skeleton className="h-9 w-32" />
                  ) : analyticsError ? (
                    "—"
                  ) : (
                    formatMoney(earnings ?? 0)
                  )}
                </p>
                <p className="mt-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
                  {todayAnalytics?.metrics.grossRevenue
                    .filter((item) => item.currency.toUpperCase() !== "USD")
                    .map(
                      (item) =>
                        `${item.currency} ${new Intl.NumberFormat("en").format(item.amount)}`,
                    )
                    .join(" · ") || "No other currency payments"}
                </p>
              </div>
              <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-300">
                <WalletCards className="size-5" aria-hidden="true" />
              </div>
            </div>
            <Link
              href="/dashboard/operator/analytics"
              className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-teal-700 hover:text-teal-800 dark:text-teal-300 dark:hover:text-teal-200"
            >
              View earnings analytics
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>
          </CardContent>
        </Card>
      </div>

      <section aria-label="Operator quick links" className="grid gap-4 sm:grid-cols-2">
        {[
          {
            title: "Manage patient queue",
            description: "Review patient details and update consultation progress.",
            href: "/dashboard/operator/queue",
            icon: UsersRound,
            tint: "border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-300",
          },
          {
            title: "Manage consultation slots",
            description: "Publish or adjust your appointment availability.",
            href: "/dashboard/operator/slots",
            icon: CalendarDays,
            tint: "border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-300",
          },
        ].map(({ title, description, href, icon: Icon, tint }) => (
          <Link
            key={href}
            href={href}
            className="group rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/60"
          >
            <Card className="h-full border border-slate-200 bg-white/80 shadow-sm transition duration-200 group-hover:-translate-y-0.5 group-hover:border-teal-300 group-hover:shadow-md dark:border-slate-800 dark:bg-slate-900/60 dark:group-hover:border-teal-500/30">
              <CardContent className="flex items-center gap-4 p-5">
                <div className={`flex size-11 shrink-0 items-center justify-center rounded-xl border ${tint}`}>
                  <Icon className="size-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {title}
                  </h2>
                  <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
                    {description}
                  </p>
                </div>
                <ArrowRight
                  className="size-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-teal-700 dark:group-hover:text-teal-300"
                  aria-hidden="true"
                />
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>
    </div>
  );
}
