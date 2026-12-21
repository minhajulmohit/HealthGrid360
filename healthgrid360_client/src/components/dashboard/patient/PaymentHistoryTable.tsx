"use client";

import { useState } from "react";
import {
  CalendarDays,
  Check,
  Clock,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  LoaderCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { downloadPaymentInvoicePdf } from "@/lib/pdf/invoiceGenerator";
import type { PatientPayment } from "@/lib/patient-payments";
import { formatCurrency } from "@/lib/utils/formatCurrency";

interface PaymentHistoryTableProps {
  payments: PatientPayment[];
  retryingPaymentId: string | null;
  onOpenInvoice: (payment: PatientPayment) => void;
  onRetryPayment: (payment: PatientPayment) => void;
}

function formatScheduledDate(dateValue?: string, startTime?: string): string {
  if (!dateValue) return "Schedule unavailable";
  const parsed = new Date(dateValue);
  const formattedDate = Number.isNaN(parsed.getTime())
    ? dateValue
    : new Intl.DateTimeFormat("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(parsed);

  return startTime ? `${formattedDate} · ${startTime}` : formattedDate;
}

function getInitials(name: string | undefined): string {
  return (
    name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "DR"
  );
}

function StatusBadge({ status }: { status: PatientPayment["status"] }) {
  if (status === "PAID") {
    return (
      <Badge className="gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300">
        <span aria-hidden="true">🟢</span>
        PAID
      </Badge>
    );
  }

  if (status === "UNPAID" || status === "PENDING") {
    return (
      <Badge className="gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300">
        <span aria-hidden="true">🟡</span>
        UNPAID
      </Badge>
    );
  }

  return (
    <Badge className="gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300">
      <span aria-hidden="true">🔴</span>
      {status === "REFUNDED" ? "REFUNDED" : status}
    </Badge>
  );
}

export function PaymentHistoryTable({
  payments,
  retryingPaymentId,
  onOpenInvoice,
  onRetryPayment,
}: PaymentHistoryTableProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  async function handleCopyTransactionId(transactionId: string) {
    try {
      await navigator.clipboard.writeText(transactionId);
      setCopiedId(transactionId);
      toast.success(`Copied ${transactionId} to clipboard`);
      window.setTimeout(() => {
        setCopiedId((current) => (current === transactionId ? null : current));
      }, 2000);
    } catch {
      toast.error("Could not copy Transaction ID.");
    }
  }

  return (
    <Table>
      <TableHeader>
        <TableRow className="border-slate-200 hover:bg-transparent dark:border-slate-800 dark:hover:bg-transparent">
          <TableHead className="min-w-48 text-slate-600 dark:text-slate-400">
            Transaction ID
          </TableHead>
          <TableHead className="min-w-64 text-slate-600 dark:text-slate-400">
            Doctor &amp; Consultation Info
          </TableHead>
          <TableHead className="min-w-44 text-slate-600 dark:text-slate-400">
            Gateway &amp; Amount
          </TableHead>
          <TableHead className="min-w-32 text-slate-600 dark:text-slate-400">
            Status
          </TableHead>
          <TableHead className="min-w-56 text-right text-slate-600 dark:text-slate-400">
            Actions
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {payments.map((payment) => {
          const specialist = payment.appointment?.doctor;
          const isPaid = payment.status === "PAID";
          const isRetryable =
            payment.status === "UNPAID" ||
            payment.status === "PENDING" ||
            payment.status === "FAILED" ||
            payment.status === "CANCELLED";
          const isRetrying = retryingPaymentId === payment.id;

          return (
            <TableRow
              key={payment.id}
              className="border-slate-200/80 transition-colors hover:bg-slate-50/80 dark:border-slate-800/80 dark:hover:bg-slate-800/40"
            >
              {/* 1. Transaction ID + Copy Button */}
              <TableCell>
                <div className="flex items-center gap-1.5">
                  <span className="max-w-40 truncate font-mono text-xs font-semibold text-slate-900 dark:text-slate-100">
                    {payment.transactionId}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    onClick={() =>
                      void handleCopyTransactionId(payment.transactionId)
                    }
                    aria-label={`Copy transaction ID ${payment.transactionId}`}
                    className="text-slate-400 hover:bg-slate-200/60 hover:text-slate-900 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    {copiedId === payment.transactionId ? (
                      <Check
                        className="size-3.5 text-emerald-500"
                        aria-hidden="true"
                      />
                    ) : (
                      <Copy className="size-3.5" aria-hidden="true" />
                    )}
                  </Button>
                </div>
                <p className="mt-1 flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                  <Clock className="size-3" aria-hidden="true" />
                  {formatScheduledDate(payment.createdAt)}
                </p>
              </TableCell>

              {/* 2. Doctor & Consultation Info */}
              <TableCell>
                <div className="flex items-center gap-3">
                  <Avatar className="size-9 border border-slate-200 dark:border-slate-700">
                    {specialist?.avatarUrl && (
                      <AvatarImage
                        src={specialist.avatarUrl}
                        alt={specialist.name}
                        referrerPolicy="no-referrer"
                      />
                    )}
                    <AvatarFallback className="bg-teal-50 text-[10px] font-semibold text-teal-800 dark:bg-teal-500/15 dark:text-teal-200">
                      {getInitials(specialist?.name)}
                    </AvatarFallback>
                  </Avatar>
                  <div className="min-w-0">
                    <p className="max-w-48 truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {specialist?.name || "Specialist unavailable"}
                    </p>
                    <p className="max-w-48 truncate text-xs text-slate-500 dark:text-slate-400">
                      {specialist?.specialty || "General Medicine"}
                    </p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <CalendarDays className="size-3" aria-hidden="true" />
                      {formatScheduledDate(
                        payment.appointment?.date,
                        payment.appointment?.startTime,
                      )}
                    </p>
                  </div>
                </div>
              </TableCell>

              {/* 3. Payment Gateway & Amount */}
              <TableCell>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  {formatCurrency(payment.amount, {
                    currency: payment.currency,
                    gateway: payment.provider,
                  })}
                </p>
                <Badge className="mt-1 gap-1 border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300">
                  <CreditCard className="size-2.5" aria-hidden="true" />
                  {payment.provider === "sslcommerz" ? "SSLCommerz" : "Stripe"}
                </Badge>
              </TableCell>

              {/* 4. Payment Status Badge */}
              <TableCell>
                <StatusBadge status={payment.status} />
              </TableCell>

              {/* 5. Actions */}
              <TableCell className="text-right">
                <div className="inline-flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => onOpenInvoice(payment)}
                    aria-label={`Preview invoice for ${payment.transactionId}`}
                    className="text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    <FileText className="size-3.5" aria-hidden="true" />
                    <span className="hidden 2xl:inline">View</span>
                  </Button>

                  {isPaid ? (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        downloadPaymentInvoicePdf(payment);
                        toast.success(
                          `Invoice PDF downloaded for ${payment.transactionId}`,
                        );
                      }}
                      className="gap-1.5 rounded-xl border-slate-200 bg-white text-slate-800 hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900/70 dark:text-slate-100 dark:hover:border-teal-500/40 dark:hover:bg-teal-500/15 dark:hover:text-teal-200"
                    >
                      <Download className="size-3.5" aria-hidden="true" />
                      <span>Download Invoice (PDF)</span>
                    </Button>
                  ) : isRetryable ? (
                    <Button
                      type="button"
                      size="sm"
                      disabled={isRetrying}
                      onClick={() => onRetryPayment(payment)}
                      className="gap-1.5 rounded-xl bg-amber-500 text-slate-950 hover:bg-amber-400 dark:bg-amber-400 dark:text-slate-950 dark:hover:bg-amber-300"
                    >
                      {isRetrying ? (
                        <LoaderCircle
                          className="size-3.5 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <ExternalLink className="size-3.5" aria-hidden="true" />
                      )}
                      <span>{isRetrying ? "Redirecting..." : "Pay Now / Retry"}</span>
                    </Button>
                  ) : null}
                </div>
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
