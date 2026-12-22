"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  LoaderCircle,
  MapPin,
  Search,
  Sparkles,
  Stethoscope,
  Video,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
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
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import { downloadPaymentInvoicePdf } from "@/lib/pdf/invoiceGenerator";
import type { PatientPayment } from "@/lib/patient-payments";
import { formatCurrency } from "@/lib/utils/formatCurrency";

interface OverviewAppointment {
  id: string;
  doctorId: string;
  doctorName: string;
  specialty: string;
  avatarUrl: string | null;
  degrees?: string;
  clinicAffiliation?: string;
  location?: string;
  date: string;
  startTime: string;
  endTime: string;
  fee: number;
  currency: "USD";
  mode: "ONLINE" | "IN_PERSON";
  status: "PENDING" | "CONFIRMED" | "IN_PROGRESS" | "COMPLETED" | "CANCELLED";
  paymentStatus: "UNPAID" | "PENDING" | "PAID" | "FAILED" | "CANCELLED";
  transactionId: string | null;
  videoRoomUrl: string | null;
  createdAt?: string;
}

interface DashboardStats {
  medicalId: string;
  upcomingCount: number;
  completedCount: number;
  totalSpent: number;
  currency: "USD";
  aiTriageCount: number;
  nextUpcomingVisit: OverviewAppointment | null;
  recentAppointments: OverviewAppointment[];
}

const STATUS_BADGE_MAP: Record<
  OverviewAppointment["status"],
  { label: string; emoji: string; className: string }
> = {
  CONFIRMED: {
    label: "CONFIRMED",
    emoji: "🟢",
    className:
      "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/35 dark:bg-emerald-500/15 dark:text-emerald-300",
  },
  PENDING: {
    label: "PENDING",
    emoji: "🟡",
    className:
      "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/35 dark:bg-amber-500/15 dark:text-amber-300",
  },
  IN_PROGRESS: {
    label: "IN PROGRESS",
    emoji: "🟢",
    className:
      "border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-500/35 dark:bg-teal-500/15 dark:text-teal-300",
  },
  COMPLETED: {
    label: "COMPLETED",
    emoji: "🔵",
    className:
      "border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/35 dark:bg-sky-500/15 dark:text-sky-300",
  },
  CANCELLED: {
    label: "CANCELLED",
    emoji: "🔴",
    className:
      "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/35 dark:bg-rose-500/15 dark:text-rose-300",
  },
};

const QUICK_ACTIONS = [
  {
    title: "Find Specialist",
    description: "Browse verified doctors by department",
    href: "/doctors",
    Icon: Search,
    accent: "text-teal-600 dark:text-teal-300",
  },
  {
    title: "AI Health Assistant",
    description: "Preliminary symptom triage & routing",
    href: "/dashboard/patient/ai-assistant",
    Icon: Sparkles,
    accent: "text-violet-600 dark:text-violet-300",
  },
  {
    title: "My Appointments",
    description: "Manage upcoming & past visits",
    href: "/dashboard/patient/appointments",
    Icon: CalendarDays,
    accent: "text-cyan-600 dark:text-cyan-300",
  },
  {
    title: "Payment History",
    description: "View invoices & Stripe receipts",
    href: "/dashboard/patient/payments",
    Icon: Wallet,
    accent: "text-emerald-600 dark:text-emerald-300",
  },
] as const;

const AI_PROMPTS = ["Fever & Headache", "Chest Tightness", "Skin Rash"] as const;

function getInitials(name: string | undefined): string {
  return (
    name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? "")
      .join("") || "PT"
  );
}

function formatDateLabel(value: string): string {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatTimeLabel(value: string): string {
  const [hours, minutes] = value.split(":").map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return value;
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(2000, 0, 1, hours, minutes));
}

