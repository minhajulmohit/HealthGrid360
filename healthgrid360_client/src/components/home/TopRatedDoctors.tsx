"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Star,
  Stethoscope,
  UsersRound,
  Video,
} from "lucide-react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { DoctorWishlistButton } from "@/components/doctors/DoctorWishlistButton";
import { ApiFetchError, apiFetchPublic } from "@/lib/api-client";
import {
  publicDoctorSchema,
  type PublicDoctor,
} from "@/lib/public-doctors";
import { formatCurrency } from "@/lib/utils/formatCurrency";

const topDoctorsResponseSchema = z.object({
  doctors: z.array(publicDoctorSchema),
});

function getErrorMessage(error: unknown) {
  if (error instanceof ApiFetchError) return error.message;
  return error instanceof Error ? error.message : "Unable to load specialists.";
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

function doctorDepartmentName(doctor: PublicDoctor) {
  return typeof doctor.departmentId === "object" && doctor.departmentId !== null
    ? doctor.departmentId.name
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

function formatFee(doctor: PublicDoctor) {
  return formatCurrency(doctor.consultationFee, {
    currency: doctor.currency,
  });
}

function getAverageRating(doctor: PublicDoctor) {
  return doctor.averageRating ?? doctor.rating ?? 0;
}

function TopDoctorCard({
  doctor,
  index,
  prefersReducedMotion,
}: {
  doctor: PublicDoctor;
  index: number;
  prefersReducedMotion: boolean;
}) {
  const hasAvailableSlots = doctor.availableModes.length > 0;
  const averageRating = getAverageRating(doctor);
  const hasRating =
    (doctor.reviewCount ?? 0) > 0 &&
    averageRating > 0;

  return (
    <motion.div
      initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.35, delay: index * 0.06 }}
      className="h-full"
    >
      <Card className="h-full rounded-2xl border border-slate-200 bg-white/80 py-0 text-slate-900 shadow-lg shadow-slate-900/5 backdrop-blur-xl transition duration-200 hover:-translate-y-1 hover:border-teal-400/50 hover:shadow-teal-900/10 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100 dark:shadow-slate-950/20 dark:hover:border-teal-400/30">
        <CardHeader className="flex flex-row items-start justify-between gap-3 p-5 pb-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative shrink-0 rounded-full border border-teal-200 p-0.5 dark:border-teal-400/30">
              <Avatar size="lg" className="size-14">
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
              <span
                role="img"
                aria-label={
                  hasAvailableSlots
                    ? "Currently has available appointment slots"
                    : "No available appointment slots currently listed"
                }
                className={`absolute bottom-0 right-0 size-3.5 rounded-full border-2 border-white dark:border-slate-900 ${
                  hasAvailableSlots ? "bg-emerald-500" : "bg-slate-400"
                }`}
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <CardTitle className="truncate text-base font-semibold">
                  {doctor.name}
                </CardTitle>
                <BadgeCheck
                  className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                  aria-label="BMDC verified"
                />
              </div>
              <p className="mt-1 truncate text-sm text-slate-600 dark:text-slate-400">
                {doctorDepartmentName(doctor)}
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            <DoctorWishlistButton
              doctorId={doctor._id}
              doctorName={doctor.name}
            />
            <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">
              <BadgeCheck aria-hidden="true" />
              BMDC
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 px-5 pb-5">
          <div className="flex min-h-7 flex-wrap items-center gap-2">
            {hasRating ? (
              <Badge className="border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-200">
                <Star
                  className="fill-amber-400 dark:fill-amber-300"
                  aria-hidden="true"
                />
                {averageRating.toFixed(1)} / 5 · {doctor.reviewCount}{" "}
                {doctor.reviewCount === 1 ? "Review" : "Reviews"}
              </Badge>
            ) : (
              <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">
                New Verified Specialist
              </Badge>
            )}
            {typeof doctor.experienceYears === "number" && (
              <Badge className="border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                <UsersRound aria-hidden="true" />
                {doctor.experienceYears}{" "}
                {doctor.experienceYears === 1 ? "year" : "years"} experience
              </Badge>
            )}
          </div>

          <div className="min-h-10">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Qualifications
            </p>
            <p className="mt-1 line-clamp-2 text-sm text-slate-700 dark:text-slate-300">
              {doctor.qualifications.length > 0
                ? doctor.qualifications.slice(0, 2).join(", ")
                : "Qualifications available on profile"}
            </p>
          </div>

          <div className="flex items-end justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Consultation fee
              </p>
              <p className="mt-1 text-lg font-semibold">
                {formatFee(doctor)}
              </p>
            </div>
            <div className="flex flex-wrap justify-end gap-1">
              {doctor.availableModes.includes("ONLINE") && (
                <Badge className="border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-200">
                  <Video aria-hidden="true" />
                  Telehealth Video
                </Badge>
              )}
              {doctor.availableModes.includes("IN_PERSON") && (
                <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">
                  <Building2 aria-hidden="true" />
                  In-Person
                </Badge>
              )}
            </div>
          </div>

          <Button
            type="button"
            render={<Link href={`/doctors/${doctor._id}`} />}
            className="w-full bg-teal-700 text-white hover:bg-teal-600 dark:bg-teal-600 dark:hover:bg-teal-500"
          >
            Book Consultation
            <ArrowRight aria-hidden="true" />
          </Button>
        </CardContent>
      </Card>
    </motion.div>
  );
}

