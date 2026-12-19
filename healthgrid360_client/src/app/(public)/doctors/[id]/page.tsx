"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  BadgeCheck,
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  CreditCard,
  LoaderCircle,
  MapPin,
  Star,
  Stethoscope,
  UsersRound,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ApiFetchError, apiFetch, apiFetchPublic } from "@/lib/api-client";
import {
  clearAiTriageSummary,
  readAiTriageSummary,
} from "@/lib/ai-triage";
import { useSession } from "@/lib/auth-client";
import {
  publicDoctorSchema,
  type PublicDoctor,
} from "@/lib/public-doctors";

const slotSchema = z.object({
  _id: z.string(),
  date: z.string(),
  startTime: z.string(),
  endTime: z.string(),
  fee: z.number(),
  currency: z.enum(["BDT", "USD"]),
  mode: z.enum(["ONLINE", "IN_PERSON"]),
  isAvailable: z.boolean(),
  bookedCount: z.number().int().nonnegative(),
  capacity: z.number().int().positive(),
});

const doctorProfileSchema = publicDoctorSchema.extend({
  totalConsultations: z.number().int().nonnegative().optional(),
});
const doctorProfileResponseSchema = z
  .object({ doctor: doctorProfileSchema })
  .passthrough();
const doctorSlotsResponseSchema = z.object({ slots: z.array(slotSchema) });
const paymentMethodsResponseSchema = z.object({
  methods: z.array(z.enum(["sslcommerz", "stripe"])),
});
const createdAppointmentSchema = z.object({
  appointment: z.object({
    _id: z.string().optional(),
    id: z.string().optional(),
  }),
});
const initiatedPaymentSchema = z.object({
  data: z.object({
    gatewayUrl: z.string().url(),
  }),
});

type DoctorSlot = z.infer<typeof slotSchema>;
type DoctorProfile = z.infer<typeof doctorProfileSchema>;
type PaymentMethod = z.infer<typeof paymentMethodsResponseSchema>["methods"][number];
type SlotModeFilter = "ALL" | "ONLINE" | "IN_PERSON";

const slotModeFilters: { value: SlotModeFilter; label: string }[] = [
  { value: "ALL", label: "All visit types" },
  { value: "ONLINE", label: "Telehealth" },
  { value: "IN_PERSON", label: "Clinic visit" },
];

function getErrorMessage(error: unknown) {
  if (error instanceof ApiFetchError) return error.message;
  return error instanceof Error ? error.message : "Something went wrong.";
}

async function responseError(response: Response) {
  const body: unknown = await response.json().catch(() => null);
  if (
    typeof body === "object" &&
    body !== null &&
    "message" in body &&
    typeof body.message === "string"
  ) {
    return body.message;
  }
  return `Request failed (${response.status}). Please try again.`;
}

