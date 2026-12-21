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
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  LoaderCircle,
  Receipt,
  RefreshCw,
  Search,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { InvoiceModal } from "@/components/dashboard/patient/InvoiceModal";
import { PaymentHistoryTable } from "@/components/dashboard/patient/PaymentHistoryTable";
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
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import { getDashboardHomePath } from "@/lib/dashboard-routes";
import {
  patientPaymentsResponseSchema,
  type PatientPayment,
  type PatientPaymentsResponse,
} from "@/lib/patient-payments";
import { formatCurrency } from "@/lib/utils/formatCurrency";

type StatusFilter = "ALL" | "PAID" | "UNPAID" | "FAILED";
type DateRangeFilter = "ALL" | "7D" | "30D" | "90D";
type SortOrder = "NEWEST" | "OLDEST";

function getErrorMessage(error: unknown): string {
  if (error instanceof ApiFetchError) return error.message;
  return error instanceof Error
    ? error.message
    : "Unable to load payment history.";
}

function formatTotalSpent(summary: PatientPaymentsResponse["summary"]): string {
  if (summary.settledByCurrency.length === 0) {
    return formatCurrency(0, { currency: "USD" });
  }
  return summary.settledByCurrency
    .map(({ currency, amount }) => formatCurrency(amount, { currency }))
    .join(" · ");
}

