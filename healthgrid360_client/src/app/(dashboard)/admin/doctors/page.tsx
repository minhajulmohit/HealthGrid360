"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, LoaderCircle, RefreshCw, ShieldCheck } from "lucide-react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import { z } from "zod";

const departmentSchema = z.union([
  z.string(),
  z.object({ name: z.string() }).passthrough(),
]);

const pendingDoctorSchema = z
  .object({
    _id: z.string(),
    userId: z.string(),
    name: z.string(),
    email: z.string().email().nullable().optional(),
    departmentId: departmentSchema,
    qualifications: z.array(z.string()),
    experienceYears: z.number(),
    consultationFee: z.number(),
    location: z.string(),
    bmdcNumber: z.string().optional(),
    avatarUrl: z.string().url().optional(),
    createdAt: z.string().optional(),
  })
  .passthrough();

const pendingResponseSchema = z.object({
  doctors: z.array(pendingDoctorSchema),
});

type PendingDoctor = z.infer<typeof pendingDoctorSchema>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function responseError(response: Response, fallback: string) {
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body.message === "string") {
      return body.message;
    }
    if (isRecord(body) && typeof body.error === "string") {
      return body.error;
    }
  } catch {
    // Keep the HTTP status visible when the backend returns a non-JSON error.
  }
  return `${fallback} (HTTP ${response.status}).`;
}

async function requestPendingDoctors() {
  const response = await apiFetch("/api/doctors/verification/pending?limit=100");
  if (!response.ok) {
    throw new Error(
      await responseError(response, "Unable to load pending doctor profiles"),
    );
  }
  const payload: unknown = await response.json();
  const parsed = pendingResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error("The server returned an invalid pending-doctor response.");
  }
  return parsed.data.doctors;
}

