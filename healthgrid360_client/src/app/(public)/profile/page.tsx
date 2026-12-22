"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "@/lib/auth-client";

export default function Page() {
  const router = useRouter();
  const { data: session, isPending } = useSession();

  useEffect(() => {
    if (isPending) return;
    if (!session) {
      router.replace("/login");
      return;
    }
    const destinations: Record<string, string> = {
      ADMIN: "/dashboard/admin/settings",
      OPERATOR: "/dashboard/operator/profile",
      PATIENT: "/dashboard/patient/profile",
    };
    router.replace(destinations[session.user.role] ?? "/login");
  }, [isPending, router, session]);

  return null;
}
