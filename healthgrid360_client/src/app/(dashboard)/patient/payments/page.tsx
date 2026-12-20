"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  AlertCircle,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CreditCard,
  Download,
  FileText,
  LoaderCircle,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  Video,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { InvoiceModal } from "@/components/dashboard/patient/InvoiceModal";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import { getDashboardHomePath } from "@/lib/dashboard-routes";
import { downloadPaymentInvoicePdf } from "@/lib/invoice-pdf";
import {
  patientPaymentsResponseSchema,
  type PatientPayment,
  type PatientPaymentsResponse,
} from "@/lib/patient-payments";

type StatusFilter =
  | "ALL"
  | "PAID"
  | "UNPAID"
  | "PENDING"
  | "REFUNDED"
  | "FAILED"
  | "CANCELLED";

const statusLabels: Record<Exclude<StatusFilter, "ALL">, string> = {
  PAID: "PAID",
  UNPAID: "UNPAID",
  PENDING: "UNPAID",
  REFUNDED: "Refunded",
  FAILED: "Failed",
  CANCELLED: "Cancelled",
};

const statusClasses: Record<Exclude<StatusFilter, "ALL">, string> = {
  PAID: "border-emerald-500/30 bg-emerald-500/15 text-emerald-300",
  UNPAID: "border-amber-500/30 bg-amber-500/15 text-amber-300",
  PENDING: "border-amber-500/30 bg-amber-500/15 text-amber-300",
  REFUNDED: "border-rose-500/30 bg-rose-500/15 text-rose-300",
  FAILED: "border-rose-500/30 bg-rose-500/15 text-rose-300",
  CANCELLED: "border-slate-700 bg-slate-800/80 text-slate-400",
};

function getErrorMessage(error: unknown) {
  if (error instanceof ApiFetchError) return error.message;
  return error instanceof Error
    ? error.message
    : "Unable to load payment history.";
}

function formatCurrency(amount: number, currency: string) {
  const displayCurrency = currency === "BDT" ? "USD" : currency;
  if (displayCurrency === "USD") {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount);
  }
  return `${displayCurrency} ${amount.toLocaleString("en-US")}`;
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function getInitials(name: string | undefined) {
  return (
    name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "DR"
  );
}

function getActiveGateway(provider: PatientPaymentsResponse["activeProvider"]) {
  if (provider === "sslcommerz") return "SSLCommerz";
  if (provider === "stripe") return "Stripe";
  return "Not configured";
}

