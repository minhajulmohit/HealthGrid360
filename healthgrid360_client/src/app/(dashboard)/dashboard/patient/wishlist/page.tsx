"use client";

export const dynamic = "force-dynamic";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Heart, MapPin, Stethoscope } from "lucide-react";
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
import { DoctorWishlistButton } from "@/components/doctors/DoctorWishlistButton";
import { apiFetch } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import { publicDoctorSchema } from "@/lib/public-doctors";

const wishlistResponseSchema = z.object({
  savedDoctorIds: z.array(z.string()),
  doctors: z.array(publicDoctorSchema),
});

type SavedDoctor = z.infer<typeof publicDoctorSchema>;

async function getResponseError(response: Response) {
  const payload: unknown = await response.json().catch(() => null);
  if (
    typeof payload === "object" &&
    payload !== null &&
    "message" in payload &&
    typeof payload.message === "string"
  ) {
    return payload.message;
  }
  return `Could not load saved specialists (${response.status}).`;
}

function getDepartmentName(doctor: SavedDoctor) {
  const department = doctor.departmentId;
  return typeof department === "object" && department !== null
    ? department.name
    : "Medical specialist";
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

function SavedDoctorCard({
  doctor,
  onRemove,
}: {
  doctor: SavedDoctor;
  onRemove: (doctorId: string) => void;
}) {
  return (
    <Card className="overflow-hidden border-slate-200 bg-white/80 text-slate-900 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar size="lg" className="size-14 border border-slate-200 dark:border-slate-700">
            {doctor.avatarUrl && (
              <AvatarImage
                src={doctor.avatarUrl}
                alt={`${doctor.name} profile`}
                referrerPolicy="no-referrer"
              />
            )}
            <AvatarFallback className="bg-teal-50 font-semibold text-teal-800 dark:bg-teal-400/10 dark:text-teal-200">
              {getInitials(doctor.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0">
            <CardTitle className="truncate text-base">{doctor.name}</CardTitle>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
              <Stethoscope
                className="size-3.5 shrink-0 text-teal-700 dark:text-teal-300"
                aria-hidden="true"
              />
              <span className="truncate">{getDepartmentName(doctor)}</span>
            </p>
          </div>
        </div>
        <DoctorWishlistButton
          doctorId={doctor._id}
          doctorName={doctor.name}
          onSavedChange={(saved) => {
            if (!saved) onRemove(doctor._id);
          }}
        />
      </CardHeader>

      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {doctor.qualifications.slice(0, 3).map((qualification) => (
            <Badge
              key={qualification}
              variant="outline"
              className="border-slate-200 text-slate-600 dark:border-slate-700 dark:text-slate-300"
            >
              {qualification}
            </Badge>
          ))}
          {typeof doctor.rating === "number" && doctor.rating > 0 && (
            <Badge className="border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200">
              ★ {doctor.rating.toFixed(1)}
            </Badge>
          )}
        </div>
        {doctor.location && (
          <p className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
            <MapPin className="size-4 shrink-0" aria-hidden="true" />
            <span className="truncate">{doctor.location}</span>
          </p>
        )}
        <Button
          render={<Link href={`/doctors/${encodeURIComponent(doctor._id)}`} />}
          className="w-full gap-2 bg-teal-700 text-white hover:bg-teal-600 dark:bg-teal-600 dark:hover:bg-teal-500"
        >
          View specialist
          <ArrowRight className="size-4" aria-hidden="true" />
        </Button>
      </CardContent>
    </Card>
  );
}

export default function PatientWishlistPage() {
  const { data: session, isPending: sessionPending } = useSession();
  const [doctors, setDoctors] = useState<SavedDoctor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (sessionPending || session?.user.role !== "PATIENT") return;

    const controller = new AbortController();
    async function loadWishlist() {
      try {
        const response = await apiFetch("/api/patient/wishlist", {
          signal: controller.signal,
          cache: "no-store",
        });
        if (!response.ok) throw new Error(await getResponseError(response));

        const payload: unknown = await response.json();
        const parsed = wishlistResponseSchema.safeParse(payload);
        if (!parsed.success) {
          throw new Error("The wishlist service returned an unexpected response.");
        }
        setDoctors(parsed.data.doctors);
      } catch (error) {
        if (!controller.signal.aborted) {
          setErrorMessage(
            error instanceof Error
              ? error.message
              : "Unable to load saved specialists.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    void loadWishlist();
    return () => controller.abort();
  }, [retry, session?.user.role, sessionPending]);

  if (sessionPending) {
    return (
      <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div role="status" className="text-sm text-slate-500">
          Loading your saved specialists…
        </div>
      </main>
    );
  }

  if (session?.user.role !== "PATIENT") {
    return (
      <main className="mx-auto w-full max-w-3xl px-4 py-12 sm:px-6">
        <Card className="border-slate-200 bg-white/80 dark:border-slate-800 dark:bg-slate-900/60">
          <CardContent className="flex flex-col items-center gap-4 py-10 text-center">
            <Heart className="size-8 text-rose-500" aria-hidden="true" />
            <h1 className="text-xl font-semibold">Saved Specialists</h1>
            <p className="text-sm text-slate-500">
              Sign in with a patient account to manage your saved doctors.
            </p>
            <Button render={<Link href="/login" />}>Sign in</Button>
          </CardContent>
        </Card>
      </main>
    );
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">
            Patient dashboard
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
            Saved Specialists
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Doctors you saved for easier access when booking care.
          </p>
        </div>
        {!isLoading && !errorMessage && (
          <Badge variant="outline">{doctors.length} saved</Badge>
        )}
      </header>

      {errorMessage && (
        <Card className="border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-100">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 py-5">
            <p role="alert" className="text-sm">
              {errorMessage}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setErrorMessage(null);
                setIsLoading(true);
                setRetry((current) => current + 1);
              }}
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      )}

      {isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <Card
              key={item}
              aria-hidden="true"
              className="h-56 animate-pulse border-slate-200 bg-white/70 dark:border-slate-800 dark:bg-slate-900/50"
            />
          ))}
        </div>
      ) : !errorMessage && doctors.length === 0 ? (
        <Card className="border-dashed border-slate-300 bg-white/60 dark:border-slate-700 dark:bg-slate-900/40">
          <CardContent className="flex flex-col items-center gap-3 py-12 text-center">
            <Heart className="size-8 text-rose-400" aria-hidden="true" />
            <h2 className="font-semibold text-slate-900 dark:text-white">
              No saved specialists yet
            </h2>
            <p className="max-w-md text-sm text-slate-500 dark:text-slate-400">
              Save a doctor from the directory or a featured specialist card to
              find them here later.
            </p>
            <Button render={<Link href="/doctors" />}>
              Browse doctors
              <ArrowRight className="size-4" aria-hidden="true" />
            </Button>
          </CardContent>
        </Card>
      ) : (
        !errorMessage && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {doctors.map((doctor) => (
              <SavedDoctorCard
                key={doctor._id}
                doctor={doctor}
                onRemove={(doctorId) =>
                  setDoctors((current) =>
                    current.filter((savedDoctor) => savedDoctor._id !== doctorId),
                  )
                }
              />
            ))}
          </div>
        )
      )}
    </main>
  );
}
