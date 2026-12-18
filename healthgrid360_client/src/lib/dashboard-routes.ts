export const DASHBOARD_HOME_PATHS = {
  PATIENT: "/patient",
  OPERATOR: "/operator",
  ADMIN: "/admin",
} as const;

export type DashboardRole = keyof typeof DASHBOARD_HOME_PATHS;

export function isDashboardRole(role: unknown): role is DashboardRole {
  return role === "PATIENT" || role === "OPERATOR" || role === "ADMIN";
}

export function getDashboardHomePath(role: unknown) {
  return isDashboardRole(role) ? DASHBOARD_HOME_PATHS[role] : null;
}

export function getRoleForDashboardPath(pathname: string) {
  if (pathname === "/patient" || pathname.startsWith("/patient/")) {
    return "PATIENT";
  }
  if (pathname === "/operator" || pathname.startsWith("/operator/")) {
    return "OPERATOR";
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return "ADMIN";
  }
  return null;
}
