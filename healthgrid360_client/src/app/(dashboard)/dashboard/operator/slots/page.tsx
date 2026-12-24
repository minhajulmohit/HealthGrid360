"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion } from "framer-motion";
import {
  AlertCircle,
  CalendarDays,
  Check,
  Clock3,
  LoaderCircle,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Stethoscope,
  Trash2,
  Video,
  X,
} from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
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
import { checkProfileCompleteness } from "@/lib/operator-profile";

const timePattern = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

const slotFormSchema = z
  .object({
    date: z.string().min(1, "Choose a consultation date."),
    startTime: z.string().regex(timePattern, "Choose a valid start time."),
    endTime: z.string().regex(timePattern, "Choose a valid end time."),
    fee: z
      .string()
      .trim()
      .regex(/^\d+(\.\d{1,2})?$/, "Enter a valid consultation fee.")
      .refine((value) => Number(value) > 0, "Fee must be greater than zero."),
    currency: z.literal("USD"),
    mode: z.enum(["ONLINE", "IN_PERSON"]),
    capacity: z
      .string()
      .regex(/^\d+$/, "Enter a whole number.")
      .refine(
        (value) => Number(value) >= 1 && Number(value) <= 100,
        "Capacity must be between 1 and 100.",
      ),
  })
  .superRefine((values, context) => {
    if (values.startTime >= values.endTime) {
      context.addIssue({
        code: "custom",
        path: ["endTime"],
        message: "End time must be later than start time.",
      });
    }
  });

const apiSlotSchema = z
  .object({
    id: z.string().optional(),
    _id: z.string().optional(),
    doctorId: z.string().optional(),
    date: z.string().min(10),
    startTime: z.string(),
    endTime: z.string(),
    fee: z.coerce.number().positive().optional(),
    consultationFee: z.coerce.number().positive().optional(),
    currency: z.literal("USD").optional(),
    mode: z.enum(["ONLINE", "TELEHEALTH", "IN_PERSON"]),
    capacity: z.coerce.number().int().positive().optional(),
    maxPatientCapacity: z.coerce.number().int().positive().optional(),
    bookedCount: z.coerce.number().int().nonnegative().optional(),
    isAvailable: z.boolean().optional(),
  })
  .refine((slot) => Boolean(slot.id || slot._id), {
    message: "Slot ID is missing.",
  })
  .refine(
    (slot) =>
      typeof slot.fee === "number" ||
      typeof slot.consultationFee === "number",
    { message: "Slot fee is missing." },
  );

type SlotFormValues = z.infer<typeof slotFormSchema>;
type SlotMode = "ONLINE" | "IN_PERSON";
type SlotStatus = "AVAILABLE" | "BOOKED" | "EXPIRED" | "UNAVAILABLE";
type Currency = "USD";

type ConsultationSlot = {
  id: string;
  doctorId: string;
  doctorName: string;
  clinicAffiliation: string;
  date: string;
  startTime: string;
  endTime: string;
  fee: number;
  currency: Currency;
  mode: SlotMode;
  capacity: number;
  bookedCount: number;
  isAvailable: boolean;
};

type SlotFilters = {
  date: string;
  mode: "ALL" | SlotMode;
  status: "ALL" | SlotStatus;
};

type SlotLoadError = {
  title: string;
  message: string;
};

const statusStyles: Record<SlotStatus, string> = {
  AVAILABLE:
    "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
  BOOKED: "border-violet-500/25 bg-violet-500/10 text-violet-700 dark:text-violet-300",
  EXPIRED: "border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400",
  UNAVAILABLE:
    "border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function getSlotLoadError(error: unknown): SlotLoadError {
  if (error instanceof ApiFetchError) {
    const titles = {
      CONFIGURATION: "Backend configuration issue",
      AUTHENTICATION: "Could not verify your session",
      NETWORK: "Backend is unavailable",
    } satisfies Record<ApiFetchError["code"], string>;

    return { title: titles[error.code], message: error.message };
  }

  return {
    title: "Could not load live slots",
    message:
      error instanceof Error
        ? error.message
        : "Please try again. No sample data is being shown.",
  };
}

async function getApiError(response: Response, fallback: string) {
  const payload: unknown = await response.json().catch(() => null);
  if (isRecord(payload) && typeof payload.message === "string") {
    return payload.message;
  }
  return `${fallback} (HTTP ${response.status}).`;
}

