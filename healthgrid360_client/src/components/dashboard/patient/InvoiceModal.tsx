"use client";

import {
  Building2,
  CheckCircle2,
  Download,
  FileText,
  Printer,
  ShieldCheck,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { downloadPaymentInvoicePdf } from "@/lib/invoice-pdf";
import { type PatientPayment } from "@/lib/patient-payments";

type InvoiceModalProps = {
  payment: PatientPayment | null;
  onClose: () => void;
};

function formatCurrency(amount: number, currency: PatientPayment["currency"]) {
  if (currency === "BDT") {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 2,
    }).format(amount);
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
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

function formatTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return value;
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(2000, 0, 1, hours, minutes));
}

function gatewayName(provider: PatientPayment["provider"]) {
  return provider === "sslcommerz" ? "SSLCommerz" : "Stripe";
}

function paymentStatusLabel(status: PatientPayment["status"]) {
  switch (status) {
    case "PAID":
      return "PAID";
    case "UNPAID":
      return "UNPAID";
    case "PENDING":
      return "UNPAID";
    case "REFUNDED":
      return "Refunded";
    case "FAILED":
      return "Failed";
    case "CANCELLED":
      return "Cancelled";
  }
}

export function InvoiceModal({ payment, onClose }: InvoiceModalProps) {
  const appointment = payment?.appointment;
  const specialist = appointment?.doctor;

  return (
    <Dialog
      open={Boolean(payment)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="max-w-3xl">
        <div className="flex items-start justify-between gap-4 print:hidden">
          <div className="space-y-1">
            <DialogTitle>
              {payment?.status === "PAID" ? "Payment receipt" : "Payment record"}
            </DialogTitle>
            <DialogDescription>
              Receipt and invoice details for this transaction.
            </DialogDescription>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label="Close invoice"
            onClick={onClose}
          >
            <X aria-hidden="true" />
          </Button>
        </div>

        {payment && (
          <>
            <div
              data-invoice-document
              className="mt-5 space-y-6 rounded-xl border border-slate-200 bg-white p-5 text-slate-950 sm:p-8"
            >
              <header className="flex flex-col justify-between gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-start">
                <div>
                  <p className="flex items-center gap-2 text-xl font-bold tracking-tight">
                    <span className="flex size-8 items-center justify-center rounded-lg bg-teal-700 text-sm font-bold text-white">
                      H
                    </span>
                    HealthGrid 360
                  </p>
                  <p className="mt-2 text-xs text-slate-500">
                    HealthGrid 360 · Healthcare payment receipt
                  </p>
                </div>
                <Badge
                  className={
                    payment.status === "PAID"
                      ? "w-fit border-emerald-500/25 bg-emerald-50 text-emerald-800"
                      : payment.status === "PENDING"
                        ? "w-fit border-amber-500/25 bg-amber-50 text-amber-800"
                        : payment.status === "REFUNDED"
                          ? "w-fit border-rose-500/25 bg-rose-50 text-rose-800"
                          : "w-fit border-slate-300 bg-slate-100 text-slate-700"
                  }
                >
                  {payment.status === "PAID" ? (
                    <ShieldCheck aria-hidden="true" />
                  ) : (
                    <FileText aria-hidden="true" />
                  )}
                  {payment.status === "PAID"
                    ? "Payment verified"
                    : paymentStatusLabel(payment.status)}
                </Badge>
              </header>

              <section
                aria-label="Receipt metadata"
                className="grid gap-4 sm:grid-cols-3"
              >
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Receipt no.
                  </p>
                  <p className="mt-1 break-all font-mono text-xs font-semibold">
                    {payment.transactionId}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Payment date
                  </p>
                  <p className="mt-1 text-sm font-medium">
                    {formatDate(payment.createdAt)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Gateway reference
                  </p>
                  <p className="mt-1 break-all font-mono text-xs font-semibold">
                    {payment.transactionId}
                  </p>
                </div>
              </section>

              <section className="grid gap-5 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Billed to
                  </h3>
                  <p className="mt-2 text-sm font-semibold">
                    {payment.patient?.name || "Patient details unavailable"}
                  </p>
                </div>
                <div>
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Specialist provider
                  </h3>
                  <p className="mt-2 text-sm font-semibold">
                    {specialist?.name || "Provider details unavailable"}
                  </p>
                  {specialist?.specialty && (
                    <p className="mt-0.5 text-xs text-slate-600">
                      {specialist.specialty}
                    </p>
                  )}
                  <p className="mt-0.5 font-mono text-[11px] font-semibold text-teal-800">
                    Reg. No. (BMDC):{" "}
                    {specialist?.bmdcNumber || "Pending Verification"}
                  </p>
                  {appointment && (
                    <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-600">
                      {appointment.mode === "ONLINE" ? (
                        <Video className="size-3.5" aria-hidden="true" />
                      ) : (
                        <Building2 className="size-3.5" aria-hidden="true" />
                      )}
                      {appointment.mode === "ONLINE"
                        ? "Telehealth consultation"
                        : "In-person consultation"}
                    </p>
                  )}
                  {(specialist?.clinicAffiliation ||
                    appointment?.clinicAffiliation) && (
                    <p className="mt-1 text-xs text-slate-600">
                      {specialist?.clinicAffiliation ||
                        appointment?.clinicAffiliation}
                    </p>
                  )}
                </div>
              </section>

              <section aria-label="Invoice line items">
                <div className="overflow-hidden rounded-xl border border-slate-200">
                  <div className="grid grid-cols-[1fr_auto] gap-4 bg-slate-50 px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    <span>Description</span>
                    <span>Amount</span>
                  </div>
                  <div className="grid grid-cols-[1fr_auto] gap-4 border-t border-slate-200 px-4 py-3 text-sm">
                    <span>Consultation fee</span>
                    <span className="font-medium">
                      {appointment
                        ? formatCurrency(appointment.fee, appointment.currency)
                        : "Not available"}
                    </span>
                  </div>
                  <div className="grid grid-cols-[1fr_auto] gap-4 border-t border-slate-200 px-4 py-3 text-sm">
                    <span>Service charge</span>
                    <span className="font-medium">
                      {payment.serviceCharge === null
                        ? "Not separately itemized"
                        : formatCurrency(
                            payment.serviceCharge,
                            payment.currency,
                          )}
                    </span>
                  </div>
                  <div className="grid grid-cols-[1fr_auto] gap-4 border-t border-slate-200 bg-slate-50 px-4 py-4 text-sm font-bold">
                    <span>Total paid</span>
                    <span>{formatCurrency(payment.amount, payment.currency)}</span>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap justify-between gap-2 text-xs text-slate-500">
                  <span>Gateway: {gatewayName(payment.provider)}</span>
                  {appointment && (
                    <span>
                      Consultation: {formatDate(appointment.date)} ·{" "}
                      {formatTime(appointment.startTime)} -{" "}
                      {formatTime(appointment.endTime)}
                    </span>
                  )}
                </div>
              </section>

              <footer className="flex items-start gap-2 border-t border-slate-200 pt-4 text-xs leading-5 text-slate-500">
                <CheckCircle2
                  className="mt-0.5 size-4 shrink-0 text-teal-700"
                  aria-hidden="true"
                />
                <p>
                  {payment.status === "PAID"
                    ? "This receipt records a payment confirmed by the selected payment gateway."
                    : `This payment is currently ${paymentStatusLabel(payment.status).toLowerCase()}. This document is a transaction record, not proof of settlement.`}
                </p>
              </footer>
            </div>

            <div
              data-invoice-modal-controls
              className="flex flex-col-reverse justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800 sm:flex-row print:hidden"
            >
              <Button type="button" variant="outline" onClick={onClose}>
                Close
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => window.print()}
              >
                <Printer aria-hidden="true" />
                Print Receipt
              </Button>
              <Button
                type="button"
                onClick={() => {
                  downloadPaymentInvoicePdf(payment);
                  toast.success(`Downloaded invoice PDF for ${payment.transactionId}`);
                }}
                className="bg-teal-700 text-white hover:bg-teal-800"
              >
                <Download aria-hidden="true" />
                Download PDF Invoice
              </Button>
            </div>
          </>
        )}
      </DialogContent>
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          [data-slot="dialog-content"] {
            position: fixed !important;
            inset: 0 !important;
            width: 100% !important;
            max-height: none !important;
            overflow: visible !important;
            transform: none !important;
            padding: 0 !important;
            border: 0 !important;
            background: transparent !important;
            box-shadow: none !important;
          }
          [data-invoice-document],
          [data-invoice-document] * {
            visibility: visible !important;
          }
          [data-invoice-document] {
            position: relative !important;
            inset: auto !important;
            width: 100% !important;
            max-width: none !important;
            margin: 0 auto !important;
            padding: 18mm !important;
            overflow: visible !important;
            border: 0 !important;
            border-radius: 0 !important;
            background: #fff !important;
            color: #0f172a !important;
            box-shadow: none !important;
          }
          [data-invoice-modal-controls] {
            display: none !important;
          }
        }
      `}</style>
    </Dialog>
  );
}
