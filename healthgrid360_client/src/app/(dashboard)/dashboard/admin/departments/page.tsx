"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Building2,
  LoaderCircle,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Stethoscope,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/api-client";
import {
  departmentListResponseSchema,
  type MedicalDepartment,
} from "@/lib/departments";
import { useSession } from "@/lib/auth-client";
import { getDashboardHomePath } from "@/lib/dashboard-routes";

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "DP"
  );
}

async function getResponseError(response: Response, fallback: string) {
  try {
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string"
    ) {
      return body.message;
    }
  } catch {
    // Use the fallback message when the response has no JSON body.
  }
  return `${fallback} (HTTP ${response.status}).`;
}

async function requestDepartments(signal?: AbortSignal) {
  const response = await apiFetch("/api/departments", { signal });
  if (!response.ok) {
    throw new Error(
      await getResponseError(response, "Unable to load departments"),
    );
  }
  const payload: unknown = await response.json();
  const parsed = departmentListResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error("The server returned an invalid department list.");
  }
  return parsed.data.departments;
}

export default function AdminDepartmentsPage() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = useSession();
  const isAdmin = session?.user.role === "ADMIN";

  const [departments, setDepartments] = useState<MedicalDepartment[]>([]);
  const [search, setSearch] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [isCreating, setIsCreating] = useState(false);

  const [editing, setEditing] = useState<MedicalDepartment | null>(null);
  const [editName, setEditName] = useState("");
  const [editSlug, setEditSlug] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [deleting, setDeleting] = useState<MedicalDepartment | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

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

  const loadDepartments = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setLoadError("");
    try {
      const result = await requestDepartments(signal);
      if (signal?.aborted) return;
      setDepartments(result);
    } catch (error) {
      if (signal?.aborted) return;
      console.error("Loading departments failed", error);
      setLoadError(
        error instanceof Error
          ? error.message
          : "Unable to load departments.",
      );
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    requestDepartments(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setLoadError("");
        setDepartments(result);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error("Loading departments failed", error);
        setLoadError(
          error instanceof Error
            ? error.message
            : "Unable to load departments.",
        );
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });
    return () => controller.abort();
  }, [isAdmin]);

  const filteredDepartments = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return departments;
    return departments.filter(
      (department) =>
        department.name.toLowerCase().includes(query) ||
        department.slug.toLowerCase().includes(query) ||
        (department.description ?? "").toLowerCase().includes(query),
    );
  }, [departments, search]);

  const totalDoctors = useMemo(
    () =>
      departments.reduce(
        (total, department) => total + (department.doctorCount ?? 0),
        0,
      ),
    [departments],
  );

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const trimmedName = name.trim();
    if (trimmedName.length < 2) {
      toast.error("Department name must be at least 2 characters.");
      return;
    }
    const trimmedSlug = slug.trim().toLowerCase();
    if (
      trimmedSlug &&
      !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmedSlug)
    ) {
      toast.error(
        "Slug can use lowercase letters, numbers, and single hyphens only.",
      );
      return;
    }

    setIsCreating(true);
    try {
      const response = await apiFetch("/api/departments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          ...(trimmedSlug ? { slug: trimmedSlug } : {}),
          ...(description.trim() ? { description: description.trim() } : {}),
        }),
      });
      if (!response.ok) {
        throw new Error(
          await getResponseError(response, "Unable to create department"),
        );
      }
      toast.success(`${trimmedName} was added to the department directory.`);
      setName("");
      setSlug("");
      setDescription("");
      await loadDepartments();
    } catch (error) {
      console.error("Creating department failed", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to create department.",
      );
    } finally {
      setIsCreating(false);
    }
  }

  function openEdit(department: MedicalDepartment) {
    setEditing(department);
    setEditName(department.name);
    setEditSlug(department.slug);
    setEditDescription(department.description ?? "");
  }

  async function handleUpdate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editing) return;

    const trimmedName = editName.trim();
    if (trimmedName.length < 2) {
      toast.error("Department name must be at least 2 characters.");
      return;
    }
    const trimmedSlug = editSlug.trim().toLowerCase();
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(trimmedSlug)) {
      toast.error(
        "Slug can use lowercase letters, numbers, and single hyphens only.",
      );
      return;
    }

    setIsSaving(true);
    try {
      const response = await apiFetch(
        `/api/departments/${encodeURIComponent(editing._id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: trimmedName,
            slug: trimmedSlug,
            description: editDescription.trim(),
          }),
        },
      );
      if (!response.ok) {
        throw new Error(
          await getResponseError(response, "Unable to update department"),
        );
      }
      toast.success(`${trimmedName} was updated.`);
      setEditing(null);
      await loadDepartments();
    } catch (error) {
      console.error("Updating department failed", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to update department.",
      );
    } finally {
      setIsSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    setIsDeleting(true);
    try {
      const response = await apiFetch(
        `/api/departments/${encodeURIComponent(deleting._id)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        throw new Error(
          await getResponseError(response, "Unable to delete department"),
        );
      }
      toast.success(`${deleting.name} was removed from the directory.`);
      setDeleting(null);
      await loadDepartments();
    } catch (error) {
      console.error("Deleting department failed", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to delete department.",
      );
    } finally {
      setIsDeleting(false);
    }
  }

  if (sessionPending || !isAdmin) {
    return (
      <main
        className="mx-auto max-w-7xl space-y-5"
        aria-label="Securing administrator session"
      >
        <Skeleton className="h-20 w-72" />
        <Skeleton className="h-96 rounded-2xl" />
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1500px] space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">
            <Building2 className="size-4" aria-hidden="true" />
            Platform administration
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
            Clinics &amp; departments
          </h2>
          <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-400">
            Add, edit, or remove departments that appear in the public directory
            and can be assigned to specialist profiles.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => void loadDepartments()}
          disabled={isLoading}
          className="w-full gap-2 sm:w-auto"
        >
          {isLoading ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="size-4" aria-hidden="true" />
          )}
          Refresh list
        </Button>
      </header>

      <section
        aria-label="Department metrics"
        className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
      >
        <Card className="border border-teal-500/20 bg-white/80 shadow-sm backdrop-blur-xl dark:bg-slate-900/60">
          <CardContent className="flex items-start justify-between gap-4 p-5">
            <div>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Active departments
              </p>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
                {isLoading ? "—" : departments.length.toLocaleString()}
              </p>
            </div>
            <span className="flex size-10 items-center justify-center rounded-xl border border-teal-500/20 bg-teal-500/[0.06] text-teal-700 dark:text-teal-300">
              <Building2 className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
        <Card className="border border-emerald-500/20 bg-white/80 shadow-sm backdrop-blur-xl dark:bg-slate-900/60">
          <CardContent className="flex items-start justify-between gap-4 p-5">
            <div>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                Verified specialists listed
              </p>
              <p className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 dark:text-white">
                {isLoading ? "—" : totalDoctors.toLocaleString()}
              </p>
            </div>
            <span className="flex size-10 items-center justify-center rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-700 dark:text-emerald-300">
              <Stethoscope className="size-5" aria-hidden="true" />
            </span>
          </CardContent>
        </Card>
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Card className="h-fit border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Plus className="size-4 text-teal-700 dark:text-teal-300" aria-hidden="true" />
              Add department
            </CardTitle>
            <CardDescription>
              The slug is generated from the name when left empty. Use the row
              actions in the directory to edit or delete a department.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="department-name">Department name</Label>
                <Input
                  id="department-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  placeholder="e.g. Pain Management"
                  maxLength={100}
                  disabled={isCreating}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="department-slug">Slug (optional)</Label>
                <Input
                  id="department-slug"
                  value={slug}
                  onChange={(event) => setSlug(event.target.value)}
                  placeholder="e.g. pain-management"
                  maxLength={120}
                  disabled={isCreating}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="department-description">
                  Description (optional)
                </Label>
                <Textarea
                  id="department-description"
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="Short description shown in the department directory."
                  rows={3}
                  maxLength={1000}
                  disabled={isCreating}
                />
              </div>
              <Button
                type="submit"
                disabled={isCreating}
                className="w-full gap-2 bg-teal-700 text-white hover:bg-teal-600"
              >
                {isCreating ? (
                  <LoaderCircle
                    className="size-4 animate-spin"
                    aria-hidden="true"
                  />
                ) : (
                  <Plus className="size-4" aria-hidden="true" />
                )}
                {isCreating ? "Adding department..." : "Add department"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
          <CardHeader className="gap-4 border-b border-slate-200/80 pb-4 dark:border-slate-800">
            <div className="flex flex-col gap-1">
              <CardTitle className="text-lg">Department directory</CardTitle>
              <CardDescription>
                Departments listed here are available to the public directory
                and specialist profiles.
              </CardDescription>
            </div>
            <label className="relative block max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search departments..."
                aria-label="Search departments"
                className="pl-9"
              />
            </label>
          </CardHeader>

          {isLoading ? (
            <div
              className="space-y-3 p-5"
              role="status"
              aria-label="Loading departments"
            >
              {[0, 1, 2, 3].map((item) => (
                <Skeleton key={item} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : loadError ? (
            <div className="flex flex-col items-center gap-3 px-5 py-16 text-center">
              <p className="max-w-xl text-sm text-rose-700 dark:text-rose-300">
                {loadError}
              </p>
              <Button type="button" onClick={() => void loadDepartments()}>
                Try again
              </Button>
            </div>
          ) : filteredDepartments.length === 0 ? (
            <div className="flex flex-col items-center px-5 py-16 text-center">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                No departments found
              </p>
              <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                Try another search term or add a new department.
              </p>
            </div>
          ) : (
            <Table className="min-w-[640px]">
              <TableHeader>
                <TableRow className="hover:bg-transparent dark:hover:bg-transparent">
                  <TableHead className="min-w-56">Department</TableHead>
                  <TableHead className="min-w-40">Slug</TableHead>
                  <TableHead className="min-w-28">Specialists</TableHead>
                  <TableHead className="min-w-64">Description</TableHead>
                  <TableHead className="w-24 text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDepartments.map((department) => (
                  <TableRow key={department._id}>
                    <TableCell>
                      <div className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-xs font-semibold text-teal-800 dark:bg-teal-950/70 dark:text-teal-200">
                          {getInitials(department.name)}
                        </span>
                        <span className="font-medium text-slate-900 dark:text-slate-100">
                          {department.name}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <code className="rounded-md border border-slate-200 bg-slate-100 px-2 py-1 font-mono text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200">
                        {department.slug}
                      </code>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className="border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200"
                      >
                        {department.doctorCount ?? 0} doctor
                        {(department.doctorCount ?? 0) === 1 ? "" : "s"}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-80 text-sm text-slate-600 dark:text-slate-400">
                      {department.description || "No description provided."}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Edit ${department.name}`}
                          title="Edit department"
                          onClick={() => openEdit(department)}
                          disabled={isSaving || isDeleting}
                        >
                          <Pencil className="size-4" aria-hidden="true" />
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${department.name}`}
                          title="Delete department"
                          onClick={() => setDeleting(department)}
                          disabled={isSaving || isDeleting}
                          className="text-rose-600 hover:bg-rose-50 hover:text-rose-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                        >
                          <Trash2 className="size-4" aria-hidden="true" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </Card>
      </div>

      <Dialog
        open={editing !== null}
        onOpenChange={(open) => {
          if (!open && !isSaving) setEditing(null);
        }}
      >
        <DialogContent className="max-w-lg">
          {editing && (
            <form onSubmit={handleUpdate} noValidate className="space-y-4">
              <div className="space-y-1.5">
                <DialogTitle>Edit department</DialogTitle>
                <DialogDescription>
                  Update how {editing.name} appears in the public directory and
                  specialist profiles.
                </DialogDescription>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-department-name">Department name</Label>
                <Input
                  id="edit-department-name"
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  maxLength={100}
                  disabled={isSaving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-department-slug">Slug</Label>
                <Input
                  id="edit-department-slug"
                  value={editSlug}
                  onChange={(event) => setEditSlug(event.target.value)}
                  maxLength={120}
                  disabled={isSaving}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="edit-department-description">
                  Description (optional)
                </Label>
                <Textarea
                  id="edit-department-description"
                  value={editDescription}
                  onChange={(event) => setEditDescription(event.target.value)}
                  rows={3}
                  maxLength={1000}
                  disabled={isSaving}
                />
              </div>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEditing(null)}
                  disabled={isSaving}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSaving}
                  className="gap-2 bg-teal-700 text-white hover:bg-teal-600"
                >
                  {isSaving ? (
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Pencil className="size-4" aria-hidden="true" />
                  )}
                  {isSaving ? "Saving changes..." : "Save changes"}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeleting(null);
        }}
      >
        <DialogContent className="max-w-md">
          {deleting && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <DialogTitle>Delete department</DialogTitle>
                <DialogDescription>
                  Remove {deleting.name} from the public directory? Departments
                  that still have verified specialists assigned cannot be
                  deleted.
                </DialogDescription>
              </div>
              <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDeleting(null)}
                  disabled={isDeleting}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  onClick={() => void handleDelete()}
                  disabled={isDeleting}
                  className="gap-2 bg-rose-600 text-white hover:bg-rose-500"
                >
                  {isDeleting ? (
                    <LoaderCircle
                      className="size-4 animate-spin"
                      aria-hidden="true"
                    />
                  ) : (
                    <Trash2 className="size-4" aria-hidden="true" />
                  )}
                  {isDeleting ? "Deleting..." : "Delete department"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </main>
  );
}
