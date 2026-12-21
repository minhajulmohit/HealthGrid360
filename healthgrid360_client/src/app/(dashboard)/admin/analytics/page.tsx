"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CalendarDays,
  CreditCard,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Stethoscope,
  Users,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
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
import { getDashboardHomePath } from "@/lib/dashboard-routes";
import { formatCurrency } from "@/lib/utils/formatCurrency";

const analyticsSchema = z.object({
  users: z.object({
    total: z.number(),
    patients: z.number(),
    operators: z.number(),
  }),
  doctors: z.object({
    total: z.number(),
    verified: z.number(),
    pendingVerification: z.number(),
  }),
  appointments: z.object({
    total: z.number(),
    byStatus: z.record(z.string(), z.number()),
  }),
  revenue: z.array(
    z.object({
      total: z.number(),
      currency: z.string(),
      transactions: z.number(),
    }),
  ),
  revenueByProvider: z
    .array(
      z.object({
        provider: z.string(),
        currency: z.string(),
        total: z.number(),
        transactions: z.number(),
      }),
    )
    .optional(),
  monthlyRevenue: z
    .array(
      z.object({
        month: z.string(),
        currency: z.string(),
        total: z.number(),
      }),
    )
    .optional(),
  specialtyDistribution: z
    .array(
      z.object({
        specialty: z.string(),
        consultations: z.number(),
      }),
    )
    .optional(),
  topDoctors: z
    .array(
      z.object({
        doctorId: z.string(),
        doctorName: z.string(),
        appointments: z.number(),
      }),
    )
    .optional(),
});

type Analytics = z.infer<typeof analyticsSchema>;
type DateRange = "30d" | "90d" | "12m" | "all";
const EMPTY_MONTHLY_REVENUE: NonNullable<Analytics["monthlyRevenue"]> = [];

const dateRangeOptions: Array<{ value: DateRange; label: string }> = [
  { value: "30d", label: "Last 30 days" },
  { value: "90d", label: "Last 90 days" },
  { value: "12m", label: "Last 12 months" },
  { value: "all", label: "All time" },
];

function getDateRangeQuery(range: DateRange) {
  if (range === "all") return "";

  const now = new Date();
  const from = new Date(now);
  if (range === "30d") from.setUTCDate(from.getUTCDate() - 29);
  if (range === "90d") from.setUTCDate(from.getUTCDate() - 89);
  if (range === "12m") {
    from.setUTCDate(1);
    from.setUTCMonth(from.getUTCMonth() - 11);
  }

  const params = new URLSearchParams({
    fromDate: from.toISOString().slice(0, 10),
    toDate: now.toISOString().slice(0, 10),
  });
  return `?${params.toString()}`;
}

function formatMonth(month: string) {
  const [year, value] = month.split("-").map(Number);
  if (!year || !value) return month;
  return new Intl.DateTimeFormat("en-US", { month: "short" }).format(
    new Date(Date.UTC(year, value - 1, 1)),
  );
}

async function getResponseError(response: Response) {
  try {
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string"
    ) {
      return body.message;
    }
  } catch {
    // Use the HTTP status when the server does not return JSON.
  }
  return `Unable to load analytics (HTTP ${response.status}).`;
}

