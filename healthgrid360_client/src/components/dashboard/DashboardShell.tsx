"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { HeartPulse } from "lucide-react";
import { toast } from "sonner";
import { AccessibilityFeedback } from "@/components/dashboard/AccessibilityFeedback";
import { DashboardHeader } from "@/components/dashboard/DashboardHeader";
import { Sidebar } from "@/components/dashboard/Sidebar";
import {
  getDashboardHomePath,
  getRoleForDashboardPath,
  isDashboardRole,
} from "@/lib/dashboard-routes";
import { signOut, useSession } from "@/lib/auth-client";

export function DashboardShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const { data: session, isPending } = useSession();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const role = session?.user.role;
  const validRole = isDashboardRole(role) ? role : null;
  const requiredRole = getRoleForDashboardPath(pathname);

  useEffect(() => {
    if (isPending) return;

    if (!session) {
      router.replace("/login");
      return;
    }

    if (!isDashboardRole(session.user.role)) {
      router.replace("/login");
      return;
    }

    if (requiredRole && session.user.role !== requiredRole) {
      router.replace(getDashboardHomePath(session.user.role) ?? "/login");
    }
  }, [isPending, requiredRole, router, session]);

  const handleSignOut = useCallback(async () => {
    setIsSigningOut(true);

    try {
      const { error } = await signOut();
      if (error) {
        toast.error(error.message || "Unable to sign out.");
        return;
      }

      toast.success("You have been signed out.");
      router.replace("/login");
      router.refresh();
    } catch (error) {
      console.error("Sign out failed", error);
      toast.error("Unable to sign out. Please try again.");
    } finally {
      setIsSigningOut(false);
    }
  }, [router]);

  if (isPending || !session || !validRole || requiredRole !== validRole) {
    return (
      <main
        role="status"
        aria-live="polite"
        className="flex min-h-dvh flex-1 items-center justify-center bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
      >
        <div className="flex flex-col items-center gap-4">
          <HeartPulse
            className="size-10 animate-pulse text-teal-600 dark:text-teal-400"
            aria-hidden="true"
          />
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Securing your dashboard...
          </p>
        </div>
      </main>
    );
  }

  const user = {
    name: session.user.name || "HealthGrid user",
    email: session.user.email,
    image: session.user.image,
  };

  return (
    <AccessibilityFeedback>
      <div className="min-h-dvh flex-1 bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">
          <Sidebar
            role={validRole}
            user={user}
            onSignOut={handleSignOut}
            isSigningOut={isSigningOut}
          />
        </aside>
        <div className="min-w-0 lg:pl-64">
          <DashboardHeader
            role={validRole}
            user={user}
            onSignOut={handleSignOut}
            isSigningOut={isSigningOut}
          />
          <main className="min-w-0 p-6 md:p-8">{children}</main>
        </div>
      </div>
    </AccessibilityFeedback>
  );
}
