import { redirect } from "next/navigation";
import { requireDashboardRole } from "@/lib/dashboard-auth";

export default async function PatientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  try {
    await requireDashboardRole("PATIENT");
  } catch {
    redirect("/login");
  }
  return children;
}