function PatientPaymentsSkeleton() {
  return (
    <div role="status" aria-label="Loading payment history" className="space-y-6">
      <div className="grid gap-4 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, index) => (
          <Card
            key={index}
            className="rounded-2xl border border-slate-800 bg-slate-900/60 py-0 backdrop-blur-xl"
          >
            <CardContent className="space-y-3 p-5">
              <Skeleton className="size-10 rounded-xl" />
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-7 w-28" />
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="rounded-2xl border border-slate-800 bg-slate-900/60 py-0 backdrop-blur-xl">
        <CardContent className="space-y-4 p-5">
          <Skeleton className="h-10 w-full max-w-2xl" />
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-12 w-full" />
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function totalExpenses(summary: PatientPaymentsResponse["summary"]) {
  if (summary.settledByCurrency.length === 0) return "No settled payments";
  return summary.settledByCurrency
    .map(({ currency, amount }) => formatCurrency(amount, currency))
    .join(" · ");
}

function PaymentStatusBadge({ status }: { status: PatientPayment["status"] }) {
  return (
    <Badge className={`border ${statusClasses[status]}`}>
      {statusLabels[status]}
    </Badge>
  );
}

function PaymentHistoryTable({
  payments,
  onOpenInvoice,
}: {
  payments: PatientPayment[];
  onOpenInvoice: (payment: PatientPayment) => void;
}) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent dark:hover:bg-transparent">
          <TableHead className="min-w-52">Transaction &amp; date</TableHead>
          <TableHead className="min-w-56">Specialist</TableHead>
          <TableHead className="min-w-40">Consultation mode</TableHead>
          <TableHead className="min-w-32">Payment method</TableHead>
          <TableHead className="min-w-32">Amount paid</TableHead>
          <TableHead className="min-w-32">Status</TableHead>
          <TableHead className="min-w-48 text-right">Invoice</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {payments.map((payment) => {
          const specialist = payment.appointment?.doctor;
          const isOnline = payment.appointment?.mode === "ONLINE";
          return (
            <TableRow key={payment.id}>
              <TableCell>
                <p className="max-w-56 truncate font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                  {payment.transactionId}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <CalendarDays className="size-3.5" aria-hidden="true" />
                  {formatDate(payment.createdAt)}
                </p>
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2.5">
                  <Avatar className="size-9 border border-slate-200 dark:border-slate-700">
                    {specialist?.avatarUrl && (
                      <AvatarImage
                        src={specialist.avatarUrl}
                        alt=""
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <AvatarFallback className="bg-teal-50 text-[10px] font-semibold text-teal-800 dark:bg-teal-400/10 dark:text-teal-200">
                      {getInitials(specialist?.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="max-w-48 truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                      {specialist?.name || "Provider details unavailable"}
                    </p>
                    <p className="max-w-48 truncate text-xs text-slate-500 dark:text-slate-400">
                      {specialist?.specialty || "Specialty unavailable"}
                    </p>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                {payment.appointment ? (
                  <Badge
                    className={
                      isOnline
                        ? "border-cyan-500/25 bg-cyan-500/10 text-cyan-800 dark:text-cyan-300"
                        : "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                    }
                  >
                    {isOnline ? (
                      <Video aria-hidden="true" />
                    ) : (
                      <Building2 aria-hidden="true" />
                    )}
                    {isOnline ? "Telehealth video" : "In-person clinic"}
                  </Badge>
                ) : (
                  <span className="text-xs text-muted-foreground">
                    Appointment unavailable
                  </span>
                )}
              </TableCell>
              <TableCell>
                <Badge
                  className={
                    payment.provider === "sslcommerz"
                      ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                      : "border-violet-500/25 bg-violet-500/10 text-violet-800 dark:text-violet-300"
                  }
                >
                  {payment.provider === "sslcommerz" ? "SSLCommerz" : "Stripe"}
                </Badge>
              </TableCell>
              <TableCell className="font-semibold text-slate-800 dark:text-slate-200">
                {formatCurrency(payment.amount, payment.currency)}
              </TableCell>
              <TableCell>
                <PaymentStatusBadge status={payment.status} />
              </TableCell>
              <TableCell className="text-right">
                <div className="inline-flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Preview invoice for ${payment.transactionId}`}
                    onClick={() => onOpenInvoice(payment)}
                    className="text-slate-300 hover:bg-slate-800 hover:text-white"
                  >
                    <FileText aria-hidden="true" />
                    <span className="hidden 2xl:inline">Preview</span>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={payment.status !== "PAID"}
                    aria-label={`Download PDF Invoice for ${payment.transactionId}`}
                    onClick={() => {
                      downloadPaymentInvoicePdf(payment);
                      toast.success(
                        `Invoice PDF downloaded for ${payment.transactionId}`,
                      );
                    }}
                    className="border-slate-700 bg-slate-900/60 text-slate-100 hover:border-indigo-400/50 hover:bg-indigo-500/15 hover:text-indigo-200 disabled:opacity-40"
                  >
                    <Download aria-hidden="true" />
                    <span className="hidden xl:inline">Download PDF Invoice</span>
                    <span className="xl:hidden">PDF</span>
                  </Button>
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}

function PatientPaymentsContent() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const sessionIdParam = searchParams.get("session_id")?.trim() || null;
  const verifiedSessionRef = useRef<string | null>(null);
  const { data: session, isPending: sessionPending } = useSession();
  const role = session?.user?.role;
  const isPatient = role === "PATIENT";
  const [data, setData] = useState<PatientPaymentsResponse | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isVerifyingStripe, setIsVerifyingStripe] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [selectedPayment, setSelectedPayment] = useState<PatientPayment | null>(
    null,
  );
  const [retryAttempt, setRetryAttempt] = useState(0);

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

  useEffect(() => {
    if (sessionPending || !isPatient || !sessionIdParam) return;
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
          toast.success(
            "Stripe payment verified! Your appointment is confirmed.",
          );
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
  }, [isPatient, loadPayments, pathname, router, sessionIdParam, sessionPending]);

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

  const filteredPayments = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return (data?.payments ?? []).filter((payment) => {
      const matchesStatus =
        statusFilter === "ALL" ||
        payment.status === statusFilter ||
        (statusFilter === "UNPAID" && payment.status === "PENDING");
      const matchesQuery =
        !normalizedQuery ||
        payment.transactionId.toLocaleLowerCase().includes(normalizedQuery) ||
        (payment.appointment?.doctor?.name ?? "")
          .toLocaleLowerCase()
          .includes(normalizedQuery);
      return matchesStatus && matchesQuery;
    });
  }, [data?.payments, query, statusFilter]);

  const waitingForAccess = sessionPending || (!session && !loadError);

  function openInvoice(payment: PatientPayment) {
    setSelectedPayment(payment);
    if (payment.status !== "PAID") {
      toast.info("This transaction is not settled; the document will be marked accordingly.");
    }
  }

  return (
    <main className="mx-auto w-full max-w-7xl space-y-7 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <header className="relative overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-teal-950 px-6 py-7 text-white shadow-xl shadow-slate-950/20 sm:px-8 sm:py-9">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(to_right,rgba(148,163,184,.2)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,.2)_1px,transparent_1px)] [background-size:28px_28px]"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="max-w-2xl">
            <Badge className="mb-4 border-teal-300/20 bg-teal-300/10 text-teal-100">
              <ShieldCheck aria-hidden="true" />
              Secure billing
            </Badge>
            <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
              Payment History &amp; Invoices
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-300 sm:text-base">
              Review your consultation payments and open printable transaction
              receipts.
            </p>
          </div>
          <Link
            href="/doctors"
            className="inline-flex min-h-10 items-center justify-center gap-2 self-start rounded-lg bg-teal-400 px-4 py-2 text-sm font-semibold text-teal-950 transition hover:bg-teal-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950 sm:self-auto"
          >
            Book a consultation
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </header>

      {isVerifyingStripe && (
        <div
          role="status"
          className="flex items-center gap-3 rounded-2xl border border-indigo-400/30 bg-indigo-500/10 px-4 py-3 text-sm text-indigo-200 backdrop-blur-xl"
        >
          <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          <span>Verifying your Stripe Checkout session in real time…</span>
        </div>
      )}

      {waitingForAccess || isLoading ? (
        <PatientPaymentsSkeleton />
      ) : loadError && !data ? (
        <Card className="rounded-2xl border border-rose-400/30 bg-rose-50/70 py-0 dark:border-rose-900/50 dark:bg-rose-950/20">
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
              className="mt-5"
              onClick={() => setRetryAttempt((attempt) => attempt + 1)}
            >
              <RefreshCw aria-hidden="true" />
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
              <span>{loadError} Showing your last loaded payment history.</span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setRetryAttempt((attempt) => attempt + 1)}
              >
                <RefreshCw aria-hidden="true" />
                Retry
              </Button>
            </div>
          )}

          <section aria-label="Payment summary" className="grid gap-4 md:grid-cols-3">
            <motion.div
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <Card className="h-full rounded-2xl border border-slate-800 bg-slate-900/60 py-0 text-slate-100 shadow-sm shadow-teal-950/20 backdrop-blur-xl">
                <CardContent className="flex items-start gap-4 p-5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-teal-400/10 text-teal-300">
                    <Wallet aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm text-slate-400">
                      Total healthcare expenses
                    </p>
                    <p className="mt-1 break-words text-xl font-semibold tracking-tight">
                      {data ? totalExpenses(data.summary) : "—"}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Settled transactions only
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
              <Card className="h-full rounded-2xl border border-slate-800 bg-slate-900/60 py-0 text-slate-100 shadow-sm shadow-teal-950/20 backdrop-blur-xl">
                <CardContent className="flex items-start gap-4 p-5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-300">
                    <ReceiptText aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm text-slate-400">
                      Completed transactions
                    </p>
                    <p className="mt-1 text-xl font-semibold tracking-tight">
                      {data?.summary.settledCount ?? 0}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Settled invoice receipts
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
              <Card className="h-full rounded-2xl border border-slate-800 bg-slate-900/60 py-0 text-slate-100 shadow-sm shadow-teal-950/20 backdrop-blur-xl">
                <CardContent className="flex items-start gap-4 p-5">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-violet-400/10 text-violet-300">
                    <CreditCard aria-hidden="true" />
                  </div>
                  <div>
                    <p className="text-sm text-slate-400">
                      Active payment gateway
                    </p>
                    <p className="mt-1 text-xl font-semibold tracking-tight">
                      {getActiveGateway(data?.activeProvider ?? null)}
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      Current checkout configuration
                    </p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          </section>

          <Card className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/60 py-0 text-slate-100 shadow-sm backdrop-blur-xl">
            <CardHeader className="gap-1 border-b border-slate-800 p-5 sm:p-6">
              <CardTitle className="text-lg">Transaction history</CardTitle>
              <CardDescription className="text-slate-400">
                Search by transaction ID or specialist, then filter by payment
                status.
              </CardDescription>
              <div className="grid gap-3 pt-3 sm:grid-cols-[minmax(0,1fr)_220px]">
                <div className="relative">
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <Input
                    type="search"
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="Search transaction ID or specialist"
                    aria-label="Search transaction ID or specialist"
                    className="border-slate-800 bg-slate-950/60 pl-9 text-slate-100 placeholder:text-slate-500"
                  />
                </div>
                <Select
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(event.target.value as StatusFilter)
                  }
                  aria-label="Filter payment status"
                  className="border-slate-800 bg-slate-950/60 text-slate-100"
                >
                  <option value="ALL">All statuses</option>
                  <option value="PAID">PAID</option>
                  <option value="UNPAID">UNPAID</option>
                  <option value="REFUNDED">Refunded</option>
                  <option value="FAILED">Failed</option>
                  <option value="CANCELLED">Cancelled</option>
                </Select>
              </div>
            </CardHeader>

            <CardContent className="p-0">
              {data?.payments.length === 0 ? (
                <div className="flex flex-col items-center px-6 py-14 text-center">
                  <div className="flex size-14 items-center justify-center rounded-2xl border border-teal-400/20 bg-teal-400/10 text-teal-700 dark:text-teal-300">
                    <ReceiptText className="size-7" aria-hidden="true" />
                  </div>
                  <h2 className="mt-5 text-lg font-semibold">
                    No Financial Transactions Found
                  </h2>
                  <p className="mt-2 max-w-md text-sm text-muted-foreground">
                    Your consultation payments and receipts will appear here
                    after you book and pay for an appointment.
                  </p>
                  <Link
                    href="/doctors"
                    className="mt-5 inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-teal-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 focus-visible:ring-offset-2"
                  >
                    Search &amp; book a doctor
                    <ArrowUpRight className="size-4" aria-hidden="true" />
                  </Link>
                </div>
              ) : filteredPayments.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <Search
                    className="mx-auto size-8 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <p className="mt-3 text-sm font-medium">
                    No transactions match these filters.
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Try changing your search or status filter.
                  </p>
                </div>
              ) : (
                <div className="px-1 sm:px-2">
                  <PaymentHistoryTable
                    payments={filteredPayments}
                    onOpenInvoice={openInvoice}
                  />
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}

      <div className="flex justify-end">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={isLoading || waitingForAccess}
          onClick={() => setRetryAttempt((attempt) => attempt + 1)}
        >
          {isLoading ? (
            <LoaderCircle className="animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw aria-hidden="true" />
          )}
          Refresh payment history
        </Button>
      </div>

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
