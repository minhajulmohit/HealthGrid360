"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  MapPin,
  Search,
  Stethoscope,
  Video,
  X,
} from "lucide-react";
import { z } from "zod";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiFetchError, apiFetchPublic } from "@/lib/api-client";
import { departmentListResponseSchema } from "@/lib/departments";
import {
  publicDoctorsResponseSchema,
  type PublicDoctor,
} from "@/lib/public-doctors";

type ConsultationFilter = "ALL" | "ONLINE" | "IN_PERSON";
type FeeFilter = "ALL" | "UNDER_500" | "500_1000" | "1000_PLUS";
type Department = z.infer<
  typeof departmentListResponseSchema
>["departments"][number];

const pageSize = 100;

function getErrorMessage(error: unknown) {
  if (error instanceof ApiFetchError) return error.message;
  return error instanceof Error
    ? error.message
    : "Unable to load the doctor directory.";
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

function getDepartmentName(doctor: PublicDoctor) {
  const department = doctor.departmentId;
  if (typeof department === "object" && department !== null) {
    return department.name;
  }
  return "Specialist";
}

function getDepartmentSlug(doctor: PublicDoctor) {
  const department = doctor.departmentId;
  if (typeof department === "object" && department !== null) {
    return department.slug || "";
  }
  return "";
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

function formatFee(fee: number) {
  return `৳${new Intl.NumberFormat("en-BD", {
    maximumFractionDigits: 2,
  }).format(fee)}`;
}

function DoctorCardSkeleton() {
  return (
    <Card className="overflow-hidden rounded-2xl border border-slate-200 bg-white/80 py-0 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
      <CardHeader className="flex flex-row items-center gap-4 p-5">
        <Skeleton className="size-16 shrink-0 rounded-full" />
        <div className="flex-1 space-y-2">
          <Skeleton className="h-4 w-40 max-w-full" />
          <Skeleton className="h-3 w-28 max-w-full" />
        </div>
      </CardHeader>
      <CardContent className="space-y-4 px-5 pb-5">
        <Skeleton className="h-12 w-full rounded-xl" />
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-10 w-full rounded-lg" />
      </CardContent>
    </Card>
  );
}

function DoctorCard({ doctor, index }: { doctor: PublicDoctor; index: number }) {
  const verified =
    doctor.verificationStatus === "APPROVED" || doctor.isVerified === true;
  const degreeSummary = doctor.qualifications.join(", ");

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, delay: Math.min(index * 0.025, 0.2) }}
      className="h-full"
    >
      <Card className="group h-full overflow-hidden rounded-2xl border border-slate-200 bg-white/80 py-0 text-slate-900 shadow-sm shadow-slate-900/5 backdrop-blur-xl transition duration-200 hover:-translate-y-0.5 hover:border-teal-500/40 hover:shadow-lg hover:shadow-teal-900/10 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100 dark:shadow-slate-950/20 dark:hover:shadow-teal-950/20">
        <CardHeader className="flex flex-row items-start justify-between gap-3 p-5 pb-3">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar size="lg" className="size-16 border border-slate-200 dark:border-slate-700">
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
              <CardTitle className="truncate text-base font-semibold">
                {doctor.name}
              </CardTitle>
              <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                <Stethoscope
                  className="size-3.5 shrink-0 text-teal-700 dark:text-teal-300"
                  aria-hidden="true"
                />
                <span className="truncate">{getDepartmentName(doctor)}</span>
              </p>
            </div>
          </div>
          {verified && (
            <Badge className="shrink-0 border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">
              <BadgeCheck aria-hidden="true" />
            BMDC verified
            </Badge>
          )}
        </CardHeader>

        <CardContent className="space-y-4 px-5 pb-5">
          <div className="flex flex-wrap gap-2">
            {degreeSummary ? (
              <Badge className="border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
                {degreeSummary}
              </Badge>
            ) : (
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Qualifications not listed
              </span>
            )}
            {typeof doctor.experienceYears === "number" && (
              <Badge className="border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-200">
                <Clock3 aria-hidden="true" />
                {doctor.experienceYears}{" "}
                {doctor.experienceYears === 1 ? "year" : "years"} experience
              </Badge>
            )}
          </div>

          {(doctor.location || doctor.clinicAffiliation) && (
            <p className="flex items-center gap-2 truncate text-xs text-slate-600 dark:text-slate-400">
              <MapPin
                className="size-3.5 shrink-0 text-slate-500 dark:text-slate-400"
                aria-hidden="true"
              />
              <span className="truncate">
                {[doctor.clinicAffiliation, doctor.location]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            </p>
          )}

          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
            <div>
              <p className="text-xs text-slate-600 dark:text-slate-400">Consultation fee</p>
              <p className="mt-1 text-lg font-semibold text-slate-900 dark:text-white">
                {formatFee(doctor.consultationFee)}
              </p>
            </div>
            <div
              className="flex flex-wrap justify-end gap-1.5"
              aria-label="Available consultation modes"
            >
              {doctor.availableModes.includes("ONLINE") && (
                <Badge className="border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-200">
                  <Video aria-hidden="true" />
                  Telehealth
                </Badge>
              )}
              {doctor.availableModes.includes("IN_PERSON") && (
                <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">
                  <Building2 aria-hidden="true" />
                  In-person
                </Badge>
              )}
              {doctor.availableModes.length === 0 && (
                <Badge className="border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-400">
                  <CalendarDays aria-hidden="true" />
                  No slots available
                </Badge>
              )}
            </div>
          </div>
        </CardContent>

        <CardFooter className="border-t border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/30">
          <Button
            type="button"
            render={<Link href={`/doctors/${encodeURIComponent(doctor._id)}`} />}
            className="w-full gap-2 whitespace-nowrap bg-teal-600 text-white shadow-sm shadow-teal-950/30 hover:bg-teal-500"
          >
            View Profile &amp; Book Slot
            <ArrowRight className="shrink-0" aria-hidden="true" />
          </Button>
        </CardFooter>
      </Card>
    </motion.div>
  );
}

