"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  DollarSign,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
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
    totalTransactions: z.number(),
    paidCount: z.number(),
    unpaidCount: z.number(),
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

const statusStyles: Record<AdminTransaction["status"], string> = {
  PAID: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
  UNPAID: "border-amber-500/30 bg-amber-500/15 text-amber-300",
  PENDING: "border-amber-500/30 bg-amber-500/15 text-amber-300",
  FAILED: "border-rose-500/30 bg-rose-500/15 text-rose-300",
  CANCELLED: "border-slate-700 bg-slate-800/80 text-slate-400",
};

function formatDateTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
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
            className="rounded-2xl border border-slate-800 bg-slate-900/60 py-0 backdrop-blur-xl"
          >
            <CardContent className="space-y-3 p-5">
              <Skeleton className="size-10 rounded-xl bg-slate-800" />
              <Skeleton className="h-3.5 w-32 bg-slate-800" />
              <Skeleton className="h-7 w-24 bg-slate-800" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="rounded-2xl border border-slate-800 bg-slate-900/60 py-0 backdrop-blur-xl">
        <CardContent className="space-y-4 p-5">
          <Skeleton className="h-10 w-full max-w-2xl bg-slate-800" />
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full bg-slate-800/80" />
          ))}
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
  const [loadError, setLoadError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [providerFilter, setProviderFilter] = useState<ProviderFilter>("ALL");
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
    async (signal?: AbortSignal) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const params = new URLSearchParams({
          page: String(page),
          limit: "20",
        });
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
        if (!signal?.aborted) setIsLoading(false);
      }
    },
    [debouncedSearch, page, providerFilter, statusFilter],
  );

  useEffect(() => {
    if (sessionPending || !isAdmin) return;
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => void loadTransactions(controller.signal),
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

  const secondaryCurrencies = (summary?.totalVolumeByCurrency ?? []).filter(
    (item) => item.currency !== "USD",
  );

  return (
    <main className="mx-auto w-full max-w-7xl space-y-7 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <header className="relative overflow-hidden rounded-3xl border border-slate-800 bg-slate-900/60 px-6 py-7 text-slate-100 shadow-xl shadow-black/30 backdrop-blur-xl sm:px-8 sm:py-9">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(to_right,rgba(148,163,184,.18)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,.18)_1px,transparent_1px)] [background-size:28px_28px]"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <Badge className="mb-4 border-indigo-400/30 bg-indigo-500/15 text-indigo-200">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              Administrative Ledger
            </Badge>
            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Platform Transaction Audit
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-400 sm:text-base">
              Real-time audit trail for platform-wide Stripe Checkout revenue,
              patient settlements, and pending bookings.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            disabled={isLoading || waitingForAccess}
            onClick={() => setRefreshTick((tick) => tick + 1)}
            className="self-start border-slate-700 bg-slate-950/60 text-slate-100 hover:bg-slate-800 sm:self-auto"
          >
            {isLoading ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-4" aria-hidden="true" />
            )}
            Refresh Ledger
          </Button>
        </div>
      </header>

      {waitingForAccess || (isLoading && !data) ? (
        <AdminTransactionsSkeleton />
      ) : loadError && !data ? (
        <Card className="rounded-2xl border border-rose-500/30 bg-rose-950/20 py-0 text-slate-100 backdrop-blur-xl">
          <CardContent
            role="alert"
            className="flex flex-col items-center px-6 py-12 text-center"
          >
            <AlertCircle
              className="size-9 text-rose-400"
              aria-hidden="true"
            />
            <h2 className="mt-4 text-lg font-semibold">
              Unable to load transaction ledger
            </h2>
            <p className="mt-2 max-w-lg text-sm text-slate-400">{loadError}</p>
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
              <Card className="h-full rounded-2xl border border-slate-800 bg-slate-900/60 py-0 text-slate-100 backdrop-blur-xl">
                <CardContent className="flex items-start gap-4 p-5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300">
                    <DollarSign className="size-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                      Total Revenue Volume
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-white">
                      {formatCurrency(summary?.totalRevenueUsd ?? 0, {
                        currency: "USD",
                      })}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {secondaryCurrencies.length > 0
                        ? secondaryCurrencies
                            .map((c) =>
                              formatCurrency(c.total, { currency: c.currency }),
                            )
                            .join(" · ")
                        : "Settled USD platform volume"}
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
              <Card className="h-full rounded-2xl border border-slate-800 bg-slate-900/60 py-0 text-slate-100 backdrop-blur-xl">
                <CardContent className="flex items-start gap-4 p-5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-500/15 text-teal-300">
                    <CheckCircle2 className="size-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                      Settled (PAID)
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-white">
                      {summary?.paidCount ?? 0}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Verified &amp; confirmed
                    </p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: 0.08 }}
            >
              <Card className="h-full rounded-2xl border border-slate-800 bg-slate-900/60 py-0 text-slate-100 backdrop-blur-xl">
                <CardContent className="flex items-start gap-4 p-5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-300">
                    <Clock3 className="size-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                      Pending / Unpaid
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-white">
                      {summary?.unpaidCount ?? 0}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Awaiting checkout completion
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
              <Card className="h-full rounded-2xl border border-slate-800 bg-slate-900/60 py-0 text-slate-100 backdrop-blur-xl">
                <CardContent className="flex items-start gap-4 p-5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300">
                    <CreditCard className="size-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-400">
                      Stripe Transactions
                    </p>
                    <p className="mt-1 text-2xl font-semibold tabular-nums text-white">
                      {summary?.stripeCount ?? 0}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Of {summary?.totalTransactions ?? 0} total records
                    </p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </section>

          <Card className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 py-0 text-slate-100 backdrop-blur-xl">
            <CardHeader className="gap-1 border-b border-slate-800 p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <CardTitle className="text-lg text-white">
                    Audit Ledger
                  </CardTitle>
                  <CardDescription className="text-slate-400">
                    Filter platform-wide transactions by transaction ID, patient
                    email, payment gateway, or status.
                  </CardDescription>
                </div>
                {isLoading && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-indigo-300">
                    <LoaderCircle className="size-3.5 animate-spin" />
                    Updating…
                  </span>
                )}
              </div>

              <div className="grid gap-3 pt-4 md:grid-cols-[minmax(0,1fr)_180px_180px]">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    value={searchInput}
                    onChange={(event) => setSearchInput(event.target.value)}
                    placeholder="Search transaction ID or patient email..."
                    aria-label="Search transaction ID or patient email"
                    className="border-slate-800 bg-slate-950/60 pl-9 text-slate-100 placeholder:text-slate-500 focus-visible:border-indigo-400"
                  />
                </div>
                <Select
                  value={statusFilter}
                  onChange={(event) => {
                    setStatusFilter(event.target.value as StatusFilter);
                    setPage(1);
                  }}
                  aria-label="Filter by payment status"
                  className="border-slate-800 bg-slate-950/60 text-slate-100"
                >
                  <option value="ALL">All statuses</option>
                  <option value="PAID">PAID</option>
                  <option value="UNPAID">UNPAID</option>
                  <option value="PENDING">PENDING</option>
                  <option value="FAILED">FAILED</option>
                  <option value="CANCELLED">CANCELLED</option>
                </Select>
                <Select
                  value={providerFilter}
                  onChange={(event) => {
                    setProviderFilter(event.target.value as ProviderFilter);
                    setPage(1);
                  }}
                  aria-label="Filter by payment provider"
                  className="border-slate-800 bg-slate-950/60 text-slate-100"
                >
                  <option value="ALL">All gateways</option>
                  <option value="stripe">Stripe</option>
                  <option value="sslcommerz">SSLCommerz</option>
                </Select>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {(data?.transactions.length ?? 0) === 0 ? (
                <div className="px-6 py-14 text-center">
                  <Search
                    className="mx-auto size-8 text-slate-500"
                    aria-hidden="true"
                  />
                  <h2 className="mt-4 text-base font-semibold text-white">
                    No matching transactions found
                  </h2>
                  <p className="mt-1.5 text-sm text-slate-400">
                    Try adjusting your search query, status, or gateway filter.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto px-1 sm:px-2">
                  <Table>
                    <TableHeader>
                      <TableRow className="border-slate-800 hover:bg-transparent">
                        <TableHead className="min-w-52 text-slate-400">
                          Transaction ID
                        </TableHead>
                        <TableHead className="min-w-56 text-slate-400">
                          Patient
                        </TableHead>
                        <TableHead className="min-w-52 text-slate-400">
                          Specialist
                        </TableHead>
                        <TableHead className="min-w-28 text-slate-400">
                          Gateway
                        </TableHead>
                        <TableHead className="min-w-28 text-right text-slate-400">
                          Amount
                        </TableHead>
                        <TableHead className="min-w-28 text-slate-400">
                          Status
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {data?.transactions.map((txn) => (
                        <TableRow
                          key={txn.id}
                          className="border-slate-800/70 hover:bg-slate-800/30"
                        >
                          <TableCell>
                            <p className="max-w-52 truncate font-mono text-xs font-semibold text-slate-100">
                              {txn.transactionId}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {formatDateTime(txn.createdAt)}
                            </p>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2.5">
                              <Avatar className="size-8 border border-slate-700">
                                {txn.patient?.image && (
                                  <AvatarImage
                                    src={txn.patient.image}
                                    alt=""
                                    referrerPolicy="no-referrer"
                                  />
                                )}
                                <AvatarFallback className="bg-slate-800 text-[10px] font-semibold text-slate-200">
                                  {getInitials(txn.patient?.name)}
                                </AvatarFallback>
                              </Avatar>
                              <div className="min-w-0">
                                <p className="max-w-44 truncate text-sm font-medium text-slate-100">
                                  {txn.patient?.name || "Unknown patient"}
                                </p>
                                <p className="max-w-44 truncate text-xs text-slate-400">
                                  {txn.patient?.email || "—"}
                                </p>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <p className="max-w-48 truncate text-sm font-medium text-slate-200">
                              {txn.doctor?.name || "—"}
                            </p>
                            <p className="mt-0.5 text-xs text-slate-500">
                              {txn.doctor?.bmdcNumber
                                ? `Reg: ${txn.doctor.bmdcNumber}`
                                : txn.doctor?.specialty || "Consultation"}
                            </p>
                          </TableCell>
                          <TableCell>
                            <Badge
                              className={
                                txn.provider === "stripe"
                                  ? "border-indigo-400/30 bg-indigo-500/15 text-indigo-200"
                                  : "border-emerald-400/30 bg-emerald-500/15 text-emerald-200"
                              }
                            >
                              {txn.provider === "stripe"
                                ? "Stripe"
                                : "SSLCommerz"}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums text-white">
                            {formatCurrency(txn.amount, {
                              currency: txn.currency,
                              gateway: txn.provider,
                            })}
                          </TableCell>
                          <TableCell>
                            <Badge
                              className={`border ${statusStyles[txn.status]}`}
                            >
                              {txn.status === "PENDING" ? "UNPAID" : txn.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {pagination && pagination.pages > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 px-5 py-4 text-xs text-slate-400">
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
                      className="border-slate-700 bg-slate-950/60 text-slate-200 hover:bg-slate-800"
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
                      className="border-slate-700 bg-slate-950/60 text-slate-200 hover:bg-slate-800"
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
    </main>
  );
}