function getDepartmentName(doctor: PendingDoctor) {
  return typeof doctor.departmentId === "string"
    ? doctor.departmentId
    : doctor.departmentId.name;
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

export default function DoctorVerificationPage() {
  const [doctors, setDoctors] = useState<PendingDoctor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingError, setLoadingError] = useState("");
  const [approvingId, setApprovingId] = useState<string | null>(null);

  const loadPendingDoctors = useCallback(async () => {
    setIsLoading(true);
    setLoadingError("");
    try {
      setDoctors(await requestPendingDoctors());
    } catch (error) {
      console.error("Loading pending doctor profiles failed", error);
      const message = error instanceof Error
        ? error.message
        : "Unable to load pending doctor profiles.";
      setLoadingError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void requestPendingDoctors()
      .then((pendingDoctors) => {
        if (active) setDoctors(pendingDoctors);
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.error("Loading pending doctor profiles failed", error);
        const message =
          error instanceof Error
            ? error.message
            : "Unable to load pending doctor profiles.";
        setLoadingError(message);
        toast.error(message);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function approveDoctor(doctor: PendingDoctor) {
    setApprovingId(doctor._id);
    try {
      const response = await apiFetch(
        `/api/doctors/${encodeURIComponent(doctor._id)}/verify`,
        { method: "PATCH" },
      );
      if (!response.ok) {
        throw new Error(
          await responseError(response, "Unable to approve this doctor"),
        );
      }
      setDoctors((current) =>
        current.filter((candidate) => candidate._id !== doctor._id),
      );
      toast.success(`${doctor.name}'s credentials have been approved.`);
    } catch (error) {
      console.error("Approving doctor credentials failed", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to approve this doctor. Please try again.",
      );
    } finally {
      setApprovingId(null);
    }
  }

  return (
    <section className="mx-auto max-w-6xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-teal-700 dark:text-teal-300">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Credential review
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
            Doctor verification
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            Review BMDC registration and medical profile details before granting
            consultation-slot access.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => void loadPendingDoctors()}
          disabled={isLoading}
          className="w-full sm:w-auto"
        >
          {isLoading ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="size-4" aria-hidden="true" />
          )}
          Refresh
        </Button>
      </header>

      <div className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/80 px-4 py-3 dark:border-amber-500/20 dark:bg-amber-500/5">
        <div>
          <p className="text-sm font-semibold text-amber-900 dark:text-amber-200">
            {isLoading ? "Checking verification queue..." : `${doctors.length} profiles awaiting review`}
          </p>
          <p className="mt-0.5 text-xs text-amber-800/80 dark:text-amber-200/70">
            Approved doctors receive a notification and can publish consultation slots.
          </p>
        </div>
        <Badge className="border-amber-300 bg-white text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
          Pending
        </Badge>
      </div>

      {isLoading ? (
        <div className="grid gap-4 lg:grid-cols-2" aria-label="Loading doctor profiles">
          {[0, 1, 2, 3].map((item) => (
            <Card key={item} className="border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <CardHeader className="flex flex-row items-center gap-4">
                <Skeleton className="size-12 rounded-full" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-36" />
                  <Skeleton className="h-3 w-48" />
                </div>
              </CardHeader>
              <CardContent className="space-y-3">
                <Skeleton className="h-16 w-full" />
                <Skeleton className="h-9 w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : loadingError ? (
        <Card className="border-rose-200 bg-white dark:border-rose-500/20 dark:bg-slate-900">
          <CardContent className="flex flex-col items-center gap-4 py-12 text-center">
            <p className="text-sm text-rose-700 dark:text-rose-300">{loadingError}</p>
            <Button type="button" onClick={() => void loadPendingDoctors()}>
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : doctors.length === 0 ? (
        <Card className="border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <CardContent className="flex flex-col items-center py-16 text-center">
            <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300">
              <Check className="size-6" aria-hidden="true" />
            </span>
            <h3 className="font-semibold text-slate-900 dark:text-slate-100">
              Verification queue is clear
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              New complete operator profiles will appear here for review.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {doctors.map((doctor) => (
            <Card
              key={doctor._id}
              className="border-slate-200 bg-white shadow-sm shadow-slate-200/40 dark:border-slate-800 dark:bg-slate-900 dark:shadow-black/10"
            >
              <CardHeader className="flex flex-row items-start gap-4">
                <Avatar className="size-12 shrink-0 ring-2 ring-teal-100 dark:ring-teal-500/20">
                  {doctor.avatarUrl ? (
                    <AvatarImage src={doctor.avatarUrl} alt="" />
                  ) : null}
                  <AvatarFallback className="bg-teal-50 font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-200">
                    {getInitials(doctor.name)}
                  </AvatarFallback>
                </Avatar>
                <div className="min-w-0 flex-1">
                  <CardTitle className="truncate text-base text-slate-900 dark:text-slate-100">
                    {doctor.name}
                  </CardTitle>
                  <CardDescription className="mt-1 truncate">
                    {doctor.email || "Email unavailable"} · {getDepartmentName(doctor)}
                  </CardDescription>
                </div>
                <Badge className="shrink-0 border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
                  Pending review
                </Badge>
              </CardHeader>
              <CardContent className="space-y-4">
                <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/60">
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">BMDC registration</dt>
                    <dd className="mt-1 break-all text-sm font-medium text-slate-900 dark:text-slate-100">
                      {doctor.bmdcNumber || "Not provided"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Experience</dt>
                    <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                      {doctor.experienceYears} years
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Consultation fee</dt>
                    <dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">
                      ৳{doctor.consultationFee.toLocaleString("en-BD")}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-xs text-slate-500 dark:text-slate-400">Clinic / location</dt>
                    <dd className="mt-1 truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                      {doctor.location}
                    </dd>
                  </div>
                </dl>

                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Degrees & qualifications
                  </p>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {doctor.qualifications.map((qualification) => (
                      <Badge
                        key={qualification}
                        variant="outline"
                        className="border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-300"
                      >
                        {qualification}
                      </Badge>
                    ))}
                  </div>
                </div>

                <Button
                  type="button"
                  onClick={() => void approveDoctor(doctor)}
                  disabled={approvingId !== null}
                  className="w-full bg-teal-700 text-white hover:bg-teal-600 dark:bg-teal-600 dark:hover:bg-teal-500"
                >
                  {approvingId === doctor._id ? (
                    <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="size-4" aria-hidden="true" />
                  )}
                  {approvingId === doctor._id ? "Approving..." : "Approve doctor"}
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  );
}
