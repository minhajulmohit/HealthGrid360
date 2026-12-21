"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  DollarSign,
  Download,
  Ellipsis,
  Eye,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import { getDashboardHomePath } from "@/lib/dashboard-routes";
import { formatCurrency } from "@/lib/utils/formatCurrency";

const adminTransactionSchema = z.object({
  id: z.string(),
  appointmentId: z.string(),
  transactionId: z.string(),
  amount: z.number(),
  currency: z.string(),
  status: z.enum(["UNPAID", "PENDING", "PAID", "FAILED", "CANCELLED"]),
  provider: z.string(),
  createdAt: z.string(),
  appointmentDate: z.string().nullable().optional(),
  mode: z.string().nullable().optional(),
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
      bmdcNumber: z.string().nullable().optional(),
      specialty: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
});

const adminTransactionsResponseSchema = z.object({
  transactions: z.array(adminTransactionSchema),
  summary: z.object({
    totalRevenueUsd: z.number(),
    totalVolumeByCurrency: z.array(
      z.object({
        currency: z.string(),
        total: z.number(),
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
    totalTransactions: z.number(),
    paidCount: z.number(),
    unpaidCount: z.number(),
    failedCount: z.number().optional(),
    stripeCount: z.number(),
  }),
  pagination: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    pages: z.number(),
  }),
});

type AdminTransaction = z.infer<typeof adminTransactionSchema>;
type AdminTransactionsResponse = z.infer<
  typeof adminTransactionsResponseSchema
>;
type StatusFilter = "ALL" | "PAID" | "UNPAID" | "PENDING" | "FAILED" | "CANCELLED";
type ProviderFilter = "ALL" | "stripe" | "sslcommerz";
type DateRangeFilter = "TODAY" | "LAST_7_DAYS" | "LAST_30_DAYS" | "ALL_TIME";

const statusStyles: Record<AdminTransaction["status"], string> = {
  PAID: "border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
  UNPAID: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300",
  PENDING: "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300",
  FAILED: "border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300",
  CANCELLED: "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-400",
};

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
      .join("") || "PT"
  );
}

function getReadableError(error: unknown) {
  if (error instanceof ApiFetchError) return error.message;
  return error instanceof Error
    ? error.message
    : "Unable to load platform transactions.";
}

