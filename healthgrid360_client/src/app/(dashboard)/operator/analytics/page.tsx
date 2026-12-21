"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { jsPDF } from "jspdf";
import { motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  ArrowDownToLine,
  CalendarDays,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  RefreshCw,
  Repeat2,
  Star,
  UsersRound,
  WalletCards,
} from "lucide-react";
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from "recharts";
import { toast } from "sonner";
import { TransactionTable } from "@/components/dashboard/operator/TransactionTable";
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
import { Tabs, TabsList, TabsPanel, TabsTab } from "@/components/ui/tabs";
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import {
  operatorAnalyticsSchema,
  type AnalyticsTransaction,
  type OperatorAnalytics,
} from "@/lib/operator-analytics";
import { getDashboardHomePath } from "@/lib/dashboard-routes";

type TimeRange = "TODAY" | "WEEK" | "MONTH" | "YTD" | "CUSTOM";
type DateRange = { fromDate: string; toDate: string };
type LoadError = { title: string; message: string };

function businessDate(date = new Date()) {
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

function shiftDate(date: string, days: number) {
  const shifted = new Date(`${date}T12:00:00.000Z`);
  shifted.setUTCDate(shifted.getUTCDate() + days);
  return shifted.toISOString().slice(0, 10);
}

function getDateRange(
  range: TimeRange,
  today: string,
  customFrom: string,
  customTo: string,
): DateRange | null {
  if (!today) return null;
  if (range === "CUSTOM") {
    if (!customFrom || !customTo || customFrom > customTo) return null;
    const span =
      (Date.parse(`${customTo}T00:00:00.000Z`) -
        Date.parse(`${customFrom}T00:00:00.000Z`)) /
      86_400_000;
    return span <= 365
      ? { fromDate: customFrom, toDate: customTo }
      : null;
  }

  if (range === "TODAY") return { fromDate: today, toDate: today };
  if (range === "YTD") {
    return { fromDate: `${today.slice(0, 4)}-01-01`, toDate: today };
  }
  if (range === "MONTH") {
    return { fromDate: `${today.slice(0, 7)}-01`, toDate: today };
  }

  const day = new Date(`${today}T12:00:00.000Z`).getUTCDay();
  const mondayOffset = day === 0 ? 6 : day - 1;
  return {
    fromDate: shiftDate(today, -mondayOffset),
    toDate: today,
  };
}

function getLoadError(error: unknown): LoadError {
  if (error instanceof ApiFetchError) {
    const title: Record<ApiFetchError["code"], string> = {
      AUTHENTICATION: "Session verification failed",
      CONFIGURATION: "Backend configuration issue",
      NETWORK: "Analytics service unavailable",
    };
    return { title: title[error.code], message: error.message };
  }
  return {
    title: "Could not load analytics",
    message:
      error instanceof Error
        ? error.message
        : "Please try again. No sample financial data is shown.",
  };
}

async function fetchAnalytics(range: DateRange): Promise<OperatorAnalytics> {
  const query = new URLSearchParams(range);
  const response = await apiFetch(`/api/analytics/operator?${query}`);
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message =
      typeof payload === "object" &&
      payload !== null &&
      "message" in payload &&
      typeof payload.message === "string"
        ? payload.message
        : `Could not load analytics (HTTP ${response.status}).`;
    throw new Error(message);
  }

  const parsed = operatorAnalyticsSchema.safeParse(
    typeof payload === "object" &&
      payload !== null &&
      "analytics" in payload
      ? payload.analytics
      : null,
  );
  if (!parsed.success) {
    throw new Error("The analytics API returned invalid financial data.");
  }
  return parsed.data;
}

function money(amount: number, currency = "BDT") {
  const formatted = new Intl.NumberFormat("en", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(amount);
  return currency === "BDT" ? `৳${formatted}` : `$${formatted}`;
}

function formatReportDate(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function currencyTotal(
  values: Array<{ currency: string; amount: number }>,
  currency: string,
) {
  return values.find((value) => value.currency.toUpperCase() === currency)
    ?.amount ?? 0;
}

function MiniSparkline({
  values,
  color,
}: {
  values: number[];
  color: string;
}) {
  if (values.length < 2 || values.every((value) => value === 0)) {
    return (
      <svg
        viewBox="0 0 120 34"
        className="h-9 w-28 text-slate-300 dark:text-slate-700"
        aria-hidden="true"
      >
        <path
          d="M2 28H118"
          fill="none"
          stroke="currentColor"
          strokeDasharray="3 4"
          strokeWidth="2"
        />
      </svg>
    );
  }

  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const spread = maximum - minimum || 1;
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * 116 + 2;
    const y = 30 - ((value - minimum) / spread) * 24;
    return `${x},${y}`;
  });
  return (
    <svg
      viewBox="0 0 120 34"
      className="h-9 w-28"
      role="img"
      aria-label="Revenue trend sparkline"
    >
      <polyline
        points={points.join(" ")}
        fill="none"
        stroke={color}
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.5"
      />
      <circle
        cx={points[points.length - 1].split(",")[0]}
        cy={points[points.length - 1].split(",")[1]}
        r="2.8"
        fill={color}
      />
    </svg>
  );
}

