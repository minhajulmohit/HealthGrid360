"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight,
  CheckCircle2,
  Home,
  CircleAlert,
  CircleOff,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiFetch, ApiFetchError } from "@/lib/api-client";
import { formatCurrency } from "@/lib/utils/formatCurrency";

const paymentReturnSchema = z.object({
  success: z.literal(true),
  data: z.object({
    verified: z.boolean(),
    transactionId: z.string(),
    provider: z.literal("stripe"),
    amount: z.number(),
    currency: z.literal("USD"),
    paymentStatus: z.enum(["UNPAID", "PENDING", "PAID", "FAILED", "CANCELLED"]),
    appointmentId: z.string(),
    appointmentStatus: z.string(),
    doctorName: z.string(),
  }),
});

type PaymentReturnData = z.infer<typeof paymentReturnSchema>["data"];
type PaymentReturnOutcome = "success" | "fail" | "cancel";

interface PaymentReturnPageProps {
  outcome: PaymentReturnOutcome;
}

function getErrorMessage(error: unknown) {
  if (error instanceof ApiFetchError) return error.message;
  if (error instanceof Error) return error.message;
  return "We could not verify this payment right now.";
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
  return `Payment verification failed (${response.status}).`;
}

function getStatusClasses(status: string) {
  switch (status) {
    case "PAID":
    case "CONFIRMED":
      return "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-400/10 dark:text-emerald-200";
    case "FAILED":
    case "CANCELLED":
      return "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-400/30 dark:bg-rose-400/10 dark:text-rose-200";
    default:
      return "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-400/30 dark:bg-amber-400/10 dark:text-amber-200";
  }
}