function formatQueryDate(date: Date) {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDateRange(range: DateRangeFilter) {
  if (range === "ALL_TIME") return {};

  const today = new Date();
  const from = new Date(today);
  from.setUTCHours(0, 0, 0, 0);

  if (range === "LAST_7_DAYS") from.setUTCDate(from.getUTCDate() - 6);
  if (range === "LAST_30_DAYS") from.setUTCDate(from.getUTCDate() - 29);

  return {
    fromDate: formatQueryDate(from),
    toDate: formatQueryDate(today),
  };
}

function csvCell(value: string | number) {
  return `"${String(value).replace(/"/g, '""')}"`;
}

function transactionToCsvRow(transaction: AdminTransaction) {
  return [
    transaction.transactionId,
    transaction.patient?.name ?? "",
    transaction.patient?.email ?? "",
    transaction.doctor?.name ?? "",
    transaction.doctor?.email ?? "",
    transaction.provider,
    transaction.amount,
    transaction.currency,
    transaction.status,
    transaction.createdAt,
  ]
    .map(csvCell)
    .join(",");
}

function AdminTransactionsSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading transaction audit log"
      className="space-y-6"
    >
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Card
            key={index}
            className="rounded-2xl border border-slate-200 bg-white/80 py-0 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60"
          >
            <CardContent className="space-y-3 p-5">
              <Skeleton className="size-10 rounded-xl bg-slate-200 dark:bg-slate-800" />
              <Skeleton className="h-3.5 w-32 bg-slate-200 dark:bg-slate-800" />
              <Skeleton className="h-7 w-24 bg-slate-200 dark:bg-slate-800" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="rounded-2xl border border-slate-200 bg-white/80 py-0 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
        <CardContent className="space-y-4 p-5">
          <Skeleton className="h-10 w-full max-w-2xl bg-slate-200 dark:bg-slate-800" />
          <div className="space-y-2" role="status" aria-label="Loading transactions">
            {Array.from({ length: 6 }, (_, row) => (
              <div
                key={row}
                className="grid grid-cols-6 items-center gap-4 border-t border-slate-200 py-3 dark:border-slate-800/70"
              >
                {Array.from({ length: 6 }, (_, cell) => (
                  <Skeleton
                    key={cell}
                    className={`h-8 bg-slate-200 dark:bg-slate-800/80 ${cell === 1 || cell === 2 ? "w-full" : "w-3/4"}`}
                  />
                ))}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function AdminTransactionsPage() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = useSession();
  const role = session?.user?.role;
  const isAdmin = role === "ADMIN";

  const [data, setData] = useState<AdminTransactionsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [providerFilter, setProviderFilter] = useState<ProviderFilter>("ALL");
  const [dateRangeFilter, setDateRangeFilter] =
    useState<DateRangeFilter>("ALL_TIME");
  const [selectedTransaction, setSelectedTransaction] =
    useState<AdminTransaction | null>(null);
  const [page, setPage] = useState(1);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (sessionPending) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    if (!isAdmin) {
      router.replace(getDashboardHomePath(role) || "/login");
    }
  }, [isAdmin, role, router, session, sessionPending]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const loadTransactions = useCallback(
    async (signal?: AbortSignal, refreshing = false) => {
      setIsLoading(true);
      setIsRefreshing(refreshing);
      setLoadError(null);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: "20",
        });
        const range = getDateRange(dateRangeFilter);
        if (range.fromDate) params.set("fromDate", range.fromDate);
        if (range.toDate) params.set("toDate", range.toDate);
        if (debouncedSearch) params.set("search", debouncedSearch);
        if (statusFilter !== "ALL") params.set("status", statusFilter);
        if (providerFilter !== "ALL") params.set("provider", providerFilter);

        const response = await apiFetch(
          `/api/admin/transactions?${params.toString()}`,
          { signal },
        );
        if (!response.ok) {
          const body: unknown = await response.json().catch(() => null);
          const message =
            typeof body === "object" &&
            body !== null &&
            "message" in body &&
            typeof body.message === "string"
              ? body.message
              : `Request failed (${response.status}).`;
          throw new Error(message);
        }

        const payload: unknown = await response.json();
        const parsed = adminTransactionsResponseSchema.safeParse(payload);
        if (!parsed.success) {
          throw new Error(
            "Received an unexpected transaction audit response format.",
          );
        }
        setData(parsed.data);
      } catch (error) {
        if (signal?.aborted) return;
        const message = getReadableError(error);
        setLoadError(message);
        toast.error(message);
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
          setIsRefreshing(false);
        }
      }
    },
    [dateRangeFilter, debouncedSearch, page, providerFilter, statusFilter],
  );

  useEffect(() => {
    if (sessionPending || !isAdmin) return;
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => void loadTransactions(controller.signal, refreshTick > 0),
      0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isAdmin, loadTransactions, refreshTick, sessionPending]);

  const waitingForAccess = sessionPending || (!session && !loadError);
  const summary = data?.summary;
  const pagination = data?.pagination;
  const totalVolume = summary?.totalVolumeByCurrency ?? [];
  const providerVolumes =
    summary?.revenueByProvider ??
    (data?.transactions ?? [])
      .filter((transaction) => transaction.status === "PAID")
      .reduce<
        Array<{
          provider: string;
          currency: string;
          total: number;
          transactions: number;
        }>
      >((volumes, transaction) => {
        const existing = volumes.find(
          (volume) =>
            volume.provider === transaction.provider &&
            volume.currency === transaction.currency,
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
      }, []);
  const failedCount =
    summary?.failedCount ??
    (data?.transactions.filter((transaction) => transaction.status === "FAILED")
      .length ?? 0);
  const pendingCount =
    summary?.unpaidCount ??
    (data?.transactions.filter(
      (transaction) =>
        transaction.status === "UNPAID" || transaction.status === "PENDING",
    ).length ?? 0);
  const orderedCurrencyVolumes = [...totalVolume].sort((left, right) =>
    left.currency === "USD" ? -1 : right.currency === "USD" ? 1 : 0,
  );
  const providerVolumeLabel = (provider: ProviderFilter) => {
    if (provider === "ALL") return "";
    const volumes = providerVolumes.filter(
      (item) => item.provider === provider,
    );
    return volumes.length
      ? volumes
          .map(
            (item) =>
              `${formatCurrency(item.total, { currency: item.currency })} · ${item.transactions}`,
          )
          .join(" / ")
      : `${formatCurrency(0, { currency: provider === "stripe" ? "USD" : "BDT" })} · 0`;
  };

  async function copyTransactionId(transactionId: string) {
    try {
      await navigator.clipboard.writeText(transactionId);
      toast.success(`Copied ${transactionId} to clipboard.`);
    } catch (error) {
      console.error("Could not copy transaction ID", error);
      toast.error("Could not copy the transaction ID.");
    }
  }

  async function verifyPaymentStatus(transaction: AdminTransaction) {
    try {
      const params = new URLSearchParams({
        search: transaction.transactionId,
        page: "1",
        limit: "20",
      });
      const response = await apiFetch(
        `/api/admin/transactions?${params.toString()}`,
      );
      if (!response.ok) {
        throw new Error(`Could not refresh payment status (${response.status}).`);
      }

      const parsed = adminTransactionsResponseSchema.safeParse(
        await response.json(),
      );
      if (!parsed.success) {
        throw new Error("Received an unexpected transaction audit response.");
      }

      const latest = parsed.data.transactions.find(
        (item) => item.id === transaction.id,
      );
      if (!latest) {
        toast.error("This transaction is no longer available in the audit log.");
        return;
      }

      setData((current) =>
        current
          ? {
              ...current,
              transactions: current.transactions.map((item) =>
                item.id === latest.id ? latest : item,
              ),
            }
          : current,
      );
      setSelectedTransaction(latest);
      toast.success(`Latest recorded payment status: ${latest.status}.`);
    } catch (error) {
      toast.error(getReadableError(error));
    }
  }

  async function exportCsvReport() {
    setIsExporting(true);
    try {
      const range = getDateRange(dateRangeFilter);
      const params = new URLSearchParams({ page: "1", limit: "100" });
      if (range.fromDate) params.set("fromDate", range.fromDate);
      if (range.toDate) params.set("toDate", range.toDate);
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (providerFilter !== "ALL") params.set("provider", providerFilter);

      const firstResponse = await apiFetch(
        `/api/admin/transactions?${params.toString()}`,
      );
      if (!firstResponse.ok) {
        throw new Error(`Could not export transactions (${firstResponse.status}).`);
      }
      const firstPage = adminTransactionsResponseSchema.safeParse(
        await firstResponse.json(),
      );
      if (!firstPage.success) {
        throw new Error("Received an unexpected transaction audit response.");
      }

      const allTransactions = [...firstPage.data.transactions];
      for (let currentPage = 2; currentPage <= firstPage.data.pagination.pages; currentPage += 1) {
        params.set("page", String(currentPage));
        const response = await apiFetch(
          `/api/admin/transactions?${params.toString()}`,
        );
        if (!response.ok) {
          throw new Error(`Could not export page ${currentPage} (${response.status}).`);
        }
        const pageData = adminTransactionsResponseSchema.safeParse(
          await response.json(),
        );
        if (!pageData.success) {
          throw new Error("Received an unexpected transaction audit response.");
        }
        allTransactions.push(...pageData.data.transactions);
      }

      const header = [
        "Transaction ID",
        "Patient Name",
        "Patient Email",
        "Doctor Name",
        "Doctor Email",
        "Gateway",
        "Amount",
        "Currency",
        "Status",
        "Created At",
      ].map(csvCell).join(",");
      const csv = [header, ...allTransactions.map(transactionToCsvRow)].join("\r\n");
      const blob = new Blob([`\uFEFF${csv}`], {
        type: "text/csv;charset=utf-8",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `healthgrid360-transactions-${formatQueryDate(new Date())}.csv`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      toast.success(`Exported ${allTransactions.length} transactions.`);
    } catch (error) {
      toast.error(getReadableError(error));
    } finally {
      setIsExporting(false);
    }
  }

  function clearFilters() {
    setSearchInput("");
    setDebouncedSearch("");
    setStatusFilter("ALL");
    setProviderFilter("ALL");
    setDateRangeFilter("ALL_TIME");
    setPage(1);
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-7 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <header className="relative overflow-hidden rounded-3xl border border-slate-200 bg-white/80 px-6 py-7 text-slate-900 shadow-xl shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100 dark:shadow-black/30 sm:px-8 sm:py-9">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-10 [background-image:linear-gradient(to_right,rgba(100,116,139,.18)_1px,transparent_1px),linear-gradient(to_bottom,rgba(100,116,139,.18)_1px,transparent_1px)] [background-size:28px_28px] dark:opacity-20"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <Badge className="mb-4 border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Administrative Ledger
            </Badge>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              Platform Transaction Audit
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400 sm:text-base">
              Review platform revenue, gateway activity, payment attempts, and
              transaction records across every supported currency.
            </p>
          </div>
          <div className="flex flex-wrap gap-2 self-start sm:self-auto">
            <Button
              type="button"
              variant="outline"
              disabled={isRefreshing || waitingForAccess}
              onClick={() => setRefreshTick((tick) => tick + 1)}
              className="border-slate-300 bg-white/80 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              {isRefreshing ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="size-4" aria-hidden="true" />
              )}
              Refresh Ledger
            </Button>
            <Button
              type="button"
              disabled={isLoading || isExporting || waitingForAccess}
              onClick={() => void exportCsvReport()}
              className="bg-indigo-500 text-white hover:bg-indigo-400"
            >
              {isExporting ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              ) : (
                <Download className="size-4" aria-hidden="true" />
              )}
              Export CSV Report
            </Button>
          </div>
        </div>
      </header>

      {waitingForAccess || (isLoading && !data) ? (
        <AdminTransactionsSkeleton />
      ) : loadError && !data ? (
        <Card className="rounded-2xl border border-rose-200 bg-rose-50/80 py-0 text-slate-900 backdrop-blur-xl dark:border-rose-500/30 dark:bg-rose-950/20 dark:text-slate-100">
          <CardContent
            role="alert"
            className="flex flex-col items-center px-6 py-12 text-center"
          >
            <AlertCircle
              className="size-9 text-rose-600 dark:text-rose-400"
              aria-hidden="true"
            />
            <h2 className="mt-4 text-lg font-semibold">
              Unable to load transaction ledger
            </h2>
            <p className="mt-2 max-w-lg text-sm text-slate-600 dark:text-slate-400">{loadError}</p>
            <Button
              type="button"
              className="mt-5 bg-indigo-500 text-white hover:bg-indigo-400"
              onClick={() => setRefreshTick((tick) => tick + 1)}
            >
              <RefreshCw aria-hidden="true" />
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <section
            aria-label="Platform revenue metrics"
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4"
          >
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <Card className="relative h-full overflow-hidden rounded-2xl border border-slate-200 bg-white/80 py-0 text-slate-900 shadow-lg shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/60 dark:text-slate-100 dark:shadow-black/10">
                <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-emerald-500/10 blur-3xl" />
                <CardContent className="relative flex items-start gap-4 p-5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <DollarSign className="size-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      Total Revenue Volume
                    </p>
                    <p className="mt-1 text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                      {orderedCurrencyVolumes.length
                        ? formatCurrency(orderedCurrencyVolumes[0].total, {
                            currency: orderedCurrencyVolumes[0].currency,
                          })
                        : formatCurrency(0, { currency: "USD" })}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-500">
                      {orderedCurrencyVolumes.slice(1).length
                        ? orderedCurrencyVolumes
                            .slice(1)
                            .map((item) =>
                              formatCurrency(item.total, {
                                currency: item.currency,
                              }),
                            )
                            .join(" · ")
                        : `${orderedCurrencyVolumes[0]?.transactions ?? 0} paid transactions`}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.04 }}
            >
              <Card className="relative h-full overflow-hidden rounded-2xl border border-slate-200 bg-white/80 py-0 text-slate-900 shadow-lg shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/60 dark:text-slate-100 dark:shadow-black/10">
                <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-indigo-500/10 blur-3xl" />
                <CardContent className="relative flex items-start gap-4 p-5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300">
                    <CreditCard className="size-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      Gateway Volume Split
                    </p>
                    <p className="mt-2 truncate text-sm font-semibold text-indigo-700 dark:text-indigo-200">
                      Stripe <span className="font-medium text-slate-700 dark:text-slate-200">{providerVolumeLabel("stripe")}</span>
                    </p>
                    <p className="mt-1 truncate text-sm font-semibold text-emerald-700 dark:text-emerald-200">
                      SSLCommerz <span className="font-medium text-slate-700 dark:text-slate-200">{providerVolumeLabel("sslcommerz")}</span>
                    </p>
                    {!summary?.revenueByProvider && (
                      <p className="mt-1 text-[10px] text-slate-600 dark:text-slate-500">
                        Current page totals
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.08 }}
            >
              <Card className="relative h-full overflow-hidden rounded-2xl border border-slate-200 bg-white/80 py-0 text-slate-900 shadow-lg shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/60 dark:text-slate-100 dark:shadow-black/10">
                <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-emerald-500/10 blur-3xl" />
                <CardContent className="relative flex items-start gap-4 p-5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300">
                    <CheckCircle2 className="size-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      Successful Transactions · PAID
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                      {summary?.paidCount ?? 0}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-500">
                      Verified payments
                    </p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.12 }}
            >
              <Card className="relative h-full overflow-hidden rounded-2xl border border-slate-200 bg-white/80 py-0 text-slate-900 shadow-lg shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/60 dark:text-slate-100 dark:shadow-black/10">
                <div aria-hidden="true" className="pointer-events-none absolute -right-10 -top-10 size-32 rounded-full bg-rose-500/10 blur-3xl" />
                <CardContent className="relative flex items-start gap-4 p-5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300">
                    <AlertCircle className="size-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-600 dark:text-slate-400">
                      Failed / Pending Attempts
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                      {failedCount + pendingCount}
                    </p>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-500">
                      FAILED {failedCount} · UNPAID/PENDING {pendingCount}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </section>

          <Card className="overflow-hidden rounded-2xl border border-slate-200 bg-white/80 py-0 text-slate-900 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
            <CardHeader className="gap-1 border-b border-slate-200 p-5 sm:p-6 dark:border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg text-slate-900 dark:text-white">
                    Audit Ledger
                  </CardTitle>
                  <CardDescription className="text-slate-600 dark:text-slate-400">
                    Search transaction IDs, patient and doctor details, then
                    filter by gateway, payment status, and date range.
                  </CardDescription>
                </div>
                {isLoading && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-indigo-700 dark:text-indigo-300">
                    <LoaderCircle className="size-3.5 animate-spin" />
                    Updating…
                  </span>
                )}
              </div>

              <div className="grid gap-3 pt-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_170px_170px_170px]">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500 dark:text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Search transaction ID, patient, or doctor..."
                    aria-label="Search by transaction ID, patient, or doctor"
                    className="border-slate-300 bg-white pl-9 text-slate-900 placeholder:text-slate-500 focus-visible:border-indigo-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus-visible:border-indigo-400"
                  />
                </div>
                <Select
                  value={statusFilter}
                  onChange={(event) => {
                    setStatusFilter(event.target.value as StatusFilter);
                    setPage(1);
                  }}
                  aria-label="Filter by payment status"
                  className="border-slate-300 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-100"
                >
                  <option value="ALL">All statuses</option>
                  <option value="PAID">PAID</option>
                  <option value="UNPAID">UNPAID</option>
                  <option value="FAILED">FAILED</option>
                </Select>
                <Select
                  value={providerFilter}
                  onChange={(event) => {
                    setProviderFilter(event.target.value as ProviderFilter);
                    setPage(1);
                  }}
                  aria-label="Filter by payment provider"
                  className="border-slate-300 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-100"
                >
                  <option value="ALL">All gateways</option>
                  <option value="stripe">Stripe</option>
                  <option value="sslcommerz">SSLCommerz</option>
                </Select>
                <Select
                  value={dateRangeFilter}
                  onChange={(event) => {
                    setDateRangeFilter(event.target.value as DateRangeFilter);
                    setPage(1);
                  }}
                  aria-label="Filter by date range"
                  className="border-slate-300 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-100"
                >
                  <option value="TODAY">Today</option>
                  <option value="LAST_7_DAYS">Last 7 days</option>
                  <option value="LAST_30_DAYS">Last 30 days</option>
                  <option value="ALL_TIME">All time</option>
                </Select>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {(data?.transactions.length ?? 0) === 0 && !isLoading ? (
                <div className="px-6 py-14 text-center">
                  <Search
                    className="mx-auto size-8 text-slate-400 dark:text-slate-500"
                    aria-hidden="true"
                  />
                  <h2 className="mt-4 text-base font-semibold text-slate-900 dark:text-white">
                    No matching transactions found
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    Try changing your search, status, gateway, or date range.
                  </p>
                  <Button
                    type="button"
                    variant="outline"
                    onClick={clearFilters}
                    className="mt-5 border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <X className="size-4" aria-hidden="true" />
                    Clear Filters
                  </Button>
                </div>
              ) : (
                <div className="overflow-x-auto px-1 sm:px-2">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-slate-200 hover:bg-transparent dark:border-slate-800">
                        <TableHead className="min-w-52 text-slate-500 dark:text-slate-400">
                          Transaction ID
                        </TableHead>
                        <TableHead className="min-w-56 text-slate-500 dark:text-slate-400">
                          Patient
                        </TableHead>
                        <TableHead className="min-w-52 text-slate-500 dark:text-slate-400">
                          Doctor
                        </TableHead>
                        <TableHead className="min-w-28 text-slate-500 dark:text-slate-400">
                          Gateway
                        </TableHead>
                        <TableHead className="min-w-28 text-right text-slate-500 dark:text-slate-400">
                          Fee
                        </TableHead>
                        <TableHead className="min-w-28 text-slate-500 dark:text-slate-400">
                          Status
                        </TableHead>
                        <TableHead className="min-w-48 text-slate-500 dark:text-slate-400">
                          Date &amp; Time
                        </TableHead>
                        <TableHead className="w-12 text-right text-slate-500 dark:text-slate-400">
                          <span className="sr-only">Actions</span>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {isLoading
                        ? Array.from({ length: 5 }, (_, row) => (
                            <TableRow
                              key={`loading-${row}`}
                              className="border-slate-200 dark:border-slate-800/70"
                            >
                              {Array.from({ length: 8 }, (_, cell) => (
                                <TableCell key={cell}>
                                  <Skeleton className="h-8 w-full bg-slate-200 dark:bg-slate-800/80" />
                                </TableCell>
                              ))}
                            </TableRow>
                          ))
                        : data?.transactions.map((txn) => (
                        <TableRow
                          key={txn.id}
                          className="border-slate-200 hover:bg-slate-50 dark:border-slate-800/70 dark:hover:bg-slate-800/30"
                        >
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <p className="max-w-44 truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                                {txn.transactionId}
                              </p>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => void copyTransactionId(txn.transactionId)}
                                aria-label={`Copy transaction ID ${txn.transactionId}`}
                                className="text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                              >
                                <Copy aria-hidden="true" />
                              </Button>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              <Avatar className="size-8 border border-slate-200 dark:border-slate-700">
                                {txn.patient?.image && (
                                  <AvatarImage
                                    src={txn.patient.image}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                  />
                                )}
                                <AvatarFallback className="bg-slate-100 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                  {getInitials(txn.patient?.name)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="max-w-44 truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                                  {txn.patient?.name || "Unknown patient"}
                                </p>
                                <p className="max-w-44 truncate text-xs text-slate-600 dark:text-slate-400">
                                  {txn.patient?.email || "—"}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              <Avatar className="size-8 border border-slate-200 dark:border-slate-700">
                                {txn.doctor?.image && (
                                  <AvatarImage
                                    src={txn.doctor.image}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                  />
                                )}
                                <AvatarFallback className="bg-slate-100 text-[10px] font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                  {getInitials(txn.doctor?.name)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="max-w-44 truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                                  {txn.doctor?.name || "Unknown doctor"}
                                </p>
                                <p className="max-w-44 truncate text-xs text-slate-600 dark:text-slate-400">
                                  {txn.doctor?.email || txn.doctor?.specialty || "—"}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <Badge
                              className={
                                txn.provider === "stripe"
                                  ? "border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-200"
                                  : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200"
                              }
                            >
                              {txn.provider === "stripe"
                                ? "Stripe"
                                : "SSLCommerz"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums text-slate-900 dark:text-white">
                            {formatCurrency(txn.amount, { currency: txn.currency })}
                          </TableCell>
                          <TableCell>
                            <Badge
                              className={`border ${statusStyles[txn.status]}`}
                            >
                              {txn.status === "PAID" ? "🟢 " : txn.status === "FAILED" ? "🔴 " : "🟡 "}
                              {txn.status === "PENDING" ? "UNPAID" : txn.status}
                            </Badge>
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-xs text-slate-600 dark:text-slate-300">
                            {formatDateTime(txn.createdAt)}
                          </TableCell>
                          <TableCell className="text-right">
                            <DropdownMenu>
                              <DropdownMenuTrigger
                                render={
                                  <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon-sm"
                                    aria-label={`Actions for ${txn.transactionId}`}
                                    className="text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                                  />
                                }
                              >
                                <Ellipsis aria-hidden="true" />
                              </DropdownMenuTrigger>
                              <DropdownMenuContent
                                align="end"
                                className="border border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                              >
                                <DropdownMenuItem
                                  onClick={() => setSelectedTransaction(txn)}
                                  className="focus:bg-slate-100 focus:text-slate-900 dark:focus:bg-slate-800 dark:focus:text-white"
                                >
                                  <Eye aria-hidden="true" />
                                  View Invoice Details
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => void verifyPaymentStatus(txn)}
                                  className="focus:bg-slate-100 focus:text-slate-900 dark:focus:bg-slate-800 dark:focus:text-white"
                                >
                                  <RefreshCw aria-hidden="true" />
                                  Verify Payment Status
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                  onClick={() => void copyTransactionId(txn.transactionId)}
                                  className="focus:bg-slate-100 focus:text-slate-900 dark:focus:bg-slate-800 dark:focus:text-white"
                                >
                                  <Copy aria-hidden="true" />
                                  Copy Transaction Hash
                                </DropdownMenuItem>
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {pagination && pagination.pages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-5 py-4 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-400">
                  <span>
                    Page {pagination.page} of {pagination.pages} ·{" "}
                    {pagination.total} matching records
                  </span>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page <= 1 || isLoading}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <ChevronLeft className="size-4" />
                      Previous
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={page >= pagination.pages || isLoading}
                      onClick={() => setPage((p) => p + 1)}
                      className="border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      Next
                      <ChevronRight className="size-4" />
                    </Button>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
      <Dialog
        open={Boolean(selectedTransaction)}
        onOpenChange={(open) => {
          if (!open) setSelectedTransaction(null);
        }}
      >
        <DialogContent className="max-w-lg border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100">
          <DialogTitle>Invoice &amp; transaction details</DialogTitle>
          <DialogDescription>
            Payment audit details for the selected consultation.
          </DialogDescription>
          {selectedTransaction && (
            <div className="mt-4 space-y-4">
              <div className="flex items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/60">
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-wide text-slate-600 dark:text-slate-400">
                    Transaction ID
                  </p>
                  <p className="mt-1 break-all font-mono text-sm font-semibold text-slate-900 dark:text-white">
                    {selectedTransaction.transactionId}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={() =>
                    void copyTransactionId(selectedTransaction.transactionId)
                  }
                  aria-label="Copy transaction ID"
                  className="border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Copy aria-hidden="true" />
                </Button>
              </div>
              <dl className="grid gap-3 sm:grid-cols-2">
                <div>
                  <dt className="text-xs text-slate-600 dark:text-slate-400">Patient</dt>
                  <dd className="mt-1 text-sm font-medium">
                    {selectedTransaction.patient?.name ?? "Unknown patient"}
                  </dd>
                  <dd className="text-xs text-slate-600 dark:text-slate-400">
                    {selectedTransaction.patient?.email ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-600 dark:text-slate-400">Doctor</dt>
                  <dd className="mt-1 text-sm font-medium">
                    {selectedTransaction.doctor?.name ?? "Unknown doctor"}
                  </dd>
                  <dd className="text-xs text-slate-600 dark:text-slate-400">
                    {selectedTransaction.doctor?.email ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-600 dark:text-slate-400">Amount</dt>
                  <dd className="mt-1 text-sm font-semibold">
                    {formatCurrency(selectedTransaction.amount, {
                      currency: selectedTransaction.currency,
                    })}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-600 dark:text-slate-400">Payment gateway</dt>
                  <dd className="mt-1 text-sm font-medium">
                    {selectedTransaction.provider === "stripe"
                      ? "Stripe"
                      : "SSLCommerz"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-600 dark:text-slate-400">Payment status</dt>
                  <dd className="mt-1">
                    <Badge
                      className={`border ${statusStyles[selectedTransaction.status]}`}
                    >
                      {selectedTransaction.status === "PENDING"
                        ? "UNPAID"
                        : selectedTransaction.status}
                    </Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-slate-600 dark:text-slate-400">Date &amp; time</dt>
                  <dd className="mt-1 text-sm font-medium">
                    {formatDateTime(selectedTransaction.createdAt)}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="text-xs text-slate-600 dark:text-slate-400">Appointment ID</dt>
                  <dd className="mt-1 break-all font-mono text-xs text-slate-700 dark:text-slate-300">
                    {selectedTransaction.appointmentId}
                  </dd>
                </div>
              </dl>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