function toInvoicePayload(
  appointment: OverviewAppointment,
  patientName: string,
): PatientPayment {
  return {
    id: appointment.id,
    appointmentId: appointment.id,
    transactionId:
      appointment.transactionId || `TXN-${appointment.id.slice(-8).toUpperCase()}`,
    provider: "stripe",
    amount: appointment.fee,
    currency: appointment.currency,
    status: appointment.paymentStatus === "PAID" ? "PAID" : "UNPAID",
    createdAt: appointment.createdAt || `${appointment.date}T00:00:00.000Z`,
    serviceCharge: null,
    patient: {
      name: patientName,
      avatarUrl: null,
    },
    appointment: {
      date: appointment.date,
      startTime: appointment.startTime,
      endTime: appointment.endTime,
      fee: appointment.fee,
      currency: appointment.currency,
      mode: appointment.mode,
      clinicAffiliation: appointment.clinicAffiliation ?? null,
      doctor: {
        name: appointment.doctorName,
        avatarUrl: appointment.avatarUrl,
        specialty: appointment.specialty,
        bmdcNumber: null,
        clinicAffiliation: appointment.clinicAffiliation ?? null,
        location: appointment.location ?? null,
      },
    },
  };
}

function OverviewSkeleton() {
  return (
    <div role="status" aria-label="Loading patient overview" className="space-y-6">
      <Skeleton className="h-28 w-full rounded-3xl bg-slate-200 dark:bg-slate-800/70" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton
            key={index}
            className="h-32 w-full rounded-2xl bg-slate-200 dark:bg-slate-800/70"
          />
        ))}
      </div>
      <Skeleton className="h-44 w-full rounded-3xl bg-slate-200 dark:bg-slate-800/70" />
      <Skeleton className="h-64 w-full rounded-3xl bg-slate-200 dark:bg-slate-800/70" />
    </div>
  );
}