function ChartTooltip({
  active,
  payload,
  label,
  currency = "BDT",
}: TooltipContentProps<number, string> & {
  currency?: "BDT" | "USD";
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/60 bg-white/90 px-3 py-2.5 text-xs shadow-xl shadow-slate-900/10 backdrop-blur-xl dark:border-slate-700 dark:bg-slate-900/90">
      <p className="mb-1.5 font-semibold text-slate-900 dark:text-slate-100">
        {label}
      </p>
      {payload.map((item) => {
        const key = String(item.dataKey);
        const value = typeof item.value === "number" ? item.value : 0;
        return (
          <p
            key={key}
            className="flex items-center justify-between gap-5 py-0.5 text-slate-600 dark:text-slate-300"
          >
            <span>
              {key === "revenue" ? `Revenue (${currency})` : "Consultations"}
            </span>
            <span className="font-semibold tabular-nums text-slate-900 dark:text-white">
              {key === "revenue" ? money(value, currency) : value}
            </span>
          </p>
        );
      })}
    </div>
  );
}

function EfficiencyTooltip({
  active,
  payload,
}: TooltipContentProps<number, string>) {
  const item = payload?.[0]?.payload as
    | {
        label: string;
        appointments: number;
        capacity: number;
        booked: number;
        efficiencyPercent: number;
      }
    | undefined;
  if (!active || !item) return null;
  return (
    <div className="rounded-xl border border-white/60 bg-white/90 px-3 py-2.5 text-xs shadow-xl backdrop-blur-xl dark:border-slate-700 dark:bg-slate-900/90">
      <p className="font-semibold text-slate-900 dark:text-slate-100">
        {item.label}
      </p>
      <p className="mt-1 text-slate-600 dark:text-slate-300">
        {item.appointments} appointments · {item.booked}/{item.capacity} slots
      </p>
      <p className="mt-1 font-semibold text-teal-700 dark:text-teal-300">
        {item.efficiencyPercent}% capacity used
      </p>
    </div>
  );
}

function FieldError({ children }: { children?: string }) {
  if (!children) return null;
  return <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{children}</p>;
}

function writePdfLines(document: jsPDF, lines: string[]) {
  let y = 18;
  for (const line of lines) {
    const wrapped = document.splitTextToSize(line, 180);
    const height = Math.max(wrapped.length, 1) * 7;
    if (y + height > 280) {
      document.addPage();
      y = 18;
    }
    if (wrapped.length) document.text(wrapped, 14, y);
    y += line ? height : 5;
  }
}

