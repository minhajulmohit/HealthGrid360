"use client";

import { useState, type FormEvent } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  Bell,
  ChevronDown,
  Menu,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { HeartbeatLogo } from "@/components/shared/HeartbeatLogo";
import { Sidebar } from "@/components/dashboard/Sidebar";
import type { DashboardRole } from "@/lib/dashboard-routes";

type DashboardUser = {
  name: string;
  email: string;
};

type DashboardHeaderProps = {
  role: DashboardRole;
  user: DashboardUser;
  onSignOut: () => void;
  isSigningOut?: boolean;
};

const pageTitles: Record<string, string> = {
  "/patient": "Patient overview",
  "/patient/appointments": "My appointments",
  "/patient/history": "Payment history",
  "/ai-assistant": "AI health triage",
  "/operator": "Operator overview",
  "/operator/analytics": "Operator analytics",
  "/operator/patients": "Patient queue",
  "/operator/slots": "Slot management",
  "/admin": "Admin overview",
  "/admin/analytics": "Analytics & revenue",
  "/admin/doctors": "Doctor verification",
  "/admin/transactions": "Transaction audit",
  "/admin/users": "User management",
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
  const title = pageTitles[pathname] ?? "Dashboard";

  function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const query = search.trim();
    setMobileSearchOpen(false);
    router.push(query ? `/doctors?search=${encodeURIComponent(query)}` : "/doctors");
  }

  return (
    <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/90 px-4 py-3 backdrop-blur-xl sm:px-6 md:px-8">
      <div className="flex min-h-11 items-center gap-3">
        <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
          <SheetTrigger
            aria-label="Open dashboard navigation"
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:border-teal-300 hover:text-teal-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 lg:hidden"
          >
            <Menu className="size-5" aria-hidden="true" />
          </SheetTrigger>
          <SheetContent
            side="left"
            className="w-[min(19rem,85vw)] border-slate-200 bg-white p-0 text-slate-900"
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
          <p className="truncate text-[11px] font-semibold uppercase tracking-[0.16em] text-teal-700">
            {role} workspace
          </p>
          <h1 className="truncate text-base font-semibold text-slate-900 sm:text-lg">
            {title}
          </h1>
        </div>

        <form
          role="search"
          onSubmit={handleSearch}
          className="hidden w-full max-w-xs items-center rounded-xl border border-slate-200 bg-white px-3 transition focus-within:border-teal-400 focus-within:ring-2 focus-within:ring-teal-500/10 md:flex"
        >
          <Search className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search doctors..."
            aria-label="Search doctors"
            className="h-10 min-w-0 flex-1 bg-transparent px-2 text-sm text-slate-900 outline-none placeholder:text-slate-400"
          />
          <kbd className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-500">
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
          className="size-10 shrink-0 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 md:hidden"
        >
          <Search className="size-5" aria-hidden="true" />
        </Button>

        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="Notifications"
          onClick={() => toast.info("You are all caught up.")}
          className="relative size-10 shrink-0 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          <Bell className="size-5" aria-hidden="true" />
          <span className="absolute right-2 top-2 size-1.5 rounded-full bg-teal-500 ring-2 ring-white" />
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger className="flex min-w-0 items-center gap-2 rounded-xl border border-slate-200 bg-white p-1.5 pr-2 text-left transition hover:border-teal-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500">
            <Avatar className="size-8 ring-1 ring-teal-200">
              <AvatarFallback className="bg-teal-50 text-[11px] font-semibold text-teal-800">
                {getInitials(user.name)}
              </AvatarFallback>
            </Avatar>
            <span className="hidden max-w-28 truncate text-sm font-medium text-slate-800 xl:block">
              {user.name}
            </span>
            <ChevronDown className="hidden size-4 text-slate-500 xl:block" aria-hidden="true" />
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className="w-60 border-slate-200 bg-white text-slate-900"
          >
            <DropdownMenuGroup>
              <DropdownMenuLabel className="px-2 py-2">
                <span className="block truncate text-sm font-medium text-slate-900">
                  {user.name}
                </span>
                <span className="mt-0.5 block truncate text-xs text-slate-500">
                  {user.email}
                </span>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator className="bg-slate-200" />
            <DropdownMenuItem
              render={<Link href="/profile" />}
              className="cursor-pointer text-slate-700 focus:bg-slate-100 focus:text-slate-900"
            >
              <HeartbeatLogo className="size-4 text-teal-300" />
              Account settings
            </DropdownMenuItem>
            <DropdownMenuSeparator className="bg-slate-200" />
            <DropdownMenuItem
              onClick={onSignOut}
              disabled={isSigningOut}
              className="cursor-pointer text-rose-700 focus:bg-rose-50 focus:text-rose-800"
            >
              {isSigningOut ? "Signing out..." : "Sign out"}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {mobileSearchOpen && (
        <form
          role="search"
          onSubmit={handleSearch}
          className="mt-3 flex items-center rounded-xl border border-slate-200 bg-white px-3 focus-within:border-teal-400 focus-within:ring-2 focus-within:ring-teal-500/10 md:hidden"
        >
          <Search className="size-4 shrink-0 text-slate-400" aria-hidden="true" />
          <input
            type="search"
            autoFocus
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search doctors..."
            aria-label="Search doctors"
            className="h-10 min-w-0 flex-1 bg-transparent px-2 text-sm text-slate-900 outline-none placeholder:text-slate-400"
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
