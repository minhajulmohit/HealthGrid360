import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import {
  getDashboardHomePath,
  type DashboardRole,
} from "@/lib/dashboard-routes";

export async function requireDashboardRole(requiredRole: DashboardRole) {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session) {
    redirect("/login");
  }

  if (session.user.role !== requiredRole) {
    redirect(getDashboardHomePath(session.user.role) ?? "/login");
  }
}
