import { NextResponse, type NextRequest } from "next/server";
import { auth } from "@/lib/auth";

const PRIVATE_PATH_PREFIXES = [
  "/dashboard",
];

const AUTH_PATHS = ["/login", "/register"];

const DASHBOARD_HOME_PATHS: Record<string, string> = {
  PATIENT: "/dashboard/patient",
  OPERATOR: "/dashboard/operator",
  ADMIN: "/dashboard/admin",
};

function hasSessionCookie(request: NextRequest) {
  return request.cookies.getAll().some(({ name }) => {
    return (
      name === "better-auth.session_token" ||
      name === "__Secure-better-auth.session_token"
    );
  });
}

function isPrivatePath(pathname: string) {
  return PRIVATE_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

function isAuthPath(pathname: string) {
  return AUTH_PATHS.includes(pathname);
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = hasSessionCookie(request);

  if (isPrivatePath(pathname) && !hasSession) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (isAuthPath(pathname) && hasSession) {
    try {
      const session = await auth.api.getSession({ headers: request.headers });
      const dashboardPath = session
        ? DASHBOARD_HOME_PATHS[session.user.role]
        : null;

      if (dashboardPath) {
        return NextResponse.redirect(new URL(dashboardPath, request.url));
      }
    } catch (error) {
      console.error("Auth proxy session check failed", error);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/login",
    "/register",
    "/dashboard",
    "/dashboard/:path*",
  ],
};
