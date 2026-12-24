import { NextResponse, type NextRequest } from "next/server";

const PRIVATE_PATH_PREFIXES = [
  "/dashboard",
];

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

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const hasSession = hasSessionCookie(request);

  if (isPrivatePath(pathname) && !hasSession) {
    return NextResponse.redirect(new URL("/login", request.url));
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