export default function PatientOverviewPage() {
  const { data: session, isPending: sessionPending } = useSession();

  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [payingId, setPayingId] = useState<string | null>(null);
  const [visitDetailModal, setVisitDetailModal] =
    useState<OverviewAppointment | null>(null);

  useEffect(() => {
    if (sessionPending || !session) return;

    let isMounted = true;
    const userId = session.user?.id || "00000";

    async function fetchOverview() {
      try {
        const response = await apiFetch("/api/patient/dashboard-stats");
        if (response.ok) {
          const data = (await response.json()) as DashboardStats;
          if (isMounted) setStats(data);
          return;
        }

        if (response.status === 404) {
          // Fallback when running against a server build prior to /dashboard-stats
          const [apptRes, payRes] = await Promise.all([
            apiFetch("/api/appointments/my-appointments"),
            apiFetch("/api/payments/my-payments"),
          ]);
          const apptBody = apptRes.ok
            ? await apptRes.json()
            : { appointments: [] };
          const payBody = payRes.ok
            ? await payRes.json()
            : { summary: { settledByCurrency: [] } };

          const rawAppointments: OverviewAppointment[] = (
            Array.isArray(apptBody.appointments) ? apptBody.appointments : []
          ).map((item: Record<string, unknown>) => {
            const doc = item.doctor as Record<string, unknown> | undefined;
            return {
              id: String(item.id || item._id || ""),
              doctorId: String(item.doctorId || ""),
              doctorName: String(doc?.name || item.doctorName || "Specialist"),
              specialty: String(doc?.specialty || "General Medicine"),
              avatarUrl:
                typeof doc?.avatarUrl === "string" ? doc.avatarUrl : null,
              clinicAffiliation: String(
                doc?.clinicAffiliation || item.clinicAffiliation || "",
              ),
              location: String(doc?.location || ""),
              date: String(item.date || ""),
              startTime: String(item.startTime || ""),
              endTime: String(item.endTime || ""),
              fee: Number(item.fee || 0),
              currency: "USD",
              mode: item.mode === "ONLINE" ? "ONLINE" : "IN_PERSON",
              status:
                (item.status as OverviewAppointment["status"]) || "PENDING",
              paymentStatus:
                (item.paymentStatus as OverviewAppointment["paymentStatus"]) ||
                "UNPAID",
              transactionId:
                typeof item.transactionId === "string"
                  ? item.transactionId
                  : null,
              videoRoomUrl:
                typeof item.videoRoomUrl === "string"
                  ? item.videoRoomUrl
                  : null,
            };
          });

          const settled = Array.isArray(payBody.summary?.settledByCurrency)
            ? payBody.summary.settledByCurrency
            : [];
          const totalSpent = settled.reduce(
            (sum: number, entry: { amount?: number }) =>
              sum + (Number(entry.amount) || 0),
            0,
          );

          if (isMounted) {
            setStats({
              medicalId: `PID-${userId.slice(-5).toUpperCase()}`,
              upcomingCount: rawAppointments.filter(
                (a) =>
                  a.paymentStatus === "PAID" &&
                  (a.status === "CONFIRMED" ||
                    a.status === "IN_PROGRESS"),
              ).length,
              completedCount: rawAppointments.filter(
                (a) => a.status === "COMPLETED",
              ).length,
              totalSpent,
              currency: "USD",
              aiTriageCount: 0,
              nextUpcomingVisit:
                rawAppointments.find((a) => a.status === "CONFIRMED") ?? null,
              recentAppointments: rawAppointments.slice(0, 4),
            });
          }
          return;
        }

        const errorBody = await response.json().catch(() => null);
        throw new Error(
          errorBody?.message || "Could not load dashboard overview.",
        );
      } catch (error) {
        if (isMounted) {
          toast.error(
            error instanceof Error
              ? error.message
              : "Unable to load patient dashboard overview.",
          );
        }
      } finally {
        if (isMounted) setIsLoading(false);
      }
    }

    void fetchOverview();

    return () => {
      isMounted = false;
    };
  }, [session, sessionPending]);

  async function handlePayNow(appointment: OverviewAppointment) {
    setPayingId(appointment.id);
    try {
      const response = await apiFetch("/api/payments/stripe/create-checkout-session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId: appointment.id, currency: "USD" }),
      });

      const body: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message =
          typeof body === "object" &&
          body !== null &&
          "message" in body &&
          typeof body.message === "string"
            ? body.message
            : "Could not start payment checkout.";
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

      window.location.assign(checkoutUrl);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to initiate payment.",
      );
    } finally {
      setPayingId(null);
    }
  }

  if (sessionPending || isLoading) {
    return (
      <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <OverviewSkeleton />
      </main>
    );
  }

  const patientName = session?.user?.name || "Patient";
  const medicalId =
    stats?.medicalId ||
    `PID-${(session?.user?.id || "84920").slice(-5).toUpperCase()}`;
  const nextVisit = stats?.nextUpcomingVisit ?? null;
  const recentAppointments = stats?.recentAppointments ?? [];
  const totalAppointments =
    (stats?.upcomingCount ?? 0) + (stats?.completedCount ?? 0);
  const completionPercent =
    totalAppointments > 0
      ? Math.round(((stats?.completedCount ?? 0) / totalAppointments) * 100)
      : 0;

  return (
    <main className="relative mx-auto w-full max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      {/* Subtle Ambient Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden"
      >
        <div className="absolute -left-24 top-8 size-80 rounded-full bg-teal-400/10 blur-3xl dark:bg-teal-500/10" />
        <div className="absolute -right-24 bottom-8 size-80 rounded-full bg-indigo-400/10 blur-3xl dark:bg-indigo-500/10" />
      </div>

      {/* 1. Dynamic Welcome Header & Profile Greeting */}
      <header className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white/90 p-5 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex items-center gap-4">
          <Avatar className="size-14 border border-teal-200 ring-2 ring-teal-500/15 dark:border-teal-500/30">
            {session?.user?.image && (
              <AvatarImage
                src={session.user.image}
                alt={patientName}
                referrerPolicy="no-referrer"
              />
            )}
            <AvatarFallback className="bg-teal-50 text-base font-semibold text-teal-800 dark:bg-teal-500/15 dark:text-teal-200">
              {getInitials(patientName)}
            </AvatarFallback>
          </Avatar>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge className="border border-teal-200 bg-teal-50 font-mono text-[11px] font-semibold text-teal-800 dark:border-teal-400/25 dark:bg-teal-500/10 dark:text-teal-200">
                {medicalId}
              </Badge>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Verified Patient Portal
              </span>
            </div>
            <h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-900 dark:text-white sm:text-2xl">
              Welcome back, {patientName} 👋
            </h1>
          </div>
        </div>

        <Button
          render={<Link href="/doctors" />}
          className="gap-2 self-start rounded-xl bg-teal-600 px-4 text-white shadow-sm hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400 sm:self-auto"
        >
          <span>Book New Appointment</span>
          <ArrowUpRight className="size-4" aria-hidden="true" />
        </Button>
      </header>

      {/* 2. Key Metrics & Health Overview Cards */}
      <section
        aria-label="Key health metrics"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          <Card className="h-full rounded-2xl border border-slate-200 bg-white/90 py-0 text-slate-900 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
            <CardContent className="flex items-start gap-3.5 p-5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-300">
                <Clock className="size-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Upcoming Consultations
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {stats?.upcomingCount ?? 0}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Scheduled &amp; pending visits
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
          <Card className="h-full rounded-2xl border border-slate-200 bg-white/90 py-0 text-slate-900 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
            <CardContent className="space-y-3 p-5">
              <div className="flex items-start gap-3.5">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-300">
                  <CheckCircle2 className="size-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Completed Appointments
                  </p>
                  <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                    {stats?.completedCount ?? 0}
                  </p>
                </div>
              </div>
              <Progress value={completionPercent} />
            </CardContent>
          </Card>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, delay: 0.08 }}
        >
          <Card className="h-full rounded-2xl border border-slate-200 bg-white/90 py-0 text-slate-900 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
            <CardContent className="flex items-start gap-3.5 p-5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-500/25 dark:bg-teal-500/10 dark:text-teal-300">
                <CreditCard className="size-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Spent
                </p>
                <p className="mt-1 break-words text-xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {formatCurrency(stats?.totalSpent ?? 0, {
                    currency: stats?.currency ?? "USD",
                  })}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Settled consultation fees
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
          <Card className="h-full rounded-2xl border border-slate-200 bg-white/90 py-0 text-slate-900 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
            <CardContent className="flex items-start gap-3.5 p-5">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-500/25 dark:bg-violet-500/10 dark:text-violet-300">
                <Activity className="size-5" aria-hidden="true" />
              </div>
              <div>
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  AI Triage Checks
                </p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-slate-900 dark:text-white">
                  {stats?.aiTriageCount ?? 0}
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Completed symptom checks
                </p>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      </section>

      {/* 3. Next Upcoming Visit Highlight Banner */}
      <section aria-label="Next upcoming visit">
        {nextVisit ? (
          <Card className="overflow-hidden rounded-3xl border border-teal-200 bg-gradient-to-br from-teal-50 via-white to-cyan-50 py-0 text-slate-900 shadow-sm backdrop-blur-xl dark:border-teal-500/30 dark:from-slate-900/90 dark:via-slate-900/70 dark:to-teal-950/50 dark:text-slate-100">
            <CardContent className="flex flex-col gap-5 p-6 md:flex-row md:items-center md:justify-between">
              <div className="flex items-start gap-4">
                <Avatar className="size-14 border border-teal-200 dark:border-teal-500/30">
                  {nextVisit.avatarUrl && (
                    <AvatarImage
                      src={nextVisit.avatarUrl}
                      alt={nextVisit.doctorName}
                    />
                  )}
                  <AvatarFallback className="bg-teal-100 font-semibold text-teal-800 dark:bg-teal-500/20 dark:text-teal-200">
                    {getInitials(nextVisit.doctorName)}
                  </AvatarFallback>
                </Avatar>
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge className="border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                      Next Upcoming Visit
                    </Badge>
                    <Badge
                      className={
                        nextVisit.mode === "ONLINE"
                          ? "gap-1 border border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-500/30 dark:bg-cyan-500/15 dark:text-cyan-200"
                          : "gap-1 border border-slate-200 bg-slate-100 text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      }
                    >
                      {nextVisit.mode === "ONLINE" ? (
                        <Video className="size-3" aria-hidden="true" />
                      ) : (
                        <Building2 className="size-3" aria-hidden="true" />
                      )}
                      {nextVisit.mode === "ONLINE"
                        ? "Telehealth Video Call"
                        : "Chamber Visit"}
                    </Badge>
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                    {nextVisit.doctorName}
                  </h2>
                  <p className="flex flex-wrap items-center gap-3 text-xs text-slate-600 dark:text-slate-300">
                    <span className="inline-flex items-center gap-1">
                      <Stethoscope className="size-3.5" aria-hidden="true" />
                      {nextVisit.specialty}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="size-3.5" aria-hidden="true" />
                      {formatDateLabel(nextVisit.date)} ·{" "}
                      {formatTimeLabel(nextVisit.startTime)} -{" "}
                      {formatTimeLabel(nextVisit.endTime)}
                    </span>
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {nextVisit.mode === "ONLINE" && nextVisit.videoRoomUrl ? (
                  <a
                    href={nextVisit.videoRoomUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-cyan-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-cyan-500"
                  >
                    <Video className="size-4" aria-hidden="true" />
                    Join Video Call
                  </a>
                ) : (
                  <Button
                    type="button"
                    onClick={() => setVisitDetailModal(nextVisit)}
                    className="gap-2 rounded-xl bg-teal-600 text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
                  >
                    {nextVisit.mode === "ONLINE" ? (
                      <>
                        <Video className="size-4" aria-hidden="true" />
                        Join Video Call
                      </>
                    ) : (
                      <>
                        <MapPin className="size-4" aria-hidden="true" />
                        View Details
                      </>
                    )}
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        ) : (
          <Card className="rounded-3xl border border-dashed border-slate-300 bg-white/80 py-0 text-slate-900 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
            <CardContent className="flex flex-col items-start justify-between gap-4 p-6 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  No upcoming visits scheduled
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  No upcoming visits scheduled. Book a consultation with a
                  verified specialist.
                </p>
              </div>
              <Button
                render={<Link href="/doctors" />}
                className="gap-2 rounded-xl bg-teal-600 text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              >
                <span>Find Specialist</span>
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
            </CardContent>
          </Card>
        )}
      </section>

      {/* 4. Quick Action Shortcuts Bar */}
      <section aria-label="Quick actions" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {QUICK_ACTIONS.map(({ title, description, href, Icon, accent }) => (
          <Link key={href} href={href} className="group block">
            <Card className="h-full rounded-2xl border border-slate-200 bg-white/90 py-0 backdrop-blur-xl transition-all duration-200 group-hover:-translate-y-0.5 group-hover:border-teal-400/50 group-hover:shadow-md dark:border-slate-800 dark:bg-slate-900/60">
              <CardContent className="flex items-start justify-between gap-3 p-4">
                <div className="space-y-1">
                  <div className={`inline-flex items-center gap-2 font-semibold text-slate-900 dark:text-white`}>
                    <Icon className={`size-4 ${accent}`} aria-hidden="true" />
                    <span className="text-sm">{title}</span>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {description}
                  </p>
                </div>
                <ArrowUpRight
                  className="size-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-teal-500"
                  aria-hidden="true"
                />
              </CardContent>
            </Card>
          </Link>
        ))}
      </section>

      {/* 5. Recent Appointments + 6. AI Health Assistant Teaser */}
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        {/* Recent Appointments List */}
        <Card className="rounded-3xl border border-slate-200 bg-white/90 py-0 text-slate-900 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
          <CardHeader className="flex flex-row items-center justify-between border-b border-slate-200 p-5 dark:border-slate-800">
            <div>
              <CardTitle className="text-base font-semibold">
                Recent Appointments
              </CardTitle>
              <CardDescription className="text-xs text-slate-500 dark:text-slate-400">
                Your latest scheduled and completed consultations
              </CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              render={<Link href="/dashboard/patient/appointments" />}
              className="gap-1 text-xs text-teal-700 hover:text-teal-800 dark:text-teal-300"
            >
              View all
              <ArrowRight className="size-3.5" aria-hidden="true" />
            </Button>
          </CardHeader>

          <CardContent className="divide-y divide-slate-200 p-0 dark:divide-slate-800">
            {recentAppointments.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No recent appointments yet.
              </div>
            ) : (
              recentAppointments.map((appointment) => {
                const badge = STATUS_BADGE_MAP[appointment.status];
                const isPaid = appointment.paymentStatus === "PAID";
                const isUnpaid =
                  !isPaid &&
                  appointment.status !== "CANCELLED" &&
                  appointment.status !== "COMPLETED";
                const isPaying = payingId === appointment.id;

                return (
                  <div
                    key={appointment.id}
                    className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
                          {appointment.doctorName}
                        </p>
                        <Badge
                          className={`gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${badge.className}`}
                        >
                          <span aria-hidden="true">{badge.emoji}</span>
                          {badge.label}
                        </Badge>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {appointment.specialty} ·{" "}
                        {formatDateLabel(appointment.date)} ·{" "}
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {formatCurrency(appointment.fee, {
                            currency: appointment.currency,
                          })}
                        </span>
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      {isUnpaid && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={isPaying}
                          onClick={() => void handlePayNow(appointment)}
                          className="h-8 gap-1.5 rounded-xl bg-amber-500 text-xs font-semibold text-slate-950 hover:bg-amber-400"
                        >
                          {isPaying ? (
                            <LoaderCircle
                              className="size-3.5 animate-spin"
                              aria-hidden="true"
                            />
                          ) : (
                            <CreditCard
                              className="size-3.5"
                              aria-hidden="true"
                            />
                          )}
                          Pay Now
                        </Button>
                      )}

                      {(isPaid || appointment.status === "COMPLETED") && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            downloadPaymentInvoicePdf(
                              toInvoicePayload(appointment, patientName),
                            );
                            toast.success("PDF invoice downloaded!");
                          }}
                          className="h-8 gap-1.5 rounded-xl border-slate-200 bg-white text-xs dark:border-slate-700 dark:bg-slate-900"
                        >
                          <Download className="size-3.5" aria-hidden="true" />
                          Download PDF Invoice
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        {/* 6. HealthGrid 360 AI Health Assistant Teaser Widget */}
        <Card className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-gradient-to-br from-white via-teal-50/40 to-cyan-50/60 py-0 text-slate-900 backdrop-blur-xl dark:border-slate-800 dark:from-slate-900/80 dark:via-slate-900/60 dark:to-indigo-950/40 dark:text-slate-100">
          <CardHeader className="p-5 pb-3">
            <Badge className="mb-2 w-fit gap-1.5 border border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/25 dark:bg-teal-500/10 dark:text-teal-200">
              <Sparkles className="size-3" aria-hidden="true" />
              HealthGrid 360 AI Triage
            </Badge>
            <CardTitle className="text-base font-semibold">
              Need preliminary symptom guidance?
            </CardTitle>
            <CardDescription className="text-xs leading-5 text-slate-600 dark:text-slate-400">
              Describe your symptoms in English or বাংলা to receive severity
              triage and instant specialist recommendations.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4 p-5 pt-2">
            <div className="flex flex-wrap gap-2">
              {AI_PROMPTS.map((prompt) => (
                <Link
                  key={prompt}
                  href={`/dashboard/patient/ai-assistant?prompt=${encodeURIComponent(prompt)}`}
                  className="inline-flex h-7 items-center rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition hover:border-teal-400 hover:bg-teal-50 hover:text-teal-800 dark:border-slate-700 dark:bg-slate-900/80 dark:text-slate-300 dark:hover:border-teal-400/50 dark:hover:text-teal-200"
                >
                  {prompt}
                </Link>
              ))}
            </div>

            <Button
              render={<Link href="/dashboard/patient/ai-assistant" />}
              className="w-full gap-2 rounded-xl bg-teal-600 text-white hover:bg-teal-500 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
            >
              <Sparkles className="size-4" aria-hidden="true" />
              <span>Ask AI</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Visit Details Modal */}
      <Dialog
        open={Boolean(visitDetailModal)}
        onOpenChange={(open) => {
          if (!open) setVisitDetailModal(null);
        }}
      >
        <DialogContent className="max-w-md">
          <DialogTitle>Upcoming Consultation Details</DialogTitle>
          <DialogDescription>
            {visitDetailModal
              ? `${visitDetailModal.doctorName} (${visitDetailModal.specialty}) · ${formatDateLabel(visitDetailModal.date)} at ${formatTimeLabel(visitDetailModal.startTime)}`
              : ""}
          </DialogDescription>
          {visitDetailModal && (
            <div className="mt-4 space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs dark:border-slate-800 dark:bg-slate-900">
              <p>
                <span className="font-semibold">Mode:</span>{" "}
                {visitDetailModal.mode === "ONLINE"
                  ? "Telehealth Video Call (Meeting link activates at visit time)"
                  : "In-Person Chamber Visit"}
              </p>
              {visitDetailModal.clinicAffiliation && (
                <p>
                  <span className="font-semibold">Clinic:</span>{" "}
                  {visitDetailModal.clinicAffiliation}
                </p>
              )}
              {visitDetailModal.location && (
                <p>
                  <span className="font-semibold">Location:</span>{" "}
                  {visitDetailModal.location}
                </p>
              )}
              <p>
                <span className="font-semibold">Fee:</span>{" "}
                {formatCurrency(visitDetailModal.fee, {
                  currency: visitDetailModal.currency,
                })}
              </p>
            </div>
          )}
          <div className="mt-4 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setVisitDetailModal(null)}
            >
              Close
            </Button>
            <Button
              render={<Link href="/dashboard/patient/appointments" />}
              className="bg-teal-600 text-white hover:bg-teal-500"
            >
              Manage Appointments
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
