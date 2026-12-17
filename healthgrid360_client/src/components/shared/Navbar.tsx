"use client";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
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
import { HeartbeatSound } from "@/components/shared/HeartbeatSound";
import { HeartbeatLogo } from "@/components/shared/HeartbeatLogo";
import { NavWaterRipple } from "@/components/shared/NavWaterRipple";
import {
  CalendarDays,
  ChevronDown,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  Moon,
  Sun,
  UserRound,
} from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  type MouseEvent,
  useCallback,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import { toast } from "sonner";

type UserRole = "PATIENT" | "OPERATOR" | "ADMIN";

type MockUser = {
  name: string;
  role: UserRole;
};

type ViewTransitionDocument = Document & {
  startViewTransition?: (callback: () => void) => {
    finished: Promise<void>;
  };
};

const NAV_LINKS = [
  { label: "Home", href: "/" },
  { label: "Find Specialists", href: "/doctors" },
  { label: "Clinics & Departments", href: "/departments" },
  { label: "How It Works", href: "/#how-it-works" },
  { label: "AI Health Assistant", href: "/ai-assistant" },
];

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
    .toUpperCase();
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
  const [user, setUser] = useState<MockUser | null>(null);
  const [logoAnimationKey, setLogoAnimationKey] = useState(0);
  const isDark = resolvedTheme === "dark";
  const dashboardHref = user
    ? `/dashboard/${user.role.toLowerCase()}`
    : "/dashboard/patient";
  const roleAction = user?.role === "PATIENT"
    ? { label: "My Appointments", href: "/dashboard/patient/appointments" }
    : user?.role === "OPERATOR"
      ? { label: "Queue", href: "/dashboard/operator/queue" }
      : null;

  const restartLogoAnimation = useCallback(() => {
    setLogoAnimationKey((key) => key + 1);
  }, []);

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

  function logOut() {
    toast.success("You have been logged out.");
    setUser(null);
    setMobileOpen(false);
    router.push("/login");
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
          aria-label={`Open ${user.name}'s account menu`}
          className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-left outline-none transition-colors hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Avatar>
            <AvatarFallback>{initials(user.name)}</AvatarFallback>
          </Avatar>
          <span className="hidden xl:flex xl:flex-col xl:items-start">
            <span className="max-w-32 truncate text-sm font-medium text-foreground">
              {user.name}
            </span>
            <Badge variant="secondary">{user.role}</Badge>
          </span>
          <ChevronDown className="size-4 text-muted-foreground" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuLabel>
            <span className="block text-sm font-medium text-foreground">
              {user.name}
            </span>
            <Badge variant="secondary" className="mt-1">
              {user.role}
            </Badge>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem render={<Link href={dashboardHref} />}>
            <LayoutDashboard aria-hidden="true" />
            Dashboard
          </DropdownMenuItem>
          {roleAction && (
            <DropdownMenuItem render={<Link href={roleAction.href} />}>
              {user.role === "PATIENT" ? (
                <CalendarDays aria-hidden="true" />
              ) : (
                <ListChecks aria-hidden="true" />
              )}
              {roleAction.label}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem render={<Link href="/profile" />}>
            <UserRound aria-hidden="true" />
            Profile Settings
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={logOut}>
            <LogOut aria-hidden="true" />
            Logout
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
            aria-label="HealthGrid360 home"
          >
            <HeartbeatLogo
              key={logoAnimationKey}
              className="size-8 text-secondary"
            />
            <span>
              <span className="text-primary">Health</span>
              <span className="text-secondary">Grid360</span>
            </span>
          </Link>
          <HeartbeatSound onEnable={restartLogoAnimation} />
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
            <SheetContent side="right" className="w-[min(22rem,85vw)] gap-0 p-0">
              <SheetHeader className="border-b border-border pr-14">
                <SheetTitle className="flex items-center gap-2">
                  <HeartbeatLogo
                    key={logoAnimationKey}
                    className="size-7 text-secondary"
                  />
                  HealthGrid360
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
              {user ? (
                <div className="flex flex-col gap-3 p-4">
                  <div className="flex items-center gap-3">
                    <Avatar size="lg">
                      <AvatarFallback>{initials(user.name)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">
                        {user.name}
                      </p>
                      <Badge variant="secondary">{user.role}</Badge>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <Link
                      href={dashboardHref}
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-muted"
                    >
                      <LayoutDashboard className="size-4" aria-hidden="true" />
                      Dashboard
                    </Link>
                    {roleAction && (
                      <Link
                        href={roleAction.href}
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-muted"
                      >
                        {user.role === "PATIENT" ? (
                          <CalendarDays className="size-4" aria-hidden="true" />
                        ) : (
                          <ListChecks className="size-4" aria-hidden="true" />
                        )}
                        {roleAction.label}
                      </Link>
                    )}
                    <Link
                      href="/profile"
                      onClick={() => setMobileOpen(false)}
                      className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-muted"
                    >
                      <UserRound className="size-4" aria-hidden="true" />
                      Profile Settings
                    </Link>
                    <Button
                      type="button"
                      variant="ghost"
                      className="justify-start text-destructive hover:text-destructive"
                      onClick={logOut}
                    >
                      <LogOut aria-hidden="true" />
                      Logout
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
