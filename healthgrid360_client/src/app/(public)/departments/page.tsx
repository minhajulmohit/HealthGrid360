"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Baby,
  Brain,
  Building2,
  Eye,
  HeartPulse,
  Hospital,
  MapPin,
  Scan,
  Search,
  UsersRound,
  Video,
  X,
  type LucideIcon,
} from "lucide-react";
import { z } from "zod";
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
import { Skeleton } from "@/components/ui/skeleton";
import { ApiFetchError, apiFetchPublic } from "@/lib/api-client";
import { departmentListResponseSchema } from "@/lib/departments";
import { getSpecialtyVisual } from "@/lib/specialty-icons";
import {
  publicDoctorsResponseSchema,
  type PublicDoctor,
} from "@/lib/public-doctors";

type Department = z.infer<
  typeof departmentListResponseSchema
>["departments"][number];
type ConsultationMode = "ONLINE" | "IN_PERSON";
type PartnerClinic = {
  name: string;
  location: string;
  specialistCount: number;
  modes: ConsultationMode[];
};

const departmentDescriptions: Record<string, string> = {
  cardiology:
    "Heart and circulatory care, from preventive guidance to specialist evaluation.",
  dermatology:
    "Care for skin, hair, and nail conditions with access to qualified specialists.",
  endocrinology:
    "Diagnosis and care for hormone-related and metabolic health conditions.",
  "emergency-medicine":
    "Urgent medical guidance and access to emergency-care specialists.",
  "family-medicine":
    "Ongoing primary care for individuals and families at every life stage.",
  gastroenterology:
    "Specialist care for digestive system and gastrointestinal concerns.",
  "general-medicine":
    "General health consultations, preliminary assessment, and care coordination.",
  hematology: "Care for blood disorders and related health conditions.",
  "infectious-disease":
    "Specialist assessment and treatment guidance for infectious conditions.",
  nephrology: "Care for kidney health and related conditions.",
  neurology:
    "Specialist assessment for conditions affecting the brain and nervous system.",
  neurosurgery:
    "Specialist consultation for surgical conditions of the brain and spine.",
  "obstetrics-gynecology":
    "Reproductive, pregnancy, and women's health services.",
  oncology: "Specialist guidance for cancer diagnosis, treatment, and follow-up.",
  ophthalmology: "Eye health assessment and specialist vision care.",
  orthopedics:
    "Care for bones, joints, muscles, and other musculoskeletal conditions.",
  "otolaryngology-ent":
    "Ear, nose, and throat assessment and specialist care.",
  pediatrics:
    "Health care for infants, children, and adolescents.",
  psychiatry:
    "Mental health assessment and consultation with specialist clinicians.",
  pulmonology: "Care for lung, breathing, and respiratory conditions.",
  radiology: "Diagnostic imaging guidance and specialist interpretation.",
  rheumatology:
    "Care for arthritis, autoimmune, and inflammatory conditions.",
  urology: "Specialist care for urinary tract and men's reproductive health.",
};

const clinicIconRules: Array<{ pattern: RegExp; Icon: LucideIcon }> = [
  { pattern: /heart|cardiac/i, Icon: HeartPulse },
  { pattern: /neuro|brain/i, Icon: Brain },
  { pattern: /eye|vision/i, Icon: Eye },
  { pattern: /child|shishu|pediatric|mother|maa/i, Icon: Baby },
  { pattern: /diagnostic|imaging|radiology|scan|laser/i, Icon: Scan },
  { pattern: /hospital|medical|clinic|health/i, Icon: Hospital },
];

function getClinicIcon(name: string): LucideIcon {
  return (
    clinicIconRules.find(({ pattern }) => pattern.test(name))?.Icon ??
    Building2
  );
}

function getErrorMessage(error: unknown) {
  if (error instanceof ApiFetchError) return error.message;
  return error instanceof Error ? error.message : "Unable to load the directory.";
}

