"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  BadgeCheck,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileClock,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  UserRoundX,
  UsersRound,
  type LucideIcon,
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
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import {
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DocInspectionModal } from "@/components/dashboard/admin/DocInspectionModal";
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import { departmentListResponseSchema } from "@/lib/departments";
import {
  adminDoctorsResponseSchema,
  type AdminDepartment,
  type AdminDoctor,
  type AdminDoctorList,
  type AdminDoctorStatus,
  type AdminDoctorStats,
} from "@/lib/admin-doctors";
import { useSession } from "@/lib/auth-client";
import { getDashboardHomePath } from "@/lib/dashboard-routes";

const statusPresentation: Record<
  AdminDoctorStatus | "SUSPENDED",
  { label: string; className: string }
> = {
  PENDING: {
    label: "Pending",
    className:
      "border-amber-500/25 bg-amber-500/10 text-amber-800 dark:text-amber-200",
  },
  APPROVED: {
    label: "Approved",
    className:
      "border-emerald-500/25 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200",
  },
  REJECTED: {
    label: "Rejected",
    className:
      "border-rose-500/25 bg-rose-500/10 text-rose-800 dark:text-rose-200",
  },
  SUSPENDED: {
    label: "Suspended",
    className:
      "border-slate-400/40 bg-slate-200/70 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300",
  },
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function getApiError(response: Response, fallback: string) {
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body.message === "string") {
      return body.message;
    }
    if (isRecord(body) && typeof body.error === "string") {
      return body.error;
    }
  } catch {
    // Include the HTTP code when the API did not return JSON.
  }
  return `${fallback} (HTTP ${response.status}).`;
}

type DirectoryParams = {
  status: "ALL" | AdminDoctorStatus | "SUSPENDED";
  department: string;
  search: string;
  page: number;
};

async function requestDoctorDirectory(
  params: DirectoryParams,
  signal?: AbortSignal,
): Promise<AdminDoctorList> {
  const searchParams = new URLSearchParams({
    status: params.status,
    page: String(params.page),
    limit: "20",
  });
  if (params.search) searchParams.set("search", params.search);
  if (params.department) searchParams.set("department", params.department);

  const response = await apiFetch(
    `/api/admin/doctors?${searchParams.toString()}`,
    { signal },
  );
  if (!response.ok) {
    throw new Error(await getApiError(response, "Unable to load doctor directory"));
  }
  const payload: unknown = await response.json();
  const parsed = adminDoctorsResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error("The server returned an invalid doctor directory.");
  }
  return parsed.data;
}

async function requestDepartments(signal?: AbortSignal) {
  const response = await apiFetch("/api/departments", { signal });
  if (!response.ok) {
    throw new Error(await getApiError(response, "Unable to load departments"));
  }
  const payload: unknown = await response.json();
  const parsed = departmentListResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error("The server returned an invalid department list.");
  }
  return parsed.data.departments;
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

function getDepartmentName(doctor: AdminDoctor) {
  if (!doctor.departmentId) return "Department unavailable";
  return typeof doctor.departmentId === "string"
    ? doctor.departmentId
    : doctor.departmentId.name;
}

function formatAppliedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat("en", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(date);
}

function StatCard({
  label,
  value,
  isLoading,
  detail,
  Icon,
  color,
  delay,
}: {
  label: string;
  value: number | null;
  isLoading: boolean;
  detail: string;
  Icon: LucideIcon;
  color: "amber" | "emerald" | "rose" | "teal";
  delay: number;
}) {
  const styles = {
    amber:
      "border-amber-500/20 bg-amber-500/[0.06] text-amber-700 dark:text-amber-300",
    emerald:
      "border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-700 dark:text-emerald-300",
    rose: "border-rose-500/20 bg-rose-500/[0.06] text-rose-700 dark:text-rose-300",
    teal: "border-teal-500/20 bg-teal-500/[0.06] text-teal-700 dark:text-teal-300",
  }[color];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay }}
    >
      <Card className={`h-full border bg-white/80 shadow-sm backdrop-blur-xl dark:bg-slate-900/60 ${styles}`}>
        <CardContent className="flex items-start justify-between gap-4 p-4 sm:p-5">
          <div className="min-w-0">
            <p className="text-xs font-medium leading-5 text-slate-600 dark:text-slate-400">
              {label}
            </p>
            <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
              {isLoading ? (
                <span role="status" aria-label={`Loading ${label}`}>
                  <Skeleton
                    aria-hidden="true"
                    className="h-8 w-16 bg-slate-200 dark:bg-slate-800"
                  />
                </span>
              ) : value === null ? (
                "—"
              ) : (
                value.toLocaleString()
              )}
            </p>
            <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
              {detail}
            </p>
          </div>
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-current/10 bg-white/70 dark:bg-slate-950/50">
            <Icon className="size-5" aria-hidden="true" />
          </span>
        </CardContent>
      </Card>
    </motion.div>
  );
}

