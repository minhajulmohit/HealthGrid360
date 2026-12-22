"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { z } from "zod";
import {
  Activity,
  Building2,
  CalendarDays,
  CreditCard,
  ChartNoAxesCombined,
  Heart,
  Inbox,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Users,
  WalletCards,
} from "lucide-react";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HeartbeatLogo } from "@/components/shared/HeartbeatLogo";
import { apiFetch } from "@/lib/api-client";
import {
  getCanonicalDashboardPath,
  DASHBOARD_HOME_PATHS,
  type DashboardRole,
} from "@/lib/dashboard-routes";

const unresolvedTicketResponseSchema = z.object({
  tickets: z.array(
    z.object({
      status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]),
    }),
  ),
});

type DashboardUser = {
  name: string;
  email: string;
  image?: string | null;
};

type SidebarProps = {
  role: DashboardRole;
  user: DashboardUser;
  onNavigate?: () => void;
  onSignOut: () => void;
  isSigningOut?: boolean;
};

const navigation = {
  PATIENT: [
    { label: "Overview", href: "/dashboard/patient", Icon: LayoutDashboard },
    { label: "My Appointments", href: "/dashboard/patient/appointments", Icon: CalendarDays },
    { label: "Payment History", href: "/dashboard/patient/payments", Icon: WalletCards },
    { label: "Saved Specialists", href: "/dashboard/patient/wishlist", Icon: Heart },
    { label: "AI Health Triage", href: "/dashboard/patient/ai-assistant", Icon: Activity },
    { label: "Profile Settings", href: "/dashboard/patient/settings", Icon: Settings },
  ],
  OPERATOR: [
    { label: "Overview", href: "/dashboard/operator", Icon: LayoutDashboard },
    { label: "Patient Queue", href: "/dashboard/operator/queue", Icon: Users },
    { label: "Slot Management", href: "/dashboard/operator/slots", Icon: CalendarDays },
    { label: "Analytics", href: "/dashboard/operator/analytics", Icon: ChartNoAxesCombined },
    { label: "Profile Settings", href: "/dashboard/operator/profile", Icon: Settings },
  ],
  ADMIN: [
    { label: "Overview & Revenue", href: "/dashboard/admin", Icon: LayoutDashboard },
    { label: "User Management", href: "/dashboard/admin/users", Icon: Users },
    { label: "Doctor Verification", href: "/dashboard/admin/doctors", Icon: ShieldCheck },
    { label: "Clinics & Departments", href: "/dashboard/admin/departments", Icon: Building2 },
    { label: "Transaction Audit", href: "/dashboard/admin/transactions", Icon: CreditCard },
    { label: "Ticket Inbox", href: "/dashboard/admin/tickets", Icon: Inbox },
    { label: "Profile & System Settings", href: "/dashboard/admin/settings", Icon: Settings },
  ],
} satisfies Record<
  DashboardRole,
  Array<{ label: string; href: string; Icon: typeof LayoutDashboard }>
>;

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

