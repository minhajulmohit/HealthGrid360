"use client";

import { useState, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  ChevronDown,
  Menu,
  Search,
  UserRound,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Sidebar } from "@/components/dashboard/Sidebar";
import { NotificationBell } from "@/components/dashboard/NotificationBell";
import {
  getCanonicalDashboardPath,
  type DashboardRole,
} from "@/lib/dashboard-routes";

type DashboardUser = {
  name: string;
  email: string;
  image?: string | null;
};

type DashboardHeaderProps = {
  role: DashboardRole;
  user: DashboardUser;
  onSignOut: () => void;
  isSigningOut?: boolean;
};

const pageTitles: Record<string, string> = {
  "/dashboard/patient": "Patient overview",
  "/dashboard/patient/appointments": "My appointments",
  "/dashboard/patient/wishlist": "Saved Specialists",
  "/dashboard/patient/payments": "Payment history",
  "/dashboard/patient/profile": "Profile settings",
  "/dashboard/patient/settings": "Profile settings",
  "/dashboard/patient/ai-triage": "AI health triage",
  "/dashboard/patient/ai-assistant": "AI health assistant",
  "/dashboard/operator": "Operator overview",
  "/dashboard/operator/analytics": "Operator analytics",
  "/dashboard/operator/queue": "Patient queue",
  "/dashboard/operator/slots": "Slot management",
  "/dashboard/operator/profile": "Profile settings",
  "/dashboard/admin": "Overview & Revenue",
  "/dashboard/admin/analytics": "Overview & Revenue",
  "/dashboard/admin/doctors": "Doctor verification",
  "/dashboard/admin/tickets": "Ticket inbox",
  "/dashboard/admin/transactions": "Transaction audit",
  "/dashboard/admin/settings": "Profile & system settings",
  "/dashboard/admin/users": "User management",
};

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

export function DashboardHeader({
  role,
  user,
  onSignOut,
  isSigningOut = false,
}: DashboardHeaderProps) {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const title = pageTitles[getCanonicalDashboardPath(pathname)] ?? "Dashboard";

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = search.trim();
    setMobileSearchOpen(false);
    router.push(query ? `/doctors?search=${encodeURIComponent(query)}` : "/doctors");
  }

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-xl dark:border-slate-800/80 dark:bg-slate-950/85 sm:px-6 md:px-8">
      <div className="flex min-h-11 items-center gap-3">
        <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SheetTrigger
            aria-label="Open dashboard navigation"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-teal-300 hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-teal-500/40 dark:hover:text-white dark:focus-visible:ring-teal-400 lg:hidden"
          >
            <Menu className="size-5" aria-hidden="true" />
          </SheetTrigger>
          <SheetContent
            side="left"
            className="w-[min(19rem,85vw)] border-slate-200 bg-white p-0 text-slate-900 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
          >
            <SheetHeader className="sr-only">
              <SheetTitle>Dashboard navigation</SheetTitle>
              <SheetDescription>
                Navigate your HealthGrid 360 dashboard.
              </SheetDescription>
            </SheetHeader>
            <Sidebar
              role={role}
              user={user}
              onNavigate={() => setSidebarOpen(false)}
              onSignOut={onSignOut}
              isSigningOut={isSigningOut}
            />
          </SheetContent>
        </Sheet>

        <div className="min-w-0 flex-1">
          <p className="truncate text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-700 dark:text-teal-300">
            {role} workspace
          </p>
          <h1 className="truncate text-base font-semibold text-slate-900 dark:text-slate-100 sm:text-lg">
            {title}
          </h1>
        </div>

        {role !== "ADMIN" && (
          <>
            <form
              role="search"
              onSubmit={handleSearch}
              className="hidden w-full max-w-xs items-center rounded-xl border border-slate-200 bg-white px-3 transition focus-within:border-teal-400 focus-within:ring-2 focus-within:ring-teal-500/10 dark:border-slate-800 dark:bg-slate-900/80 dark:focus-within:border-teal-500/50 md:flex"
            >
              <Search className="size-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search doctors or city..."
                aria-label="Search doctors by name or city"
                className="h-10 min-w-0 flex-1 bg-transparent px-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
              <kbd className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-500 dark:border-slate-700">
                Enter
              </kbd>
            </form>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label="Search doctors"
              aria-expanded={mobileSearchOpen}
              onClick={() => setMobileSearchOpen((open) => !open)}
              className="size-10 shrink-0 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white md:hidden"
            >
              <Search className="size-5" aria-hidden="true" />
            </Button>
          </>
        )}

        {(role === "OPERATOR" || role === "PATIENT" || role === "ADMIN") && (
          <NotificationBell />
        )}

        <DropdownMenu>
          <DropdownMenuTrigger className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 pr-2 text-left transition hover:border-teal-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-slate-700 dark:focus-visible:ring-teal-400">
            <Avatar className="size-8 ring-1 ring-teal-200 dark:ring-teal-500/30">
              {user.image && (
                <AvatarImage
                  src={user.image}
                  alt=""
                  referrerPolicy="no-referrer"
                />
              )}
              <AvatarFallback className="bg-teal-50 text-[11px] font-semibold text-teal-800 dark:bg-teal-950 dark:text-teal-200">
                {getInitials(user.name)}
              </AvatarFallback>
            </Avatar>
            <span className="hidden max-w-28 truncate text-sm font-medium text-slate-800 dark:text-slate-200 xl:block">
              {user.name}
            </span>
            <ChevronDown className="hidden size-4 text-slate-500 xl:block" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-60 border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="px-2 py-2">
                <span className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                  {user.name}
                </span>
                <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">
                  {user.email}
                </span>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator className="bg-slate-200 dark:bg-slate-800" />
            <DropdownMenuItem
              render={
                <Link
                  href={
                    role === "OPERATOR"
                      ? "/dashboard/operator/profile"
                      : role === "PATIENT"
                        ? "/dashboard/patient/settings"
                        : "/dashboard/admin/settings"
                  }
                />
              }
              className="cursor-pointer text-slate-700 focus:bg-slate-100 focus:text-slate-900 dark:text-slate-300 dark:focus:bg-slate-800 dark:focus:text-white"
            >
              <UserRound className="size-4 text-teal-600 dark:text-teal-300" />
              Account settings
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-slate-200 dark:bg-slate-800" />
            <DropdownMenuItem
              onClick={onSignOut}
              disabled={isSigningOut}
              className="cursor-pointer text-rose-700 focus:bg-rose-50 focus:text-rose-800 dark:text-rose-300 dark:focus:bg-rose-500/10 dark:focus:text-rose-200"
            >
              {isSigningOut ? "Signing out..." : "Sign out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {role !== "ADMIN" && mobileSearchOpen && (
        <form
          role="search"
          onSubmit={handleSearch}
          className="mt-3 flex items-center rounded-xl border border-slate-200 bg-white px-3 focus-within:border-teal-400 focus-within:ring-2 focus-within:ring-teal-500/10 dark:border-slate-800 dark:bg-slate-900/80 dark:focus-within:border-teal-500/50 md:hidden"
        >
          <Search className="size-4 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
          <input
            type="search"
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search doctors or city..."
            aria-label="Search doctors by name or city"
            className="h-10 min-w-0 flex-1 bg-transparent px-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
          <Button
            type="submit"
            size="sm"
            className="bg-teal-600 text-white hover:bg-teal-500"
          >
            Search
          </Button>
        </form>
      )}
    </header>
  );
}