function getDhakaDateTime(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";

  return {
    date: `${value("year")}-${value("month")}-${value("day")}`,
    time: `${value("hour")}:${value("minute")}`,
  };
}

function dhakaDateAfterDays(days: number) {
  const [year, month, day] = getDhakaDateTime().date.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + days));
  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

function getDefaultValues(): SlotFormValues {
  return {
    date: dhakaDateAfterDays(1),
    startTime: "10:00",
    endTime: "10:30",
    fee: "1000",
    currency: "USD",
    mode: "ONLINE",
    capacity: "1",
  };
}

function extractSlotRows(payload: unknown): unknown[] {
  if (Array.isArray(payload)) return payload;
  if (!isRecord(payload)) {
    throw new Error("Slots API returned an unsupported response.");
  }

  if (Array.isArray(payload.slots)) return payload.slots;
  if (Array.isArray(payload.data)) return payload.data;
  if (isRecord(payload.data) && Array.isArray(payload.data.slots)) {
    return payload.data.slots;
  }

  throw new Error("Slots API did not return a slot list.");
}

function normalizeTime(value: string) {
  const match = /(?:^|T)([01]\d|2[0-3]):([0-5]\d)/.exec(value);
  if (!match) {
    throw new Error("Slots API returned an invalid time.");
  }
  return `${match[1]}:${match[2]}`;
}

function parseSlotResponse(
  payload: unknown,
  doctor: { id: string; name: string; clinic: string },
): ConsultationSlot[] {
  const parsed = z.array(apiSlotSchema).safeParse(extractSlotRows(payload));
  if (!parsed.success) {
    throw new Error("Slots API returned invalid slot data.");
  }

  return parsed.data.map((slot) => {
    const id = slot.id || slot._id;
    const fee = slot.fee ?? slot.consultationFee;
    if (!id || fee === undefined) {
      throw new Error("Slots API returned a slot without required details.");
    }

    return {
      id,
      doctorId: doctor.id,
      doctorName: doctor.name,
      clinicAffiliation: doctor.clinic,
      date: slot.date.slice(0, 10),
      startTime: normalizeTime(slot.startTime),
      endTime: normalizeTime(slot.endTime),
      fee,
      currency: slot.currency ?? "USD",
      mode: slot.mode === "IN_PERSON" ? "IN_PERSON" : "ONLINE",
      capacity: slot.capacity ?? slot.maxPatientCapacity ?? 1,
      bookedCount: slot.bookedCount ?? 0,
      isAvailable: slot.isAvailable ?? true,
    };
  });
}

async function fetchDoctorSlots(
  doctor: { id: string; name: string; clinic: string },
) {
  const response = await apiFetch(
    `/api/slots/doctor/${encodeURIComponent(doctor.id)}`,
  );
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error("Your session has expired. Sign in again to load slots.");
    }
    if (response.status === 403) {
      throw new Error("Your account is not authorized to view these slots.");
    }
    throw new Error(await getApiError(response, "Could not load slots"));
  }

  const payload: unknown = await response.json();
  return parseSlotResponse(payload, doctor);
}

function isSlotExpired(
  slot: ConsultationSlot,
  now = getDhakaDateTime(),
): boolean {
  return (
    slot.date < now.date ||
    (slot.date === now.date && slot.endTime <= now.time)
  );
}

function getSlotStatus(slot: ConsultationSlot): SlotStatus {
  if (isSlotExpired(slot)) return "EXPIRED";
  if (slot.bookedCount >= slot.capacity) return "BOOKED";
  if (!slot.isAvailable) return "UNAVAILABLE";
  return "AVAILABLE";
}