export default function DoctorsCatalogPage() {
  const [doctors, setDoctors] = useState<PublicDoctor[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [totalDoctors, setTotalDoctors] = useState(0);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [department, setDepartment] = useState("ALL");
  const [consultationMode, setConsultationMode] =
    useState<ConsultationFilter>("ALL");
  const [feeRange, setFeeRange] = useState<FeeFilter>("ALL");
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [departmentError, setDepartmentError] = useState<string | null>(null);
  const [retryAttempt, setRetryAttempt] = useState(0);

  const loadDoctors = useCallback(
    async (skip: number, signal?: AbortSignal, append = false) => {
      setLoadError(null);
      if (append) setIsLoadingMore(true);
      else {
        setIsLoading(true);
      }

      const params = new URLSearchParams({
        skip: String(skip),
        limit: String(pageSize),
      });
      if (debouncedQuery) params.set("search", debouncedQuery);
      if (department !== "ALL") params.set("department", department);
      if (feeRange === "UNDER_500") params.set("maxFee", "499.99");
      if (feeRange === "500_1000") {
        params.set("minFee", "500");
        params.set("maxFee", "1000");
      }
      if (feeRange === "1000_PLUS") params.set("minFee", "1000");

      try {
        const response = await apiFetchPublic(
          `/api/doctors?${params.toString()}`,
          { signal },
        );
        if (!response.ok) {
          throw new Error(await responseError(response));
        }
        const payload: unknown = await response.json();
        const result = publicDoctorsResponseSchema.safeParse(payload);
        if (!result.success) {
          throw new Error("The doctors API returned an invalid response.");
        }
        if (signal?.aborted) return;

        setDoctors((current) =>
          append ? [...current, ...result.data.doctors] : result.data.doctors,
        );
        setTotalDoctors(result.data.pagination.total);
      } catch (error) {
        if (signal?.aborted) return;
        const message = getErrorMessage(error);
        if (append) {
          setLoadError(message);
        } else {
          setDoctors([]);
          setTotalDoctors(0);
          setLoadError(message);
        }
      } finally {
        if (!signal?.aborted) {
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [debouncedQuery, department, feeRange],
  );

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => void loadDoctors(0, controller.signal),
      0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadDoctors, retryAttempt]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const response = await apiFetchPublic("/api/departments", {
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new Error(await responseError(response));
        }
        const payload: unknown = await response.json();
        const result = departmentListResponseSchema.safeParse(payload);
        if (!result.success) {
          throw new Error("The department API returned an invalid response.");
        }
        if (!controller.signal.aborted) {
          setDepartments(result.data.departments);
          setDepartmentError(null);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setDepartmentError(getErrorMessage(error));
        }
      }
    }, 0);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [retryAttempt]);

  useEffect(() => {
    const timer = window.setTimeout(
      () => setDebouncedQuery(query.trim()),
      250,
    );
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const searchParams = new URLSearchParams(window.location.search);
      const requestedDepartment = searchParams
        .get("department")
        ?.trim()
        .toLocaleLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      if (requestedDepartment) setDepartment(requestedDepartment);
      const requestedQuery =
        searchParams.get("search")?.trim() || searchParams.get("q")?.trim();
      if (requestedQuery) setQuery(requestedQuery);
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);

  const filteredDoctors = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return doctors.filter((doctor) => {
      const searchableText = [
        doctor.name,
        getDepartmentName(doctor),
        doctor.bio || "",
        ...doctor.qualifications,
      ]
        .join(" ")
        .toLocaleLowerCase();
      const matchesSearch =
        !normalizedQuery || searchableText.includes(normalizedQuery);
      const matchesDepartment =
        department === "ALL" ||
        getDepartmentSlug(doctor) === department ||
        (typeof doctor.departmentId === "string" &&
          doctor.departmentId === department);
      const matchesMode =
        consultationMode === "ALL" ||
        doctor.availableModes.includes(consultationMode);
      const matchesFee =
        feeRange === "ALL" ||
        (feeRange === "UNDER_500" && doctor.consultationFee < 500) ||
        (feeRange === "500_1000" &&
          doctor.consultationFee >= 500 &&
          doctor.consultationFee <= 1000) ||
        (feeRange === "1000_PLUS" && doctor.consultationFee >= 1000);
      return (
        matchesSearch && matchesDepartment && matchesMode && matchesFee
      );
    });
  }, [consultationMode, department, doctors, feeRange, query]);

  const hasActiveFilters =
    query.trim() !== "" ||
    department !== "ALL" ||
    consultationMode !== "ALL" ||
    feeRange !== "ALL";
  const hasMoreDoctors = doctors.length < totalDoctors;

  function clearFilters() {
    setQuery("");
    setDepartment("ALL");
    setConsultationMode("ALL");
    setFeeRange("ALL");
  }

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto w-full max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <header className="relative overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-teal-50 via-white to-cyan-50 px-6 py-8 shadow-xl shadow-teal-900/5 dark:border-slate-800 dark:from-slate-950 dark:via-slate-900 dark:to-teal-950 dark:shadow-teal-950/20 sm:px-9 sm:py-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(to_right,rgba(148,163,184,.2)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,.2)_1px,transparent_1px)] [background-size:28px_28px]"
          />
          <div className="relative max-w-3xl">
            <Badge className="mb-4 border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
              <CheckCircle2 aria-hidden="true" />
              Verified care, made simple
            </Badge>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
              Find Verified Medical Specialists
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300 sm:text-base">
              Search trusted specialists by name, health concern, or specialty,
              then choose the consultation that works for you.
            </p>
            <div className="relative mt-6 max-w-2xl">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-teal-700 dark:text-slate-400"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Doctor name, disease, or specialty"
                aria-label="Search doctors by name, disease, or specialty"
                className="h-12 rounded-xl border-slate-200 bg-white pl-12 pr-11 text-slate-900 placeholder:text-slate-400 focus-visible:border-teal-500 focus-visible:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950/80 dark:text-white dark:placeholder:text-slate-500 dark:focus-visible:border-teal-400 dark:focus-visible:ring-teal-400/20"
              />
              {query && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Clear doctor search"
                  onClick={() => setQuery("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  <X aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>
        </header>

        <section aria-label="Filter doctors" className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold">Find your specialist</h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Refine by specialty, visit type, or consultation fee.
              </p>
            </div>
            {hasActiveFilters && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={clearFilters}
                className="text-teal-800 hover:bg-teal-50 hover:text-teal-900 dark:text-teal-300 dark:hover:bg-teal-400/10 dark:hover:text-teal-200"
              >
                Clear filters
              </Button>
            )}
          </div>

          <div className="grid gap-3 rounded-2xl border border-slate-200 bg-white/80 p-4 shadow-sm shadow-slate-900/5 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:shadow-none sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <label
                htmlFor="doctor-specialty"
                className="text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Specialty
              </label>
              <Select
                id="doctor-specialty"
                value={department}
                onChange={(event) => setDepartment(event.target.value)}
                className="border-slate-300 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100"
              >
                <option value="ALL">All specialties</option>
                {departments.map((item) => (
                  <option key={item._id} value={item.slug}>
                    {item.name}
                  </option>
                ))}
              </Select>
            </div>
            <div className="space-y-2">
              <label
                htmlFor="consultation-mode"
                className="text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Consultation mode
              </label>
              <Select
                id="consultation-mode"
                value={consultationMode}
                onChange={(event) =>
                  setConsultationMode(event.target.value as ConsultationFilter)
                }
                className="border-slate-300 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100"
              >
                <option value="ALL">All consultation modes</option>
                <option value="ONLINE">Telehealth video</option>
                <option value="IN_PERSON">In-person visit</option>
              </Select>
            </div>
            <div className="space-y-2">
              <label
                htmlFor="consultation-fee"
                className="text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Consultation fee
              </label>
              <Select
                id="consultation-fee"
                value={feeRange}
                onChange={(event) =>
                  setFeeRange(event.target.value as FeeFilter)
                }
                className="border-slate-300 bg-white text-slate-900 dark:border-slate-700 dark:bg-slate-950/60 dark:text-slate-100"
              >
                <option value="ALL">Any fee</option>
                <option value="UNDER_500">Under ৳500</option>
                <option value="500_1000">৳500 - ৳1000</option>
                <option value="1000_PLUS">৳1000+</option>
              </Select>
            </div>
          </div>
          {departmentError && (
            <p
              role="status"
              className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/5 dark:text-amber-200"
            >
              Specialty options could not be loaded: {departmentError}
            </p>
          )}
        </section>

        <section aria-label="Verified doctors" aria-live="polite">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {isLoading
                ? "Loading verified specialists..."
                : `${filteredDoctors.length} specialist${filteredDoctors.length === 1 ? "" : "s"} shown`}
              {!isLoading && hasMoreDoctors && ` · ${totalDoctors} total`}
            </p>
            {!isLoading && (
              <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">
                <BadgeCheck aria-hidden="true" />
                Verified profiles
              </Badge>
            )}
          </div>

          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, index) => (
                <DoctorCardSkeleton key={index} />
              ))}
            </div>
          ) : loadError && doctors.length === 0 ? (
            <Card className="rounded-2xl border border-rose-200 bg-rose-50 py-0 text-slate-900 dark:border-rose-400/25 dark:bg-slate-900/70 dark:text-slate-100">
              <CardContent
                role="alert"
                className="flex flex-col items-center px-6 py-12 text-center"
              >
                <Stethoscope
                  className="size-9 text-rose-600 dark:text-rose-300"
                  aria-hidden="true"
                />
                <h2 className="mt-4 text-lg font-semibold">
                  Specialists couldn&apos;t be loaded
                </h2>
                <p className="mt-2 max-w-lg text-sm text-rose-800 dark:text-slate-400">
                  {loadError}
                </p>
                <Button
                  type="button"
                  className="mt-5 bg-teal-600 text-white hover:bg-teal-500"
                  onClick={() => setRetryAttempt((attempt) => attempt + 1)}
                >
                  Try again
                </Button>
              </CardContent>
            </Card>
          ) : filteredDoctors.length === 0 ? (
            <Card className="rounded-2xl border border-slate-200 bg-white/80 py-0 text-slate-900 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100">
              <CardContent className="flex flex-col items-center px-6 py-14 text-center">
                <div className="flex size-14 items-center justify-center rounded-2xl border border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200">
                  <Search className="size-6" aria-hidden="true" />
                </div>
                <h2 className="mt-5 text-lg font-semibold">
                  {doctors.length === 0
                    ? "No verified specialists found"
                    : "No specialists match your search"}
                </h2>
                <p className="mt-2 max-w-md text-sm text-slate-600 dark:text-slate-400">
                  {doctors.length === 0
                    ? "Verified doctor profiles will appear here when specialists are available."
                    : "Try another name, health concern, specialty, or filter."}
                </p>
                {hasActiveFilters && (
                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      onClick={clearFilters}
                    >
                      Clear filters
                    </Button>
                    {hasMoreDoctors && (
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isLoadingMore}
                        onClick={() =>
                          void loadDoctors(doctors.length, undefined, true)
                        }
                        className="border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        {isLoadingMore ? (
                          <LoaderCircle
                            className="animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <ArrowRight aria-hidden="true" />
                        )}
                        {isLoadingMore ? "Loading specialists..." : "Load more"}
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          ) : (
            <>
              {loadError && (
                <p
                  role="status"
                  className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-400/20 dark:bg-amber-400/5 dark:text-amber-200"
                >
                  Could not load more specialists: {loadError}
                </p>
              )}
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <AnimatePresence mode="popLayout">
                  {filteredDoctors.map((doctor, index) => (
                    <DoctorCard
                      key={doctor._id}
                      doctor={doctor}
                      index={index}
                    />
                  ))}
                </AnimatePresence>
              </div>
              {hasMoreDoctors && (
                <div className="mt-7 flex justify-center">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isLoadingMore}
                    onClick={() =>
                      void loadDoctors(doctors.length, undefined, true)
                    }
                    className="border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {isLoadingMore ? (
                      <LoaderCircle
                        className="animate-spin"
                        aria-hidden="true"
                      />
                    ) : (
                      <ArrowRight aria-hidden="true" />
                    )}
                    {isLoadingMore ? "Loading specialists..." : "Load more"}
                  </Button>
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
