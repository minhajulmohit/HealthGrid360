"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowRight,
  Baby,
  Brain,
  CalendarCheck,
  Bone,
  HeartPulse,
  ScanFace,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiFetchError, apiFetchPublic } from "@/lib/api-client";
import {
  departmentListResponseSchema,
  type MedicalDepartment,
} from "@/lib/departments";

const features = [
  {
    title: "BMDC License Verification",
    description:
      "Connect with specialists whose credentials are reviewed before they appear in the directory.",
    Icon: ShieldCheck,
    tone: "text-emerald-800 bg-emerald-50 border-emerald-200 dark:text-emerald-200 dark:bg-emerald-400/10 dark:border-emerald-400/20",
  },
  {
    title: "Anti-Collision Scheduling",
    description:
      "Live slot availability and capacity checks help prevent two patients from taking the same appointment.",
    Icon: CalendarCheck,
    tone: "text-cyan-800 bg-cyan-50 border-cyan-200 dark:text-cyan-200 dark:bg-cyan-400/10 dark:border-cyan-400/20",
  },
  {
    title: "Integrated AI Symptom Triage",
    description:
      "Get preliminary symptom guidance and a department suggestion before choosing your next care step.",
    Icon: Sparkles,
    tone: "text-violet-800 bg-violet-50 border-violet-200 dark:text-violet-200 dark:bg-violet-400/10 dark:border-violet-400/20",
  },
];

const specialtyVisuals: Record<
  string,
  { Icon: LucideIcon; color: string }
> = {
  cardiology: { Icon: HeartPulse, color: "text-rose-500 dark:text-rose-300" },
  dermatology: {
    Icon: ScanFace,
    color: "text-emerald-600 dark:text-emerald-300",
  },
  "general-medicine": {
    Icon: Stethoscope,
    color: "text-teal-600 dark:text-teal-300",
  },
  neurology: {
    Icon: Brain,
    color: "text-violet-600 dark:text-violet-300",
  },
  orthopedics: {
    Icon: Bone,
    color: "text-amber-600 dark:text-amber-300",
  },
  pediatrics: { Icon: Baby, color: "text-sky-600 dark:text-sky-300" },
};

function getSpecialtyErrorMessage(error: unknown) {
  if (error instanceof ApiFetchError) return error.message;
  return error instanceof Error
    ? error.message
    : "Unable to load medical specialties.";
}