function PaymentReturnPageContent({ outcome }: PaymentReturnPageProps) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const sessionId = searchParams.get("session_id");
  const transactionId =
    searchParams.get("tran_id") || searchParams.get("transaction_id");
  const hasReference = Boolean(sessionId || transactionId);
  const [payment, setPayment] = useState<PaymentReturnData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const notifiedRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    if (!sessionId && !transactionId) {
      return () => controller.abort();
    }

    const query = new URLSearchParams();
    if (sessionId) query.set("session_id", sessionId);
    else if (transactionId) query.set("tran_id", transactionId);

    async function verifyPayment() {
      try {
        const response = await apiFetch(
          `/api/payments/verify?${query.toString()}`,
          { signal: controller.signal, cache: "no-store" },
        );
        if (!response.ok) {
          throw new Error(await getResponseError(response));
        }

        const payload: unknown = await response.json();
        const parsed = paymentReturnSchema.safeParse(payload);
        if (!parsed.success) {
          throw new Error("The payment verification response was incomplete.");
        }
        setPayment(parsed.data.data);
      } catch (error) {
        if (!controller.signal.aborted) {
          setErrorMessage(getErrorMessage(error));
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    void verifyPayment();
    return () => controller.abort();
  }, [sessionId, transactionId]);

  useEffect(() => {
    if (!payment || notifiedRef.current) return;
    notifiedRef.current = true;
    if (payment.paymentStatus === "PAID") {
      toast.success("Payment Successful!");
    } else if (outcome === "fail" || payment.paymentStatus === "FAILED") {
      toast.error("Payment could not be completed.");
    } else if (outcome === "cancel" || payment.paymentStatus === "CANCELLED") {
      toast.info("Payment was cancelled.");
    }
  }, [outcome, payment]);

  const isVerifying = hasReference && isLoading;
  const visibleErrorMessage =
    errorMessage ??
    (hasReference
      ? null
      : "The payment return did not include a transaction reference.");
  const isPaid = payment?.paymentStatus === "PAID";

  useEffect(() => {
    if (outcome !== "success" || !payment || isPaid) return;
    const query = searchParams.toString();
    router.replace(`/payment/fail${query ? `?${query}` : ""}`);
  }, [isPaid, outcome, payment, router, searchParams]);
  const isCancelled =
    hasReference &&
    !isPaid &&
    (outcome === "cancel" || payment?.paymentStatus === "CANCELLED");
  const Icon = isVerifying
    ? LoaderCircle
    : isPaid
      ? CheckCircle2
      : isCancelled
        ? CircleOff
        : CircleAlert;
  const title = !hasReference
    ? "Payment reference missing"
    : isVerifying
    ? "Verifying your payment"
    : isPaid
      ? "Payment confirmed"
      : isCancelled
        ? "Payment cancelled"
        : outcome === "fail"
          ? "Payment unsuccessful"
          : "Payment is not confirmed";
  const description = !hasReference
    ? "Return to your appointments and check the payment status before trying again."
    : isVerifying
    ? "We are securely confirming the transaction with the payment provider."
    : isPaid
      ? "Your payment is verified and your appointment status has been updated."
      : isCancelled
        ? "No successful charge was recorded for this checkout."
        : "Your payment could not be confirmed. Check the transaction status below or try again.";
  const iconClass = isVerifying
    ? "text-sky-600 dark:text-sky-300"
    : isPaid
      ? "text-emerald-600 dark:text-emerald-300"
      : isCancelled
        ? "text-amber-600 dark:text-amber-300"
        : "text-rose-600 dark:text-rose-300";

  return (
    <main className="relative flex min-h-[calc(100vh-5rem)] items-center justify-center overflow-hidden bg-slate-50 px-4 py-12 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(20,184,166,0.13),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(59,130,246,0.12),transparent_45%)]"
      />
      <section className="relative w-full max-w-2xl rounded-3xl border border-slate-200 bg-white/90 p-6 shadow-2xl shadow-slate-300/40 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/70 dark:shadow-black/30 sm:p-9">
        <div className="flex flex-col items-center text-center">
          <div className="mb-5 flex size-16 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-950/70">
            <Icon
              className={`size-8 ${iconClass} ${isVerifying ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
          </div>
          <Badge className="mb-3 gap-1.5 border border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
            <ShieldCheck className="size-3.5" aria-hidden="true" />
            Secure payment status
          </Badge>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
            {title}
          </h1>
          <p className="mt-2 max-w-lg text-sm leading-6 text-slate-600 dark:text-slate-400">
            {description}
          </p>
        </div>

        {visibleErrorMessage && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-800 dark:border-rose-400/25 dark:bg-rose-400/10 dark:text-rose-100"
          >
            {visibleErrorMessage}
          </div>
        )}

        <dl className="mt-7 divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-slate-50/80 px-4 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/45 sm:px-5">
          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-500">
              Transaction ID
            </dt>
            <dd className="break-all font-mono text-sm text-slate-700 dark:text-slate-200">
              {payment?.transactionId ?? "Awaiting verification"}
            </dd>
          </div>
          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Doctor
            </dt>
            <dd className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {payment?.doctorName ?? "Not available"}
            </dd>
          </div>
          <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              {payment?.paymentStatus === "PAID"
                ? "Amount paid"
                : "Consultation amount"}
            </dt>
            <dd className="text-sm font-semibold tabular-nums text-slate-950 dark:text-white">
              {payment
                ? formatCurrency(payment.amount, { currency: payment.currency })
                : "Not verified"}
            </dd>
          </div>
          <div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Appointment status
            </dt>
            <dd>
              <Badge
                className={`border ${getStatusClasses(
                  payment?.appointmentStatus ?? "PENDING",
                )}`}
              >
                {payment?.appointmentStatus ?? "PENDING"}
              </Badge>
            </dd>
          </div>
          <div className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
            <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Payment status
            </dt>
            <dd>
              <Badge
                className={`border ${getStatusClasses(
                  payment?.paymentStatus ?? "PENDING",
                )}`}
              >
                {payment?.paymentStatus ?? "PENDING"}
              </Badge>
            </dd>
          </div>
          {payment && (
            <div className="flex flex-col gap-1 py-4 sm:flex-row sm:items-center sm:justify-between">
              <dt className="text-xs font-medium uppercase tracking-wide text-slate-500">
                Payment provider
              </dt>
              <dd className="text-sm text-slate-600 dark:text-slate-300">
                {payment.paymentStatus === "PAID"
                  ? "Stripe-Verified"
                  : "Stripe"}
              </dd>
            </div>
          )}
        </dl>

        <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
          <Button
            render={<Link href="/dashboard/patient" />}
            className="h-11 gap-2 bg-teal-500 px-5 font-semibold text-slate-950 hover:bg-teal-400"
          >
            Go to Dashboard
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
          <Button
            variant="outline"
            render={<Link href="/" />}
            className="h-11 gap-2 border-slate-300 bg-white px-5 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            <Home className="size-4" aria-hidden="true" />
            Back to Home
          </Button>
          {errorMessage && (
            <Button
              variant="outline"
              onClick={() => window.location.reload()}
              className="h-11 border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Retry verification
            </Button>
          )}
        </div>
      </section>
    </main>
  );
}

function PaymentReturnFallback() {
  return (
    <main className="flex min-h-[calc(100vh-5rem)] items-center justify-center bg-slate-50 px-4 py-12 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-700 shadow-lg backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-300 dark:shadow-none">
        <LoaderCircle
          className="size-5 animate-spin text-sky-600 dark:text-sky-300"
          aria-hidden="true"
        />
        Loading payment details…
      </div>
    </main>
  );
}

export function PaymentReturnPage(props: PaymentReturnPageProps) {
  return (
    <Suspense fallback={<PaymentReturnFallback />}>
      <PaymentReturnPageContent {...props} />
    </Suspense>
  );
}