function MetricCard({
  title,
  value,
  detail,
  Icon,
  tone,
}: {
  title: string;
  value: string;
  detail: string;
  Icon: LucideIcon;
  tone: "blue" | "teal" | "violet" | "amber";
}) {
  const toneStyles = {
    blue: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    teal: "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
    violet:
      "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300",
    amber:
      "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  }[tone];

  return (
    <Card className="border border-slate-200 bg-white/80 py-0 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
      <CardContent className="flex items-start justify-between gap-4 p-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
            {title}
          </p>
          <p className="mt-2 truncate text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
            {value}
          </p>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
            {detail}
          </p>
        </div>
        <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${toneStyles}`}>
          <Icon className="size-5" aria-hidden="true" />
        </span>
      </CardContent>
    </Card>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-6">
      <Skeleton className="h-36 rounded-3xl bg-slate-200 dark:bg-slate-800" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton
            key={index}
            className="h-32 rounded-2xl bg-slate-200 dark:bg-slate-800"
          />
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        {Array.from({ length: 2 }, (_, index) => (
          <Skeleton
            key={index}
            className="h-80 rounded-2xl bg-slate-200 dark:bg-slate-800"
          />
        ))}
      </div>
    </div>
  );
}

export default function AdminAnalyticsPage() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = useSession();
  const isAdmin = session?.user.role === "ADMIN";
  const [dateRange, setDateRange] = useState<DateRange>("12m");
  const [refreshKey, setRefreshKey] = useState(0);
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const hasLoadedAnalytics = useRef(false);

  useEffect(() => {
    if (sessionPending) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    if (!isAdmin) {
      router.replace(getDashboardHomePath(session.user.role) ?? "/login");
    }
  }, [isAdmin, router, session, sessionPending]);

  useEffect(() => {
    if (sessionPending || !isAdmin) return;

    const controller = new AbortController();
    const signal = controller.signal;

    async function loadAnalytics() {
      try {
        const response = await apiFetch(
          `/api/admin/analytics${getDateRangeQuery(dateRange)}`,
          { signal },
        );
        if (!response.ok) {
          throw new Error(await getResponseError(response));
        }

        const result = analyticsSchema.safeParse(await response.json());
        if (!result.success) {
          throw new Error("The analytics service returned an invalid response.");
        }
        if (signal.aborted) return;
        hasLoadedAnalytics.current = true;
        setLoadError("");
        setAnalytics(result.data);
      } catch (error) {
        if (signal.aborted) return;
        const message =
          error instanceof ApiFetchError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Unable to load analytics.";
        console.error("Loading admin analytics failed", error);
        setLoadError(message);
        toast.error(message);
      } finally {
        if (!signal.aborted) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    }

    void loadAnalytics();
    return () => controller.abort();
  }, [dateRange, isAdmin, refreshKey, sessionPending]);

  const monthlyRevenue = analytics?.monthlyRevenue ?? EMPTY_MONTHLY_REVENUE;
  const providerRevenue = analytics?.revenueByProvider ?? [];
  const specialties = analytics?.specialtyDistribution ?? [];
  const topDoctors = analytics?.topDoctors ?? [];
  const months = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 12 }, (_, index) => {
      const month = new Date(
        Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + index, 1),
      );
      return `${month.getUTCFullYear()}-${String(month.getUTCMonth() + 1).padStart(2, "0")}`;
    });
  }, []);
  const currencies = useMemo(
    () =>
      Array.from(
        new Set(["USD", "BDT", ...monthlyRevenue.map((item) => item.currency)]),
      ),
    [monthlyRevenue],
  );
  const maxMonthlyByCurrency = useMemo(
    () =>
      Object.fromEntries(
        currencies.map((currency) => [
          currency,
          Math.max(
            ...monthlyRevenue
              .filter((item) => item.currency === currency)
              .map((item) => item.total),
            0,
          ),
        ]),
      ),
    [currencies, monthlyRevenue],
  );
  const totalPaidTransactions = analytics?.revenue.reduce(
    (total, item) => total + item.transactions,
    0,
  ) ?? 0;
  const activeAppointments =
    (analytics?.appointments.byStatus.PENDING ?? 0) +
    (analytics?.appointments.byStatus.CONFIRMED ?? 0) +
    (analytics?.appointments.byStatus.IN_PROGRESS ?? 0);
  const completedAppointments =
    analytics?.appointments.byStatus.COMPLETED ?? 0;
  const providerTransactionCount = providerRevenue.reduce(
    (total, item) => total + item.transactions,
    0,
  );
  const maxSpecialtyCount = Math.max(
    ...specialties.map((item) => item.consultations),
    0,
  );
  const revenueSummary = analytics?.revenue.length
    ? analytics.revenue
        .map((item) =>
          formatCurrency(item.total, { currency: item.currency }),
        )
        .join(" · ")
    : formatCurrency(0, { currency: "USD" });

  if (sessionPending || (!session && !loadError)) {
    return <AnalyticsSkeleton />;
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6">
      <header className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white/80 p-6 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-indigo-500/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <Badge className="mb-3 border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200">
              <BarChart3 className="size-3.5" aria-hidden="true" />
              Platform insights
            </Badge>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
              Analytics &amp; Revenue
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
              Explore revenue trends, gateway performance, and consultation demand across the platform.
            </p>
            <Badge
              variant="outline"
              className="mt-3 border-slate-300 bg-white/70 font-mono text-slate-600 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-300"
            >
              ADMIN ID · {session?.user.id.slice(-8).toUpperCase() ?? "UNKNOWN"}
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="analytics-date-range">
              Analytics date range
            </label>
            <select
              id="analytics-date-range"
              value={dateRange}
              onChange={(event) => {
                setDateRange(event.target.value as DateRange);
                setLoadError("");
                if (hasLoadedAnalytics.current) setIsRefreshing(true);
                else setIsLoading(true);
              }}
              className="h-10 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-700 outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200"
            >
              {dateRangeOptions.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="outline"
              disabled={isLoading || isRefreshing}
              onClick={() => {
                setLoadError("");
                if (hasLoadedAnalytics.current) setIsRefreshing(true);
                else setIsLoading(true);
                setRefreshKey((key) => key + 1);
              }}
              className="border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              {isRefreshing ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-4" aria-hidden="true" />
              )}
              Refresh
            </Button>
            <Button
              type="button"
              onClick={() => router.push("/dashboard/admin/doctors")}
              className="bg-indigo-600 text-white hover:bg-indigo-500"
            >
              <ShieldCheck className="size-4" aria-hidden="true" />
              Review Doctors
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </header>

      {isLoading && !analytics ? (
        <AnalyticsSkeleton />
      ) : loadError && !analytics ? (
        <Card className="border border-rose-200 bg-rose-50/80 dark:border-rose-500/30 dark:bg-rose-950/20">
          <CardContent className="flex flex-col items-center px-6 py-12 text-center">
            <Activity className="size-9 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
              Analytics are unavailable
            </h2>
            <p className="mt-2 max-w-xl text-sm text-slate-600 dark:text-slate-400">
              {loadError}
            </p>
            <Button
              type="button"
              onClick={() => {
                setLoadError("");
                if (hasLoadedAnalytics.current) setIsRefreshing(true);
                else setIsLoading(true);
                setRefreshKey((key) => key + 1);
              }}
              className="mt-5 bg-indigo-600 text-white hover:bg-indigo-500"
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : analytics ? (
        <>
          <section
            aria-label="Revenue and activity metrics"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <MetricCard
              title="Paid Revenue"
              value={revenueSummary}
              detail={`${totalPaidTransactions.toLocaleString()} successful payments`}
              Icon={CreditCard}
              tone="blue"
            />
            <MetricCard
              title="Total Platform Users"
              value={analytics.users.total.toLocaleString()}
              detail={`${analytics.users.patients.toLocaleString()} patients · ${analytics.doctors.total.toLocaleString()} doctors`}
              Icon={Users}
              tone="teal"
            />
            <MetricCard
              title="Appointments"
              value={analytics.appointments.total.toLocaleString()}
              detail={`${completedAppointments.toLocaleString()} completed · ${activeAppointments.toLocaleString()} active`}
              Icon={CalendarDays}
              tone="violet"
            />
            <MetricCard
              title="Verified Doctors"
              value={analytics.doctors.verified.toLocaleString()}
              detail={`${analytics.doctors.pendingVerification.toLocaleString()} credentials pending review`}
              Icon={Stethoscope}
              tone="amber"
            />
          </section>

          <section className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(20rem,1fr)]">
            <Card className="border border-slate-200 bg-white/80 py-0 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
              <CardHeader className="border-b border-slate-200 p-5 dark:border-slate-800">
                <CardTitle className="text-base text-slate-900 dark:text-slate-100">
                  Monthly revenue trend
                </CardTitle>
                <CardDescription className="text-slate-600 dark:text-slate-400">
                  Paid earnings over the last 12 months; currency series are scaled independently.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5">
                {monthlyRevenue.length === 0 ? (
                  <p className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                    No monthly revenue data is available yet.
                  </p>
                ) : (
                  <>
                    <div className="flex h-56 items-end gap-1 border-b border-l border-slate-200 px-2 dark:border-slate-700 sm:gap-3">
                      {months.map((month) => (
                        <div
                          key={month}
                          className="group flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 sm:gap-1"
                          aria-label={`${formatMonth(month)} revenue`}
                        >
                          {currencies.map((currency) => {
                            const total =
                              monthlyRevenue.find(
                                (item) =>
                                  item.month === month &&
                                  item.currency === currency,
                              )?.total ?? 0;
                            const maximum = maxMonthlyByCurrency[currency] ?? 0;
                            const height =
                              maximum > 0
                                ? Math.max((total / maximum) * 100, total > 0 ? 4 : 0)
                                : 0;
                            return (
                              <div
                                key={currency}
                                title={`${formatCurrency(total, { currency })} · ${month}`}
                                className={`w-full max-w-3 rounded-t-sm transition-opacity group-hover:opacity-80 ${
                                  currency === "USD"
                                    ? "bg-blue-500 dark:bg-blue-400"
                                    : currency === "BDT"
                                      ? "bg-teal-500 dark:bg-teal-400"
                                      : "bg-violet-500 dark:bg-violet-400"
                                }`}
                                style={{ height: `${height}%` }}
                              />
                            );
                          })}
                        </div>
                      ))}
                    </div>
                    <div className="mt-2 grid grid-cols-12 gap-1 text-center text-[10px] text-slate-500 dark:text-slate-400">
                      {months.map((month) => (
                        <span key={month}>{formatMonth(month)}</span>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
                      {currencies.map((currency) => (
                        <span key={currency} className="inline-flex items-center gap-2">
                          <span
                            className={`size-2 rounded-full ${
                              currency === "USD"
                                ? "bg-blue-500 dark:bg-blue-400"
                                : currency === "BDT"
                                  ? "bg-teal-500 dark:bg-teal-400"
                                  : "bg-violet-500 dark:bg-violet-400"
                            }`}
                          />
                          {currency}
                        </span>
                      ))}
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            <Card className="border border-slate-200 bg-white/80 py-0 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
              <CardHeader className="border-b border-slate-200 p-5 dark:border-slate-800">
                <CardTitle className="text-base text-slate-900 dark:text-slate-100">
                  Gateway performance
                </CardTitle>
                <CardDescription className="text-slate-600 dark:text-slate-400">
                  Successful payment share by transaction count and currency.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6 p-5">
                {(["stripe", "sslcommerz"] as const).map((provider) => {
                  const rows = providerRevenue.filter(
                    (item) => item.provider.toLowerCase() === provider,
                  );
                  const transactions = rows.reduce(
                    (total, item) => total + item.transactions,
                    0,
                  );
                  const share = providerTransactionCount
                    ? (transactions / providerTransactionCount) * 100
                    : 0;
                  return (
                    <div key={provider}>
                      <div className="flex items-center justify-between gap-3">
                        <Badge
                          className={
                            provider === "stripe"
                              ? "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200"
                              : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200"
                          }
                        >
                          {provider === "stripe" ? "Stripe" : "SSLCommerz"}
                        </Badge>
                        <span className="text-xs text-slate-600 dark:text-slate-400">
                          {transactions.toLocaleString()} payments · {share.toFixed(0)}%
                        </span>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full ${
                            provider === "stripe"
                              ? "bg-indigo-500 dark:bg-indigo-400"
                              : "bg-emerald-500 dark:bg-emerald-400"
                          }`}
                          style={{ width: `${share}%` }}
                        />
                      </div>
                      <p className="mt-2 text-sm font-medium text-slate-800 dark:text-slate-200">
                        {rows.length
                          ? rows
                              .map((item) =>
                                formatCurrency(item.total, {
                                  currency: item.currency,
                                }),
                              )
                              .join(" · ")
                          : formatCurrency(0, {
                              currency: provider === "stripe" ? "USD" : "BDT",
                            })}
                      </p>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          </section>

          <section className="grid gap-5 xl:grid-cols-2">
            <Card className="border border-slate-200 bg-white/80 py-0 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
              <CardHeader className="border-b border-slate-200 p-5 dark:border-slate-800">
                <CardTitle className="text-base text-slate-900 dark:text-slate-100">
                  Specialty performance
                </CardTitle>
                <CardDescription className="text-slate-600 dark:text-slate-400">
                  Consultation volume grouped by medical department.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5 p-5">
                {specialties.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No specialty data is available for this period.
                  </p>
                ) : (
                  specialties.map((item, index) => (
                    <div key={item.specialty}>
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                          <span className="mr-2 text-xs text-slate-400">
                            {String(index + 1).padStart(2, "0")}
                          </span>
                          {item.specialty}
                        </span>
                        <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {item.consultations.toLocaleString()}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-teal-500 to-blue-500 dark:from-teal-400 dark:to-blue-400"
                          style={{
                            width: `${
                              maxSpecialtyCount
                                ? (item.consultations / maxSpecialtyCount) * 100
                                : 0
                            }%`,
                          }}
                        />
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="border border-slate-200 bg-white/80 py-0 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
              <CardHeader className="border-b border-slate-200 p-5 dark:border-slate-800">
                <CardTitle className="text-base text-slate-900 dark:text-slate-100">
                  Top doctors
                </CardTitle>
                <CardDescription className="text-slate-600 dark:text-slate-400">
                  Ranked by appointments in the selected date range.
                </CardDescription>
              </CardHeader>
              <CardContent className="divide-y divide-slate-200 dark:divide-slate-800">
                {topDoctors.length === 0 ? (
                  <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No appointment rankings are available for this period.
                  </p>
                ) : (
                  topDoctors.map((doctor, index) => (
                    <div
                      key={doctor.doctorId}
                      className="flex items-center gap-3 py-4 first:pt-5 last:pb-5"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-sm font-semibold text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                        {index + 1}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                          {doctor.doctorName}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          Doctor performance
                        </p>
                      </div>
                      <Badge
                        variant="outline"
                        className="shrink-0 border-slate-300 text-slate-600 dark:border-slate-700 dark:text-slate-300"
                      >
                        {doctor.appointments.toLocaleString()} appointments
                      </Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </section>
        </>
      ) : null}
    </main>
  );
}