function timeToMinutes(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

function formatTime(time: string) {
  const [hours, minutes] = time.split(":").map(Number);
  const suffix = hours >= 12 ? "PM" : "AM";
  const displayHours = hours % 12 || 12;
  return `${String(displayHours).padStart(2, "0")}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

function formatDate(dateValue: string) {
  const date = new Date(`${dateValue}T12:00:00`);
  return {
    date: new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }).format(date),
    day: new Intl.DateTimeFormat("en-US", { weekday: "long" }).format(date),
  };
}

function formatFee(fee: number, currency: Currency) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    maximumFractionDigits: 2,
  }).format(fee);
}

function modeLabel(mode: SlotMode) {
  return mode === "ONLINE" ? "Telehealth" : "In-person";
}

function FieldError({ children }: { children?: string }) {
  if (!children) return null;
  return <p className="mt-1.5 text-xs text-rose-600 dark:text-rose-400">{children}</p>;
}

export default function SpecialistSlotManagementPage() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = useSession();
  const sessionUser = session?.user;
  const doctorId = sessionUser?.role === "OPERATOR" ? sessionUser.id : "";
  const doctorName = sessionUser?.name?.trim() || "Specialist";
  const clinicAffiliation =
    sessionUser?.clinicAffiliation?.trim() || "Clinic affiliation not provided";
  const doctorMetadata = useMemo(
    () => ({ id: doctorId, name: doctorName, clinic: clinicAffiliation }),
    [doctorId, doctorName, clinicAffiliation],
  );

  const [slots, setSlots] = useState<ConsultationSlot[]>([]);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [completedRequest, setCompletedRequest] = useState({
    doctorId: "",
    attempt: -1,
  });
  const [loadError, setLoadError] = useState<SlotLoadError | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [slotToEdit, setSlotToEdit] = useState<ConsultationSlot | null>(null);
  const [isCheckingSlotAccess, setIsCheckingSlotAccess] = useState(false);
  const [slotToDelete, setSlotToDelete] = useState<ConsultationSlot | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [updatingSlotId, setUpdatingSlotId] = useState("");
  const [filters, setFilters] = useState<SlotFilters>({
    date: "",
    mode: "ALL",
    status: "ALL",
  });

  const {
    register,
    handleSubmit,
    reset,
    control,
    setError,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<SlotFormValues>({
    resolver: zodResolver(slotFormSchema),
    defaultValues: getDefaultValues(),
  });

  const watchedDate = useWatch({ control, name: "date" });
  const watchedStartTime = useWatch({ control, name: "startTime" });
  const watchedEndTime = useWatch({ control, name: "endTime" });

  useEffect(() => {
    if (sessionPending || !doctorMetadata.id) return;

    let active = true;

    void fetchDoctorSlots(doctorMetadata)
      .then((loadedSlots) => {
        if (!active) return;
        setSlots(loadedSlots);
        setLoadError(null);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setSlots([]);
        setLoadError(getSlotLoadError(error));
      })
      .finally(() => {
        if (active) {
          setCompletedRequest({
            doctorId: doctorMetadata.id,
            attempt: loadAttempt,
          });
        }
      });

    return () => {
      active = false;
    };
  }, [doctorMetadata, loadAttempt, sessionPending]);

  const collisionWarning = useMemo(() => {
    if (
      !watchedDate ||
      !watchedStartTime ||
      !watchedEndTime ||
      watchedStartTime >= watchedEndTime
    ) {
      return "";
    }

    const start = timeToMinutes(watchedStartTime);
    const end = timeToMinutes(watchedEndTime);
    const collides = slots.some((slot) => {
      const status = getSlotStatus(slot);
      if (
        slot.id === slotToEdit?.id ||
        slot.date !== watchedDate ||
        status === "EXPIRED"
      ) {
        return false;
      }

      return (
        start < timeToMinutes(slot.endTime) &&
        end > timeToMinutes(slot.startTime)
      );
    });

    return collides
      ? "This time overlaps an active consultation slot."
      : "";
  }, [slotToEdit?.id, slots, watchedDate, watchedEndTime, watchedStartTime]);

  const visibleSlots = useMemo(() => {
    const now = getDhakaDateTime();
    return slots
      .filter((slot) => {
        const status = getSlotStatus(slot);
        return (
          (!filters.date || slot.date === filters.date) &&
          (filters.mode === "ALL" || slot.mode === filters.mode) &&
          (filters.status === "ALL" || status === filters.status)
        );
      })
      .sort((left, right) => {
        const leftExpired = isSlotExpired(left, now);
        const rightExpired = isSlotExpired(right, now);
        if (leftExpired !== rightExpired) return leftExpired ? 1 : -1;

        const leftKey = `${left.date}T${left.startTime}`;
        const rightKey = `${right.date}T${right.startTime}`;
        return leftExpired
          ? rightKey.localeCompare(leftKey)
          : leftKey.localeCompare(rightKey);
      });
  }, [filters, slots]);

  const counts = useMemo(
    () =>
      slots.reduce(
        (result, slot) => {
          result.total += 1;
          const status = getSlotStatus(slot);
          if (status === "AVAILABLE") result.available += 1;
          if (status === "BOOKED") result.booked += 1;
          return result;
        },
        { total: 0, available: 0, booked: 0 },
      ),
    [slots],
  );

  async function refreshLiveSlots() {
    try {
      const loadedSlots = await fetchDoctorSlots(doctorMetadata);
      setSlots(loadedSlots);
      setLoadError(null);
    } catch (error) {
      setSlots([]);
      setLoadError(getSlotLoadError(error));
      throw error;
    }
  }

  async function openCreateSlotDialog() {
    setIsCheckingSlotAccess(true);
    try {
      const profileResponse = await apiFetch("/api/users/me");
      const profile: unknown = await profileResponse.json();
      if (!profileResponse.ok) {
        const message =
          isRecord(profile) && typeof profile.message === "string"
            ? profile.message
            : `Could not verify your profile (HTTP ${profileResponse.status}).`;
        throw new Error(message);
      }

      const completeness = checkProfileCompleteness(profile);
      if (!completeness.isComplete) {
        toast.warning(
          "Profile Incomplete! Please complete your medical bio and BMDC registration before creating slots.",
          {
            description: `Missing: ${completeness.missingFields.join(", ")}`,
            action: {
              label: "Complete profile",
              onClick: () => router.push("/dashboard/operator/profile"),
            },
          },
        );
        return;
      }

      const accessResponse = await apiFetch("/api/slots/access");
      const accessPayload: unknown = await accessResponse.json();
      if (!accessResponse.ok) {
        const message =
          isRecord(accessPayload) && typeof accessPayload.message === "string"
            ? accessPayload.message
            : `Could not verify your slot access (HTTP ${accessResponse.status}).`;
        throw new Error(
          message,
        );
      }
      if (
        !accessPayload ||
        typeof accessPayload !== "object" ||
        !("verificationStatus" in accessPayload)
      ) {
        throw new Error("Slot access service returned an invalid response.");
      }
      if ("isSuspended" in accessPayload && accessPayload.isSuspended === true) {
        toast.error(
          "Your specialist account is suspended. Contact an administrator.",
        );
        return;
      }
      if (accessPayload.verificationStatus !== "APPROVED") {
        if (accessPayload.verificationStatus === "NOT_SUBMITTED") {
          toast.info(
            "Submit your profile for Admin verification before creating slots.",
            {
              action: {
                label: "Open profile",
                onClick: () => router.push("/dashboard/operator/profile"),
              },
            },
          );
        } else if (accessPayload.verificationStatus === "REJECTED") {
          toast.error(
            "Your verification was not approved. Update your profile and resubmit it for review.",
            {
              action: {
                label: "Open profile",
                onClick: () => router.push("/dashboard/operator/profile"),
              },
            },
          );
        } else {
          toast.info(
            "Account Under Review! Your BMDC credentials are being verified by Admin. You will receive a notification once approved.",
          );
        }
        return;
      }

      setSlotToEdit(null);
      reset(getDefaultValues());
      setIsCreateOpen(true);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not verify your profile and slot access.",
      );
    } finally {
      setIsCheckingSlotAccess(false);
    }
  }

  function closeSlotForm() {
    setIsCreateOpen(false);
    setSlotToEdit(null);
    reset(getDefaultValues());
  }

  function openEditSlot(slot: ConsultationSlot) {
    if (slot.bookedCount > 0) {
      toast.error("A slot with existing bookings cannot be edited.");
      return;
    }

    setIsCreateOpen(false);
    setSlotToEdit(slot);
    reset({
      date: slot.date,
      startTime: slot.startTime,
      endTime: slot.endTime,
      fee: String(slot.fee),
      currency: slot.currency ?? "USD",
      mode: slot.mode,
      capacity: String(slot.capacity),
    });
  }

  async function saveSlot(values: SlotFormValues) {
    if (collisionWarning) {
      setError("startTime", {
        type: "manual",
        message: collisionWarning,
      });
      toast.error(collisionWarning);
      return;
    }

    clearErrors("startTime");
    const newSlotDetails = {
      date: values.date,
      startTime: values.startTime,
      endTime: values.endTime,
      fee: Number(values.fee),
      currency: values.currency,
      mode: values.mode,
      capacity: Number(values.capacity),
    };

    try {
      const response = await apiFetch(
        slotToEdit
          ? `/api/slots/${encodeURIComponent(slotToEdit.id)}/schedule`
          : "/api/slots",
        {
          method: slotToEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(newSlotDetails),
        },
      );

      if (!response.ok) {
        throw new Error(
          await getApiError(
            response,
            slotToEdit ? "Could not update slot" : "Could not create slot",
          ),
        );
      }
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : slotToEdit
          ? "Could not update the slot."
          : "Could not create the slot.";
      toast.error(message);
      return;
    }

    const wasEditing = Boolean(slotToEdit);
    toast.success(wasEditing ? "Consultation slot updated." : "Slot created successfully!");
    closeSlotForm();
    try {
      await refreshLiveSlots();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not refresh the slot list.";
      setLoadError(getSlotLoadError(error));
      toast.error(
        `Slot was ${wasEditing ? "updated" : "created"}, but the list could not be refreshed: ${message}`,
      );
    }
  }

  function requestDeleteSlot(slot: ConsultationSlot) {
    if (slot.bookedCount > 0) {
      toast.warning("Booked or completed slots cannot be deleted.");
      return;
    }
    setSlotToDelete(slot);
  }

  async function deleteSlot() {
    if (!slotToDelete) return;
    if (slotToDelete.bookedCount > 0) {
      toast.warning("Booked or completed slots cannot be deleted.");
      setSlotToDelete(null);
      return;
    }

    setIsDeleting(true);
    try {
      const response = await apiFetch(
        `/api/slots/${encodeURIComponent(slotToDelete.id)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        throw new Error(await getApiError(response, "Could not delete slot"));
      }
      setSlotToDelete(null);
      toast.success("Slot deleted successfully");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not delete this slot.",
      );
      return;
    } finally {
      setIsDeleting(false);
    }

    try {
      await refreshLiveSlots();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not refresh the slot list.";
      toast.error(`Slot deleted, but the list could not be refreshed: ${message}`);
    }
  }

  async function toggleAvailability(slot: ConsultationSlot, checked: boolean) {
    if (isSlotExpired(slot)) {
      toast.warning("Expired slots cannot be activated.");
      return;
    }

    if (slot.bookedCount > 0) {
      toast.warning(
        "This slot is already booked and cannot be paused or edited.",
      );
      return;
    }

    if (updatingSlotId === slot.id) return;

    const previousStatus = slot.isAvailable;
    setUpdatingSlotId(slot.id);
    setSlots((current) =>
      current.map((item) =>
        item.id === slot.id ? { ...item, isAvailable: checked } : item,
      ),
    );

    try {
      const response = await apiFetch(
        `/api/slots/${encodeURIComponent(slot.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isAvailable: checked }),
        },
      );
      if (!response.ok) {
        throw new Error(
          await getApiError(response, "Could not update availability"),
        );
      }
      toast.success(checked ? "Slot activated" : "Slot paused");
    } catch (error) {
      setSlots((current) =>
        current.map((item) =>
          item.id === slot.id
            ? { ...item, isAvailable: previousStatus }
            : item,
        ),
      );
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not update slot availability.",
      );
      setUpdatingSlotId("");
      return;
    }

    try {
      await refreshLiveSlots();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Could not refresh the slot list.";
      toast.error(`Availability updated, but the list could not be refreshed: ${message}`);
    } finally {
      setUpdatingSlotId("");
    }
  }

  const today = dhakaDateAfterDays(0);
  const showInitialSkeleton =
    sessionPending ||
    (Boolean(doctorMetadata.id) &&
      (completedRequest.doctorId !== doctorMetadata.id ||
        completedRequest.attempt !== loadAttempt));
  const sessionError =
    !sessionPending && !doctorMetadata.id
      ? "An active operator account is required to manage slots."
      : "";

  return (
    <div className="mx-auto w-full max-w-[1440px] space-y-6">
      <motion.header
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end"
      >
        <div>
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            Specialist workspace
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 sm:text-3xl">
            Slot management
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">
            Create and manage your consultation availability with collision
            checks before every booking window goes live.
          </p>
        </div>
        <Button
          type="button"
          size="lg"
          disabled={
            !doctorMetadata.id ||
            showInitialSkeleton ||
            Boolean(loadError) ||
            isCheckingSlotAccess
          }
          onClick={() => void openCreateSlotDialog()}
          className="h-11 gap-2 rounded-xl bg-teal-700 px-4 text-white shadow-lg shadow-teal-900/10 hover:bg-teal-600 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
        >
          {isCheckingSlotAccess ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <Plus className="size-4" aria-hidden="true" />
          )}
          {isCheckingSlotAccess ? "Checking profile..." : "Create Consultation Slot"}
        </Button>
      </motion.header>

      <Card className="border border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/65">
        <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-300">
              <Stethoscope className="size-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                {doctorName}
              </p>
              <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-slate-500 dark:text-slate-400">
                <MapPin className="size-3.5 shrink-0" aria-hidden="true" />
                {clinicAffiliation}
              </p>
            </div>
          </div>
          <Badge
            variant="outline"
            className="w-fit border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200"
          >
            Identity from signed session
          </Badge>
        </CardContent>
      </Card>

      {sessionError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200"
        >
          <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <p>{sessionError}</p>
        </div>
      )}

      {loadError && !showInitialSkeleton && (
        <Card
          role="alert"
          className="border border-rose-200 bg-rose-50/80 shadow-sm dark:border-rose-400/20 dark:bg-rose-500/5"
        >
          <CardContent className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
                <AlertCircle className="size-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-rose-900 dark:text-rose-200">
                  {loadError.title}
                </p>
                <p className="mt-1 break-words text-sm text-rose-800 dark:text-rose-200/80">
                  {loadError.message}
                </p>
                <p className="mt-2 text-xs text-rose-700/80 dark:text-rose-200/60">
                  Only database-backed slots are shown. No sample data is used.
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              disabled={showInitialSkeleton}
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
              className="shrink-0 border-rose-300 bg-white text-rose-800 hover:bg-rose-100 dark:border-rose-400/30 dark:bg-slate-950 dark:text-rose-200 dark:hover:bg-rose-500/10"
            >
              <RefreshCw className="mr-2 size-4" aria-hidden="true" />
              Retry connection
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          {
            label: "Total slots",
            value: counts.total,
            Icon: CalendarDays,
            accent: "text-slate-700 dark:text-slate-200",
          },
          {
            label: "Available",
            value: counts.available,
            Icon: Check,
            accent: "text-emerald-700 dark:text-emerald-300",
          },
          {
            label: "Booked",
            value: counts.booked,
            Icon: Clock3,
            accent: "text-violet-700 dark:text-violet-300",
          },
        ].map(({ label, value, Icon, accent }, index) => (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.04, duration: 0.2 }}
          >
            <Card className="border border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/65">
              <CardContent className="flex items-center justify-between p-5">
                <div>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {label}
                  </p>
                  <p className={`mt-2 text-3xl font-semibold tracking-tight ${accent}`}>
                    {showInitialSkeleton ? (
                      <Skeleton className="h-9 w-12" />
                    ) : sessionError || loadError ? (
                      "—"
                    ) : (
                      value
                    )}
                  </p>
                </div>
                <div className="flex size-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300">
                  <Icon className="size-5" aria-hidden="true" />
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      <Card className="border border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/65">
        <CardHeader className="gap-1 border-b border-slate-100 pb-4 dark:border-slate-800">
          <CardTitle className="text-base text-slate-900 dark:text-slate-100">
            Consultation schedule
          </CardTitle>
          <CardDescription className="text-slate-500 dark:text-slate-400">
            Filter by date, appointment mode, or availability status.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              Date
              <Input
                type="date"
                value={filters.date}
                onChange={(event) =>
                  setFilters((current) => ({ ...current, date: event.target.value }))
                }
                aria-label="Filter slots by date"
              />
            </label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              Mode
              <Select
                value={filters.mode}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    mode: event.target.value as SlotFilters["mode"],
                  }))
                }
                aria-label="Filter slots by mode"
              >
                <option value="ALL">All modes</option>
                <option value="ONLINE">Telehealth</option>
                <option value="IN_PERSON">In-person clinic</option>
              </Select>
            </label>
            <label className="space-y-1.5 text-xs font-medium text-slate-600 dark:text-slate-300">
              Status
              <Select
                value={filters.status}
                onChange={(event) =>
                  setFilters((current) => ({
                    ...current,
                    status: event.target.value as SlotFilters["status"],
                  }))
                }
                aria-label="Filter slots by status"
              >
                <option value="ALL">All statuses</option>
                <option value="AVAILABLE">Available</option>
                <option value="BOOKED">Booked</option>
                <option value="EXPIRED">Expired</option>
                <option value="UNAVAILABLE">Paused</option>
              </Select>
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {showInitialSkeleton
                ? "Loading slots…"
                : sessionError
                  ? "Unable to load slots"
                : loadError
                  ? "Live slots unavailable"
                  : `${visibleSlots.length} ${visibleSlots.length === 1 ? "slot" : "slots"} shown`}
            </p>
          </div>

          {showInitialSkeleton ? (
            <div className="space-y-3" aria-label="Loading consultation slots">
              {Array.from({ length: 5 }, (_, index) => (
                <Skeleton key={index} className="h-14 w-full" />
              ))}
            </div>
          ) : sessionError || loadError ? null : visibleSlots.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 px-4 py-12 text-center dark:border-slate-700">
              <CalendarDays className="mx-auto size-8 text-slate-400" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-slate-800 dark:text-slate-200">
                {slots.length === 0
                  ? "No consultation slots yet."
                  : "No consultation slots match these filters."}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {slots.length === 0
                  ? "Create a slot to publish your real availability."
                  : "Adjust your filters or create a new slot."}
              </p>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="hover:bg-transparent dark:hover:bg-transparent">
                  <TableHead>Date &amp; day</TableHead>
                  <TableHead>Time window</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Fee</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Availability</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleSlots.map((slot) => {
                  const status = getSlotStatus(slot);
                  const date = formatDate(slot.date);
                  const isExpired = status === "EXPIRED";
                  const isSwitchOn = !isExpired && slot.isAvailable;
                  const switchLabel = isExpired
                    ? `Expired slot on ${date.date} at ${formatTime(slot.startTime)} cannot be activated`
                    : `Make ${date.date} ${formatTime(slot.startTime)} slot ${slot.isAvailable ? "unavailable" : "available"}`;

                  return (
                    <TableRow
                      key={slot.id}
                      className={
                        isExpired
                          ? "bg-slate-50/70 opacity-60 dark:bg-slate-900/30"
                          : undefined
                      }
                    >
                      <TableCell className="min-w-40">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {date.date}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {date.day}
                        </p>
                      </TableCell>
                      <TableCell className="min-w-44">
                        <span className="font-medium text-slate-800 dark:text-slate-200">
                          {formatTime(slot.startTime)} – {formatTime(slot.endTime)}
                        </span>
                        <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">
                          {slot.bookedCount}/{slot.capacity} patients
                        </span>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            slot.mode === "ONLINE"
                              ? "border-cyan-500/25 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300"
                              : "border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          }
                        >
                          {slot.mode === "ONLINE" ? (
                            <Video className="mr-1 size-3" aria-hidden="true" />
                          ) : (
                            <MapPin className="mr-1 size-3" aria-hidden="true" />
                          )}
                          {modeLabel(slot.mode)}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-semibold text-slate-800 dark:text-slate-200">
                        {formatFee(slot.fee, slot.currency)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={statusStyles[status]}
                        >
                          {status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Switch
                            checked={isSwitchOn}
                            disabled={updatingSlotId === slot.id}
                            onCheckedChange={(checked) =>
                              void toggleAvailability(slot, checked)
                            }
                            aria-label={switchLabel}
                          />
                          <span className="hidden text-xs text-slate-500 dark:text-slate-400 xl:inline">
                            {isSwitchOn ? "On" : "Off"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Edit slot on ${date.date} at ${formatTime(slot.startTime)}`}
                            disabled={slot.bookedCount > 0}
                            onClick={() => openEditSlot(slot)}
                            className="text-slate-500 hover:bg-teal-50 hover:text-teal-700 dark:text-slate-400 dark:hover:bg-teal-500/10 dark:hover:text-teal-300"
                          >
                            <Pencil className="size-4" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Delete slot on ${date.date} at ${formatTime(slot.startTime)}`}
                            disabled={isDeleting && slotToDelete?.id === slot.id}
                            onClick={() => requestDeleteSlot(slot)}
                            className="text-slate-500 hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
                          >
                            <Trash2 className="size-4" aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={isCreateOpen || Boolean(slotToEdit)}
        onOpenChange={(open) => {
          if (!open) closeSlotForm();
        }}
      >
        <DialogContent className="max-w-2xl">
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <DialogTitle>
                {slotToEdit ? "Edit consultation slot" : "Create consultation slot"}
              </DialogTitle>
              <DialogDescription className="mt-1">
                Slot ownership is attached from your signed session token.
              </DialogDescription>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Close slot form"
              onClick={closeSlotForm}
              className="shrink-0 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <X className="size-4" aria-hidden="true" />
            </Button>
          </div>

          <div className="mb-5 rounded-xl border border-teal-200 bg-teal-50/80 p-3 text-xs text-teal-900 dark:border-teal-400/20 dark:bg-teal-400/5 dark:text-teal-200">
            <p className="font-semibold">{doctorName}</p>
            <p className="mt-0.5 flex items-center gap-1 opacity-80">
              <MapPin className="size-3.5" aria-hidden="true" />
              {clinicAffiliation}
            </p>
          </div>

          <form
            onSubmit={handleSubmit(saveSlot)}
            className="space-y-4"
            noValidate
          >
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 sm:col-span-3">
                Consultation date
                <Input
                  type="date"
                  min={today}
                  aria-invalid={Boolean(errors.date)}
                  {...register("date")}
                />
                <FieldError>{errors.date?.message}</FieldError>
              </label>

              <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                Start time
                <Input
                  type="time"
                  step={900}
                  aria-invalid={Boolean(errors.startTime)}
                  {...register("startTime")}
                  onChange={(event) => {
                    register("startTime").onChange(event);
                    clearErrors("startTime");
                  }}
                />
                <FieldError>{errors.startTime?.message}</FieldError>
              </label>
              <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                End time
                <Input
                  type="time"
                  step={900}
                  aria-invalid={Boolean(errors.endTime)}
                  {...register("endTime")}
                />
                <FieldError>{errors.endTime?.message}</FieldError>
              </label>
              <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                Patient capacity
                <Input
                  type="number"
                  min={1}
                  max={100}
                  step={1}
                  inputMode="numeric"
                  aria-invalid={Boolean(errors.capacity)}
                  {...register("capacity")}
                />
                <FieldError>{errors.capacity?.message}</FieldError>
              </label>
            </div>

            {collisionWarning && (
              <p
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2.5 text-xs text-rose-800 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-200"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {collisionWarning}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                Consultation fee
                <div className="flex gap-2">
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    inputMode="decimal"
                    aria-label="Consultation fee amount"
                    aria-invalid={Boolean(errors.fee)}
                    {...register("fee")}
                  />
                  <Select
                    className="w-28 shrink-0"
                    aria-label="Fee currency"
                    {...register("currency")}
                  >
                    <option value="USD">USD $</option>
                  </Select>
                </div>
                <FieldError>{errors.fee?.message}</FieldError>
              </label>

              <label className="space-y-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                Consultation mode
                <Select aria-invalid={Boolean(errors.mode)} {...register("mode")}>
                  <option value="ONLINE">Online telehealth</option>
                  <option value="IN_PERSON">In-person clinic visit</option>
                </Select>
                <FieldError>{errors.mode?.message}</FieldError>
              </label>
            </div>

            <div className="flex flex-col-reverse justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-800 sm:flex-row">
              <Button
                type="button"
                variant="outline"
                onClick={closeSlotForm}
                className="rounded-xl"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={isSubmitting || Boolean(collisionWarning)}
                className="gap-2 rounded-xl bg-teal-700 text-white hover:bg-teal-600 dark:bg-teal-500 dark:text-slate-950 dark:hover:bg-teal-400"
              >
                {isSubmitting ? (
                  <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Plus className="size-4" aria-hidden="true" />
                )}
                {isSubmitting
                  ? slotToEdit
                    ? "Saving changes…"
                    : "Creating slot…"
                  : slotToEdit
                    ? "Save changes"
                    : "Create slot"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(slotToDelete)}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setSlotToDelete(null);
        }}
      >
        <DialogContent className="max-w-md">
          <div className="mb-4 flex size-11 items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-400/20 dark:bg-rose-500/10 dark:text-rose-300">
            <Trash2 className="size-5" aria-hidden="true" />
          </div>
          <DialogTitle>Delete this consultation slot?</DialogTitle>
          <DialogDescription className="mt-2">
            {slotToDelete
              ? `${formatDate(slotToDelete.date).date}, ${formatTime(slotToDelete.startTime)}–${formatTime(slotToDelete.endTime)}. This action cannot be undone.`
              : "This action cannot be undone."}
          </DialogDescription>
          <div className="mt-6 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={isDeleting}
              onClick={() => setSlotToDelete(null)}
              className="rounded-xl"
            >
              Keep slot
            </Button>
            <Button
              type="button"
              disabled={isDeleting}
              onClick={() => void deleteSlot()}
              className="gap-2 rounded-xl bg-rose-700 text-white hover:bg-rose-600"
            >
              {isDeleting && (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              )}
              Delete slot
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
