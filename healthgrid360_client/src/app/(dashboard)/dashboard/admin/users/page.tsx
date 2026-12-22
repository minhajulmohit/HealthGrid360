"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  RefreshCw,
  Search,
  ShieldCheck,
  Ban,
  RotateCcw,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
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
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { apiFetch } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import { getDashboardHomePath } from "@/lib/dashboard-routes";

const userRoleSchema = z.enum(["PATIENT", "OPERATOR", "ADMIN"]);
const adminUserSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().email(),
  role: userRoleSchema,
  image: z.string().nullable(),
  clinicAffiliation: z.string().nullable(),
  emailVerified: z.boolean(),
  isSuspended: z.boolean(),
});
const usersResponseSchema = z.object({
  users: z.array(adminUserSchema),
  pagination: z.object({
    page: z.number(),
    limit: z.number(),
    total: z.number(),
    pages: z.number(),
  }),
});
const updateUserResponseSchema = z.object({
  user: adminUserSchema,
});

type AdminUser = z.infer<typeof adminUserSchema>;
type RoleFilter = "ALL" | AdminUser["role"];

function getRoleLabel(role: AdminUser["role"]) {
  if (role === "OPERATOR") return "Doctor / Operator";
  if (role === "ADMIN") return "Admin";
  return "Patient";
}

async function responseMessage(response: Response, fallback: string) {
  const payload: unknown = await response.json().catch(() => null);
  if (
    typeof payload === "object" &&
    payload !== null &&
    "message" in payload &&
    typeof payload.message === "string"
  ) {
    return payload.message;
  }
  return `${fallback} (HTTP ${response.status}).`;
}

function getInitials(name: string) {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0] ?? "")
      .join("")
      .toUpperCase() || "HG"
  );
}

function roleClassName(role: AdminUser["role"]) {
  if (role === "ADMIN") {
    return "border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-400/20 dark:bg-violet-400/10 dark:text-violet-200";
  }
  if (role === "OPERATOR") {
    return "border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-200";
  }
  return "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-400/20 dark:bg-sky-400/10 dark:text-sky-200";
}