function PatientPaymentsSkeleton() {
  return (
    <div role="status" aria-label="Loading payment history" className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Card
            key={index}
            className="rounded-2xl border border-slate-200 bg-white/90 py-0 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60"
          >
            <CardContent className="space-y-3 p-5">
              <Skeleton className="size-10 rounded-xl bg-slate-200 dark:bg-slate-800" />
              <Skeleton className="h-4 w-36 bg-slate-200 dark:bg-slate-800" />
              <Skeleton className="h-7 w-28 bg-slate-200 dark:bg-slate-800" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="rounded-2xl border border-slate-200 bg-white/90 py-0 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
        <CardContent className="space-y-4 p-5">
          <Skeleton className="h-10 w-full max-w-2xl bg-slate-200 dark:bg-slate-800" />
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton
              key={index}
              className="h-12 w-full bg-slate-200 dark:bg-slate-800"
            />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function PatientPaymentsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sessionIdParam = searchParams.get("session_id")?.trim() || null;
  const statusParam = searchParams.get("status")?.trim().toLowerCase() || null;
  const verifiedSessionRef = useRef<string | null>(null);

  const { data: session, isPending: sessionPending } = useSession();
  const role = session?.user?.role;
  const isPatient = role === "PATIENT";

  const [data, setData] = useState<PatientPaymentsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerifyingStripe, setIsVerifyingStripe] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedPayment, setSelectedPayment] = useState<PatientPayment | null>(
    null,
  );
  const [retryingPaymentId, setRetryingPaymentId] = useState<string | null>(
    null,
  );
  const [retryAttempt, setRetryAttempt] = useState(0);

  // Filters & Pagination
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [dateRange, setDateRange] = useState<DateRangeFilter>("ALL");
  const [sortOrder, setSortOrder] = useState<SortOrder>("NEWEST");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [referenceNow, setReferenceNow] = useState(() => Date.now());

  const loadPayments = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const response = await apiFetch("/api/payments/my-payments", { signal });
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
      const result = patientPaymentsResponseSchema.safeParse(payload);
      if (!result.success) {
        throw new Error(
          "The payment history response was invalid. Please try again.",
        );
      }
      setData(result.data);
      setReferenceNow(Date.now());
    } catch (error) {
      if (signal?.aborted) return;
      setLoadError(getErrorMessage(error));
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, []);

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

  // Verify Stripe Checkout Session on redirect (?status=success&session_id=...)
  useEffect(() => {
    if (sessionPending || !isPatient || !sessionIdParam) return;
    if (statusParam && statusParam !== "success") return;
    if (verifiedSessionRef.current === sessionIdParam) return;
    verifiedSessionRef.current = sessionIdParam;

    let cancelled = false;
    async function verifyStripeSession() {
      setIsVerifyingStripe(true);
      try {
        const response = await apiFetch(
          `/api/payments/verify-stripe?session_id=${encodeURIComponent(sessionIdParam!)}`,
        );
        if (!response.ok) {
          const body: unknown = await response.json().catch(() => null);
          const message =
            typeof body === "object" &&
            body !== null &&
            "message" in body &&
            typeof body.message === "string"
              ? body.message
              : "Could not verify Stripe payment.";
          throw new Error(message);
        }
        if (!cancelled) {
          toast.success("Payment Verified & Appointment Confirmed!");
          await loadPayments();
        }
      } catch (error) {
        if (!cancelled) {
          toast.error(getErrorMessage(error));
        }
      } finally {
        if (!cancelled) {
          setIsVerifyingStripe(false);
          router.replace(pathname || "/dashboard/patient/payments");
        }
      }
    }

    void verifyStripeSession();
    return () => {
      cancelled = true;
    };
  }, [
    isPatient,
    loadPayments,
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
      () => void loadPayments(controller.signal),
      0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isPatient, loadPayments, retryAttempt, sessionPending]);

  const pendingInvoiceCount = useMemo(() => {
    return (data?.payments ?? []).filter(
      (p) => p.status === "UNPAID" || p.status === "PENDING",
    ).length;
  }, [data?.payments]);

  const filteredPayments = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    const rangeMs =
      dateRange === "7D"
        ? 7 * 86_400_000
        : dateRange === "30D"
          ? 30 * 86_400_000
          : dateRange === "90D"
            ? 90 * 86_400_000
            : null;

    const matching = (data?.payments ?? []).filter((payment) => {
      const matchesStatus =
        statusFilter === "ALL" ||
        (statusFilter === "PAID" && payment.status === "PAID") ||
        (statusFilter === "UNPAID" &&
          (payment.status === "UNPAID" || payment.status === "PENDING")) ||
        (statusFilter === "FAILED" &&
          (payment.status === "FAILED" || payment.status === "CANCELLED"));

      const doctorName = payment.appointment?.doctor?.name ?? "";
      const specialty = payment.appointment?.doctor?.specialty ?? "";
      const matchesQuery =
        !normalizedQuery ||
        payment.transactionId.toLocaleLowerCase().includes(normalizedQuery) ||
        doctorName.toLocaleLowerCase().includes(normalizedQuery) ||
        specialty.toLocaleLowerCase().includes(normalizedQuery);

      const createdMs = Date.parse(payment.createdAt);
      const matchesDate =
        rangeMs === null ||
        Number.isNaN(createdMs) ||
        referenceNow - createdMs <= rangeMs;

      return matchesStatus && matchesQuery && matchesDate;
    });

    return [...matching].sort((a, b) => {
      const timeA = Date.parse(a.createdAt) || 0;
      const timeB = Date.parse(b.createdAt) || 0;
      return sortOrder === "NEWEST" ? timeB - timeA : timeA - timeB;
    });
  }, [data?.payments, dateRange, query, referenceNow, sortOrder, statusFilter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredPayments.length / itemsPerPage),
  );
  const safePage = Math.min(currentPage, totalPages);

  const paginatedPayments = useMemo(() => {
    const startIndex = (safePage - 1) * itemsPerPage;
    return filteredPayments.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredPayments, itemsPerPage, safePage]);

  async function handleRetryPayment(payment: PatientPayment) {
    setRetryingPaymentId(payment.id);
    try {
      const response = await apiFetch("/api/payments/stripe/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId: payment.appointmentId, currency: "USD" }),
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

      window.location.href = checkoutUrl;
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setRetryingPaymentId(null);
    }
  }

  function handleOpenInvoice(payment: PatientPayment) {
    setSelectedPayment(payment);
    if (payment.status !== "PAID") {
      toast.info(
        "This transaction is not settled; the invoice preview reflects its current status.",
      );
    }
  }

  const waitingForAccess = sessionPending || (!session && !loadError);

  return (
    <main className="mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      {/* Header Banner */}
      <header className="relative overflow-hidden rounded-3xl border border-slate-200 bg-gradient-to-br from-teal-50 via-white to-cyan-50 px-6 py-7 text-slate-900 shadow-sm shadow-slate-900/5 dark:border-slate-800 dark:from-slate-950 dark:via-slate-900 dark:to-teal-950 dark:text-white dark:shadow-xl dark:shadow-slate-950/15 sm:px-8">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(to_right,rgba(148,163,184,.25)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,.25)_1px,transparent_1px)] [background-size:28px_28px]"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <Badge className="mb-3 border-teal-200 bg-teal-100/80 text-teal-800 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              HealthGrid 360 Billing &amp; Invoices
            </Badge>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
              Payment History &amp; Invoices
            </h1>
            <p className="mt-1.5 text-sm leading-6 text-slate-600 dark:text-slate-300">
              Track consultation payments, verify Stripe transactions, and
              download PDF receipts anytime.
            </p>
          </div>
          <Link
            href="/doctors"
            className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-xl bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2 dark:bg-teal-400 dark:text-teal-950 dark:hover:bg-teal-300 dark:focus-visible:ring-white dark:focus-visible:ring-offset-slate-950 sm:self-auto"
          >
            Book a consultation
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      {isVerifyingStripe && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl border border-indigo-300 bg-indigo-50 px-4 py-3 text-sm text-indigo-800 backdrop-blur-xl dark:border-indigo-400/30 dark:bg-indigo-500/10 dark:text-indigo-200"
        >
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          <span>Verifying your Stripe Checkout session in real time…</span>
        </div>
      )}

      {waitingForAccess || isLoading ? (
        <PatientPaymentsSkeleton />
      ) : loadError && !data ? (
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
              Payment history couldn&apos;t be loaded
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
      ) : (
        <>
          {loadError && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm"
            >
              <span>
                {loadError} Showing your last loaded payment history.
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setRetryAttempt((attempt) => attempt + 1)}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                Retry
              </Button>
            </div>
          )}

          {/* 1. Top Analytics Summary Cards */}
          <section
            aria-label="Payment analytics summary"
            className="grid gap-4 md:grid-cols-3"
          >
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <Card className="h-full rounded-2xl border border-slate-200 bg-white/90 py-0 text-slate-900 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
                <CardContent className="flex items-start gap-4 p-5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-500/25 dark:bg-teal-400/10 dark:text-teal-300">
                    <CreditCard className="size-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Total Spent
                    </p>
                    <p className="mt-1 break-words text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                      {data ? formatTotalSpent(data.summary) : "$0.00"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Settled consultation fees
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
              <Card className="h-full rounded-2xl border border-slate-200 bg-white/90 py-0 text-slate-900 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
                <CardContent className="flex items-start gap-4 p-5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-400/10 dark:text-emerald-300">
                    <CheckCircle2 className="size-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Completed Consultations
                    </p>
                    <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                      {data?.summary.settledCount ?? 0}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Verified paid invoices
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
              <Card className="h-full rounded-2xl border border-slate-200 bg-white/90 py-0 text-slate-900 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
                <CardContent className="flex items-start gap-4 p-5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-400/10 dark:text-amber-300">
                    <Clock className="size-5" aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      Pending / Unpaid Invoices
                    </p>
                    <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
                      {pendingInvoiceCount}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Awaiting checkout completion
                    </p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </section>

          {/* 2. Search, Filter & Transactions Table Card */}
          <Card className="overflow-hidden rounded-3xl border border-slate-200 bg-white/90 py-0 text-slate-900 shadow-xl shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100 dark:shadow-2xl dark:shadow-black/40">
            <CardHeader className="gap-2 border-b border-slate-200 p-5 dark:border-slate-800 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle className="text-lg font-semibold text-slate-900 dark:text-white">
                    Payment Transactions
                  </CardTitle>
                  <CardDescription className="text-slate-500 dark:text-slate-400">
                    Search by Transaction ID, Doctor Name, or Department and
                    filter by status or date.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isLoading}
                  onClick={() => setRetryAttempt((attempt) => attempt + 1)}
                  className="gap-1.5 rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <RefreshCw className="size-3.5" aria-hidden="true" />
                  Refresh
                </Button>
              </div>

              <div className="grid gap-3 pt-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_180px_170px_170px]">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    value={query}
                    onChange={(event) => {
                      setQuery(event.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Search Transaction ID, Doctor, or Department..."
                    aria-label="Search Transaction ID, Doctor, or Department"
                    className="pl-9"
                  />
                </div>

                <Select
                  value={statusFilter}
                  onChange={(event) => {
                    setStatusFilter(event.target.value as StatusFilter);
                    setCurrentPage(1);
                  }}
                  aria-label="Filter by payment status"
                >
                  <option value="ALL">All Statuses</option>
                  <option value="PAID">PAID</option>
                  <option value="UNPAID">UNPAID</option>
                  <option value="FAILED">FAILED</option>
                </Select>

                <Select
                  value={dateRange}
                  onChange={(event) => {
                    setDateRange(event.target.value as DateRangeFilter);
                    setCurrentPage(1);
                  }}
                  aria-label="Filter by date range"
                >
                  <option value="ALL">All Dates</option>
                  <option value="7D">Last 7 Days</option>
                  <option value="30D">Last 30 Days</option>
                  <option value="90D">Last 90 Days</option>
                </Select>

                <Select
                  value={sortOrder}
                  onChange={(event) => {
                    setSortOrder(event.target.value as SortOrder);
                    setCurrentPage(1);
                  }}
                  aria-label="Sort by date"
                >
                  <option value="NEWEST">Newest first</option>
                  <option value="OLDEST">Oldest first</option>
                </Select>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {filteredPayments.length === 0 ? (
                <div className="flex flex-col items-center px-6 py-14 text-center">
                  <div className="flex size-14 items-center justify-center rounded-2xl border border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-300">
                    <Receipt className="size-7" aria-hidden="true" />
                  </div>
                  <h2 className="mt-5 text-lg font-semibold text-slate-900 dark:text-white">
                    {data?.payments.length === 0
                      ? "No Financial Transactions Found"
                      : "No Matching Transactions"}
                  </h2>
                  <p className="mt-2 max-w-md text-sm text-slate-500 dark:text-slate-400">
                    {data?.payments.length === 0
                      ? "Your consultation payments and invoices will appear here after you book an appointment."
                      : "Try clearing your search query or adjusting the status and date filters."}
                  </p>
                  <Button
                    render={<Link href="/doctors" />}
                    className="mt-5 gap-2 rounded-xl bg-teal-600 text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                  >
                    <span>Book Your First Appointment</span>
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto px-2 py-1 sm:px-3">
                    <PaymentHistoryTable
                      payments={paginatedPayments}
                      retryingPaymentId={retryingPaymentId}
                      onOpenInvoice={handleOpenInvoice}
                      onRetryPayment={(payment) =>
                        void handleRetryPayment(payment)
                      }
                    />
                  </div>

                  {/* 5. Pagination Controls */}
                  <div className="flex flex-col gap-3 border-t border-slate-200 px-5 py-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span>Rows per page:</span>
                      <Select
                        value={String(itemsPerPage)}
                        onChange={(event) => {
                          setItemsPerPage(Number(event.target.value));
                          setCurrentPage(1);
                        }}
                        aria-label="Items per page"
                        className="h-8 w-20 px-2 text-xs"
                      >
                        <option value="5">5</option>
                        <option value="10">10</option>
                        <option value="20">20</option>
                      </Select>
                      <span className="ml-2">
                        Showing {(safePage - 1) * itemsPerPage + 1}–
                        {Math.min(
                          safePage * itemsPerPage,
                          filteredPayments.length,
                        )}{" "}
                        of {filteredPayments.length}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={safePage <= 1}
                        onClick={() =>
                          setCurrentPage((page) => Math.max(1, page - 1))
                        }
                        className="gap-1 rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <ChevronLeft className="size-4" aria-hidden="true" />
                        Previous
                      </Button>
                      <span className="px-2 text-xs font-medium text-slate-600 dark:text-slate-300">
                        Page {safePage} of {totalPages}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={safePage >= totalPages}
                        onClick={() =>
                          setCurrentPage((page) =>
                            Math.min(totalPages, page + 1),
                          )
                        }
                        className="gap-1 rounded-xl border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        Next
                        <ChevronRight className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <InvoiceModal
        payment={selectedPayment}
        onClose={() => setSelectedPayment(null)}
      />
    </main>
  );
}

export default function PatientPaymentsPage() {
  return (
    <Suspense fallback={<PatientPaymentsSkeleton />}>
      <PatientPaymentsContent />
    </Suspense>
  );
}
