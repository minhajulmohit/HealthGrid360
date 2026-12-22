import { requireDashboardRole } from "@/lib/dashboard-auth";

export default async function OperatorLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireDashboardRole("OPERATOR");
  return children;
}