export default function AdminUsersPage() {
  const router = useRouter();
  const { data: session, isPending: sessionPending } = useSession();
  const user = session?.user;
  const isAdmin = user?.role === "ADMIN";

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    pages: 0,
  });
  const [updatingSuspensionUserId, setUpdatingSuspensionUserId] =
    useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [updatingUserId, setUpdatingUserId] = useState<string | null>(null);

  useEffect(() => {
    if (sessionPending) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    if (!isAdmin) {
      router.replace(getDashboardHomePath(user?.role) || "/login");
    }
  }, [isAdmin, router, session, sessionPending, user?.role]);

  const loadUsers = useCallback(
    async (signal: AbortSignal) => {
      setIsLoading(true);
      setLoadError(null);
      const params = new URLSearchParams({
        page: String(page),
        limit: String(pagination.limit),
        role: roleFilter,
      });
      if (search.trim()) params.set("search", search.trim());

      try {
        const response = await apiFetch(`/api/admin/users?${params}`, {
          signal,
        });
        if (!response.ok) {
          throw new Error(
            await responseMessage(response, "Could not load users"),
          );
        }
        const payload: unknown = await response.json();
        const parsed = usersResponseSchema.safeParse(payload);
        if (!parsed.success) {
          throw new Error("The users API returned an invalid response.");
        }
        if (!signal.aborted) {
          setUsers(parsed.data.users);
          setPagination(parsed.data.pagination);
        }
      } catch (error) {
        if (!signal.aborted) {
          setLoadError(
            error instanceof Error ? error.message : "Could not load users.",
          );
          setUsers([]);
        }
      } finally {
        if (!signal.aborted) setIsLoading(false);
      }
    },
    [page, pagination.limit, roleFilter, search],
  );

  useEffect(() => {
    if (sessionPending || !isAdmin) return;
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => void loadUsers(controller.signal),
      250,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [isAdmin, loadUsers, sessionPending]);

  async function updateUserRole(user: AdminUser, role: AdminUser["role"]) {
    if (user.role === role) return;
    setUpdatingUserId(user.id);
    try {
      const response = await apiFetch(
        `/api/admin/users/${encodeURIComponent(user.id)}/role`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role }),
        },
      );
      if (!response.ok) {
        throw new Error(
          await responseMessage(response, "Could not update user role"),
        );
      }

      const payload: unknown = await response.json();
      const parsed = updateUserResponseSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error("The user role API returned an invalid response.");
      }

      const updatedUser = parsed.data.user;
      setUsers((currentUsers) =>
        roleFilter === "ALL" || updatedUser.role === roleFilter
          ? currentUsers.map((currentUser) =>
              currentUser.id === updatedUser.id ? updatedUser : currentUser,
            )
          : currentUsers.filter(
              (currentUser) => currentUser.id !== updatedUser.id,
            ),
      );
      if (roleFilter !== "ALL" && roleFilter !== updatedUser.role) {
        const nextTotal = Math.max(0, pagination.total - 1);
        const nextPages = Math.ceil(nextTotal / pagination.limit);
        setPagination((current) => {
          const total = Math.max(0, current.total - 1);
          return {
            ...current,
            total,
            pages: Math.ceil(total / current.limit),
          };
        });
        if (page > nextPages) setPage(Math.max(1, nextPages));
      }
      toast.success(`${updatedUser.name}'s role was updated.`);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not update user role.",
      );
    } finally {
      setUpdatingUserId(null);
    }
  }

  async function updateUserSuspension(
    account: AdminUser,
    isSuspended: boolean,
  ) {
    if (account.id === user?.id) {
      toast.error("You cannot suspend your own admin account.");
      return;
    }
    setUpdatingSuspensionUserId(account.id);
    try {
      const response = await apiFetch(
        `/api/admin/users/${encodeURIComponent(account.id)}/suspension`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isSuspended }),
        },
      );
      if (!response.ok) {
        throw new Error(
          await responseMessage(
            response,
            isSuspended ? "Could not suspend user" : "Could not reactivate user",
          ),
        );
      }
      const payload: unknown = await response.json();
      const parsed = updateUserResponseSchema.safeParse(payload);
      if (!parsed.success) {
        throw new Error("The suspension API returned an invalid response.");
      }
      setUsers((current) =>
        current.map((item) =>
          item.id === parsed.data.user.id ? parsed.data.user : item,
        ),
      );
      toast.success(
        isSuspended
          ? `${account.name} was suspended.`
          : `${account.name} was reactivated.`,
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not update account suspension.",
      );
    } finally {
      setUpdatingSuspensionUserId(null);
    }
  }

  if (sessionPending || !session || !isAdmin) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-3 text-sm text-slate-600 dark:text-slate-300">
        <LoaderCircle
          className="size-5 animate-spin text-teal-600 dark:text-teal-300"
          aria-hidden="true"
        />
        Verifying administrator access…
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1480px] space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-teal-700 dark:text-teal-300">
            <ShieldCheck className="size-5" aria-hidden="true" />
            <p className="text-xs font-semibold uppercase tracking-[0.16em]">
              Administration
            </p>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
            User Management
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            Search platform accounts and update their patient, specialist or
            doctor, or admin role.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => {
            const controller = new AbortController();
            void loadUsers(controller.signal);
          }}
          disabled={isLoading}
          className="gap-2 border-slate-300 dark:border-slate-700"
        >
          {isLoading ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="size-4" aria-hidden="true" />
          )}
          Refresh
        </Button>
      </header>

      <Card className="border border-slate-200 bg-white/80 shadow-sm backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
        <CardHeader className="gap-1 border-b border-slate-100 pb-4 dark:border-slate-800">
          <CardTitle className="text-base text-slate-900 dark:text-slate-100">
            Platform accounts
          </CardTitle>
          <CardDescription className="text-slate-500 dark:text-slate-400">
            {pagination.total} account{pagination.total === 1 ? "" : "s"} found.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_220px]">
            <label className="relative block">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <Input
                value={search}
                onChange={(event) => {
                  setPage(1);
                  setSearch(event.target.value);
                }}
                placeholder="Search by name or email"
                aria-label="Search users by name or email "
                className="pl-9"
              />
            </label>
            <label className="sr-only" htmlFor="admin-user-role-filter">
              Filter users by role
            </label>
            <Select
              id="admin-user-role-filter"
              value={roleFilter}
              onChange={(event) => {
                setPage(1);
                setRoleFilter(event.target.value as RoleFilter);
              }}
              aria-label="Filter users by role"
            >
              <option value="ALL">All roles</option>
              <option value="PATIENT">Patients</option>
              <option value="OPERATOR">Doctors / Operator</option>
              <option value="ADMIN">Admins</option>
            </Select>
          </div>

          {loadError ? (
            <div
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/5 dark:text-rose-200"
            >
              {loadError}
            </div>
          ) : isLoading ? (
            <div
              role="status"
              className="flex items-center justify-center gap-3 py-12 text-sm text-slate-600 dark:text-slate-300"
            >
              <LoaderCircle
                className="size-5 animate-spin text-teal-600 dark:text-teal-300"
                aria-hidden="true"
              />
              Loading users…
            </div>
          ) : users.length === 0 ? (
            <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 px-5 py-12 text-center dark:border-slate-700">
              <UsersRound
                className="size-9 text-slate-400 dark:text-slate-500"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-semibold text-slate-800 dark:text-slate-200">
                No users match these filters.
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Try another search term or role.
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-64">User</TableHead>
                      <TableHead className="min-w-44">Role</TableHead>
                      <TableHead className="min-w-40">Account</TableHead>
                      <TableHead className="min-w-72 text-right">
                        Role &amp; account actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((account) => (
                      <TableRow key={account.id}>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar className="size-9 border border-slate-200 dark:border-slate-700">
                              {account.image && (
                                <AvatarImage
                                  src={account.image}
                                  alt=""
                                  referrerPolicy="no-referrer"
                                />
                              )}
                              <AvatarFallback className="bg-teal-50 text-xs font-semibold text-teal-800 dark:bg-teal-400/10 dark:text-teal-200">
                                {getInitials(account.name)}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <p className="truncate font-medium text-slate-900 dark:text-slate-100">
                                {account.name}
                              </p>
                              <p className="break-all text-xs text-slate-500 dark:text-slate-400">
                                {account.email}
                              </p>
                              {account.clinicAffiliation && (
                                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                  {account.clinicAffiliation}
                                </p>
                              )}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={roleClassName(account.role)}
                          >
                            {getRoleLabel(account.role)}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1.5">
                            <Badge
                              variant="outline"
                              className={
                                account.emailVerified
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200"
                                  : "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200"
                              }
                            >
                              {account.emailVerified
                                ? "Email verified"
                                : "Unverified"}
                            </Badge>
                            {account.isSuspended && (
                              <Badge
                                variant="outline"
                                className="border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-400/20 dark:bg-rose-400/10 dark:text-rose-200"
                              >
                                Suspended
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex flex-col items-end gap-2">
                            <Select
                              value={account.role}
                              disabled={updatingUserId === account.id}
                              onChange={(event) =>
                                void updateUserRole(
                                  account,
                                  event.target.value as AdminUser["role"],
                                )
                              }
                              aria-label={`Change role for ${account.name}`}
                              className="max-w-48"
                            >
                              <option value="PATIENT">Patient</option>
                              <option value="OPERATOR">Doctor / Operator</option>
                              <option value="ADMIN">Admin</option>
                            </Select>
                            <Button
                              type="button"
                              size="sm"
                              variant={account.isSuspended ? "outline" : "ghost"}
                              disabled={
                                updatingSuspensionUserId === account.id ||
                                account.id === user?.id
                              }
                              onClick={() =>
                                void updateUserSuspension(
                                  account,
                                  !account.isSuspended,
                                )
                              }
                              className={
                                account.isSuspended
                                  ? "gap-1.5 border-emerald-300 text-emerald-700"
                                  : "gap-1.5 text-rose-700 hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-500/10"
                              }
                            >
                              {account.isSuspended ? (
                                <RotateCcw className="size-3.5" />
                              ) : (
                                <Ban className="size-3.5" />
                              )}
                              {account.isSuspended ? "Reactivate" : "Suspend"}
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Page {pagination.pages ? pagination.page : 0} of{" "}
                  {pagination.pages}
                </p>
                <div className="flex gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page <= 1 || isLoading}
                    onClick={() => setPage((current) => current - 1)}
                    className="gap-1"
                  >
                    <ChevronLeft className="size-4" aria-hidden="true" />
                    Previous
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={page >= pagination.pages || isLoading}
                    onClick={() => setPage((current) => current + 1)}
                    className="gap-1"
                  >
                    Next
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
