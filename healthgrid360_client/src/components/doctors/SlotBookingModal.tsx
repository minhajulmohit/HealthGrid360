"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  CalendarDays,
  Clock3,
  CreditCard,
  LoaderCircle,
  Lock,
  ShieldCheck,
  Sparkles,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import {
  clearAiTriageSummary,
  readAiTriageSummary,
} from "@/lib/ai-triage";
import { useSession } from "@/lib/auth-client";
import {
  formatCurrency,
} from "@/lib/utils/formatCurrency";

const bookingResponseSchema = z.object({
  appointment: z.object({
    _id: z.string().optional(),
    id: z.string().optional(),
  }),
});

const paymentResponseSchema = z.object({
  success: z.literal(true),
  data: z.object({
    gatewayUrl: z.string().url(),
    transactionId: z.string().optional(),
  }),
});

type PaymentGateway = "stripe" | "sslcommerz";

export interface BookingSlot {
  _id: string;
  date: string;
  startTime: string;
  endTime: string;
  fee: number;
  currency: "BDT" | "USD";
  mode: "ONLINE" | "IN_PERSON";
  isAvailable: boolean;
  bookedCount: number;
  capacity: number;
}

export interface BookingDoctor {
  userId: string;
  name: string;
  specialty?: string;
  clinicAffiliation?: string | null;
}

interface SlotBookingModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doctor: BookingDoctor | null;
  slot: BookingSlot | null;
}

function formatSlotDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatSlotTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return value;
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(2000, 0, 1, hours, minutes));
}

function getReadableError(error: unknown): string {
  if (error instanceof ApiFetchError) return error.message;
  if (error instanceof Error) return error.message;
  return "Unable to start secure payment checkout. Please try again.";
}

async function readResponseError(response: Response): Promise<string> {
  const body: unknown = await response.json().catch(() => null);
  if (
    typeof body === "object" &&
    body !== null &&
    "message" in body &&
    typeof body.message === "string"
  ) {
    return body.message;
  }
  return `Booking request failed (${response.status}). Please try again.`;
}

function BookingRedirectSkeleton({ gatewayLabel }: { gatewayLabel: string }) {
  return (
    <div
      role="status"
      aria-label={`Creating secure ${gatewayLabel} checkout session`}
      className="space-y-4 py-2"
    >
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 space-y-3">
        <Skeleton className="h-4 w-44 bg-slate-800" />
        <Skeleton className="h-3 w-64 bg-slate-800/80" />
        <div className="flex items-center justify-between pt-2">
          <Skeleton className="h-6 w-28 rounded-full bg-slate-800" />
          <Skeleton className="h-6 w-24 bg-slate-800" />
        </div>
      </div>
      <div className="space-y-2">
        <Skeleton className="h-4 w-36 bg-slate-800" />
        <Skeleton className="h-24 w-full rounded-xl bg-slate-800/70" />
      </div>
      <div className="flex items-center justify-center gap-2 rounded-xl border border-indigo-500/25 bg-indigo-500/10 px-4 py-3 text-sm text-indigo-200">
        <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
        <span>Securing your slot &amp; redirecting to {gatewayLabel}…</span>
      </div>
    </div>
  );
}

function readSavedTriageSummary(): string {
  try {
    return readAiTriageSummary() ?? "";
  } catch {
    return "";
  }
}

