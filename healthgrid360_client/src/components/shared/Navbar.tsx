"use client";

import {
  Avatar,
  AvatarFallback,
  AvatarImage,
} from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Activity,
  CalendarDays,
  ChartNoAxesCombined,
  ChevronDown,
  CreditCard,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Settings,
  ShieldCheck,
  Sun,
  Users,
} from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  type MouseEvent,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";
import { HeartbeatSound } from "@/components/shared/HeartbeatSound";
import { HeartbeatLogo } from "@/components/shared/HeartbeatLogo";
import { NavWaterRipple } from "@/components/shared/NavWaterRipple";
import { signOut, useSession } from "@/lib/auth-client";
import {
  getRoleForDashboardPath,
  isDashboardRole,
  type DashboardRole,
} from "@/lib/dashboard-routes";

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => {
    finished: Promise<void>;
  };
};

const NAV_LINKS = [
  { label: "Home", href: "/" },
  { label: "Find Specialists", href: "/doctors" },
  { label: "Clinics & Departments", href: "/departments" },
  { label: "How It Works", href: "/how-it-works" },
  { label: "AI Assistant", href: "/ai-assistant" },
];

const ROLE_MENU_ITEMS = {
  PATIENT: [
    { label: "Dashboard", href: "/dashboard/patient", Icon: LayoutDashboard },
    { label: "My Appointments", href: "/dashboard/patient/appointments", Icon: CalendarDays },
    { label: "AI Assistant", href: "/dashboard/patient/ai-assistant", Icon: Activity },
    { label: "Profile Settings", href: "/dashboard/patient/settings", Icon: Settings },
  ],
  OPERATOR: [
    { label: "Dashboard", href: "/dashboard/operator", Icon: LayoutDashboard },
    { label: "Patient Queue", href: "/dashboard/operator/queue", Icon: Users },
    { label: "Slot Management", href: "/dashboard/operator/slots", Icon: CalendarDays },
    { label: "Analytics", href: "/dashboard/operator/analytics", Icon: ChartNoAxesCombined },
    { label: "Profile Settings", href: "/dashboard/operator/profile", Icon: Settings },
  ],
  ADMIN: [
    { label: "Overview & Revenue", href: "/dashboard/admin", Icon: LayoutDashboard },
    { label: "Doctor Verification", href: "/dashboard/admin/doctors", Icon: ShieldCheck },
    { label: "Transaction Audit", href: "/dashboard/admin/transactions", Icon: CreditCard },
    { label: "Profile & System Settings", href: "/dashboard/admin/settings", Icon: Settings },
  ],
} satisfies Record<
  DashboardRole,
  Array<{
    label: string;
    href: string;
    Icon: typeof LayoutDashboard;
  }>
>;

const subscribeToNothing = () => () => {};
const getClientMountedSnapshot = () => true;
const getServerMountedSnapshot = () => false;

