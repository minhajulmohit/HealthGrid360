"use client";

import {
  ArrowDownToLine,
  Building2,
  Video,
} from "lucide-react";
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
import type { AnalyticsTransaction } from "@/lib/operator-analytics";

type TransactionTableProps = {
  transactions: AnalyticsTransaction[];
  onDownloadInvoice: (transaction: AnalyticsTransaction) => void;
};

const statusStyles: Record<AnalyticsTransaction["status"], string> = {
  PAID:
    "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
  PENDING:
    "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-300",
  FAILED:
    "border-rose-500/25 bg-rose-500/10 text-rose-800 dark:text-rose-300",
  CANCELLED:
    "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400",
};

function formatCurrency(amount: number, currency: string) {
  return new Intl.NumberFormat("en", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

function formatDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Date unavailable";
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "PT"
  );
}

function formatStatus(status: AnalyticsTransaction["status"]) {
  if (status === "PAID") return "Settled";
  return status.charAt(0) + status.slice(1).toLowerCase();
}

export function TransactionTable({
  transactions,
  onDownloadInvoice,
}: TransactionTableProps) {
  if (transactions.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 px-5 py-12 text-center dark:border-slate-700">
        <Building2
          className="mx-auto size-8 text-slate-400"
          aria-hidden="true"
        />
        <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
          No financial transactions in this date range.
        </p>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
          Settlements will appear here after a patient payment is recorded.
        </p>
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent dark:hover:bg-transparent">
          <TableHead className="min-w-52">Transaction &amp; date</TableHead>
          <TableHead className="min-w-48">Patient</TableHead>
          <TableHead className="min-w-36">Mode</TableHead>
          <TableHead className="min-w-32">Gateway</TableHead>
          <TableHead className="min-w-32">Payment amount</TableHead>
          <TableHead className="min-w-28">Status</TableHead>
          <TableHead className="text-right">Invoice</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {transactions.map((transaction) => (
          <TableRow key={transaction.id}>
            <TableCell>
              <p className="max-w-56 truncate font-mono text-xs font-semibold text-slate-800 dark:text-slate-200">
                {transaction.transactionId}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {formatDate(transaction.createdAt)}
              </p>
            </TableCell>
            <TableCell>
              <div className="flex items-center gap-2.5">
                <Avatar className="size-8 border border-slate-200 dark:border-slate-700">
                  {transaction.patientImage && (
                    <AvatarImage
                      src={transaction.patientImage}
                      alt=""
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <AvatarFallback className="bg-teal-50 text-[10px] font-semibold text-teal-800 dark:bg-teal-400/10 dark:text-teal-200">
                    {getInitials(transaction.patientName)}
                  </AvatarFallback>
                </Avatar>
                <span className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">
                  {transaction.patientName}
                </span>
              </div>
            </TableCell>
            <TableCell>
              <Badge
                variant="outline"
                className={
                  transaction.mode === "ONLINE"
                    ? "border-cyan-500/25 bg-cyan-500/10 text-cyan-800 dark:text-cyan-300"
                    : "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300"
                }
              >
                {transaction.mode === "ONLINE" ? (
                  <Video className="mr-1 size-3" aria-hidden="true" />
                ) : (
                  <Building2 className="mr-1 size-3" aria-hidden="true" />
                )}
                {transaction.mode === "ONLINE" ? "Telehealth" : "In-person"}
              </Badge>
            </TableCell>
            <TableCell>
              <Badge
                variant="outline"
                className="border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              >
                {transaction.provider === "sslcommerz"
                  ? "SSLCommerz"
                  : "Stripe"}
              </Badge>
            </TableCell>
            <TableCell className="font-semibold text-slate-800 dark:text-slate-200">
              {formatCurrency(transaction.amount, transaction.currency)}
            </TableCell>
            <TableCell>
              <Badge
                variant="outline"
                className={statusStyles[transaction.status]}
              >
                {formatStatus(transaction.status)}
              </Badge>
            </TableCell>
            <TableCell className="text-right">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Download invoice for ${transaction.transactionId}`}
                onClick={() => onDownloadInvoice(transaction)}
                className="text-slate-500 hover:bg-teal-50 hover:text-teal-800 dark:text-slate-400 dark:hover:bg-teal-400/10 dark:hover:text-teal-200"
              >
                <ArrowDownToLine className="size-4" aria-hidden="true" />
              </Button>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
