"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { HeartPulse } from "lucide-react";
import { toast } from "sonner";
import { useSession } from "@/lib/auth-client";
import { getDashboardHomePath } from "@/lib/dashboard-routes";

export default function OAuthCallbackPage() {
  const router = useRouter();
  const { data: session, isPending } = useSession();

  useEffect(() => {
    if (isPending) return;

    if (!session) {
      toast.error("Google sign-in could not be completed. Please try again.");
      router.replace("/login");
      return;
    }

    const dashboardPath = getDashboardHomePath(session.user.role);
    if (!dashboardPath) {
      toast.error("Your account role is not recognized. Please contact support.");
      router.replace("/login");
      return;
    }

    router.replace(dashboardPath);
  }, [isPending, router, session]);

  return (
    <main
      role="status"
      aria-live="polite"
      className="flex min-h-[60vh] flex-1 items-center justify-center bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100"
    >
      <div className="flex flex-col items-center gap-4">
        <HeartPulse
          className="size-10 animate-pulse text-teal-600 dark:text-teal-400"
          aria-hidden="true"
        />
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Finishing your sign-in...
        </p>
      </div>
    </main>
  );
}
