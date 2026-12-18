"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Activity,
  CalendarDays,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldCheck,
  Users,
  WalletCards,
} from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { HeartbeatLogo } from "@/components/shared/HeartbeatLogo";
import {
  DASHBOARD_HOME_PATHS,
  type DashboardRole,
} from "@/lib/dashboard-routes";

type DashboardUser = {
  name: string;
  email: string;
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
    { label: "Overview", href: "/patient", Icon: LayoutDashboard },
    { label: "My Appointments", href: "/patient/appointments", Icon: CalendarDays },
    { label: "Payment History", href: "/patient/history", Icon: WalletCards },
    { label: "AI Health Triage", href: "/ai-assistant", Icon: Activity },
  ],
  OPERATOR: [
    { label: "Overview", href: "/operator", Icon: LayoutDashboard },
    { label: "Patient Queue", href: "/operator/patients", Icon: Users },
    { label: "Slot Management", href: "/operator/slots", Icon: CalendarDays },
  ],
  ADMIN: [
    { label: "Overview", href: "/admin", Icon: LayoutDashboard },
    { label: "Analytics & Revenue", href: "/admin/analytics", Icon: Activity },
    { label: "Doctor Verification", href: "/admin/doctors", Icon: ShieldCheck },
    { label: "Transaction Audit", href: "/admin/transactions", Icon: CreditCard },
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

  return (
    <aside className="flex h-full flex-col border-r border-slate-200 bg-white/95 text-slate-900 backdrop-blur-xl">
      <div className="border-b border-slate-200 px-5 py-5">
        <Link
          href="/"
          onClick={onNavigate}
          aria-label="HealthGrid 360 home"
          className="inline-flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-400"
        >
          <HeartbeatLogo className="size-8 text-teal-600" />
          <span className="text-base font-bold tracking-tight">
            HealthGrid <span className="text-teal-700">360</span>
          </span>
        </Link>
        <div className="mt-4">
          <Badge
            variant="outline"
            className="border-teal-200 bg-teal-50 text-[10px] font-semibold tracking-[0.12em] text-teal-800"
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
            pathname,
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
                  ? "border-teal-200 bg-teal-50 text-teal-800 shadow-[inset_0_0_18px_rgba(13,148,136,0.05)]"
                  : "border-transparent text-slate-600 hover:border-slate-200 hover:bg-slate-50 hover:text-slate-900"
              }`}
            >
              <Icon
                className={`size-4 transition-colors ${
                  active
                    ? "text-teal-700"
                    : "text-slate-400 group-hover:text-teal-700"
                }`}
                aria-hidden="true"
              />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-200 p-3">
        <Link
          href="/profile"
          onClick={onNavigate}
          className="mb-2 flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3 transition hover:border-teal-300 hover:bg-teal-50/50"
        >
          <Avatar className="size-9 ring-1 ring-teal-200">
            <AvatarFallback className="bg-teal-50 text-xs font-semibold text-teal-800">
              {getInitials(user.name)}
            </AvatarFallback>
          </Avatar>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-slate-900">
              {user.name}
            </span>
            <span className="block truncate text-xs text-slate-500">
              {user.email}
            </span>
          </span>
          <Settings className="size-4 text-slate-500" aria-hidden="true" />
        </Link>
        <Button
          type="button"
          variant="ghost"
          disabled={isSigningOut}
          onClick={onSignOut}
          className="h-10 w-full justify-start gap-3 rounded-xl px-3 text-slate-600 hover:bg-rose-50 hover:text-rose-700"
        >
          <LogOut className="size-4" aria-hidden="true" />
          {isSigningOut ? "Signing out..." : "Sign out"}
        </Button>
      </div>
    </aside>
  );
}