export function CoreFeatures() {
  const prefersReducedMotion = useReducedMotion();

  return (
    <section
      aria-labelledby="core-features-heading"
      className="relative overflow-hidden bg-slate-50 py-16 text-slate-900 sm:py-20 dark:bg-slate-950 dark:text-slate-100"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.header
          initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.4 }}
          transition={{ duration: 0.45 }}
          className="mx-auto max-w-2xl text-center"
        >
          <Badge className="border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-200">
            <ShieldCheck aria-hidden="true" />
            CARE YOU CAN TRUST
          </Badge>
          <h2
            id="core-features-heading"
            className="mt-4 text-3xl font-bold tracking-tight sm:text-4xl"
          >
            Better access, built around you
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-600 sm:text-base dark:text-slate-400">
            From verified care teams to simple scheduling, every step is
            designed to make getting care clearer.
          </p>
        </motion.header>

        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {features.map(({ title, description, Icon, tone }, index) => (
            <motion.div
              key={title}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.4, delay: index * 0.08 }}
              className="h-full"
            >
              <Card className="h-full rounded-2xl border border-slate-200 bg-white/80 py-0 text-slate-900 shadow-lg shadow-slate-900/5 backdrop-blur-xl transition duration-200 hover:-translate-y-1 hover:border-teal-400/50 hover:shadow-teal-900/10 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100 dark:shadow-slate-950/20 dark:hover:border-teal-400/30 dark:hover:shadow-teal-950/20">
                <CardHeader className="p-5 pb-2">
                  <span
                    className={`flex size-12 items-center justify-center rounded-xl border ${tone}`}
                  >
                    <Icon className="size-6" aria-hidden="true" />
                  </span>
                  <CardTitle className="mt-3 text-lg font-semibold">
                    {title}
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-5 pb-5">
                  <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">
                    {description}
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function SpecialtyGrid() {
  const prefersReducedMotion = useReducedMotion();
  const [specialties, setSpecialties] = useState<MedicalDepartment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadSpecialties() {
      try {
        const response = await apiFetchPublic("/api/departments", {
          signal: controller.signal,
        });
        if (!response.ok) {
          const payload: unknown = await response.json().catch(() => null);
          const message =
            typeof payload === "object" &&
            payload !== null &&
            "message" in payload &&
            typeof payload.message === "string"
              ? payload.message
              : `Specialty request failed (${response.status}).`;
          throw new Error(message);
        }

        const payload: unknown = await response.json();
        const result = departmentListResponseSchema.safeParse(payload);
        if (!result.success) {
          throw new Error("The specialties API returned an invalid response.");
        }

        if (!controller.signal.aborted) {
          setSpecialties(result.data.departments);
          setLoadError(null);
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setLoadError(getSpecialtyErrorMessage(error));
        }
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    void loadSpecialties();
    return () => controller.abort();
  }, []);

  return (
    <section
      aria-labelledby="specialties-heading"
      className="bg-white py-16 text-slate-900 sm:py-20 dark:bg-slate-900/40 dark:text-slate-100"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">
              Find the right care
            </p>
            <h2
              id="specialties-heading"
              className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl"
            >
              Explore specialties
            </h2>
          </div>
          <Link
            href="/doctors"
            className="inline-flex items-center gap-2 text-sm font-medium text-teal-800 hover:text-teal-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-teal-200 dark:hover:text-teal-100 dark:focus-visible:ring-teal-400"
          >
            Browse all specialists
            <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>

        {isLoading ? (
          <div
            aria-label="Loading medical specialties"
            aria-busy="true"
            className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6"
          >
            {Array.from({ length: 6 }, (_, index) => (
              <Skeleton key={index} className="h-36 rounded-2xl" />
            ))}
          </div>
        ) : loadError ? (
          <p
            role="alert"
            className="mt-8 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/5 dark:text-rose-200"
          >
            {loadError}
          </p>
        ) : specialties.length === 0 ? (
          <p className="mt-8 rounded-xl border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
            No specialties are available right now.
          </p>
        ) : (
          <div className="mt-8 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {specialties.map((specialty, index) => {
              const visual = specialtyVisuals[specialty.slug] ?? {
                Icon: Stethoscope,
                color: "text-teal-600 dark:text-teal-300",
              };
              const { Icon, color } = visual;

              return (
            <motion.div
              key={specialty._id}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: 0.35, delay: index * 0.05 }}
            >
              <Link
                href={`/doctors?department=${encodeURIComponent(specialty.name)}`}
                className="group block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
              >
                <Card className="h-full rounded-2xl border border-slate-200 bg-slate-50 py-0 text-slate-900 transition duration-200 group-hover:-translate-y-1 group-hover:border-teal-400/50 group-hover:bg-white dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-100 dark:group-hover:border-teal-400/35 dark:group-hover:bg-slate-900">
                  <CardContent className="flex min-h-36 flex-col items-center justify-center gap-3 p-4 text-center">
                    <span className="flex size-12 items-center justify-center rounded-2xl border border-slate-200 bg-white transition group-hover:border-teal-400/30 group-hover:bg-teal-50 dark:border-slate-700 dark:bg-slate-900 dark:group-hover:border-teal-400/20 dark:group-hover:bg-teal-400/10">
                      <Icon
                        className={`size-6 ${color}`}
                        aria-hidden="true"
                      />
                    </span>
                    <span className="text-sm font-semibold">{specialty.name}</span>
                    {typeof specialty.doctorCount === "number" && (
                      <span className="text-xs text-slate-500 dark:text-slate-400">
                        {specialty.doctorCount}{" "}
                        {specialty.doctorCount === 1
                          ? "verified specialist"
                          : "verified specialists"}
                      </span>
                    )}
                  </CardContent>
                </Card>
              </Link>
            </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
