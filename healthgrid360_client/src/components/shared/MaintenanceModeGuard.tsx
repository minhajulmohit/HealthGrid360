"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { HeartbeatLogo } from "@/components/shared/HeartbeatLogo";
import { apiFetchPublic } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";

const maintenanceStatusSchema = z.object({
  maintenanceMode: z.boolean(),
});

const authenticationPaths = [
  "/login",
  "/register",
  "/forgot-password",
  "/callback",
];

export function MaintenanceModeGuard({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname() ?? "/";
  const { data: session, isPending: sessionPending } = useSession();
  const [maintenanceMode, setMaintenanceMode] = useState<boolean | null>(null);
  const [statusError, setStatusError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    let active = true;

    async function refreshStatus() {
      try {
        const response = await apiFetchPublic(
          "/api/system/maintenance-status",
          { cache: "no-store" },
        );
        if (!response.ok) {
          throw new Error(
            `Unable to check maintenance status (HTTP ${response.status}).`,
          );
        }
        const payload: unknown = await response.json();
        const parsed = maintenanceStatusSchema.safeParse(payload);
        if (!parsed.success) {
          throw new Error("The system status response was invalid.");
        }
        if (active) {
          setMaintenanceMode(parsed.data.maintenanceMode);
          setStatusError("");
        }
      } catch (error) {
        if (!active) return;
        const message =
          error instanceof Error
            ? error.message
            : "Unable to verify platform availability.";
        console.error("Checking platform maintenance status failed", error);
        setStatusError(message);
      }
    }

    void refreshStatus();
    const timer = window.setInterval(() => void refreshStatus(), 30_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [retryKey]);

  const isAuthenticationPath = authenticationPaths.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
  const isAdmin = session?.user.role === "ADMIN";

  if (
    !isAuthenticationPath &&
    !isAdmin &&
    (maintenanceMode === true || (maintenanceMode === null && statusError))
  ) {
    return (
      <main className="flex min-h-dvh flex-1 items-center justify-center bg-slate-50 px-4 py-12 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <section
          role="status"
          aria-live="polite"
          className="w-full max-w-lg rounded-3xl border border-slate-200 bg-white/85 p-8 text-center shadow-xl backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/80"
        >
          <HeartbeatLogo className="mx-auto size-12 text-teal-600 dark:text-teal-300" />
          <h1 className="mt-5 text-2xl font-semibold">
            {maintenanceMode
              ? "HealthGrid 360 is under maintenance"
              : "Platform availability could not be checked"}
          </h1>
          <p className="mt-3 text-sm leading-6 text-slate-600 dark:text-slate-400">
            {maintenanceMode
              ? "We are making improvements. Please check back soon."
              : statusError}
          </p>
          {!sessionPending && session && (
            <Button
              type="button"
              variant="outline"
              className="mt-6"
              onClick={() => setRetryKey((key) => key + 1)}
            >
              Check again
            </Button>
          )}
        </section>
      </main>
    );
  }

  return children;
}