async function getResponseError(response: Response) {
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

async function fetchVerifiedDoctors(signal: AbortSignal) {
  const params = new URLSearchParams({ limit: "100" });
  let response = await apiFetchPublic(
    `/api/doctors/public?${params.toString()}`,
    { signal },
  );
  if (!response.ok) {
    const message = await getResponseError(response);
    if (message.includes("params.id: Invalid identifier.")) {
      response = await apiFetchPublic(`/api/doctors?${params.toString()}`, {
        signal,
      });
    } else {
      throw new Error(message);
    }
  }
  if (!response.ok) throw new Error(await getResponseError(response));

  const result = publicDoctorsResponseSchema.safeParse(await response.json());
  if (!result.success) {
    throw new Error("The doctors API returned an invalid response.");
  }
  return result.data.doctors.filter(
    (doctor) =>
      doctor.verificationStatus === "APPROVED" && doctor.isVerified === true,
  );
}

function buildPartnerClinics(doctors: PublicDoctor[]): PartnerClinic[] {
  const clinics = new Map<string, PartnerClinic>();

  for (const doctor of doctors) {
    const name = doctor.clinicAffiliation?.trim() || doctor.location?.trim();
    if (!name) continue;

    const key = name.toLocaleLowerCase();
    const clinic = clinics.get(key) ?? {
      name,
      location: doctor.location?.trim() || "",
      specialistCount: 0,
      modes: [],
    };
    clinic.specialistCount += 1;
    for (const mode of doctor.availableModes) {
      if (!clinic.modes.includes(mode)) clinic.modes.push(mode);
    }
    clinics.set(key, clinic);
  }

  return [...clinics.values()].sort((first, second) =>
    first.name.localeCompare(second.name),
  );
}

function DepartmentSkeleton() {
  return (
    <Card className="rounded-2xl border border-slate-200 bg-white/80 py-0 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
      <CardHeader className="space-y-3 p-5">
        <Skeleton className="size-12 rounded-xl" />
        <Skeleton className="h-5 w-2/3" />
      </CardHeader>
      <CardContent className="space-y-4 px-5 pb-5">
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-8 w-1/2 rounded-full" />
      </CardContent>
      <CardFooter className="p-5 pt-0">
        <Skeleton className="h-10 w-full rounded-lg" />
      </CardFooter>
    </Card>
  );
}

export default function DepartmentsPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [clinics, setClinics] = useState<PartnerClinic[]>([]);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDirectory() {
      setIsLoading(true);
      setLoadError(null);
      try {
        const [departmentResponse, verifiedDoctors] = await Promise.all([
          apiFetchPublic("/api/departments", { signal: controller.signal }),
          fetchVerifiedDoctors(controller.signal),
        ]);
        if (!departmentResponse.ok) {
          throw new Error(await getResponseError(departmentResponse));
        }

        const parsedDepartments = departmentListResponseSchema.safeParse(
          await departmentResponse.json(),
        );
        if (!parsedDepartments.success) {
          throw new Error("The departments API returned an invalid response.");
        }
        if (controller.signal.aborted) return;

        setDepartments(parsedDepartments.data.departments);
        setClinics(buildPartnerClinics(verifiedDoctors));
      } catch (error) {
        if (!controller.signal.aborted) setLoadError(getErrorMessage(error));
      } finally {
        if (!controller.signal.aborted) setIsLoading(false);
      }
    }

    void loadDirectory();
    return () => controller.abort();
  }, []);

  const filteredDepartments = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    if (!query) return departments;
    return departments.filter((department) =>
      `${department.name} ${department.slug} ${
        departmentDescriptions[department.slug] ?? ""
      }`
        .toLocaleLowerCase()
        .includes(query),
    );
  }, [departments, search]);

  return (
    <main className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="mx-auto w-full max-w-7xl space-y-12 px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <header className="relative overflow-hidden rounded-3xl border border-teal-100 bg-gradient-to-br from-teal-50 via-white to-cyan-50 px-6 py-8 shadow-xl shadow-teal-900/5 dark:border-slate-800 dark:from-slate-950 dark:via-slate-900 dark:to-teal-950 dark:shadow-teal-950/20 sm:px-9 sm:py-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 opacity-20 [background-image:linear-gradient(to_right,rgba(148,163,184,.2)_1px,transparent_1px),linear-gradient(to_bottom,rgba(148,163,184,.2)_1px,transparent_1px)] [background-size:28px_28px]"
          />
          <div className="relative max-w-3xl">
            <Badge className="mb-4 border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-300/20 dark:bg-teal-300/10 dark:text-teal-100">
              <Building2 aria-hidden="true" />
              HealthGrid 360 directory
            </Badge>
            <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl lg:text-5xl">
              Explore Medical Departments &amp; Affiliated Clinics
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300 sm:text-base">
              Browse specialties, see verified specialist availability, and
              discover the clinics and care locations listed by our doctors.
            </p>
            <div className="relative mt-6 max-w-2xl">
              <Search
                className="pointer-events-none absolute left-4 top-1/2 size-5 -translate-y-1/2 text-teal-700 dark:text-slate-400"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search departments, e.g. Cardiology"
                aria-label="Search medical departments"
                className="h-12 rounded-xl border-slate-200 bg-white pl-12 pr-11 text-slate-900 placeholder:text-slate-400 focus-visible:border-teal-500 focus-visible:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-950/80 dark:text-white dark:placeholder:text-slate-500 dark:focus-visible:border-teal-400 dark:focus-visible:ring-teal-400/20"
              />
              {search && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Clear department search"
                  onClick={() => setSearch("")}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  <X aria-hidden="true" />
                </Button>
              )}
            </div>
          </div>
        </header>

        <section aria-labelledby="departments-heading" className="space-y-5">
          <div>
            <h2 id="departments-heading" className="text-2xl font-semibold">
              Medical departments
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Choose a department to see verified specialists and book a visit.
            </p>
          </div>

          {loadError ? (
            <Card className="rounded-2xl border border-rose-200 bg-rose-50 py-0 text-slate-900 dark:border-rose-400/25 dark:bg-slate-900/70 dark:text-slate-100">
              <CardContent
                role="alert"
                className="px-6 py-10 text-center text-sm text-rose-800 dark:text-rose-200"
              >
                Departments could not be loaded: {loadError}
              </CardContent>
            </Card>
          ) : isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, index) => (
                <DepartmentSkeleton key={index} />
              ))}
            </div>
          ) : filteredDepartments.length === 0 ? (
            <Card className="rounded-2xl border border-slate-200 bg-white/80 py-0 dark:border-slate-800 dark:bg-slate-900/60">
              <CardContent className="px-6 py-12 text-center">
                <Search
                  className="mx-auto size-8 text-teal-700 dark:text-teal-300"
                  aria-hidden="true"
                />
                <h3 className="mt-3 font-semibold">No departments found</h3>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Try searching with a different department name.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {filteredDepartments.map((department) => {
                const { Icon, color } = getSpecialtyVisual(department.slug);
                const description =
                  department.description?.trim() ||
                  departmentDescriptions[department.slug] ||
                  `Explore verified ${department.name.toLowerCase()} specialists and available consultations.`;
                const doctorCount = department.doctorCount ?? 0;

                return (
                  <Card
                    key={department._id}
                    className="group flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white/80 py-0 text-slate-900 shadow-sm shadow-slate-900/5 backdrop-blur-xl transition duration-200 hover:-translate-y-0.5 hover:border-teal-500/40 hover:shadow-lg hover:shadow-teal-900/10 dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100 dark:shadow-slate-950/20 dark:hover:shadow-teal-950/20"
                  >
                    <CardHeader className="p-5 pb-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex size-12 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 dark:border-teal-400/20 dark:bg-teal-400/10">
                          <Icon className={`size-6 ${color}`} aria-hidden="true" />
                        </div>
                        <Badge className="border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-200">
                          Specialist care
                        </Badge>
                      </div>
                      <CardTitle className="pt-4 text-lg">
                        {department.name}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="flex-1 space-y-4 px-5 pb-5">
                      <p className="min-h-12 text-sm leading-6 text-slate-600 dark:text-slate-400">
                        {description}
                      </p>
                      <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm dark:border-slate-800 dark:bg-slate-950/50">
                        <UsersRound
                          className="size-4 shrink-0 text-teal-700 dark:text-teal-300"
                          aria-hidden="true"
                        />
                        <span className="font-semibold">
                          {doctorCount.toLocaleString()}
                        </span>
                        <span className="text-slate-600 dark:text-slate-400">
                          active verified{" "}
                          {doctorCount === 1 ? "doctor" : "doctors"}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge className="border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300">
                          Verified appointments
                        </Badge>
                        <Badge className="border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-200">
                          <Video aria-hidden="true" />
                          Telehealth available
                        </Badge>
                      </div>
                    </CardContent>
                    <CardFooter className="border-t border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-950/30">
                      <Button
                        type="button"
                        render={
                          <Link
                            href={`/doctors?department=${encodeURIComponent(department.name)}`}
                          />
                        }
                        className="w-full gap-2 whitespace-nowrap bg-teal-600 text-white shadow-sm shadow-teal-950/30 hover:bg-teal-500"
                      >
                        Explore Department Specialists
                        <ArrowRight className="shrink-0" aria-hidden="true" />
                      </Button>
                    </CardFooter>
                  </Card>
                );
              })}
            </div>
          )}
        </section>

        <section aria-labelledby="clinics-heading" className="space-y-5">
          <div>
            <h2 id="clinics-heading" className="text-2xl font-semibold">
              Affiliated clinics &amp; care locations
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Locations below come from verified doctors&apos; clinic profiles.
            </p>
          </div>
          {isLoading ? (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 3 }, (_, index) => (
                <Card
                  key={index}
                  className="space-y-4 rounded-2xl border border-slate-200 bg-white/80 p-5 dark:border-slate-800 dark:bg-slate-900/60"
                >
                  <Skeleton className="size-11 rounded-xl" />
                  <Skeleton className="h-5 w-2/3" />
                  <Skeleton className="h-4 w-1/2" />
                </Card>
              ))}
            </div>
          ) : loadError ? (
            <p role="status" className="text-sm text-rose-700 dark:text-rose-300">
              Clinic information is unavailable because the directory could not
              be loaded.
            </p>
          ) : clinics.length === 0 ? (
            <Card className="rounded-2xl border border-slate-200 bg-white/80 py-0 dark:border-slate-800 dark:bg-slate-900/60">
              <CardContent className="px-6 py-10 text-center">
                <Building2
                  className="mx-auto size-8 text-teal-700 dark:text-teal-300"
                  aria-hidden="true"
                />
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                  Clinic or hospital affiliations will appear here when verified
                  specialists add them to their profiles.
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {clinics.map((clinic) => {
                const ClinicIcon = getClinicIcon(
                  `${clinic.name} ${clinic.location}`,
                );
                return (
                <Card
                  key={clinic.name}
                  className="rounded-2xl border border-slate-200 bg-white/80 py-0 text-slate-900 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60 dark:text-slate-100"
                >
                  <CardContent className="p-5">
                    <div className="flex size-11 items-center justify-center rounded-xl border border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200">
                      <ClinicIcon className="size-5" aria-hidden="true" />
                    </div>
                    <h3 className="mt-4 font-semibold">{clinic.name}</h3>
                    {clinic.location && (
                      <p className="mt-2 flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-400">
                        <MapPin className="size-4 shrink-0" aria-hidden="true" />
                        {clinic.location}
                      </p>
                    )}
                    <p className="mt-3 text-sm text-slate-600 dark:text-slate-400">
                      {clinic.specialistCount} verified{" "}
                      {clinic.specialistCount === 1 ? "specialist" : "specialists"}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      {clinic.modes.includes("ONLINE") && (
                        <Badge className="border-cyan-200 bg-cyan-50 text-cyan-800 dark:border-cyan-400/20 dark:bg-cyan-400/10 dark:text-cyan-200">
                          <Video aria-hidden="true" />
                          Telehealth
                        </Badge>
                      )}
                      {clinic.modes.includes("IN_PERSON") && (
                        <Badge className="border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200">
                          <Activity aria-hidden="true" />
                          In-person
                        </Badge>
                      )}
                    </div>
                  </CardContent>
                </Card>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