function DoctorCardSkeleton() {
  return (
    <Card
      aria-hidden="true"
      className="rounded-2xl border border-slate-200 bg-white py-0 dark:border-slate-800 dark:bg-slate-900/60"
    >
      <CardHeader className="flex flex-row items-center gap-3 p-5">
        <Skeleton className="size-14 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-36 max-w-full" />
          <Skeleton className="h-3 w-24" />
        </div>
      </CardHeader>
      <CardContent className="space-y-4 px-5 pb-5">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-10 w-full rounded-lg" />
      </CardContent>
    </Card>
  );
}

export function TopRatedDoctors() {
  const [doctors, setDoctors] = useState<PublicDoctor[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [retry, setRetry] = useState(0);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsLoading(true);
      setError(null);
      try {
        let response = await apiFetchPublic(
          "/api/doctors/public?topRated=true&limit=6",
          { signal: controller.signal },
        );
        if (!response.ok) {
          const message = await responseError(response);
          if (!message.includes("params.id: Invalid identifier")) {
            throw new Error(message);
          }
          response = await apiFetchPublic("/api/doctors/top-rated", {
            signal: controller.signal,
          });
        }
        if (!response.ok) throw new Error(await responseError(response));
        const payload: unknown = await response.json();
        const result = topDoctorsResponseSchema.safeParse(payload);
        if (!result.success) {
          throw new Error("The verified specialists response was invalid.");
        }
        if (!controller.signal.aborted) {
          setDoctors(
            result.data.doctors.filter(
              (doctor) =>
                doctor.verificationStatus === "APPROVED" &&
                doctor.isVerified === true,
            ).sort(
              (left, right) =>
                getAverageRating(right) - getAverageRating(left),
            ).slice(0, 6),
          );
        }
      } catch (requestError) {
        if (!controller.signal.aborted) {
          setDoctors([]);
          setError(getErrorMessage(requestError));
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }, 0);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [retry]);

  return (
    <section
      aria-labelledby="top-rated-doctors-heading"
      className="bg-slate-50 py-16 text-slate-900 sm:py-20 dark:bg-slate-950 dark:text-slate-100"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">
              <BadgeCheck aria-hidden="true" />
              VERIFIED SPECIALISTS
            </Badge>
            <h2
              id="top-rated-doctors-heading"
              className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl"
            >
              Top-Rated Medical Specialists
            </h2>
            <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400 sm:text-base">
              Book appointments with highly reviewed and BMDC-verified doctors.
            </p>
          </div>
        </div>

        {error ? (
          <Card className="mt-8 border border-rose-200 bg-rose-50 py-0 text-slate-900 dark:border-rose-400/20 dark:bg-rose-400/5 dark:text-slate-100">
            <CardContent
              role="alert"
              className="flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-sm text-rose-800 dark:text-rose-200">
                Could not load verified specialists: {error}
              </p>
              <Button
                type="button"
                variant="outline"
                onClick={() => setRetry((value) => value + 1)}
                className="border-rose-300 bg-white text-rose-800 hover:bg-rose-100 dark:border-rose-300/20 dark:bg-transparent dark:text-rose-100 dark:hover:bg-rose-400/10"
              >
                Try again
              </Button>
            </CardContent>
          </Card>
        ) : isLoading ? (
          <div
            aria-label="Loading verified specialists"
            aria-busy="true"
            className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {Array.from({ length: 6 }, (_, index) => (
              <DoctorCardSkeleton key={index} />
            ))}
          </div>
        ) : doctors.length === 0 ? (
          <Card className="mt-8 border border-slate-200 bg-white/80 py-0 text-slate-900 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
            <CardContent className="flex flex-col items-center p-8 text-center">
              <Stethoscope
                className="size-8 text-slate-500 dark:text-slate-400"
                aria-hidden="true"
              />
              <p className="mt-3 font-medium">No Verified Doctors Found</p>
              <p className="mt-1 max-w-xl text-sm text-slate-600 dark:text-slate-400">
                Admins must approve doctor applications from the Admin Panel to
                display them here.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div
            className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
            aria-label="Verified medical specialists"
          >
            {doctors.map((doctor, index) => (
              <TopDoctorCard
                key={doctor._id}
                doctor={doctor}
                index={index}
                prefersReducedMotion={Boolean(prefersReducedMotion)}
              />
            ))}
          </div>
        )}
        <div className="mt-8 flex justify-center">
          <Button
            type="button"
            variant="outline"
            render={<Link href="/doctors" />}
            className="min-h-12 border-slate-300 bg-white px-6 text-slate-800 hover:border-teal-500/50 hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900/60 dark:text-slate-100 dark:hover:border-teal-400/40 dark:hover:bg-teal-400/5"
          >
            View All Medical Specialists
            <ArrowRight aria-hidden="true" />
          </Button>
        </div>
      </div>
    </section>
  );
}