export default function DoctorVerificationPage() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = useSession();
  const isAdmin = session?.user.role === "ADMIN";

  const [activeTab, setActiveTab] = useState("pending");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [department, setDepartment] = useState("");
  const [page, setPage] = useState(1);
  const [doctors, setDoctors] = useState<AdminDoctor[]>([]);
  const [departments, setDepartments] = useState<AdminDepartment[]>([]);
  const [stats, setStats] = useState<AdminDoctorStats | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [loadingError, setLoadingError] = useState("");
  const [busyDoctorId, setBusyDoctorId] = useState<string | null>(null);
  const [inspectionDoctor, setInspectionDoctor] = useState<AdminDoctor | null>(
    null,
  );
  const [rejectDoctor, setRejectDoctor] = useState<AdminDoctor | null>(null);
  const [rejectionReason, setRejectionReason] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);

  useEffect(() => {
    if (sessionPending) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    if (session.user.role !== "ADMIN") {
      router.replace(getDashboardHomePath(session.user.role) ?? "/login");
    }
  }, [router, session, sessionPending]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    void requestDepartments(controller.signal)
      .then(setDepartments)
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("Loading doctor departments failed", error);
        toast.error(
          error instanceof Error
            ? error.message
            : "Unable to load doctor departments.",
        );
      });
    return () => controller.abort();
  }, [isAdmin]);

  const apiStatus = useMemo(() => {
    if (activeTab === "pending") return "PENDING" as const;
    if (activeTab === "verified") return "APPROVED" as const;
    return "ALL" as const;
  }, [activeTab]);

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    void requestDoctorDirectory(
      {
        status: apiStatus,
        department,
        search: debouncedSearch,
        page,
      },
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setLoadingError("");
        setDoctors(result.doctors);
        setStats(result.stats);
        setTotalPages(result.pagination.pages);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("Loading admin doctor directory failed", error);
        const message =
          error instanceof Error
            ? error.message
            : "Unable to load doctor directory.";
        setLoadingError(message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [apiStatus, debouncedSearch, department, isAdmin, page]);

  const refreshDirectory = useCallback(async () => {
    setIsLoading(true);
    setLoadingError("");
    try {
      const result = await requestDoctorDirectory({
        status: apiStatus,
        department,
        search: debouncedSearch,
        page,
      });
      setDoctors(result.doctors);
      setStats(result.stats);
      setTotalPages(result.pagination.pages);
    } catch (error) {
      console.error("Refreshing admin doctor directory failed", error);
      const message =
        error instanceof ApiFetchError || error instanceof Error
          ? error.message
          : "Unable to refresh doctor directory.";
      setLoadingError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  }, [apiStatus, debouncedSearch, department, page]);

  async function updateDoctorStatus(
    doctor: AdminDoctor,
    status: "APPROVED" | "REJECTED",
    reason?: string,
  ) {
    setBusyDoctorId(doctor._id);
    try {
      const response = await apiFetch(
        `/api/admin/doctors/${encodeURIComponent(doctor._id)}/verify`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            status,
            ...(status === "REJECTED" ? { rejectionReason: reason } : {}),
          }),
        },
      );
      if (!response.ok) {
        throw new Error(
          await getApiError(response, `Unable to ${status.toLowerCase()} doctor`),
        );
      }
      if (status === "APPROVED") {
        toast.success(`${doctor.name}'s credentials were approved.`);
        setInspectionDoctor(null);
      } else {
        toast.success(`${doctor.name}'s application was rejected.`);
        setRejectDoctor(null);
        setInspectionDoctor(null);
        setRejectionReason("");
      }
      await refreshDirectory();
    } catch (error) {
      console.error("Updating doctor verification failed", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to update doctor verification.",
      );
    } finally {
      setBusyDoctorId(null);
      setIsRejecting(false);
    }
  }

  async function updateDoctorFlag(
    doctor: AdminDoctor,
    endpoint: "suspension" | "verified-badge",
    field: "isSuspended" | "isVerified",
    value: boolean,
  ) {
    setBusyDoctorId(doctor._id);
    try {
      const response = await apiFetch(
        `/api/admin/doctors/${encodeURIComponent(doctor._id)}/${endpoint}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ [field]: value }),
        },
      );
      if (!response.ok) {
        throw new Error(
          await getApiError(response, "Unable to update doctor account"),
        );
      }
      toast.success(
        endpoint === "suspension"
          ? value
            ? `${doctor.name}'s account was suspended.`
            : `${doctor.name}'s account was reactivated.`
          : value
            ? "Public verified badge enabled."
            : "Public verified badge disabled.",
      );
      await refreshDirectory();
    } catch (error) {
      console.error("Updating doctor account controls failed", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to update doctor account.",
      );
    } finally {
      setBusyDoctorId(null);
    }
  }

  function openRejectDialog(doctor: AdminDoctor) {
    setInspectionDoctor(null);
    setRejectionReason("");
    setRejectDoctor(doctor);
  }

  function confirmRejection() {
    if (!rejectDoctor || !rejectionReason.trim()) {
      toast.error("Add a rejection reason before continuing.");
      return;
    }
    setIsRejecting(true);
    void updateDoctorStatus(
      rejectDoctor,
      "REJECTED",
      rejectionReason.trim(),
    );
  }

  if (sessionPending || !isAdmin) {
    return (
      <main
        className="mx-auto max-w-7xl space-y-5"
        aria-label="Securing administrator session"
      >
        <Skeleton className="h-20 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[0, 1, 2, 3].map((item) => (
            <Skeleton key={item} className="h-28 rounded-2xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-2xl" />
      </main>
    );
  }

  const currentStatus = activeTab === "pending"
    ? "Pending verification"
    : activeTab === "verified"
      ? "Verified specialists"
      : "All registered doctors";

  return (
    <main className="mx-auto max-w-[1500px] space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">
            <ShieldCheck className="size-4" aria-hidden="true" />
            Platform administration
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
            Doctor verification &amp; management
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-400">
            Approval grants verified specialist status and enables public
            listings and slots. The separate checkmark switch only shows or
            hides the public badge; it does not change approval or access.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => void refreshDirectory()}
          disabled={isLoading}
          className="w-full gap-2 sm:w-auto"
        >
          {isLoading ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="size-4" aria-hidden="true" />
          )}
          Refresh directory
        </Button>
      </header>

      <section
        aria-label="Specialist verification metrics"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label="Pending verification applications"
          value={stats?.pendingVerifications ?? null}
          isLoading={isLoading && stats === null}
          detail="Awaiting credential review"
          Icon={FileClock}
          color="amber"
          delay={0}
        />
        <StatCard
          label="Verified active specialists"
          value={stats?.verifiedActive ?? null}
          isLoading={isLoading && stats === null}
          detail="Approved and publicly listed"
          Icon={ShieldCheck}
          color="emerald"
          delay={0.04}
        />
        <StatCard
          label="Suspended accounts"
          value={stats?.suspended ?? null}
          isLoading={isLoading && stats === null}
          detail="Access temporarily restricted"
          Icon={UserRoundX}
          color="rose"
          delay={0.08}
        />
        <StatCard
          label="Registered practitioners"
          value={stats?.registered ?? null}
          isLoading={isLoading && stats === null}
          detail="Doctor profiles on the platform"
          Icon={Stethoscope}
          color="teal"
          delay={0.12}
        />
      </section>

      <Card className="overflow-hidden border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
        <CardHeader className="gap-4 border-b border-slate-200/80 pb-4 dark:border-slate-800">
          <div className="flex flex-col gap-1">
            <CardTitle className="text-lg">Practitioner directory</CardTitle>
            <CardDescription>
              Search by doctor, email, or BMDC number, then review and update
              account status.
            </CardDescription>
          </div>
          <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_16rem]">
            <label className="relative block">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(event) => {
                  setIsLoading(true);
                  setSearch(event.target.value);
                }}
                placeholder="Search name, city, email, phone, or BMDC license..."
                aria-label="Search doctors by name, city, email, phone, or BMDC license"
                className="pl-9"
              />
            </label>
            <Select
              value={department}
              onChange={(event) => {
                setIsLoading(true);
                setPage(1);
                setDepartment(event.target.value);
              }}
              aria-label="Filter by department"
            >
              <option value="">All departments</option>
              {departments.map((entry) => (
                <option key={entry._id} value={entry.slug}>
                  {entry.name}
                </option>
              ))}
            </Select>
          </div>
        </CardHeader>

        <Tabs
          value={activeTab}
          onValueChange={(value) => {
            setIsLoading(true);
            setPage(1);
            setActiveTab(value);
          }}
        >
          <div className="flex flex-col gap-3 px-4 pt-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <TabsList aria-label="Doctor directory view" className="max-w-2xl">
              <TabsTab value="pending" className="data-[active]:text-amber-800 dark:data-[active]:text-amber-200">
                <Clock3 className="mr-1.5 size-3.5" aria-hidden="true" />
                Pending Verification
              </TabsTab>
              <TabsTab value="verified" className="data-[active]:text-emerald-800 dark:data-[active]:text-emerald-200">
                <BadgeCheck className="mr-1.5 size-3.5" aria-hidden="true" />
                Verified Specialists
              </TabsTab>
              <TabsTab value="all">
                <UsersRound className="mr-1.5 size-3.5" aria-hidden="true" />
                All Registered Doctors
              </TabsTab>
            </TabsList>
            <p className="text-xs text-slate-500 dark:text-slate-400" aria-live="polite">
              {isLoading
                ? "Refreshing directory..."
                : `${currentStatus} · ${doctors.length} shown`}
            </p>
          </div>

          <TabsPanel value={activeTab} className="mt-0 p-0">
            {isLoading ? (
              <div className="space-y-3 p-5" role="status" aria-label="Loading doctor directory">
                {[0, 1, 2, 3].map((item) => (
                  <Skeleton key={item} className="h-20 w-full rounded-xl" />
                ))}
              </div>
            ) : loadingError ? (
              <div className="flex flex-col items-center gap-3 px-5 py-16 text-center">
                <ShieldAlert className="size-8 text-rose-500" aria-hidden="true" />
                <p className="max-w-xl text-sm text-rose-700 dark:text-rose-300">
                  {loadingError}
                </p>
                <Button type="button" onClick={() => void refreshDirectory()}>
                  Try again
                </Button>
              </div>
            ) : doctors.length === 0 ? (
              <div className="flex flex-col items-center px-5 py-16 text-center">
                <span className="mb-3 flex size-12 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-300">
                  <Check className="size-6" aria-hidden="true" />
                </span>
                <p className="font-semibold text-slate-900 dark:text-slate-100">
                  No doctors found
                </p>
                <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                  Try another tab, search term, or department filter.
                </p>
              </div>
            ) : (
              <Table className="min-w-[1180px]">
                <TableHeader>
                  <TableRow className="hover:bg-transparent dark:hover:bg-transparent">
                    <TableHead className="min-w-64">Doctor profile</TableHead>
                    <TableHead className="min-w-36">BMDC license</TableHead>
                    <TableHead className="min-w-52">Department &amp; qualifications</TableHead>
                    <TableHead className="min-w-28">Date applied</TableHead>
                    <TableHead className="min-w-28">Status</TableHead>
                    <TableHead className="min-w-36">Verified tick</TableHead>
                    <TableHead className="min-w-72">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {doctors.map((doctor) => {
                    const displayStatus = doctor.isSuspended
                      ? "SUSPENDED"
                      : doctor.verificationStatus;
                    const status = statusPresentation[displayStatus];
                    const canReview =
                      doctor.verificationStatus === "PENDING" &&
                      !doctor.isSuspended;
                    const isBusy = busyDoctorId === doctor._id;

                    return (
                      <TableRow key={doctor._id}>
                        <TableCell>
                          <div className="flex min-w-56 items-center gap-3">
                            <Avatar className="size-10 shrink-0 ring-1 ring-teal-200 dark:ring-teal-500/20">
                              {doctor.avatarUrl && (
                                <AvatarImage src={doctor.avatarUrl} alt="" />
                              )}
                              <AvatarFallback className="bg-teal-50 text-xs font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-200">
                                {getInitials(doctor.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {doctor.name}
                              </p>
                              <p className="max-w-52 truncate text-xs text-slate-500 dark:text-slate-400">
                                {doctor.email || "Email unavailable"}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400">
                                {doctor.phoneNumber || "Phone unavailable"}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <code className="rounded-md border border-slate-200 bg-slate-100 px-2 py-1 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                            {doctor.bmdcNumber || "Not provided"}
                          </code>
                        </TableCell>
                        <TableCell>
                          <p className="font-medium text-slate-900 dark:text-slate-100">
                            {getDepartmentName(doctor)}
                          </p>
                          <p className="mt-1 max-w-64 truncate text-xs text-slate-500 dark:text-slate-400">
                            {doctor.qualifications.join(", ") || "No qualifications"}
                          </p>
                        </TableCell>
                        <TableCell className="text-xs text-slate-600 dark:text-slate-400">
                          {formatAppliedAt(doctor.createdAt)}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={status.className}>
                            {status.label}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Switch
                              checked={doctor.isVerified}
                              disabled={
                                isBusy ||
                                doctor.verificationStatus !== "APPROVED"
                              }
                              onCheckedChange={(checked) =>
                                void updateDoctorFlag(
                                  doctor,
                                  "verified-badge",
                                  "isVerified",
                                  checked,
                                )
                              }
                              aria-label={`Show public verified checkmark for ${doctor.name}; this does not change approval or access`}
                            />
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {doctor.isVerified ? "On" : "Off"}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex min-w-[17rem] flex-wrap items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setInspectionDoctor(doctor)}
                            >
                              Inspect
                            </Button>
                            {canReview && (
                              <>
                                <Button
                                  type="button"
                                  size="sm"
                                  onClick={() =>
                                    void updateDoctorStatus(doctor, "APPROVED")
                                  }
                                  disabled={isBusy}
                                  className="bg-teal-700 text-white hover:bg-teal-600"
                                >
                                  {isBusy ? (
                                    <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Check className="size-3.5" aria-hidden="true" />
                                  )}
                                  Approve
                                </Button>
                                <Button
                                  type="button"
                                  variant="destructive"
                                  size="sm"
                                  onClick={() => openRejectDialog(doctor)}
                                  disabled={isBusy}
                                >
                                  Reject
                                </Button>
                              </>
                            )}
                            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2 py-1 dark:border-slate-700">
                              <Switch
                                checked={doctor.isSuspended}
                                disabled={isBusy}
                                onCheckedChange={(checked) =>
                                  void updateDoctorFlag(
                                    doctor,
                                    "suspension",
                                    "isSuspended",
                                    checked,
                                  )
                                }
                                aria-label={`${doctor.isSuspended ? "Reactivate" : "Suspend"} ${doctor.name}`}
                              />
                              <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                                {doctor.isSuspended ? "Reactivate" : "Suspend"}
                              </span>
                            </div>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </TabsPanel>

          {!isLoading && !loadingError && totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 dark:border-slate-800 sm:px-6">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Page {page} of {totalPages}
              </p>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => {
                    setIsLoading(true);
                    setPage((current) => Math.max(1, current - 1));
                  }}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => {
                    setIsLoading(true);
                    setPage((current) => Math.min(totalPages, current + 1));
                  }}
                >
                  Next
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </Tabs>
      </Card>

      <DocInspectionModal
        doctor={inspectionDoctor}
        open={inspectionDoctor !== null}
        onOpenChange={(open) => {
          if (!open) setInspectionDoctor(null);
        }}
        onApprove={(doctor) => void updateDoctorStatus(doctor, "APPROVED")}
        onReject={openRejectDialog}
        isApproving={busyDoctorId === inspectionDoctor?._id}
      />

      <Dialog
        open={rejectDoctor !== null}
        onOpenChange={(open) => {
          if (!open && !isRejecting) setRejectDoctor(null);
        }}
      >
        <DialogContent className="max-w-lg border-slate-200 bg-white/95 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-950/95">
          <DialogTitle>Reject application</DialogTitle>
          <DialogDescription>
            Provide a clear reason for {rejectDoctor?.name || "this doctor"}.
            The reason will be saved with the verification record.
          </DialogDescription>
          <label className="mt-3 block text-sm font-medium text-slate-800 dark:text-slate-200">
            Rejection reason
            <Textarea
              value={rejectionReason}
              onChange={(event) => setRejectionReason(event.target.value)}
              rows={4}
              maxLength={1000}
              placeholder="Explain what needs correction or additional documentation."
              className="mt-2"
            />
          </label>
          <div className="mt-4 flex flex-col-reverse justify-end gap-2 sm:flex-row">
            <Button
              type="button"
              variant="outline"
              disabled={isRejecting}
              onClick={() => setRejectDoctor(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isRejecting || !rejectionReason.trim()}
              onClick={confirmRejection}
            >
              {isRejecting && (
                <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
              )}
              Confirm rejection
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </main>
  );
}