function isActiveLink(href: string, pathname: string) {
  if (href.includes("#")) return false;
  if (href === "/") return pathname === "/";
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLinks({
  pathname,
  onNavigate,
  vertical = false,
}: {
  pathname: string;
  onNavigate?: () => void;
  vertical?: boolean;
}) {
  return NAV_LINKS.map(({ label, href }) => {
    const active = isActiveLink(href, pathname);

    return (
      <Link
        key={href}
        href={href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={[
          "rounded-md px-3 py-2 text-sm font-medium transition-colors",
          active
            ? "bg-secondary/10 text-secondary"
            : "text-foreground/80 hover:bg-muted hover:text-foreground",
          vertical ? "w-full" : "whitespace-nowrap",
        ].join(" ")}
      >
        {label}
      </Link>
    );
  });
}

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase() || "HG";
}

function getRoleLabel(role: DashboardRole | null) {
  switch (role) {
    case "PATIENT":
      return "Patient";
    case "OPERATOR":
      return "Doctor / Operator";
    case "ADMIN":
      return "System Admin";
    default:
      return "Member";
  }
}

export function Navbar() {
  const pathname = usePathname() ?? "/";
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useSyncExternalStore(
    subscribeToNothing,
    getClientMountedSnapshot,
    getServerMountedSnapshot,
  );
  const [mobileOpen, setMobileOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const { data: session, isPending: isSessionPending } = useSession();
  const user = session?.user;
  const role = isDashboardRole(user?.role) ? user.role : null;
  const isDark = resolvedTheme === "dark";
  const menuItems = role ? ROLE_MENU_ITEMS[role] : [];

  if (getRoleForDashboardPath(pathname)) {
    return null;
  }

  function toggleTheme(button: HTMLButtonElement) {
    const nextTheme = isDark ? "light" : "dark";
    const transitionDocument = document as ViewTransitionDocument;

    if (!transitionDocument.startViewTransition) {
      setTheme(nextTheme);
      return;
    }

    const root = document.documentElement;
    const bounds = button.getBoundingClientRect();
    const originX = bounds.left + bounds.width / 2;
    const originY = bounds.top + bounds.height / 2;
    const radius =
      Math.ceil(
        Math.hypot(
          Math.max(originX, window.innerWidth - originX),
          Math.max(originY, window.innerHeight - originY),
        ),
      ) + 20;

    root.style.setProperty("--theme-reveal-origin-x", `${originX}px`);
    root.style.setProperty("--theme-reveal-origin-y", `${originY}px`);
    root.style.setProperty("--theme-reveal-radius", `${radius}px`);

    const transition = transitionDocument.startViewTransition(() => {
      flushSync(() => setTheme(nextTheme));
    });
    const clearRevealOrigin = () => {
      root.style.removeProperty("--theme-reveal-origin-x");
      root.style.removeProperty("--theme-reveal-origin-y");
      root.style.removeProperty("--theme-reveal-radius");
    };

    void transition.finished.then(clearRevealOrigin, clearRevealOrigin);
  }

  async function logOut() {
    setIsLoggingOut(true);

    try {
      const { error } = await signOut();
      if (error) {
        toast.error(error.message || "Unable to sign out.");
        return;
      }

      toast.success("You have been signed out.");
      setMobileOpen(false);
      router.replace("/");
      router.refresh();
    } catch (error) {
      console.error("Sign out failed", error);
      toast.error("Unable to sign out. Please try again.");
    } finally {
      setIsLoggingOut(false);
    }
  }

  function renderThemeToggle() {
    return (
      <Button
        type="button"
        variant="ghost"
        size="icon"
        onClick={(event: MouseEvent<HTMLButtonElement>) =>
          toggleTheme(event.currentTarget)
        }
        disabled={!mounted}
        aria-label={
          mounted
            ? isDark
              ? "Switch to light theme"
              : "Switch to dark theme"
            : "Toggle color theme"
        }
        title={mounted ? (isDark ? "Light theme" : "Dark theme") : undefined}
      >
        {mounted && isDark ? (
          <Sun aria-hidden="true" />
        ) : (
          <Moon aria-hidden="true" />
        )}
      </Button>
    );
  }

  function renderUserMenu() {
    if (isSessionPending) {
      return (
        <div
          aria-label="Loading account"
          role="status"
          className="flex items-center gap-2"
        >
          <Skeleton className="size-9 rounded-full" />
          <Skeleton className="hidden h-8 w-24 xl:block" />
        </div>
      );
    }

    if (!user) {
      return (
        <div className="flex items-center gap-2">
          <Button
            variant="ghost"
            nativeButton={false}
            render={<Link href="/login" />}
          >
            Login
          </Button>
          <Button
            className="bg-secondary text-secondary-foreground hover:bg-secondary/90"
            nativeButton={false}
            render={<Link href="/register" />}
          >
            Register
          </Button>
        </div>
      );
    }

    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Open ${user.name || "account"}'s account menu`}
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Avatar>
            {user.image && (
              <AvatarImage
                src={user.image}
                alt={`${user.name || "User"} profile`}
                referrerPolicy="no-referrer"
              />
            )}
            <AvatarFallback>{initials(user.name || user.email)}</AvatarFallback>
          </Avatar>
          <span className="hidden xl:flex xl:flex-col xl:items-start">
            <span className="max-w-32 truncate text-sm font-medium text-foreground">
              {user.name || user.email}
            </span>
            <Badge variant="secondary">
              {role ?? "MEMBER"}
            </Badge>
          </span>
          <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              <span className="block truncate text-sm font-medium text-foreground">
                {user.name || user.email}
              </span>
              <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                {user.email}
              </span>
              <Badge variant="secondary" className="mt-2">
                {getRoleLabel(role)}
              </Badge>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          {menuItems.map(({ label, href, Icon }) => (
            <DropdownMenuItem
              key={href}
              render={<Link href={href} />}
            >
              <Icon aria-hidden="true" />
              {label}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            variant="destructive"
            disabled={isLoggingOut}
            onClick={logOut}
          >
            <LogOut aria-hidden="true" />
            {isLoggingOut ? "Signing out..." : "Sign out"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <header className="sticky top-0 z-50 w-full px-3 pt-3 sm:px-5 sm:pt-4">
      <div className="healthgrid-glass-navbar relative mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 overflow-hidden rounded-full px-4 sm:px-6">
        <NavWaterRipple />
        <div className="relative z-10 flex shrink-0 items-center gap-2">
          <Link
            href="/"
            className="flex shrink-0 items-center gap-2 rounded-md text-lg font-bold tracking-tight text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="HealthGrid 360 home"
          >
            <HeartbeatLogo className="size-8 text-secondary" />
            <span>
              <span className="text-primary">Health</span>
              <span className="text-secondary">Grid360</span>
            </span>
          </Link>
          <HeartbeatSound />
        </div>

        <nav
          className="relative z-10 hidden items-center gap-1 xl:flex"
          aria-label="Main navigation"
        >
          <NavLinks pathname={pathname} />
        </nav>

        <div className="relative z-10 hidden shrink-0 items-center gap-2 xl:flex">
          {renderThemeToggle()}
          {renderUserMenu()}
        </div>

        <div className="relative z-10 flex shrink-0 items-center gap-1 xl:hidden">
          {renderThemeToggle()}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger
              aria-label="Open navigation menu"
              aria-expanded={mobileOpen}
              className="inline-flex size-9 items-center justify-center rounded-md text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Menu className="size-5" aria-hidden="true" />
            </SheetTrigger>
            <SheetContent
              side="right"
              className="w-[min(22rem,85vw)] gap-0 p-0"
            >
              <SheetHeader className="border-b border-border pr-14">
                <SheetTitle className="flex items-center gap-2">
                  <HeartbeatLogo className="size-7 text-secondary" />
                  HealthGrid 360
                </SheetTitle>
                <SheetDescription>
                  Telehealth appointments, made simple.
                </SheetDescription>
              </SheetHeader>
              <nav
                className="flex flex-col gap-1 border-b border-border px-4 py-4"
                aria-label="Mobile navigation"
              >
                <NavLinks
                  pathname={pathname}
                  onNavigate={() => setMobileOpen(false)}
                  vertical
                />
              </nav>
              {isSessionPending ? (
                <div
                  aria-label="Loading account"
                  role="status"
                  className="flex items-center gap-3 p-4"
                >
                  <Skeleton className="size-10 rounded-full" />
                  <div className="space-y-2">
                    <Skeleton className="h-3.5 w-28" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </div>
              ) : user ? (
                <div className="flex flex-col gap-3 p-4">
                  <div className="flex items-center gap-3">
                    <Avatar size="lg">
                      {user.image && (
                        <AvatarImage
                          src={user.image}
                          alt={`${user.name || "User"} profile`}
                          referrerPolicy="no-referrer"
                        />
                      )}
                      <AvatarFallback>
                        {initials(user.name || user.email)}
                      </AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {user.name || user.email}
                      </p>
                      <p className="truncate text-xs text-muted-foreground">
                        {user.email}
                      </p>
                      <Badge variant="secondary" className="mt-1">
                        {getRoleLabel(role)}
                      </Badge>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    {menuItems.map(({ label, href, Icon }) => (
                      <Link
                        key={href}
                        href={href}
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-muted"
                      >
                        <Icon className="size-4" aria-hidden="true" />
                        {label}
                      </Link>
                    ))}
                    <Button
                      type="button"
                      variant="ghost"
                      disabled={isLoggingOut}
                      className="justify-start text-destructive hover:text-destructive"
                      onClick={logOut}
                    >
                      <LogOut aria-hidden="true" />
                      {isLoggingOut ? "Signing out..." : "Sign out"}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col gap-2 p-4">
                  <Button
                    variant="ghost"
                    className="w-full"
                    nativeButton={false}
                    render={
                      <Link
                        href="/login"
                        onClick={() => setMobileOpen(false)}
                      />
                    }
                  >
                    Login
                  </Button>
                  <Button
                    className="w-full bg-secondary text-secondary-foreground hover:bg-secondary/90"
                    nativeButton={false}
                    render={
                      <Link
                        href="/register"
                        onClick={() => setMobileOpen(false)}
                      />
                    }
                  >
                    Register
                  </Button>
                </div>
              )}
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