function formatDate(value: string) {
  const date = new Date(`${value}T12:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

function formatMonth(value: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    year: "numeric",
  }).format(value);
}

function getDateKey(value: Date) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getDhakaDateTime() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );
  return {
    date: `${values.year}-${values.month}-${values.day}`,
    time: `${values.hour}:${values.minute}`,
  };
}

function isUpcomingSlot(slot: DoctorSlot) {
  const now = getDhakaDateTime();
  return (
    slot.date > now.date ||
    (slot.date === now.date && slot.startTime > now.time)
  );
}

function isBookableSlot(slot: DoctorSlot) {
  return slot.isAvailable && slot.bookedCount < slot.capacity;
}

function formatTime(value: string) {
  const [hours, minutes] = value.split(":").map(Number);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes)) return value;
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(2000, 0, 1, hours, minutes));
}

function formatFee(amount: number, currency: DoctorSlot["currency"]) {
  if (currency === "BDT") {
    return `৳${new Intl.NumberFormat("en-BD", {
      maximumFractionDigits: 2,
    }).format(amount)}`;
  }
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(amount);
}

function paymentMethodLabel(
  method: PaymentMethod,
  currency: DoctorSlot["currency"],
) {
  return method === "sslcommerz"
    ? "SSLCommerz (BDT)"
    : `Stripe (${currency})`;
}

function getCompatiblePaymentMethods(
  methods: PaymentMethod[],
  currency: DoctorSlot["currency"],
) {
  return methods.filter(
    (method) => method !== "sslcommerz" || currency === "BDT",
  );
}

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "DR"
  );
}

function getDepartmentName(doctor: PublicDoctor) {
  return typeof doctor.departmentId === "object" &&
    doctor.departmentId !== null
    ? doctor.departmentId.name
    : "Specialist";
}

function DoctorProfileSkeleton() {
  return (
    <div role="status" aria-label="Loading doctor profile" className="space-y-5">
      <Skeleton className="h-56 w-full rounded-3xl" />
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <Skeleton className="h-64 w-full rounded-2xl" />
        <Skeleton className="h-64 w-full rounded-2xl" />
      </div>
    </div>
  );
}

function DoctorProfileContent() {
  const params = useParams<{ id: string }>();
  const doctorId = params.id;
  const router = useRouter();
  const { data: session } = useSession();
  const [doctor, setDoctor] = useState<DoctorProfile | null>(null);
  const [slots, setSlots] = useState<DoctorSlot[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [retry, setRetry] = useState(0);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1, 12);
  });
  const [modeFilter, setModeFilter] = useState<SlotModeFilter>("ALL");
  const [selectedSlot, setSelectedSlot] = useState<DoctorSlot | null>(null);
  const [isBookingOpen, setIsBookingOpen] = useState(false);
  const [patientNotes, setPatientNotes] = useState("");
  const [aiTriageSummary, setAiTriageSummary] = useState("");
  const [bookingError, setBookingError] = useState<string | null>(null);
  const [bookingSlotId, setBookingSlotId] = useState<string | null>(null);
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethod[]>([]);
  const [selectedPaymentMethod, setSelectedPaymentMethod] =
    useState<PaymentMethod | "">("");
  const [paymentMethodError, setPaymentMethodError] = useState<string | null>(
    null,
  );
  const [isLoadingPaymentMethods, setIsLoadingPaymentMethods] = useState(false);

  const loadProfile = useCallback(
    async (signal: AbortSignal) => {
      setIsLoading(true);
      setLoadError(null);
      try {
        const profileResponse = await apiFetchPublic(
          `/api/doctors/${encodeURIComponent(doctorId)}`,
          { signal },
        );
        if (!profileResponse.ok) {
          throw new Error(await responseError(profileResponse));
        }
        const profilePayload: unknown = await profileResponse.json();
        const profileResult =
          doctorProfileResponseSchema.safeParse(profilePayload);
        if (!profileResult.success) {
          throw new Error("The doctor profile response was invalid.");
        }

        const slotsResponse = await apiFetchPublic(
          `/api/slots/doctor/${encodeURIComponent(profileResult.data.doctor.userId)}`,
          { signal },
        );
        if (!slotsResponse.ok) throw new Error(await responseError(slotsResponse));
        const slotsPayload: unknown = await slotsResponse.json();
        const slotsResult = doctorSlotsResponseSchema.safeParse(slotsPayload);
        if (!slotsResult.success) {
          throw new Error("The doctor's available slots response was invalid.");
        }

        if (signal.aborted) return;
        const upcomingSlots = slotsResult.data.slots
          .filter(isUpcomingSlot)
          .sort((left, right) =>
            `${left.date}T${left.startTime}`.localeCompare(
              `${right.date}T${right.startTime}`,
            ),
          );
        setDoctor(profileResult.data.doctor);
        setSlots(upcomingSlots);
        const firstDate =
          upcomingSlots.find(isBookableSlot)?.date ?? null;
        setSelectedDate(firstDate);
        if (firstDate) {
          const date = new Date(`${firstDate}T12:00:00`);
          setVisibleMonth(new Date(date.getFullYear(), date.getMonth(), 1, 12));
        }
      } catch (error) {
        if (!signal.aborted) setLoadError(getErrorMessage(error));
      } finally {
        if (!signal.aborted) setIsLoading(false);
      }
    },
    [doctorId],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => void loadProfile(controller.signal),
      0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadProfile, retry]);

  const slotCountsByDate = useMemo(() => {
    const counts = new Map<string, number>();
    for (const slot of slots) {
      if (!isBookableSlot(slot)) continue;
      counts.set(slot.date, (counts.get(slot.date) ?? 0) + 1);
    }
    return counts;
  }, [slots]);

  const calendarCells = useMemo(() => {
    const year = visibleMonth.getFullYear();
    const month = visibleMonth.getMonth();
    const firstWeekday = new Date(year, month, 1, 12).getDay();
    const daysInMonth = new Date(year, month + 1, 0, 12).getDate();
    return Array.from({ length: 42 }, (_, index) => {
      const day = index - firstWeekday + 1;
      if (day < 1 || day > daysInMonth) return null;
      const date = new Date(year, month, day, 12);
      const key = getDateKey(date);
      return {
        day,
        key,
        availableCount: slotCountsByDate.get(key) ?? 0,
      };
    });
  }, [slotCountsByDate, visibleMonth]);

  const slotsForSelectedDate = slots.filter(
    (slot) =>
      slot.date === selectedDate &&
      (modeFilter === "ALL" || slot.mode === modeFilter),
  );
  const availableModes = useMemo(
    () =>
      new Set(
        slots
          .filter(isBookableSlot)
          .map(({ mode }) => mode),
      ),
    [slots],
  );

  async function loadPaymentMethods(currency: DoctorSlot["currency"]) {
    setIsLoadingPaymentMethods(true);
    setPaymentMethodError(null);
    try {
      const response = await apiFetch("/api/payments/methods");
      if (!response.ok) throw new Error(await responseError(response));
      const payload: unknown = await response.json();
      const result = paymentMethodsResponseSchema.safeParse(payload);
      if (!result.success || result.data.methods.length === 0) {
        throw new Error("No payment gateway is currently configured.");
      }
      setPaymentMethods(result.data.methods);
      const compatibleMethods = getCompatiblePaymentMethods(
        result.data.methods,
        currency,
      );
      if (compatibleMethods.length === 0) {
        setSelectedPaymentMethod("");
        throw new Error(
          "SSLCommerz is only available for BDT appointments, and no compatible payment gateway is configured.",
        );
      }
      setSelectedPaymentMethod(compatibleMethods[0]);
    } catch (error) {
      setPaymentMethodError(getErrorMessage(error));
    } finally {
      setIsLoadingPaymentMethods(false);
    }
  }

  function openBooking(slot: DoctorSlot) {
    if (!isBookableSlot(slot)) return;
    setSelectedSlot(slot);
    setPatientNotes("");
    try {
      setAiTriageSummary(readAiTriageSummary() ?? "");
    } catch (error) {
      setAiTriageSummary("");
      toast.error(
        error instanceof Error
          ? error.message
          : "The saved AI summary could not be loaded.",
      );
    }
    setBookingError(null);
    setPaymentMethodError(null);
    const compatibleMethods = getCompatiblePaymentMethods(
      paymentMethods,
      slot.currency,
    );
    setSelectedPaymentMethod(compatibleMethods[0] ?? "");
    if (paymentMethods.length > 0 && compatibleMethods.length === 0) {
      setPaymentMethodError(
        "SSLCommerz is only available for BDT appointments, and no compatible payment gateway is configured.",
      );
    }
    setIsBookingOpen(true);
    if (
      session?.user.role === "PATIENT" &&
      paymentMethods.length === 0 &&
      !isLoadingPaymentMethods
    ) {
      void loadPaymentMethods(slot.currency);
    }
  }

  async function bookSelectedSlot() {
    if (!selectedSlot) return;
    if (!session) {
      router.push("/login");
      return;
    }
    if (session.user.role !== "PATIENT") {
      setBookingError("Only patient accounts can book a consultation.");
      return;
    }
    if (!selectedPaymentMethod) {
      setBookingError(
        paymentMethodError || "The clinic's payment gateway is unavailable.",
      );
      return;
    }

    setBookingSlotId(selectedSlot._id);
    setBookingError(null);
    let appointmentCreated = false;
    try {
      const bookingResponse = await apiFetch("/api/appointments/book", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slotId: selectedSlot._id,
          patientNotes: patientNotes.trim(),
          symptomsLog: aiTriageSummary.trim() || undefined,
        }),
      });
      if (!bookingResponse.ok) {
        throw new Error(await responseError(bookingResponse));
      }
      const bookingPayload: unknown = await bookingResponse.json();
      const booking = createdAppointmentSchema.safeParse(bookingPayload);
      const appointmentId = booking.success
        ? booking.data.appointment.id ?? booking.data.appointment._id
        : undefined;
      if (!appointmentId) {
        throw new Error("The server did not return the new appointment ID.");
      }
      appointmentCreated = true;
      if (aiTriageSummary) {
        try {
          clearAiTriageSummary();
        } catch {
          toast.error(
            "The appointment was saved, but the temporary AI summary could not be cleared from this browser.",
          );
        }
      }

      const paymentResponse = await apiFetch("/api/payments/initiate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ appointmentId }),
      });
      if (!paymentResponse.ok) {
        throw new Error(
          `Appointment created, but checkout could not start: ${await responseError(paymentResponse)} Continue from your appointments.`,
        );
      }

      const paymentPayload: unknown = await paymentResponse.json();
      const payment = initiatedPaymentSchema.safeParse(paymentPayload);
      if (!payment.success) {
        throw new Error(
          "Appointment created, but the payment gateway returned an invalid checkout link. Continue from your appointments.",
        );
      }
      const checkoutUrl = new URL(payment.data.data.gatewayUrl);
      if (checkoutUrl.protocol !== "https:") {
        throw new Error(
          "Appointment created, but the payment gateway returned an insecure checkout link. Continue from your appointments.",
        );
      }
      toast.success("Appointment booked. Redirecting to secure payment…");
      window.location.assign(checkoutUrl.toString());
    } catch (error) {
      const message = getErrorMessage(error);
      const finalMessage =
        appointmentCreated && !message.startsWith("Appointment created")
          ? `Appointment created, but checkout could not start: ${message} Continue from your appointments.`
          : message;
      setBookingError(finalMessage);
      toast.error(finalMessage);
    } finally {
      setBookingSlotId(null);
    }
  }

  const verified = doctor?.isVerified === true;
  const compatiblePaymentMethods = selectedSlot
    ? getCompatiblePaymentMethods(paymentMethods, selectedSlot.currency)
    : paymentMethods;

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <Link
          href="/doctors"
          className="inline-flex items-center gap-2 text-sm text-slate-600 transition hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-slate-400 dark:hover:text-teal-200 dark:focus-visible:ring-teal-400"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Back to specialists
        </Link>

        {isLoading ? (
          <DoctorProfileSkeleton />
        ) : loadError || !doctor ? (
          <Card className="rounded-2xl border border-slate-200 bg-white/80 py-0 text-slate-900 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-100">
            <CardContent
              role="alert"
              className="flex flex-col items-center px-6 py-12 text-center"
            >
              <Stethoscope
                className="size-9 text-rose-600 dark:text-rose-300"
                aria-hidden="true"
              />
              <h1 className="mt-4 text-lg font-semibold">
                Doctor profile unavailable
              </h1>
              <p className="mt-2 max-w-lg text-sm text-slate-600 dark:text-slate-400">
                {loadError || "This specialist could not be found."}
              </p>
              <Button
                type="button"
                className="mt-5 bg-teal-600 text-white hover:bg-teal-500"
                onClick={() => setRetry((value) => value + 1)}
              >
                Try again
              </Button>
            </CardContent>
          </Card>
        ) : (
          <>
            <Card className="overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-white via-teal-50 to-cyan-50 py-0 text-slate-900 shadow-xl shadow-teal-900/5 backdrop-blur-xl dark:border-slate-800 dark:from-slate-900/90 dark:via-slate-900 dark:to-teal-950/40 dark:text-slate-100 dark:shadow-slate-950/20">
              <CardContent className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:p-8">
                <Avatar size="lg" className="size-24 border-2 border-slate-200 dark:border-slate-700">
                  {doctor.avatarUrl && (
                    <AvatarImage
                      src={doctor.avatarUrl}
                      alt={`${doctor.name} profile`}
                      referrerPolicy="no-referrer"
                    />
                  )}
                  <AvatarFallback className="bg-teal-50 text-2xl font-semibold text-teal-800 dark:bg-teal-400/10 dark:text-teal-200">
                    {getInitials(doctor.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">
                      {doctor.name}
                    </h1>
                    {verified && (
                      <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">
                        <BadgeCheck aria-hidden="true" />
                        BMDC verified
                      </Badge>
                    )}
                  </div>
                  <p className="mt-2 flex items-center gap-2 text-slate-700 dark:text-slate-300">
                    <Stethoscope
                      className="size-4 text-teal-300"
                      aria-hidden="true"
                    />
                    {getDepartmentName(doctor)}
                  </p>
                  {(doctor.reviewCount ?? 0) > 0 &&
                  (doctor.averageRating ?? doctor.rating ?? 0) > 0 ? (
                    <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-700 dark:text-slate-300">
                      <Star
                        className="size-4 fill-amber-300 text-amber-300"
                        aria-hidden="true"
                      />
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {(doctor.averageRating ?? doctor.rating ?? 0).toFixed(1)}
                      </span>
                      <span className="text-slate-600 dark:text-slate-400">
                        ({doctor.reviewCount ?? 0} patient reviews)
                      </span>
                    </p>
                  ) : (
                    <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                      No patient reviews yet
                    </p>
                  )}
                  <div className="mt-4 flex flex-wrap gap-2">
                    {doctor.qualifications.map((qualification, index) => (
                      <Badge
                        key={`${qualification}-${index}`}
                        className="border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      >
                        {qualification}
                      </Badge>
                    ))}
                    {typeof doctor.experienceYears === "number" && (
                      <Badge className="border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-200">
                        {doctor.experienceYears} years experience
                      </Badge>
                    )}
                    <Badge className="border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      <UsersRound aria-hidden="true" />
                      Total consultations:{" "}
                      {doctor.totalConsultations?.toLocaleString() ??
                        "Not available"}
                    </Badge>
                  </div>
                </div>
                <div className="shrink-0 rounded-2xl border border-teal-200 bg-white/70 p-4 dark:border-teal-400/15 dark:bg-slate-950/40 sm:min-w-44">
                  <p className="text-xs text-slate-600 dark:text-slate-400">Consultation fee from</p>
                  <p className="mt-1 text-2xl font-semibold text-slate-900 dark:text-white">
                    ৳
                    {new Intl.NumberFormat("en-BD", {
                      maximumFractionDigits: 2,
                    }).format(doctor.consultationFee)}
                  </p>
                </div>
              </CardContent>
            </Card>

            <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_390px]">
              <Card className="rounded-2xl border border-slate-200 bg-white/80 py-0 text-slate-900 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
                <CardHeader className="p-5 sm:p-6">
                  <CardTitle className="text-lg">About the specialist</CardTitle>
                </CardHeader>
                <CardContent className="space-y-5 px-5 pb-6 sm:px-6">
                  <p className="whitespace-pre-line text-sm leading-7 text-slate-700 dark:text-slate-300">
                    {doctor.bio ||
                      "This specialist has not added a profile description yet."}
                  </p>
                  {(doctor.location || doctor.clinicAffiliation) && (
                    <div className="flex items-start gap-2 border-t border-slate-200 pt-4 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
                      <MapPin
                        className="mt-0.5 size-4 shrink-0 text-teal-700 dark:text-teal-300"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="font-medium text-slate-800 dark:text-slate-200">
                          Affiliated hospital / clinic
                        </p>
                        <p className="mt-1">
                          {[doctor.clinicAffiliation, doctor.location]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      </div>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2">
                    {availableModes.has("ONLINE") && (
                      <Badge className="border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-200">
                        <Video aria-hidden="true" />
                        Telehealth available
                      </Badge>
                    )}
                    {availableModes.has("IN_PERSON") && (
                      <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">
                        <Building2 aria-hidden="true" />
                        Clinic visits available
                      </Badge>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-2xl border border-slate-200 bg-white/80 py-0 text-slate-900 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
                <CardHeader className="border-b border-slate-200 p-5 dark:border-slate-800">
                  <CardTitle className="text-lg">Book a consultation</CardTitle>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Select a highlighted date, then choose an open time.
                  </p>
                </CardHeader>
                <CardContent className="space-y-5 p-4 sm:p-5">
                  {slots.length === 0 ? (
                    <div className="py-8 text-center">
                      <CalendarDays
                        className="mx-auto size-8 text-slate-500"
                        aria-hidden="true"
                      />
                      <p className="mt-3 text-sm font-medium">
                        No available slots
                      </p>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                        Please check again later.
                      </p>
                    </div>
                  ) : (
                    <>
                      <section aria-label="Available appointment dates">
                        <div className="mb-3 flex items-center justify-between">
                          <h2 className="text-sm font-medium">
                            {formatMonth(visibleMonth)}
                          </h2>
                          <div className="flex gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label="Previous month"
                              onClick={() =>
                                setVisibleMonth(
                                  (month) =>
                                    new Date(
                                      month.getFullYear(),
                                      month.getMonth() - 1,
                                      1,
                                      12,
                                    ),
                                )
                              }
                              className="text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                            >
                              <ChevronLeft aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label="Next month"
                              onClick={() =>
                                setVisibleMonth(
                                  (month) =>
                                    new Date(
                                      month.getFullYear(),
                                      month.getMonth() + 1,
                                      1,
                                      12,
                                    ),
                                )
                              }
                              className="text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                            >
                              <ChevronRight aria-hidden="true" />
                            </Button>
                          </div>
                        </div>
                        <div
                          role="grid"
                          aria-label={`Appointment availability for ${formatMonth(visibleMonth)}`}
                          className="space-y-1"
                        >
                          <div role="row" className="grid grid-cols-7">
                            {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map(
                              (weekday) => (
                                <div
                                  role="columnheader"
                                  key={weekday}
                                  className="py-2 text-center text-xs text-slate-500"
                                >
                                  {weekday}
                                </div>
                              ),
                            )}
                          </div>
                          {Array.from({ length: 6 }, (_, weekIndex) => (
                            <div
                              role="row"
                              key={weekIndex}
                              className="grid grid-cols-7 gap-y-1"
                            >
                              {calendarCells
                                .slice(weekIndex * 7, weekIndex * 7 + 7)
                                .map((cell, dayIndex) =>
                                  cell ? (
                                    <button
                                      type="button"
                                      role="gridcell"
                                      key={cell.key}
                                      disabled={cell.availableCount === 0}
                                      aria-label={`${formatDate(cell.key)}${cell.availableCount ? `, ${cell.availableCount} available slots` : ", no available slots"}`}
                                      aria-selected={selectedDate === cell.key}
                                      onClick={() => setSelectedDate(cell.key)}
                                      className={`mx-auto flex size-9 flex-col items-center justify-center rounded-full text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-300 ${
                                        selectedDate === cell.key
                                          ? "bg-teal-600 font-semibold text-white dark:bg-teal-500"
                                          : cell.availableCount > 0
                                            ? "bg-teal-50 text-teal-800 hover:bg-teal-100 dark:bg-teal-400/10 dark:text-teal-200 dark:hover:bg-teal-400/20"
                                            : "cursor-not-allowed text-slate-400 dark:text-slate-600"
                                      }`}
                                    >
                                      {cell.day}
                                      {cell.availableCount > 0 && (
                                        <span
                                          aria-hidden="true"
                                          className={`mt-0.5 size-1 rounded-full ${selectedDate === cell.key ? "bg-white" : "bg-teal-600 dark:bg-teal-300"}`}
                                        />
                                      )}
                                    </button>
                                  ) : (
                                    <div
                                      role="gridcell"
                                      key={`empty-${weekIndex}-${dayIndex}`}
                                      aria-hidden="true"
                                    />
                                  ),
                                )}
                            </div>
                          ))}
                        </div>
                        <p className="mt-2 text-xs text-slate-600 dark:text-slate-500">
                          Teal dots indicate dates with open appointment slots.
                        </p>
                      </section>

                      <fieldset className="space-y-2">
                        <legend className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          Consultation type
                        </legend>
                        <div
                          role="radiogroup"
                          aria-label="Filter by consultation type"
                          className="flex flex-wrap gap-2"
                        >
                          {slotModeFilters.map((filter) => (
                            <label
                              key={filter.value}
                              className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition ${
                                modeFilter === filter.value
                                  ? "border-teal-300 bg-teal-50 text-teal-900 dark:border-teal-400/40 dark:bg-teal-400/10 dark:text-teal-100"
                                  : "border-slate-300 text-slate-600 hover:border-slate-400 dark:border-slate-700 dark:text-slate-400 dark:hover:border-slate-600"
                              }`}
                            >
                              <input
                                type="radio"
                                name="consultation-type"
                                value={filter.value}
                                checked={modeFilter === filter.value}
                                onChange={() => setModeFilter(filter.value)}
                                className="sr-only"
                              />
                              {filter.label}
                            </label>
                          ))}
                        </div>
                      </fieldset>

                      <section aria-live="polite" className="space-y-2">
                        <h2 className="text-sm font-medium">
                          {selectedDate ? formatDate(selectedDate) : "Choose a date"}
                        </h2>
                        {slotsForSelectedDate.length === 0 ? (
                          <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-5 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-950/40 dark:text-slate-400">
                            No slots for this date and visit type.
                          </p>
                        ) : (
                          slotsForSelectedDate.map((slot) => {
                            const canBook = isBookableSlot(slot);
                            return (
                              <div
                                key={slot._id}
                                className={`rounded-xl border p-3 ${
                                  canBook
                                    ? "border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-950/50"
                                    : "border-slate-200 bg-slate-100/80 opacity-70 dark:border-slate-800 dark:bg-slate-950/30"
                                }`}
                              >
                                <div className="flex items-start justify-between gap-3">
                                  <div>
                                    <p className="flex items-center gap-1.5 text-sm font-medium">
                                      <Clock3
                                        className="size-3.5 text-teal-700 dark:text-teal-300"
                                        aria-hidden="true"
                                      />
                                      {formatTime(slot.startTime)} -{" "}
                                      {formatTime(slot.endTime)}
                                    </p>
                                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                                      {formatFee(slot.fee, slot.currency)}
                                    </p>
                                  </div>
                                  <Badge
                                    className={
                                      !canBook
                                        ? "border-slate-300 bg-slate-200 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                                        : slot.mode === "ONLINE"
                                          ? "border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-200"
                                          : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200"
                                    }
                                  >
                                    {slot.mode === "ONLINE" ? (
                                      <Video aria-hidden="true" />
                                    ) : (
                                      <Building2 aria-hidden="true" />
                                    )}
                                    {canBook
                                      ? slot.mode === "ONLINE"
                                        ? "Telehealth"
                                        : "Clinic"
                                      : slot.isAvailable
                                        ? "Fully booked"
                                        : "Unavailable"}
                                  </Badge>
                                </div>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={!canBook}
                                  aria-label={
                                    canBook
                                      ? `Continue to booking for ${formatTime(slot.startTime)}`
                                      : `${formatTime(slot.startTime)} slot is ${slot.isAvailable ? "fully booked" : "unavailable"}`
                                  }
                                  className={`mt-3 w-full ${
                                    canBook
                                      ? "bg-teal-600 text-white hover:bg-teal-500"
                                      : "cursor-not-allowed bg-slate-300 text-slate-600 hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-500 dark:hover:bg-slate-800"
                                  }`}
                                  onClick={() => openBooking(slot)}
                                >
                                  {canBook && <ArrowUpRight aria-hidden="true" />}
                                  {canBook
                                    ? "Continue to booking"
                                    : "Unavailable"}
                                </Button>
                              </div>
                            );
                          })
                        )}
                      </section>
                    </>
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>

      <Dialog
        open={isBookingOpen}
        onOpenChange={(open) => {
          if (!bookingSlotId) setIsBookingOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogTitle>Confirm your appointment</DialogTitle>
          <DialogDescription>
            Review the consultation details and provide any symptoms for your
            specialist before continuing to secure checkout.
          </DialogDescription>

          {selectedSlot && doctor && (
            <div className="mt-4 space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                <p className="font-medium">{doctor.name}</p>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {formatDate(selectedSlot.date)} ·{" "}
                  {formatTime(selectedSlot.startTime)} -{" "}
                  {formatTime(selectedSlot.endTime)}
                </p>
                <div className="mt-3 flex items-center justify-between gap-3">
                  <Badge
                    className={
                      selectedSlot.mode === "ONLINE"
                        ? "border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-200"
                        : "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200"
                    }
                  >
                    {selectedSlot.mode === "ONLINE" ? "Telehealth video" : "Clinic visit"}
                  </Badge>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {formatFee(selectedSlot.fee, selectedSlot.currency)}
                  </span>
                </div>
              </div>

              {!session ? (
                <div className="space-y-3 rounded-xl border border-amber-200 bg-amber-50 p-4 dark:border-amber-400/20 dark:bg-amber-400/5">
                  <p className="text-sm text-amber-900 dark:text-amber-100">
                    Sign in with a patient account to book this consultation.
                  </p>
                  <Button asChild className="w-full bg-teal-600 text-white hover:bg-teal-500">
                    <Link href="/login">Sign in to continue</Link>
                  </Button>
                </div>
              ) : session.user.role !== "PATIENT" ? (
                <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
                  Only patient accounts can book a consultation.
                </p>
              ) : (
                <>
                  {aiTriageSummary && (
                    <div className="rounded-xl border border-cyan-200 bg-cyan-50 p-3 dark:border-cyan-400/20 dark:bg-cyan-400/5">
                      <p className="text-xs font-semibold uppercase tracking-wide text-cyan-800 dark:text-cyan-200">
                        AI triage summary to share with your specialist
                      </p>
                      <p className="mt-1.5 text-sm leading-6 text-slate-700 dark:text-slate-200">
                        {aiTriageSummary}
                      </p>
                    </div>
                  )}
                  <div className="space-y-2">
                    <label
                      htmlFor="patient-notes"
                      className="text-sm font-medium"
                    >
                      Symptoms or medical notes{" "}
                      <span className="font-normal text-slate-500">(optional)</span>
                    </label>
                    <Textarea
                      id="patient-notes"
                      value={patientNotes}
                      onChange={(event) => setPatientNotes(event.target.value)}
                      maxLength={2000}
                      placeholder="Briefly describe your symptoms or reason for the visit."
                      className="min-h-28"
                    />
                    <p className="text-right text-xs text-slate-500">
                      {patientNotes.length}/2000
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="payment-method"
                      className="text-sm font-medium"
                    >
                      Payment method
                    </label>
                    <div className="relative">
                      <CreditCard
                        className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                        aria-hidden="true"
                      />
                      <Select
                        id="payment-method"
                        value={selectedPaymentMethod}
                        onChange={(event) => {
                          const method = paymentMethods.find(
                            (value) => value === event.target.value,
                          );
                          setSelectedPaymentMethod(method ?? "");
                        }}
                        disabled={
                          isLoadingPaymentMethods ||
                          compatiblePaymentMethods.length <= 1
                        }
                        className="pl-10"
                        aria-describedby="payment-method-help"
                      >
                        {isLoadingPaymentMethods ? (
                          <option value="">Loading configured gateway…</option>
                        ) : compatiblePaymentMethods.length === 0 ? (
                          <option value="">No gateway configured</option>
                        ) : (
                          compatiblePaymentMethods.map((method) => (
                            <option key={method} value={method}>
                              {paymentMethodLabel(method, selectedSlot.currency)}
                            </option>
                          ))
                        )}
                      </Select>
                    </div>
                    <p
                      id="payment-method-help"
                      className="text-xs text-slate-500"
                    >
                      Checkout uses the gateway currently configured by the clinic.
                    </p>
                    {isLoadingPaymentMethods && (
                      <p role="status" className="text-xs text-slate-600 dark:text-slate-400">
                        <LoaderCircle
                          className="mr-1 inline size-3 animate-spin"
                          aria-hidden="true"
                        />
                        Checking payment availability…
                      </p>
                    )}
                    {paymentMethodError && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p role="alert" className="text-xs text-rose-700 dark:text-rose-300">
                          {paymentMethodError}
                        </p>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            void loadPaymentMethods(selectedSlot.currency)
                          }
                          className="text-teal-700 hover:bg-teal-50 dark:text-teal-200 dark:hover:bg-teal-400/10"
                        >
                          Retry
                        </Button>
                      </div>
                    )}
                  </div>

                  {bookingError && (
                    <div
                      role="alert"
                      className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/5 dark:text-rose-200"
                    >
                      {bookingError}
                      {bookingError.includes("Continue from your appointments") && (
                        <Link
                          href="/dashboard/patient/appointments"
                          className="mt-2 block font-medium text-teal-700 underline underline-offset-4 dark:text-teal-200"
                          onClick={() => setIsBookingOpen(false)}
                        >
                          Go to my appointments
                        </Link>
                      )}
                    </div>
                  )}

                  <Button
                    type="button"
                    className="w-full bg-teal-600 text-white hover:bg-teal-500"
                    disabled={
                      bookingSlotId !== null ||
                      isLoadingPaymentMethods ||
                      compatiblePaymentMethods.length === 0 ||
                      !selectedPaymentMethod ||
                      !compatiblePaymentMethods.includes(selectedPaymentMethod)
                    }
                    onClick={() => void bookSelectedSlot()}
                  >
                    {bookingSlotId ? (
                      <LoaderCircle className="animate-spin" aria-hidden="true" />
                    ) : (
                      <CreditCard aria-hidden="true" />
                    )}
                    {bookingSlotId
                      ? "Preparing secure checkout…"
                      : "Proceed to Secure Payment"}
                  </Button>
                  <p                   className="text-center text-xs text-slate-600 dark:text-slate-500">
                    Your appointment is reserved only after the server confirms
                    slot availability.
                  </p>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}

export default function DoctorProfilePage() {
  return (
    <Suspense fallback={<DoctorProfileSkeleton />}>
      <DoctorProfileContent />
    </Suspense>
  );
}