export default function OperatorAnalyticsPage() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = useSession();
  const user = session?.user;
  const isOperator = user?.role === "OPERATOR";
  const doctorName = user?.name?.trim() || "Specialist";

  const [today, setToday] = useState("");
  const [timeRange, setTimeRange] = useState<TimeRange>("MONTH");
  const [trendCurrency, setTrendCurrency] = useState<"BDT" | "USD">("BDT");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [analytics, setAnalytics] = useState<OperatorAnalytics | null>(null);
  const [loadError, setLoadError] = useState<LoadError | null>(null);
  const [loadedRequestKey, setLoadedRequestKey] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const current = businessDate();
      setToday(current);
      setCustomFrom(current);
      setCustomTo(current);
    }, 0);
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

  const dateRange = useMemo(
    () => getDateRange(timeRange, today, customFrom, customTo),
    [customFrom, customTo, timeRange, today],
  );
  const requestKey = dateRange
    ? `${dateRange.fromDate}:${dateRange.toDate}:${loadAttempt}`
    : "";
  const isLoading =
    sessionPending ||
    (isOperator &&
      (!today || (Boolean(requestKey) && loadedRequestKey !== requestKey)));
  const customRangeError =
    timeRange === "CUSTOM" && today
      ? !customFrom || !customTo
        ? "Choose both dates for a custom range."
        : customFrom > customTo
          ? "Start date must be on or before end date."
          : Date.parse(`${customTo}T00:00:00.000Z`) -
                Date.parse(`${customFrom}T00:00:00.000Z`) >
              365 * 86_400_000
            ? "Choose a range of 366 days or less."
            : ""
      : "";

  useEffect(() => {
    if (sessionPending || !isOperator || !dateRange || !requestKey) return;
    let active = true;
    void fetchAnalytics(dateRange)
      .then((result) => {
        if (!active) return;
        setAnalytics(result);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setAnalytics(null);
        setLoadError(getLoadError(error));
      })
      .finally(() => {
        if (active) setLoadedRequestKey(requestKey);
      });

    return () => {
      active = false;
    };
  }, [dateRange, isOperator, requestKey, sessionPending]);

  const isRequestCurrent = loadedRequestKey === requestKey;
  const showError = Boolean(loadError && isRequestCurrent);
  const currentAnalytics =
    isRequestCurrent && !loadError ? analytics : null;
  const metrics = currentAnalytics?.metrics;
  const paidRevenue = metrics?.grossRevenue ?? [];
  const escrowRevenue = metrics?.escrowAwaitingCompletion ?? [];
  const revenueChange = metrics?.revenueChangePercent ?? null;
  const modeTotal =
    currentAnalytics?.revenueByMode.reduce(
      (sum, item) => sum + item.revenue,
      0,
    ) ?? 0;
  const rangeLabel = dateRange
    ? `${formatReportDate(dateRange.fromDate)} – ${formatReportDate(dateRange.toDate)}`
    : "Select date range";

  function exportReport() {
    if (!currentAnalytics || !dateRange) {
      toast.error("Analytics are not ready to export.");
      return;
    }

    const document = new jsPDF();
    const reportMetrics = currentAnalytics.metrics;
    const revenueByCurrency = reportMetrics.grossRevenue
      .map(({ currency, amount }) => `${currency} ${amount.toFixed(2)}`)
      .join(" · ") || "No paid revenue";
    const escrowByCurrency = reportMetrics.escrowAwaitingCompletion
      .map(({ currency, amount }) => `${currency} ${amount.toFixed(2)}`)
      .join(" · ") || "0";
    const lines = [
      "HealthGrid 360 | Specialist Financial Report",
      `Specialist: ${doctorName}`,
      `Period: ${dateRange.fromDate} to ${dateRange.toDate}`,
      "",
      `Gross paid revenue: ${revenueByCurrency}`,
      `Completed consultations: ${reportMetrics.completedConsultations}`,
      `Total appointment volume: ${reportMetrics.totalAppointmentVolume}`,
      `Average completed BDT fee: BDT ${reportMetrics.averageCompletedFeeBdt.toFixed(2)}`,
      `Average patient rating: ${reportMetrics.averagePatientRating === null ? "No ratings yet" : `${reportMetrics.averagePatientRating.toFixed(1)} / 5 (${reportMetrics.patientRatingCount} reviews)`}`,
      `Paid appointments awaiting completion: ${escrowByCurrency}`,
      `Upcoming booked appointments: ${reportMetrics.upcomingBookedSlots}`,
      `Repeat patient rate: ${reportMetrics.repeatRatePercent}%`,
      "",
      "Recent transactions:",
      ...currentAnalytics.transactions.map(
        (transaction) =>
          `${transaction.transactionId} | ${transaction.patientName} | ${transaction.currency} ${transaction.amount.toFixed(2)} | ${transaction.status}`,
      ),
    ];
    writePdfLines(document, lines);
    document.save(
      `healthgrid360-financial-report-${dateRange.fromDate}-to-${dateRange.toDate}.pdf`,
    );
    toast.success("Financial report downloaded.");
  }

  function downloadInvoice(transaction: AnalyticsTransaction) {
    const document = new jsPDF();
    const lines = [
      "HealthGrid 360 | Payment Receipt",
      `Transaction ID: ${transaction.transactionId}`,
      `Patient: ${transaction.patientName}`,
      `Payment date: ${formatReportDate(transaction.createdAt)}`,
      `Appointment date: ${transaction.appointmentDate}`,
      `Consultation time: ${transaction.startTime} - ${transaction.endTime}`,
      `Mode: ${transaction.mode === "ONLINE" ? "Telehealth" : "In-person"}`,
      `Payment gateway: ${transaction.provider === "stripe" ? "Stripe" : "SSLCommerz"}`,
      `Amount: ${transaction.currency} ${transaction.amount.toFixed(2)}`,
      `Payment status: ${transaction.status}`,
      `Specialist: ${doctorName}`,
    ];
    writePdfLines(document, lines);
    document.save(`receipt-${transaction.transactionId}.pdf`);
    toast.success("Payment receipt downloaded.");
  }

  function retryAnalytics() {
    setLoadError(null);
    setLoadedRequestKey("");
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

  const revenueValues =
    currentAnalytics?.revenueTrend.map((point) => point.revenue) ?? [];
  const revenueTrendData =
    currentAnalytics?.revenueTrend.map((point) => ({
      ...point,
      revenue: point.revenueByCurrency[trendCurrency],
    })) ?? [];
  const consultationValues =
    currentAnalytics?.revenueTrend.map((point) => point.consultations) ?? [];
  const metricsCards = [
    {
      label: "Total gross revenue",
      value: isLoading ? null : money(currencyTotal(paidRevenue, "BDT")),
      context:
        revenueChange === null
          ? "No previous paid revenue to compare"
          : `${revenueChange >= 0 ? "+" : ""}${revenueChange}% vs previous period`,
      icon: WalletCards,
      accent: "text-emerald-700 dark:text-emerald-300",
      iconColor: "text-emerald-700 dark:text-emerald-300",
      spark: "revenue" as const,
    },
    {
      label: "Appointment volume",
      value: isLoading ? null : String(metrics?.totalAppointmentVolume ?? 0),
      context: "Non-cancelled appointments in this reporting period",
      icon: UsersRound,
      accent: "text-slate-700 dark:text-slate-200",
      iconColor: "text-slate-600 dark:text-slate-300",
      spark: "consultations" as const,
    },
    {
      label: "Completed consultations",
      value: isLoading ? null : String(metrics?.completedConsultations ?? 0),
      context: `Avg. ${money(metrics?.averageCompletedFeeBdt ?? 0)} / completed BDT consultation`,
      icon: CheckCircle2,
      accent: "text-cyan-700 dark:text-cyan-300",
      iconColor: "text-cyan-700 dark:text-cyan-300",
      spark: "consultations" as const,
    },
    {
      label: "Average patient rating",
      value: isLoading
        ? null
        : metrics?.averagePatientRating === null ||
            metrics?.averagePatientRating === undefined
          ? "—"
          : `${metrics.averagePatientRating.toFixed(1)} / 5`,
      context:
        metrics?.patientRatingCount
          ? `${metrics.patientRatingCount} patient reviews`
          : "No patient ratings recorded",
      icon: Star,
      accent: "text-amber-700 dark:text-amber-300",
      iconColor: "text-amber-700 dark:text-amber-300",
      spark: null,
    },
    {
      label: "Pending escrow payouts",
      value: isLoading
        ? null
        : money(currencyTotal(escrowRevenue, "BDT")),
      context: `${metrics?.upcomingBookedSlots ?? 0} upcoming booked appointments · paid, awaiting visit`,
      icon: Clock3,
      accent: "text-amber-700 dark:text-amber-300",
      iconColor: "text-amber-700 dark:text-amber-300",
      spark: null,
    },
    {
      label: "Patient repeat rate",
      value: isLoading ? null : `${metrics?.repeatRatePercent ?? 0}%`,
      context: `${(metrics?.repeatRateChangePoints ?? 0) >= 0 ? "+" : ""}${metrics?.repeatRateChangePoints ?? 0} pp vs previous period`,
      icon: Repeat2,
      accent: "text-violet-700 dark:text-violet-300",
      iconColor: "text-violet-700 dark:text-violet-300",
      spark: null,
    },
  ];

  return (
    <div className="mx-auto w-full max-w-[1480px] space-y-6">
      <motion.header
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex flex-col justify-between gap-5 xl:flex-row xl:items-end"
      >
        <div>
          <Badge
            variant="outline"
            className="mb-3 gap-1.5 border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200"
          >
            <Activity className="size-3.5" aria-hidden="true" />
            Specialist insights
          </Badge>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
            Earnings &amp; Performance Analytics
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
            Real-time financial metrics, patient volume trends, and payout history.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="min-w-52 space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
            Time range
            <Select
              value={timeRange}
              onChange={(event) => setTimeRange(event.target.value as TimeRange)}
              aria-label="Select analytics time range"
            >
              <option value="TODAY">Today</option>
              <option value="WEEK">This week</option>
              <option value="MONTH">This month</option>
              <option value="YTD">Year to date</option>
              <option value="CUSTOM">Custom date range</option>
            </Select>
          </label>
          <Button
            type="button"
            disabled={!currentAnalytics}
            onClick={exportReport}
            className="h-10 gap-2 rounded-xl bg-teal-700 text-white shadow-lg shadow-teal-900/10 hover:bg-teal-600 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
          >
            <ArrowDownToLine className="size-4" aria-hidden="true" />
            Export Financial Report
          </Button>
        </div>
      </motion.header>

      {timeRange === "CUSTOM" && (
        <Card className="border border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
          <CardContent className="grid gap-3 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              From
              <Input
                type="date"
                max={customTo || today}
                value={customFrom}
                onChange={(event) => setCustomFrom(event.target.value)}
                aria-label="Custom range start date"
                aria-invalid={Boolean(customRangeError)}
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              To
              <Input
                type="date"
                min={customFrom}
                max={today}
                value={customTo}
                onChange={(event) => setCustomTo(event.target.value)}
                aria-label="Custom range end date"
                aria-invalid={Boolean(customRangeError)}
              />
            </label>
            <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 sm:pb-2">
              <CalendarDays className="size-4 shrink-0" aria-hidden="true" />
              {rangeLabel}
            </p>
            <div className="sm:col-span-3">
              <FieldError>{customRangeError}</FieldError>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Reporting period: {rangeLabel}
        </p>
        {currentAnalytics && (
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Currency totals are shown separately; BDT charts exclude USD payments.
          </p>
        )}
      </div>

      {showError && loadError && (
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
                  Only database-backed financial records are shown.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={retryAnalytics}
              className="shrink-0 gap-2 border-rose-300 bg-white text-rose-800 hover:bg-rose-100 dark:border-rose-400/30 dark:bg-slate-950 dark:text-rose-200 dark:hover:bg-rose-500/10"
            >
              <RefreshCw className="size-4" aria-hidden="true" />
              Retry connection
            </Button>
          </CardContent>
        </Card>
      )}

      <section
        aria-label="Financial and performance summary"
        className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6"
      >
        {metricsCards.map(
          ({ label, value, context, icon: Icon, accent, iconColor, spark }, index) => (
            <motion.div
              key={label}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.04, duration: 0.2 }}
            >
              <Card className="h-full border border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
                <CardContent className="flex h-full flex-col justify-between gap-4 p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                        {label}
                      </p>
                      <p className={`mt-2 text-2xl font-semibold tracking-tight ${accent}`}>
                        {isLoading ? (
                          <Skeleton className="h-8 w-32" />
                        ) : showError ? (
                          "—"
                        ) : (
                          value
                        )}
                      </p>
                    </div>
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70">
                      <Icon className={`size-5 ${iconColor}`} aria-hidden="true" />
                    </div>
                  </div>
                  <div className="flex items-end justify-between gap-2">
                    <p className="min-h-8 max-w-[78%] text-xs leading-5 text-slate-500 dark:text-slate-400">
                      {isLoading ? (
                        <Skeleton className="mt-1 h-4 w-36" />
                      ) : showError ? (
                        "Live metrics unavailable"
                      ) : (
                        context
                      )}
                    </p>
                    {spark && currentAnalytics && (
                      <MiniSparkline
                        values={
                          spark === "revenue"
                            ? revenueValues
                            : consultationValues
                        }
                        color={spark === "revenue" ? "#10b981" : "#06b6d4"}
                      />
                    )}
                  </div>
                  {label === "Total gross revenue" &&
                    !isLoading &&
                    !showError &&
                    paidRevenue.some(
                      (item) => item.currency.toUpperCase() !== "BDT",
                    ) && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Also paid:{" "}
                        {paidRevenue
                          .filter(
                            (item) => item.currency.toUpperCase() !== "BDT",
                          )
                          .map(({ currency, amount }) => money(amount, currency))
                          .join(" · ")}
                      </p>
                    )}
                  {label === "Pending escrow payouts" &&
                    !isLoading &&
                    !showError &&
                    escrowRevenue.some(
                      (item) => item.currency.toUpperCase() !== "BDT",
                    ) && (
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Other currencies:{" "}
                        {escrowRevenue
                          .filter(
                            (item) => item.currency.toUpperCase() !== "BDT",
                          )
                          .map(({ currency, amount }) => money(amount, currency))
                          .join(" · ")}
                      </p>
                    )}
                </CardContent>
              </Card>
            </motion.div>
          ),
        )}
      </section>

      <Card className="border border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
        <CardHeader className="gap-1 border-b border-slate-100 pb-4 dark:border-slate-800">
          <CardTitle className="text-base text-slate-900 dark:text-slate-100">
            Revenue &amp; consultation performance
          </CardTitle>
          <CardDescription className="text-slate-500 dark:text-slate-400">
            Compare paid BDT revenue, consultation volume, and slot utilization.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-4 sm:p-5">
          <Tabs defaultValue="trends">
            <TabsList aria-label="Analytics chart views" className="mb-5 max-w-md">
              <TabsTab value="trends">Revenue trends</TabsTab>
              <TabsTab value="efficiency">Peak hours &amp; capacity</TabsTab>
            </TabsList>

            <TabsPanel value="trends">
              {isLoading ? (
                <div className="grid gap-4 xl:grid-cols-[1.7fr_0.9fr]">
                  <Skeleton className="h-[340px] w-full rounded-xl" />
                  <Skeleton className="h-[340px] w-full rounded-xl" />
                </div>
              ) : showError ? null : (
                <div className="grid gap-4 xl:grid-cols-[1.7fr_0.9fr]">
                  <Card className="border border-slate-200 bg-white/70 shadow-none dark:border-slate-800 dark:bg-slate-950/30">
                    <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3 pb-1">
                      <div>
                        <CardTitle className="text-sm text-slate-900 dark:text-slate-100">
                          Revenue &amp; patient volume
                        </CardTitle>
                        <CardDescription>
                          Paid {trendCurrency} receipts and non-cancelled
                          appointments
                        </CardDescription>
                      </div>
                      <div
                        className="flex gap-1"
                        aria-label="Revenue trend currency"
                      >
                        <Button
                          type="button"
                          size="sm"
                          variant={trendCurrency === "BDT" ? "default" : "outline"}
                          aria-pressed={trendCurrency === "BDT"}
                          onClick={() => setTrendCurrency("BDT")}
                        >
                          BDT ৳
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant={trendCurrency === "USD" ? "default" : "outline"}
                          aria-pressed={trendCurrency === "USD"}
                          onClick={() => setTrendCurrency("USD")}
                        >
                          USD $
                        </Button>
                      </div>
                    </CardHeader>
                    <CardContent className="px-2 pb-4 pt-2 sm:px-4">
                      {currentAnalytics?.revenueTrend.length ? (
                        <div className="h-[280px] w-full" aria-label="Revenue and consultation trend chart">
                          <ResponsiveContainer width="100%" height="100%">
                            <ComposedChart
                              data={revenueTrendData}
                              margin={{ top: 12, right: 8, left: 0, bottom: 0 }}
                            >
                              <defs>
                                <linearGradient
                                  id="revenueFill"
                                  x1="0"
                                  y1="0"
                                  x2="0"
                                  y2="1"
                                >
                                  <stop
                                    offset="0%"
                                    stopColor="#0f766e"
                                    stopOpacity={0.28}
                                  />
                                  <stop
                                    offset="95%"
                                    stopColor="#0f766e"
                                    stopOpacity={0.015}
                                  />
                                </linearGradient>
                              </defs>
                              <CartesianGrid
                                strokeDasharray="3 6"
                                vertical={false}
                                stroke="rgba(148,163,184,0.2)"
                              />
                              <XAxis
                                dataKey="label"
                                tickLine={false}
                                axisLine={false}
                                minTickGap={20}
                                tick={{ fill: "#94a3b8", fontSize: 11 }}
                              />
                              <YAxis
                                yAxisId="revenue"
                                tickLine={false}
                                axisLine={false}
                                width={58}
                                tick={{ fill: "#94a3b8", fontSize: 11 }}
                                tickFormatter={(value: number) =>
                                  value >= 1000
                                    ? `${trendCurrency === "BDT" ? "৳" : "$"}${Math.round(value / 1000)}k`
                                    : `${trendCurrency === "BDT" ? "৳" : "$"}${value}`
                                }
                              />
                              <YAxis
                                yAxisId="consultations"
                                orientation="right"
                                tickLine={false}
                                axisLine={false}
                                width={34}
                                allowDecimals={false}
                                tick={{ fill: "#94a3b8", fontSize: 11 }}
                              />
                              <Tooltip
                                content={(
                                  props: TooltipContentProps<number, string>,
                                ) => (
                                  <ChartTooltip
                                    {...props}
                                    currency={trendCurrency}
                                  />
                                )}
                                cursor={{
                                  stroke: "rgba(20,184,166,0.35)",
                                  strokeDasharray: "4 4",
                                }}
                              />
                              <Area
                                yAxisId="revenue"
                                type="monotone"
                                dataKey="revenue"
                                stroke="#0f766e"
                                strokeWidth={2.5}
                                fill="url(#revenueFill)"
                                activeDot={{ r: 5, strokeWidth: 0 }}
                              />
                              <Line
                                yAxisId="consultations"
                                type="monotone"
                                dataKey="consultations"
                                stroke="#06b6d4"
                                strokeWidth={2}
                                dot={false}
                                activeDot={{ r: 4, strokeWidth: 0 }}
                              />
                            </ComposedChart>
                          </ResponsiveContainer>
                        </div>
                      ) : (
                        <div className="flex h-[280px] items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                          No trend data for this period.
                        </div>
                      )}
                      <div className="mt-2 flex flex-wrap gap-4 px-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-2">
                          <span className="size-2 rounded-full bg-teal-700" />
                          Revenue ({trendCurrency})
                        </span>
                        <span className="inline-flex items-center gap-2">
                          <span className="size-2 rounded-full bg-cyan-500" />
                          Consultations
                        </span>
                      </div>
                    </CardContent>
                  </Card>

                  <Card className="border border-slate-200 bg-white/70 shadow-none dark:border-slate-800 dark:bg-slate-950/30">
                    <CardHeader className="pb-1">
                      <CardTitle className="text-sm text-slate-900 dark:text-slate-100">
                        Revenue by consultation mode
                      </CardTitle>
                      <CardDescription>
                        Paid BDT revenue distribution
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="pb-5">
                      {modeTotal > 0 ? (
                        <>
                          <div className="relative mx-auto h-[230px] max-w-[320px]">
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                  data={currentAnalytics?.revenueByMode}
                                  dataKey="revenue"
                                  nameKey="mode"
                                  innerRadius="62%"
                                  outerRadius="84%"
                                  paddingAngle={4}
                                  stroke="none"
                                >
                                  <Cell fill="#06b6d4" />
                                  <Cell fill="#10b981" />
                                </Pie>
                                <Tooltip
                                  content={({
                                    active,
                                    payload,
                                  }: TooltipContentProps<number, string>) => {
                                    const datum = payload?.[0]?.payload as
                                      | { mode: string; revenue: number }
                                      | undefined;
                                    if (!active || !datum) return null;
                                    return (
                                      <div className="rounded-xl border border-white/60 bg-white/90 px-3 py-2 text-xs shadow-xl backdrop-blur-xl dark:border-slate-700 dark:bg-slate-900/90">
                                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                                          {datum.mode === "ONLINE"
                                            ? "Telehealth"
                                            : "In-person"}
                                        </p>
                                        <p className="mt-1 text-slate-600 dark:text-slate-300">
                                          {money(datum.revenue)}
                                        </p>
                                      </div>
                                    );
                                  }}
                                />
                              </PieChart>
                            </ResponsiveContainer>
                            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                Paid revenue
                              </span>
                              <span className="mt-1 text-xl font-semibold text-slate-900 dark:text-white">
                                {money(modeTotal)}
                              </span>
                            </div>
                          </div>
                          <div className="mt-2 space-y-2">
                            {currentAnalytics?.revenueByMode.map((item) => {
                              const percent = Math.round(
                                (item.revenue / modeTotal) * 100,
                              );
                              return (
                                <div
                                  key={item.mode}
                                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2 dark:border-slate-800"
                                >
                                  <span className="flex min-w-0 items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
                                    <span
                                      className={`size-2 shrink-0 rounded-full ${
                                        item.mode === "ONLINE"
                                          ? "bg-cyan-500"
                                          : "bg-emerald-500"
                                      }`}
                                    />
                                    <span className="truncate">
                                      {item.mode === "ONLINE"
                                        ? "Telehealth"
                                        : "In-person clinic"}
                                    </span>
                                  </span>
                                  <span className="shrink-0 text-right text-xs font-semibold text-slate-900 dark:text-slate-100">
                                    {percent}% · {money(item.revenue)}
                                  </span>
                                </div>
                              );
                            })}
                          </div>
                        </>
                      ) : (
                        <div className="flex h-[300px] flex-col items-center justify-center text-center">
                          <UsersRound
                            className="size-8 text-slate-400"
                            aria-hidden="true"
                          />
                          <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
                            No paid mode breakdown yet.
                          </p>
                          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                            Verified payments will appear here.
                          </p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              )}
            </TabsPanel>

            <TabsPanel value="efficiency">
              {isLoading ? (
                <Skeleton className="h-[340px] w-full rounded-xl" />
              ) : showError ? null : (
                <Card className="border border-slate-200 bg-white/70 shadow-none dark:border-slate-800 dark:bg-slate-950/30">
                  <CardHeader className="pb-1">
                    <CardTitle className="text-sm text-slate-900 dark:text-slate-100">
                      Peak consultation hours &amp; slot efficiency
                    </CardTitle>
                    <CardDescription>
                      Booked appointment count and capacity utilization by time window.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="px-2 pb-5 pt-4 sm:px-5">
                    {currentAnalytics?.slotEfficiency.length ? (
                      <div className="h-[280px] w-full" aria-label="Consultation booking density by time window">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart
                            data={currentAnalytics.slotEfficiency}
                            layout="vertical"
                            margin={{ top: 8, right: 34, left: 8, bottom: 8 }}
                          >
                            <CartesianGrid
                              strokeDasharray="3 6"
                              horizontal={false}
                              stroke="rgba(148,163,184,0.2)"
                            />
                            <XAxis
                              type="number"
                              allowDecimals={false}
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: "#94a3b8", fontSize: 11 }}
                            />
                            <YAxis
                              type="category"
                              dataKey="label"
                              width={160}
                              axisLine={false}
                              tickLine={false}
                              tick={{ fill: "#64748b", fontSize: 11 }}
                            />
                            <Tooltip content={EfficiencyTooltip} />
                            <Bar
                              dataKey="appointments"
                              name="Appointments"
                              radius={[0, 8, 8, 0]}
                              barSize={30}
                              background={{ fill: "rgba(148,163,184,0.08)", radius: 8 }}
                            >
                              {(currentAnalytics?.slotEfficiency ?? []).map(
                                (item, index) => (
                                  <Cell
                                    key={item.key}
                                    fill={
                                      ["#06b6d4", "#0f766e", "#8b5cf6"][index]
                                    }
                                  />
                                ),
                              )}
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="flex h-[280px] items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                        No consultation slots in this period.
                      </div>
                    )}
                    <div className="mt-3 grid gap-2 sm:grid-cols-3">
                      {currentAnalytics?.slotEfficiency.map((item) => (
                        <div
                          key={item.key}
                          className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white/70 px-3 py-2.5 dark:border-slate-800 dark:bg-slate-900/50"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                              {item.label.split(" · ")[0]}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                              {item.appointments} appointments · {item.booked}/{item.capacity} slots
                            </p>
                          </div>
                          <span className="shrink-0 text-sm font-semibold text-teal-700 dark:text-teal-300">
                            {item.efficiencyPercent}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}
            </TabsPanel>
          </Tabs>
        </CardContent>
      </Card>

      <Card className="overflow-hidden border border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
        <CardHeader className="flex flex-col gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
          <div className="space-y-1">
            <CardTitle className="text-base text-slate-900 dark:text-slate-100">
              Recent Transactions &amp; Settlements
            </CardTitle>
            <CardDescription className="text-slate-500 dark:text-slate-400">
              Latest payment records for your appointments in this reporting period.
            </CardDescription>
          </div>
          <Badge
            variant="outline"
            className="w-fit border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200"
          >
            {isLoading
              ? "Loading"
              : `${currentAnalytics?.transactions.length ?? 0} recent records`}
          </Badge>
        </CardHeader>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="space-y-3 p-4" aria-label="Loading transactions">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-14 w-full" />
              ))}
            </div>
          ) : showError ? null : (
            <TransactionTable
              transactions={currentAnalytics?.transactions ?? []}
              onDownloadInvoice={downloadInvoice}
            />
          )}
        </CardContent>
      </Card>
      <p className="flex items-start gap-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
        <Clock3 className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
        Payout estimate represents verified paid appointments that are upcoming
        or not yet completed; actual provider settlement timing is not tracked.
      </p>
    </div>
  );
}