function SlotBookingModalBody({
  doctor,
  slot,
  isSubmitting,
  setIsSubmitting,
}: {
  doctor: BookingDoctor;
  slot: BookingSlot;
  isSubmitting: boolean;
  setIsSubmitting: (next: boolean) => void;
}) {
  const router = useRouter();
  const { data: session } = useSession();
  const [patientNotes, setPatientNotes] = useState("");
  const [aiTriageSummary] = useState<string>(() => readSavedTriageSummary());
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [paymentGateway, setPaymentGateway] = useState<PaymentGateway>(
    slot.currency === "BDT" ? "sslcommerz" : "stripe",
  );
  const [pendingAppointmentId, setPendingAppointmentId] = useState<string | null>(
    null,
  );

  const formattedFee = formatCurrency(slot.fee, { currency: slot.currency });
  const gatewayLabel =
    paymentGateway === "stripe" ? "Stripe Checkout" : "SSLCommerz";

  async function handleProceedToPayment() {
    if (!session) {
      toast.info("Please sign in as a patient to book a consultation.");
      router.push("/login");
      return;
    }

    if (session.user.role !== "PATIENT") {
      const message = "Only patient accounts can book a consultation.";
      setErrorMessage(message);
      toast.error(message);
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const compatibleGateway: PaymentGateway =
        slot.currency === "BDT" ? "sslcommerz" : "stripe";
      if (paymentGateway !== compatibleGateway) {
        throw new Error(
          `This appointment is priced in ${slot.currency}. Select the matching payment method.`,
        );
      }

      let appointmentId = pendingAppointmentId;
      if (!appointmentId) {
        const appointmentResponse = await apiFetch("/api/appointments", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            slotId: slot._id,
            doctorId: doctor.userId,
            date: slot.date,
            patientNotes: patientNotes.trim(),
            symptomsLog: aiTriageSummary.trim() || undefined,
          }),
        });
        if (!appointmentResponse.ok) {
          throw new Error(await readResponseError(appointmentResponse));
        }
        const appointmentPayload: unknown = await appointmentResponse.json();
        const parsedAppointment =
          bookingResponseSchema.safeParse(appointmentPayload);
        if (!parsedAppointment.success) {
          throw new Error("The server did not return a valid appointment.");
        }
        appointmentId =
          parsedAppointment.data.appointment.id ||
          parsedAppointment.data.appointment._id ||
          null;
        if (!appointmentId) {
          throw new Error("The server did not return an appointment id.");
        }
        setPendingAppointmentId(appointmentId);
      }

      const paymentResponse = await apiFetch(
        paymentGateway === "stripe"
          ? "/api/payments/stripe"
          : "/api/payments/sslcommerz",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            appointmentId,
            currency: slot.currency,
          }),
        },
      );
      if (!paymentResponse.ok) {
        throw new Error(await readResponseError(paymentResponse));
      }

      const paymentPayload: unknown = await paymentResponse.json();
      const parsedPayment = paymentResponseSchema.safeParse(paymentPayload);
      if (!parsedPayment.success) {
        throw new Error("The server did not return a valid payment checkout.");
      }

      const checkoutUrl = new URL(parsedPayment.data.data.gatewayUrl);
      if (checkoutUrl.protocol !== "https:") {
        throw new Error(`${gatewayLabel} checkout URL must use HTTPS.`);
      }

      if (aiTriageSummary) {
        try {
          clearAiTriageSummary();
        } catch {
          // Non-blocking cleanup
        }
      }

      toast.success(`Slot reserved! Redirecting to ${gatewayLabel}…`);
      window.location.href = checkoutUrl.toString();
    } catch (error) {
      const message = getReadableError(error);
      setErrorMessage(message);
      toast.error(message);
      setIsSubmitting(false);
    }
  }

  if (isSubmitting) {
    return <BookingRedirectSkeleton gatewayLabel={gatewayLabel} />;
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-slate-800 bg-slate-950/60 p-4 backdrop-blur-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-base font-semibold text-white">
              {doctor.name}
            </p>
            {doctor.specialty && (
              <p className="mt-0.5 text-xs text-slate-400">
                {doctor.specialty}
              </p>
            )}
          </div>
          <Badge
            className={
              slot.mode === "ONLINE"
                ? "shrink-0 border-cyan-400/25 bg-cyan-500/10 text-cyan-200"
                : "shrink-0 border-emerald-400/25 bg-emerald-500/10 text-emerald-200"
            }
          >
            {slot.mode === "ONLINE" ? (
              <Video className="size-3.5" aria-hidden="true" />
            ) : (
              <Building2 className="size-3.5" aria-hidden="true" />
            )}
            {slot.mode === "ONLINE" ? "Telehealth" : "In-Person"}
          </Badge>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <CalendarDays className="size-3.5 text-teal-400" aria-hidden="true" />
            {formatSlotDate(slot.date)}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Clock3 className="size-3.5 text-teal-400" aria-hidden="true" />
            {formatSlotTime(slot.startTime)} – {formatSlotTime(slot.endTime)}
          </span>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Consultation Fee ({slot.currency})
          </span>
          <span className="text-xl font-semibold tabular-nums text-white">
            {formattedFee}
          </span>
        </div>

      </div>

      {!session ? (
        <div className="space-y-3 rounded-xl border border-amber-400/25 bg-amber-500/10 p-4">
          <p className="text-sm text-amber-100">
            Sign in with a patient account to continue to payment.
          </p>
          <Button
            asChild
            className="w-full bg-teal-500 text-slate-950 hover:bg-teal-400"
          >
            <Link href="/login">Sign in to continue</Link>
          </Button>
        </div>
      ) : session.user.role !== "PATIENT" ? (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200"
        >
          Only patient accounts can book a consultation.
        </div>
      ) : (
        <>
          {aiTriageSummary && (
            <div className="rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-cyan-200">
                <Sparkles className="size-3.5" aria-hidden="true" />
                Attached AI Triage Summary
              </p>
              <p className="mt-1.5 text-xs leading-5 text-slate-200">
                {aiTriageSummary}
              </p>
            </div>
          )}

          <div className="space-y-2">
            <label
              htmlFor="booking-payment-gateway"
              className="text-sm font-medium text-slate-200"
            >
              Payment method
            </label>
            <select
              id="booking-payment-gateway"
              value={paymentGateway}
              onChange={(event) => {
                const value = event.currentTarget.value;
                if (value === "stripe" || value === "sslcommerz") {
                  setPaymentGateway(value);
                }
              }}
              disabled={Boolean(pendingAppointmentId)}
              className="h-10 w-full rounded-lg border border-slate-800 bg-slate-950/70 px-3 text-sm text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400/40 disabled:cursor-not-allowed disabled:opacity-70"
            >
              <option value="stripe" disabled={slot.currency !== "USD"}>
                Stripe · USD ($)
              </option>
              <option value="sslcommerz" disabled={slot.currency !== "BDT"}>
                SSLCommerz · BDT (৳)
              </option>
            </select>
            <p className="text-xs leading-5 text-slate-400">
              This slot is priced in {slot.currency}; only its matching gateway
              is enabled so the displayed fee is never silently converted.
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="booking-symptoms-notes"
              className="text-sm font-medium text-slate-200"
            >
              Patient Symptoms / Notes{" "}
              <span className="font-normal text-slate-500">(optional)</span>
            </label>
            <Textarea
              id="booking-symptoms-notes"
              value={patientNotes}
              onChange={(event) => setPatientNotes(event.target.value)}
              maxLength={2000}
              placeholder="Describe your symptoms, duration, medications, or reason for visiting..."
              className="min-h-28 border-slate-800 bg-slate-950/70 text-slate-100 placeholder:text-slate-500 focus-visible:border-indigo-400 focus-visible:ring-indigo-400/30"
            />
            <p className="text-right text-[11px] tabular-nums text-slate-500">
              {patientNotes.length}/2000
            </p>
          </div>

          {errorMessage && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-sm text-rose-200"
            >
              {errorMessage}
            </div>
          )}

          <Button
            type="button"
            disabled={isSubmitting}
            onClick={() => void handleProceedToPayment()}
            className="h-11 w-full bg-indigo-500 text-sm font-semibold text-white shadow-lg shadow-indigo-950/40 transition hover:bg-indigo-400"
          >
            <CreditCard className="size-4" aria-hidden="true" />
            Continue with {paymentGateway === "stripe" ? "Stripe" : "SSLCommerz"} ·{" "}
            {formattedFee}
          </Button>

          <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-500">
            <Lock className="size-3" aria-hidden="true" />
            Encrypted payment handled by {paymentGateway === "stripe" ? "Stripe" : "SSLCommerz"}.
            Anti-collision verified server-side.
          </p>
        </>
      )}
    </div>
  );
}

export function SlotBookingModal({
  open,
  onOpenChange,
  doctor,
  slot,
}: SlotBookingModalProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!isSubmitting) onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="border border-slate-800 bg-slate-900/90 text-slate-100 shadow-2xl shadow-black/60 backdrop-blur-xl sm:max-w-lg">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Badge className="border-indigo-400/30 bg-indigo-500/15 text-[11px] font-medium text-indigo-200">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              {slot?.currency === "BDT"
                ? "SSLCommerz Verified Checkout"
                : "Stripe Verified Checkout"}
            </Badge>
          </div>
          <DialogTitle className="text-xl font-semibold tracking-tight text-white">
            Confirm &amp; Pay Consultation
          </DialogTitle>
          <DialogDescription className="text-sm text-slate-400">
            Add your symptoms or notes below. Your slot is protected against
            double-booking before secure payment.
          </DialogDescription>
        </div>

        {open && slot && doctor && (
          <div className="mt-4">
            <SlotBookingModalBody
              key={slot._id}
              doctor={doctor}
              slot={slot}
              isSubmitting={isSubmitting}
              setIsSubmitting={setIsSubmitting}
            />
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
