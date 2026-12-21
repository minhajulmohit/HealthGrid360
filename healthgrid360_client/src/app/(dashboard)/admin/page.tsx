"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  BadgeCheck,
  Check,
  Clock3,
  Copy,
  DollarSign,
  FileCheck2,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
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
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import {
  adminDoctorsResponseSchema,
  type AdminDoctor,
} from "@/lib/admin-doctors";
import { useSession } from "@/lib/auth-client";
import { formatCurrency } from "@/lib/utils/formatCurrency";
import {
  getCanonicalDashboardPath,
  getDashboardHomePath,
} from "@/lib/dashboard-routes";

const adminAnalyticsSchema = z.object({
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
        provider: z.enum(["stripe", "sslcommerz"]),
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
  topDoctors: z.array(
    z.object({
      doctorId: z.string(),
      doctorName: z.string(),
      appointments: z.number(),
    }),
  ),
});

const adminTransactionSchema = z.object({
  id: z.string(),
  appointmentId: z.string(),
  transactionId: z.string(),
  amount: z.number(),
  currency: z.string(),
  status: z.enum(["UNPAID", "PENDING", "PAID", "FAILED", "CANCELLED"]),
  provider: z.enum(["stripe", "sslcommerz"]),
  createdAt: z.string(),
  patient: z
    .object({
      id: z.string(),
      name: z.string(),
      email: z.string(),
      image: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  doctor: z
    .object({
      name: z.string(),
      email: z.string().nullable().optional(),
      image: z.string().nullable().optional(),
      specialty: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
});

const transactionsResponseSchema = z.object({
  transactions: z.array(adminTransactionSchema),
  summary: z
    .object({
      revenueByProvider: z
        .array(
          z.object({
            provider: z.enum(["stripe", "sslcommerz"]),
            currency: z.string(),
            total: z.number(),
            transactions: z.number(),
          }),
        )
        .optional(),
    })
    .optional(),
});

type AdminAnalytics = z.infer<typeof adminAnalyticsSchema>;
type AdminTransaction = z.infer<typeof adminTransactionSchema>;
type ProviderRevenue = {
  provider: "stripe" | "sslcommerz";
  currency: string;
  total: number;
  transactions: number;
};
type MonthlyRevenue = {
  month: string;
  currency: string;
  total: number;
};

const STATUS_STYLES: Record<AdminTransaction["status"], string> = {
  PAID: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
  UNPAID: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300",
  PENDING: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300",
  FAILED: "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300",
  CANCELLED: "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function getResponseError(response: Response, fallback: string) {
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body.message === "string") {
      return body.message;
    }
    if (isRecord(body) && typeof body.error === "string") {
      return body.error;
    }
  } catch {
    // Include the HTTP code when the API did not return JSON.
  }
  return `${fallback} (HTTP ${response.status}).`;
}

function formatMonth(month: string) {
  const [year, value] = month.split("-").map(Number);
  if (!year || !value) return month;
  return new Intl.DateTimeFormat("en-US", { month: "short" }).format(
    new Date(Date.UTC(year, value - 1, 1)),
  );
}

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const dateLabel = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
  const timeLabel = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
  return `${dateLabel} • ${timeLabel}`;
}

function getInitials(name: string | undefined) {
  return (
    name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "HG"
  );
}

function getLastTwelveMonths() {
  const now = new Date();
  return Array.from({ length: 12 }, (_, index) => {
    const date = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11 + index, 1),
    );
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}

async function fetchMonthlyFallback(
  signal: AbortSignal,
): Promise<MonthlyRevenue[]> {
  const monthKeys = getLastTwelveMonths();
  const responses = await Promise.all(
    monthKeys.map(async (month) => {
      const [year, monthNumber] = month.split("-").map(Number);
      const firstDay = new Date(Date.UTC(year, monthNumber - 1, 1));
      const lastDay = new Date(Date.UTC(year, monthNumber, 0));
      const fromDate = firstDay.toISOString().slice(0, 10);
      const toDate = lastDay.toISOString().slice(0, 10);
      const response = await apiFetch(
        `/api/admin/analytics?fromDate=${fromDate}&toDate=${toDate}`,
        { signal },
      );
      if (!response.ok) {
        throw new Error(await getResponseError(response, "Unable to load monthly revenue"));
      }
      const parsed = adminAnalyticsSchema.safeParse(await response.json());
      if (!parsed.success) {
        throw new Error("The monthly analytics response was invalid.");
      }
      return parsed.data.revenue.map((item) => ({
        month,
        currency: item.currency,
        total: item.total,
      }));
    }),
  );
  return responses.flat();
}

function OverviewSkeleton() {
  return (
    <div role="status" aria-label="Loading global admin overview" className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Card
            key={index}
            className="border border-slate-200 bg-white/80 py-0 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60"
          >
            <CardContent className="space-y-3 p-5">
              <Skeleton className="h-3 w-28 bg-slate-200 dark:bg-slate-800" />
              <Skeleton className="h-8 w-36 bg-slate-200 dark:bg-slate-800" />
              <Skeleton className="h-3 w-44 bg-slate-200 dark:bg-slate-800" />
            </CardContent>
          </Card>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-2">
        {Array.from({ length: 2 }, (_, index) => (
          <Card
            key={index}
            className="border border-slate-200 bg-white/80 py-0 dark:border-slate-800 dark:bg-slate-900/60"
          >
            <CardContent className="space-y-4 p-5">
              <Skeleton className="h-5 w-48 bg-slate-200 dark:bg-slate-800" />
              <Skeleton className="h-48 w-full bg-slate-100 dark:bg-slate-800/70" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="border border-slate-200 bg-white/80 py-0 dark:border-slate-800 dark:bg-slate-900/60">
        <CardContent className="space-y-3 p-5">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full bg-slate-100 dark:bg-slate-800/70" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function MetricCard({
  title,
  value,
  detail,
  Icon,
  accent,
}: {
  title: string;
  value: string;
  detail: string;
  Icon: typeof Users;
  accent: "emerald" | "blue" | "teal" | "amber";
}) {
  const styles = {
    emerald:
      "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
    blue: "bg-blue-100 text-blue-700 dark:bg-blue-500/15 dark:text-blue-300",
    teal: "bg-teal-100 text-teal-700 dark:bg-teal-500/15 dark:text-teal-300",
    amber:
      "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
  }[accent];

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      <Card className="h-full border border-slate-200 bg-white/80 py-0 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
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
          <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${styles}`}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
        </CardContent>
      </Card>
    </motion.div>
  );
}

export default function AdminGlobalOverviewPage() {
  const pathname = usePathname() ?? "/";
  const isAnalyticsPage =
    getCanonicalDashboardPath(pathname) === "/dashboard/admin/analytics";
  const router = useRouter();
  const { data: session, isPending: sessionPending } = useSession();
  const isAdmin = session?.user.role === "ADMIN";

  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [monthlyRevenue, setMonthlyRevenue] = useState<MonthlyRevenue[]>([]);
  const [providerRevenue, setProviderRevenue] = useState<ProviderRevenue[]>([]);
  const [pendingDoctors, setPendingDoctors] = useState<AdminDoctor[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<AdminTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [busyDoctorId, setBusyDoctorId] = useState<string | null>(null);
  const [doctorToReject, setDoctorToReject] = useState<AdminDoctor | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);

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

  const loadOverview = useCallback(
    async (signal: AbortSignal) => {
      setIsLoading(true);
      setIsRefreshing(refreshKey > 0);
      setLoadError("");

      try {
        const [analyticsResponse, doctorsResponse, transactionsResponse] =
          await Promise.all([
            apiFetch("/api/admin/analytics", { signal }),
            apiFetch("/api/admin/doctors?status=PENDING&page=1&limit=5", {
              signal,
            }),
            apiFetch("/api/admin/transactions?page=1&limit=8", { signal }),
          ]);

        if (!analyticsResponse.ok) {
          throw new Error(
            await getResponseError(
              analyticsResponse,
              "Unable to load platform analytics",
            ),
          );
        }
        if (!doctorsResponse.ok) {
          throw new Error(
            await getResponseError(
              doctorsResponse,
              "Unable to load pending doctor applications",
            ),
          );
        }
        if (!transactionsResponse.ok) {
          throw new Error(
            await getResponseError(
              transactionsResponse,
              "Unable to load recent transactions",
            ),
          );
        }

        const [analyticsResult, doctorsResult, transactionsResult] =
          await Promise.all([
            analyticsResponse.json(),
            doctorsResponse.json(),
            transactionsResponse.json(),
          ]);
        const parsedAnalytics =
          adminAnalyticsSchema.safeParse(analyticsResult);
        const parsedDoctors =
          adminDoctorsResponseSchema.safeParse(doctorsResult);
        const parsedTransactions =
          transactionsResponseSchema.safeParse(transactionsResult);

        if (!parsedAnalytics.success) {
          throw new Error("The admin analytics response was invalid.");
        }
        if (!parsedDoctors.success) {
          throw new Error("The pending doctor response was invalid.");
        }
        if (!parsedTransactions.success) {
          throw new Error("The recent transactions response was invalid.");
        }

        const analyticsData = parsedAnalytics.data;
        const [monthlyData, providerData] = await Promise.all([
          analyticsData.monthlyRevenue ??
            fetchMonthlyFallback(signal),
          analyticsData.revenueByProvider
            ? Promise.resolve(analyticsData.revenueByProvider)
            : Promise.resolve(
                parsedTransactions.data.summary?.revenueByProvider ??
                  parsedTransactions.data.transactions
                    .filter((transaction) => transaction.status === "PAID")
                    .reduce<ProviderRevenue[]>((volumes, transaction) => {
                      const existing = volumes.find(
                        (item) =>
                          item.provider === transaction.provider &&
                          item.currency === transaction.currency,
                      );
                      if (existing) {
                        existing.total += transaction.amount;
                        existing.transactions += 1;
                      } else {
                        volumes.push({
                          provider: transaction.provider,
                          currency: transaction.currency,
                          total: transaction.amount,
                          transactions: 1,
                        });
                      }
                      return volumes;
                    }, []),
              ),
        ]);

        if (signal.aborted) return;
        setAnalytics(analyticsData);
        setMonthlyRevenue(monthlyData);
        setProviderRevenue(providerData);
        setPendingDoctors(parsedDoctors.data.doctors);
        setRecentTransactions(parsedTransactions.data.transactions);
      } catch (error) {
        if (signal.aborted) return;
        const message =
          error instanceof ApiFetchError
            ? error.message
            : error instanceof Error
              ? error.message
              : "Unable to load the admin overview.";
        console.error("Loading admin overview failed", error);
        setLoadError(message);
        toast.error(message);
      } finally {
        if (!signal.aborted) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [refreshKey],
  );

  useEffect(() => {
    if (!isAdmin || sessionPending) return;
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => void loadOverview(controller.signal),
      0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isAdmin, loadOverview, sessionPending]);

  async function reviewDoctor(
    doctor: AdminDoctor,
    status: "APPROVED" | "REJECTED",
  ) {
    if (status === "REJECTED" && !rejectionReason.trim()) {
      toast.error("Add a rejection reason before continuing.");
      return;
    }

    setBusyDoctorId(doctor._id);
    if (status === "REJECTED") setIsRejecting(true);
    try {
      const response = await apiFetch(
        `/api/admin/doctors/${encodeURIComponent(doctor._id)}/verify`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status,
            ...(status === "REJECTED"
              ? { rejectionReason: rejectionReason.trim() }
              : {}),
          }),
        },
      );
      if (!response.ok) {
        throw new Error(
          await getResponseError(response, "Unable to update doctor status"),
        );
      }

      toast.success(
        status === "APPROVED"
          ? `${doctor.name} approved.`
          : `${doctor.name} application rejected.`,
      );
      setDoctorToReject(null);
      setRejectionReason("");
      setRefreshKey((key) => key + 1);
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : "Unable to update doctor status.";
      toast.error(message);
    } finally {
      setBusyDoctorId(null);
      setIsRejecting(false);
    }
  }

  async function copyTransactionId(transactionId: string) {
    try {
      await navigator.clipboard.writeText(transactionId);
      toast.success(`Copied ${transactionId}.`);
    } catch (error) {
      console.error("Could not copy transaction ID", error);
      toast.error("Could not copy the transaction ID.");
    }
  }

  const currencyRevenue = useMemo(() => analytics?.revenue ?? [], [analytics]);
  const primaryRevenue = useMemo(() => {
    const sorted = [...currencyRevenue].sort((a, b) =>
      a.currency === "USD" ? -1 : b.currency === "USD" ? 1 : 0,
    );
    return sorted.length
      ? formatCurrency(sorted[0].total, { currency: sorted[0].currency })
      : formatCurrency(0, { currency: "USD" });
  }, [currencyRevenue]);

  const activeAppointments =
    (analytics?.appointments.byStatus.CONFIRMED ?? 0) +
    (analytics?.appointments.byStatus.IN_PROGRESS ?? 0);
  const completedAppointments =
    analytics?.appointments.byStatus.COMPLETED ?? 0;
  const transactionCountByProvider = providerRevenue.reduce(
    (totals, item) => {
      totals[item.provider] += item.transactions;
      return totals;
    },
    { stripe: 0, sslcommerz: 0 },
  );
  const providerTransactionTotal =
    transactionCountByProvider.stripe + transactionCountByProvider.sslcommerz;
  const monthKeys = useMemo(() => getLastTwelveMonths(), []);
  const currencySeries = useMemo(
    () =>
      Array.from(
        new Set([
          "USD",
          "BDT",
          ...monthlyRevenue.map((item) => item.currency),
        ]),
      ),
    [monthlyRevenue],
  );
  const maxMonthlyByCurrency = useMemo(
    () =>
      Object.fromEntries(
        currencySeries.map((currency) => [
          currency,
          Math.max(
            ...monthlyRevenue
              .filter((item) => item.currency === currency)
              .map((item) => item.total),
            0,
          ),
        ]),
      ),
    [currencySeries, monthlyRevenue],
  );
  const specialties = analytics?.specialtyDistribution ?? [];
  const maxSpecialtyCount = Math.max(
    ...specialties.map((item) => item.consultations),
    0,
  );

  if (sessionPending || (!session && !loadError)) {
    return <OverviewSkeleton />;
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6">
      <header className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white/80 p-6 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 sm:p-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full bg-blue-500/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Badge className="mb-3 border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-400/30 dark:bg-blue-500/15 dark:text-blue-200">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Global administration
            </Badge>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
              {isAnalyticsPage
                ? "Admin Analytics & Revenue"
                : "HealthGrid 360 Overview"}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
              {isAnalyticsPage
                ? "Revenue performance, payment gateway mix, and platform activity at a glance."
                : "Platform activity, revenue performance, and doctor onboarding at a glance."}
            </p>
            <div className="mt-4 flex items-center gap-3">
              <Avatar className="size-10 border border-blue-200 ring-2 ring-blue-500/10 dark:border-blue-400/30">
                {session?.user.image && (
                  <AvatarImage
                    src={session.user.image}
                    alt={session.user.name}
                    referrerPolicy="no-referrer"
                  />
                )}
                <AvatarFallback className="bg-blue-50 text-xs font-semibold text-blue-800 dark:bg-blue-500/15 dark:text-blue-200">
                  {getInitials(session?.user.name)}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                  {session?.user.name ?? "Administrator"}
                </p>
                <Badge
                  variant="outline"
                  className="mt-1 border-slate-300 bg-white/70 font-mono text-[10px] text-slate-600 dark:border-slate-700 dark:bg-slate-950/50 dark:text-slate-300"
                >
                  ADMIN ID · {session?.user.id.slice(-8).toUpperCase() ?? "UNKNOWN"}
                </Badge>
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isLoading || isRefreshing}
              onClick={() => setRefreshKey((key) => key + 1)}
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
              <FileCheck2 className="size-4" aria-hidden="true" />
              Review Pending Doctors
              <ArrowUpRight className="size-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </header>

      {isLoading && !analytics ? (
        <OverviewSkeleton />
      ) : loadError && !analytics ? (
        <Card className="border border-rose-200 bg-rose-50/80 dark:border-rose-500/30 dark:bg-rose-950/20">
          <CardContent className="flex flex-col items-center px-6 py-12 text-center">
            <AlertCircle className="size-9 text-rose-600 dark:text-rose-400" aria-hidden="true" />
            <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
              Unable to load the admin overview
            </h2>
            <p className="mt-2 max-w-xl text-sm text-slate-600 dark:text-slate-400">
              {loadError}
            </p>
            <Button
              type="button"
              onClick={() => setRefreshKey((key) => key + 1)}
              className="mt-5 bg-indigo-600 text-white hover:bg-indigo-500"
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : analytics ? (
        <>
          <section
            aria-label="Platform key metrics"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <MetricCard
              title="Total Platform Revenue"
              value={primaryRevenue}
              detail={
                currencyRevenue.length > 1
                  ? currencyRevenue
                      .filter((item) => item.currency !== (currencyRevenue[0]?.currency ?? "USD"))
                      .map((item) =>
                        formatCurrency(item.total, { currency: item.currency }),
                      )
                      .join(" · ")
                  : `${currencyRevenue[0]?.transactions ?? 0} successful payments`
              }
              Icon={DollarSign}
              accent="emerald"
            />
            <MetricCard
              title="Total System Users"
              value={analytics.users.total.toLocaleString()}
              detail={`${analytics.users.patients.toLocaleString()} patients · ${analytics.doctors.total.toLocaleString()} doctors · ${analytics.users.operators.toLocaleString()} operators`}
              Icon={Users}
              accent="blue"
            />
            <MetricCard
              title="Active & Completed Appointments"
              value={(activeAppointments + completedAppointments).toLocaleString()}
              detail={`${activeAppointments.toLocaleString()} active · ${completedAppointments.toLocaleString()} completed`}
              Icon={Activity}
              accent="teal"
            />
            <MetricCard
              title="Pending Doctor Applications"
              value={analytics.doctors.pendingVerification.toLocaleString()}
              detail="Credentials awaiting review"
              Icon={Clock3}
              accent="amber"
            />
          </section>

          <section className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_minmax(20rem,1fr)]">
            <Card className="border border-slate-200 bg-white/80 py-0 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
              <CardHeader className="border-b border-slate-200 p-5 dark:border-slate-800">
                <CardTitle className="text-base text-slate-900 dark:text-slate-100">
                  Monthly platform revenue
                </CardTitle>
                <CardDescription className="text-slate-600 dark:text-slate-400">
                  Paid transaction trend for the last 12 months. Currency series are scaled independently.
                </CardDescription>
              </CardHeader>
              <CardContent className="p-5">
                {monthlyRevenue.length === 0 ? (
                  <p className="py-16 text-center text-sm text-slate-500 dark:text-slate-400">
                    No paid revenue recorded in this period.
                  </p>
                ) : (
                  <>
                    <div className="flex h-48 items-end gap-1.5 border-b border-l border-slate-200 px-2 dark:border-slate-700 sm:gap-3">
                      {monthKeys.map((month) => {
                        const values = currencySeries.map((currency) => {
                          const total =
                            monthlyRevenue.find(
                              (item) =>
                                item.month === month &&
                                item.currency === currency,
                            )?.total ?? 0;
                          const maximum = maxMonthlyByCurrency[currency] ?? 0;
                          const height =
                            maximum > 0
                              ? Math.max((total / maximum) * 100, total > 0 ? 5 : 0)
                              : 0;
                          return { currency, total, height };
                        });
                        return (
                          <div
                            key={month}
                            className="group flex h-full min-w-0 flex-1 items-end justify-center gap-0.5 sm:gap-1"
                            aria-label={`${formatMonth(month)} revenue`}
                          >
                            {values.map(({ currency, total, height }) => (
                              <div
                                key={currency}
                                title={`${formatCurrency(total, { currency })} · ${month}`}
                                className={`w-full max-w-3 rounded-t-sm transition-opacity group-hover:opacity-80 ${
                                  currency === "USD"
                                    ? "bg-blue-500 dark:bg-blue-400"
                                    : currency === "BDT"
                                      ? "bg-teal-500 dark:bg-teal-400"
                                      : "bg-indigo-500 dark:bg-indigo-400"
                                }`}
                                style={{ height: `${height}%` }}
                              />
                            ))}
                          </div>
                        );
                      })}
                    </div>
                    <div className="mt-2 grid grid-cols-12 gap-1 text-center text-[10px] text-slate-500 dark:text-slate-400">
                      {monthKeys.map((month) => (
                        <span key={month}>{formatMonth(month)}</span>
                      ))}
                    </div>
                    <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
                      <span className="inline-flex items-center gap-2">
                        <span className="size-2 rounded-full bg-blue-500 dark:bg-blue-400" />
                        USD
                      </span>
                      <span className="inline-flex items-center gap-2">
                        <span className="size-2 rounded-full bg-teal-500 dark:bg-teal-400" />
                        BDT
                      </span>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>

            <Card className="border border-slate-200 bg-white/80 py-0 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
              <CardHeader className="border-b border-slate-200 p-5 dark:border-slate-800">
                <CardTitle className="text-base text-slate-900 dark:text-slate-100">
                  Payment gateway split
                </CardTitle>
                <CardDescription className="text-slate-600 dark:text-slate-400">
                  Successful payment volume and transaction share.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5 p-5">
                {(["stripe", "sslcommerz"] as const).map((provider) => {
                  const transactions = providerRevenue
                    .filter((item) => item.provider === provider)
                    .reduce((sum, item) => sum + item.transactions, 0);
                  const share = providerTransactionTotal
                    ? (transactions / providerTransactionTotal) * 100
                    : 0;
                  const volumes = providerRevenue.filter(
                    (item) => item.provider === provider,
                  );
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
                        {volumes.length
                          ? volumes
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
                  Top medical specialties
                </CardTitle>
                <CardDescription className="text-slate-600 dark:text-slate-400">
                  Consultation distribution by department.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4 p-5">
                {specialties.length ? (
                  specialties.slice(0, 6).map((item) => (
                    <div key={item.specialty}>
                      <div className="mb-1.5 flex items-center justify-between gap-3 text-sm">
                        <span className="truncate font-medium text-slate-800 dark:text-slate-200">
                          {item.specialty}
                        </span>
                        <span className="shrink-0 tabular-nums text-slate-500 dark:text-slate-400">
                          {item.consultations.toLocaleString()}
                        </span>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-teal-600 dark:bg-teal-400"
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
                ) : (
                  <p className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                    No department consultation data available.
                  </p>
                )}
              </CardContent>
            </Card>

            <Card className="overflow-hidden border border-slate-200 bg-white/80 py-0 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
              <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-slate-200 p-5 dark:border-slate-800">
                <div>
                  <CardTitle className="text-base text-slate-900 dark:text-slate-100">
                    Pending doctor applications
                  </CardTitle>
                  <CardDescription className="mt-1 text-slate-600 dark:text-slate-400">
                    Review credentials and take quick action.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => router.push("/dashboard/admin/doctors")}
                  className="border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  View all
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Button>
              </CardHeader>
              <CardContent className="p-0">
                {pendingDoctors.length === 0 ? (
                  <div className="flex flex-col items-center px-5 py-10 text-center">
                    <BadgeCheck className="size-8 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                    <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
                      No pending applications
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="border-slate-200 dark:border-slate-800">
                          <TableHead className="text-slate-500 dark:text-slate-400">
                            Doctor
                          </TableHead>
                          <TableHead className="text-slate-500 dark:text-slate-400">
                            License
                          </TableHead>
                          <TableHead className="text-right text-slate-500 dark:text-slate-400">
                            Review
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {pendingDoctors.map((doctor) => (
                          <TableRow
                            key={doctor._id}
                            className="border-slate-200 dark:border-slate-800"
                          >
                            <TableCell>
                              <div className="flex min-w-48 items-center gap-2.5">
                                <Avatar className="size-9 border border-slate-200 dark:border-slate-700">
                                  {doctor.avatarUrl && (
                                    <AvatarImage
                                      src={doctor.avatarUrl}
                                      alt=""
                                    />
                                  )}
                                  <AvatarFallback className="bg-slate-100 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                    {getInitials(doctor.name)}
                                  </AvatarFallback>
                                </Avatar>
                                <div className="min-w-0">
                                  <p className="max-w-48 truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                                    {doctor.name}
                                  </p>
                                  <p className="max-w-48 truncate text-xs text-slate-500 dark:text-slate-400">
                                    {doctor.email ?? "No email provided"}
                                  </p>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <p className="font-mono text-xs text-slate-700 dark:text-slate-300">
                                {doctor.bmdcNumber ?? "License number missing"}
                              </p>
                              <Badge
                                className={
                                  doctor.bmdcCertificateUrl
                                    ? "mt-1 border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
                                    : "mt-1 border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300"
                                }
                              >
                                {doctor.bmdcCertificateUrl
                                  ? "Certificate uploaded"
                                  : "Certificate missing"}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <div className="flex justify-end gap-1.5">
                                <Button
                                  type="button"
                                  size="icon-sm"
                                  aria-label={`Approve ${doctor.name}`}
                                  disabled={busyDoctorId === doctor._id}
                                  onClick={() =>
                                    void reviewDoctor(doctor, "APPROVED")
                                  }
                                  className="bg-emerald-600 text-white hover:bg-emerald-500"
                                >
                                  {busyDoctorId === doctor._id ? (
                                    <LoaderCircle className="animate-spin" />
                                  ) : (
                                    <Check />
                                  )}
                                </Button>
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon-sm"
                                  aria-label={`Reject ${doctor.name}`}
                                  disabled={busyDoctorId === doctor._id}
                                  onClick={() => {
                                    setDoctorToReject(doctor);
                                    setRejectionReason("");
                                  }}
                                  className="border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300 dark:hover:bg-rose-500/20"
                                >
                                  <X />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </CardContent>
            </Card>
          </section>

          <Card className="overflow-hidden border border-slate-200 bg-white/80 py-0 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
            <CardHeader className="flex flex-row items-center justify-between gap-3 border-b border-slate-200 p-5 dark:border-slate-800">
              <div>
                <CardTitle className="text-base text-slate-900 dark:text-slate-100">
                  Recent transaction audit
                </CardTitle>
                <CardDescription className="mt-1 text-slate-600 dark:text-slate-400">
                  Latest patient payments across both gateways.
                </CardDescription>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => router.push("/dashboard/admin/transactions")}
                className="border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Full audit
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Button>
            </CardHeader>
            <CardContent className="p-0">
              {recentTransactions.length === 0 ? (
                <p className="px-5 py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                  No transactions recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-slate-200 dark:border-slate-800">
                        <TableHead className="text-slate-500 dark:text-slate-400">
                          Transaction
                        </TableHead>
                        <TableHead className="text-slate-500 dark:text-slate-400">
                          Patient / Doctor
                        </TableHead>
                        <TableHead className="text-slate-500 dark:text-slate-400">
                          Gateway
                        </TableHead>
                        <TableHead className="text-right text-slate-500 dark:text-slate-400">
                          Amount
                        </TableHead>
                        <TableHead className="text-slate-500 dark:text-slate-400">
                          Status
                        </TableHead>
                        <TableHead className="text-slate-500 dark:text-slate-400">
                          Date
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {recentTransactions.map((transaction) => (
                        <TableRow
                          key={transaction.id}
                          className="border-slate-200 dark:border-slate-800"
                        >
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <span className="max-w-44 truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {transaction.transactionId}
                              </span>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                aria-label={`Copy ${transaction.transactionId}`}
                                onClick={() =>
                                  void copyTransactionId(
                                    transaction.transactionId,
                                  )
                                }
                                className="text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                              >
                                <Copy aria-hidden="true" />
                              </Button>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              <Avatar className="size-8 border border-slate-200 dark:border-slate-700">
                                {transaction.patient?.image && (
                                  <AvatarImage
                                    src={transaction.patient.image}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                  />
                                )}
                                <AvatarFallback className="bg-slate-100 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                  {getInitials(transaction.patient?.name)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="max-w-48 truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                                  {transaction.patient?.name ?? "Unknown patient"}
                                </p>
                                <p className="max-w-48 truncate text-xs text-slate-500 dark:text-slate-400">
                                  {transaction.doctor?.name ?? "Doctor unavailable"}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              className={
                                transaction.provider === "stripe"
                                  ? "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200"
                                  : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200"
                              }
                            >
                              {transaction.provider === "stripe"
                                ? "Stripe"
                                : "SSLCommerz"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums text-slate-900 dark:text-slate-100">
                            {formatCurrency(transaction.amount, {
                              currency: transaction.currency,
                            })}
                          </TableCell>
                          <TableCell>
                            <Badge
                              className={`border ${STATUS_STYLES[transaction.status]}`}
                            >
                              {transaction.status === "PAID"
                                ? "🟢 PAID"
                                : transaction.status === "FAILED"
                                  ? "🔴 FAILED"
                                  : transaction.status === "PENDING"
                                    ? "🟡 UNPAID"
                                    : transaction.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-slate-600 dark:text-slate-400">
                            {formatDateTime(transaction.createdAt)}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      ) : null}

      <Dialog
        open={Boolean(doctorToReject)}
        onOpenChange={(open) => {
          if (!open && !isRejecting) setDoctorToReject(null);
        }}
      >
        <DialogContent className="max-w-md border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
          <DialogTitle>Reject doctor application</DialogTitle>
          <DialogDescription>
            Provide a reason for rejecting {doctorToReject?.name ?? "this application"}.
          </DialogDescription>
          <div className="mt-4 space-y-3">
            <Textarea
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              maxLength={1000}
              placeholder="Explain what credential or information needs attention..."
              aria-label="Rejection reason"
              className="min-h-28"
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isRejecting}
                onClick={() => setDoctorToReject(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={
                  !doctorToReject ||
                  !rejectionReason.trim() ||
                  isRejecting
                }
                onClick={() => {
                  if (doctorToReject) {
                    void reviewDoctor(doctorToReject, "REJECTED");
                  }
                }}
                className="bg-rose-600 text-white hover:bg-rose-500"
              >
                {isRejecting && (
                  <LoaderCircle className="size-4 animate-spin" />
                )}
                Reject application
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
