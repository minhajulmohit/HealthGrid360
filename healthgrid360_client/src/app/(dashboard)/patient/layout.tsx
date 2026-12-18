import { requireDashboardRole } from "@/lib/dashboard-auth";

export default async function PatientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireDashboardRole("PATIENT");
  return children;
}