function isActivePath(pathname: string, href: string, homeHref: string) {
  if (href === homeHref) return pathname === href;
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function Sidebar({
  role,
  user,
  onNavigate,
  onSignOut,
  isSigningOut = false,
}: SidebarProps) {
  const pathname = usePathname() ?? "/";
  const [unresolvedTicketCount, setUnresolvedTicketCount] = useState(0);

  useEffect(() => {
    if (role !== "ADMIN") return;

    let active = true;
    const refreshCount = async () => {
      try {
        const response = await apiFetch("/api/support/tickets");
        if (!response.ok) {
          throw new Error(`Unable to load ticket count (HTTP ${response.status}).`);
        }
        const payload: unknown = await response.json();
        const parsed = unresolvedTicketResponseSchema.safeParse(payload);
        if (!parsed.success) {
          throw new Error("The ticket inbox returned an invalid response.");
        }
        if (active) {
          setUnresolvedTicketCount(
            parsed.data.tickets.filter(
              (ticket) => ticket.status !== "RESOLVED",
            ).length,
          );
        }
      } catch (error) {
        if (active) {
          console.error("Loading unresolved ticket count failed", error);
        }
      }
    };

    void refreshCount();
    const timer = window.setInterval(() => void refreshCount(), 45_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [role]);

  return (
    <aside className="flex h-full flex-col border-r border-slate-200 bg-white/95 text-slate-900 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-900/80 dark:text-slate-100">
      <div className="border-b border-slate-200 px-5 py-5 dark:border-slate-800/80">
        <Link
          href="/"
          onClick={onNavigate}
          aria-label="HealthGrid 360 home"
          className="inline-flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
        >
          <HeartbeatLogo className="size-8 text-teal-600 dark:text-teal-300" />
          <span className="text-base font-bold tracking-tight">
            HealthGrid <span className="text-teal-700 dark:text-teal-300">360</span>
          </span>
        </Link>
        <div className="mt-4">
          <Badge
            variant="outline"
            className="border-teal-200 bg-teal-50 text-[10px] font-semibold tracking-[0.12em] text-teal-800 dark:border-teal-400/30 dark:bg-teal-400/10 dark:text-teal-200"
          >
            {role}
          </Badge>
        </div>
      </div>

      <nav
        aria-label={`${role.toLowerCase()} dashboard`}
        className="flex-1 space-y-1 overflow-y-auto px-3 py-5"
      >
        {navigation[role].map(({ label, href, Icon }) => {
          const active = isActivePath(
            getCanonicalDashboardPath(pathname),
            href,
            DASHBOARD_HOME_PATHS[role],
          );

          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={`group flex items-center gap-3 rounded-xl border px-3 py-2.5 text-sm font-medium transition duration-200 ${
                active
                  ? "border-teal-200 bg-teal-50 text-teal-800 shadow-[inset_0_0_18px_rgba(13,148,136,0.05)] dark:border-teal-400/20 dark:bg-teal-400/10 dark:text-teal-100 dark:shadow-[inset_0_0_18px_rgba(45,212,191,0.06)]"
                  : "border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-400 dark:hover:border-slate-700 dark:hover:bg-slate-800/70 dark:hover:text-slate-100"
              }`}
            >
              <Icon
                className={`size-4 transition-colors ${
                  active
                    ? "text-teal-700 dark:text-teal-300"
                    : "text-slate-400 group-hover:text-teal-700 dark:text-slate-500 dark:group-hover:text-teal-300"
                }`}
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">{label}</span>
              {role === "ADMIN" &&
                href === "/dashboard/admin/tickets" &&
                unresolvedTicketCount > 0 && (
                  <span
                    aria-label={`${unresolvedTicketCount} unresolved tickets`}
                    className="inline-flex min-w-5 items-center justify-center rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white"
                  >
                    {unresolvedTicketCount > 99 ? "99+" : unresolvedTicketCount}
                  </span>
                )}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-3 dark:border-slate-800/80">
        <div className="mb-2 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950/60">
          <Avatar className="size-9 ring-1 ring-teal-200 dark:ring-teal-500/30">
            {user.image && (
              <AvatarImage
                src={user.image}
                alt=""
                referrerPolicy="no-referrer"
              />
            )}
            <AvatarFallback className="bg-teal-50 text-xs font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-200">
              {getInitials(user.name)}
            </AvatarFallback>
          </Avatar>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">
              {user.name}
            </span>
            <span className="block truncate text-xs text-slate-500">
              {user.email}
            </span>
          </span>
        </div>
        <Button
          type="button"
          variant="ghost"
          disabled={isSigningOut}
          onClick={onSignOut}
          className="h-10 w-full justify-start gap-3 rounded-xl px-3 text-slate-600 hover:bg-rose-50 hover:text-rose-700 dark:text-slate-400 dark:hover:bg-rose-500/10 dark:hover:text-rose-300"
        >
          <LogOut className="size-4" aria-hidden="true" />
          {isSigningOut ? "Signing out..." : "Sign out"}
        </Button>
      </div>
    </aside>
  );
}
