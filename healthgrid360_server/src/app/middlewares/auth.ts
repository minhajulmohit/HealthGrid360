import type { RequestHandler } from "express";
import type { createRemoteJWKSet as CreateRemoteJWKSet } from "jose";
import { AppError } from "../utils/AppError.js";
import type { UserRole } from "../interfaces/auth.js";

const validRoles = new Set<UserRole>(["PATIENT", "OPERATOR", "ADMIN"]);
type RemoteJwks = ReturnType<typeof CreateRemoteJWKSet>;
let remoteJwks: RemoteJwks | undefined;
let cachedIssuer = "";

function getIssuer() {
  const configuredUrl = process.env.BETTER_AUTH_URL || process.env.CLIENT_URL;
  if (!configuredUrl) {
    throw new AppError("Authentication issuer is not configured.", 503);
  }

  const url = new URL(configuredUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new AppError("Authentication issuer must use HTTP or HTTPS.", 503);
  }
  return url.origin;
}

async function getJwks(issuer: string) {
  if (!remoteJwks || cachedIssuer !== issuer) {
    const { createRemoteJWKSet } = await import("jose");
    remoteJwks = createRemoteJWKSet(new URL("/api/auth/jwks", issuer));
    cachedIssuer = issuer;
  }
  return remoteJwks;
}

export const requireAuth: RequestHandler = async (
  request,
  _response,
  next,
) => {
  const authorization = request.get("authorization") || "";
  const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
  if (!match) {
    next(new AppError("Authentication required.", 401));
    return;
  }

  try {
    const jose = await import("jose");
    const issuer = getIssuer();
    const { payload } = await jose.jwtVerify(match[1], await getJwks(issuer), {
      issuer,
      audience: issuer,
      algorithms: ["EdDSA"],
    });

    if (
      typeof payload.sub !== "string" ||
      payload.sub.length === 0 ||
      typeof payload.email !== "string" ||
      typeof payload.role !== "string" ||
      !validRoles.has(payload.role as UserRole)
    ) {
      throw new AppError("Invalid access token.", 401);
    }

    request.auth = {
      userId: payload.sub,
      email: payload.email,
      doctorId:
        typeof payload.doctorId === "string" ? payload.doctorId : payload.sub,
      doctorName:
        typeof payload.doctorName === "string" ? payload.doctorName : null,
      clinicAffiliation:
        typeof payload.clinicAffiliation === "string"
          ? payload.clinicAffiliation
          : null,
      role: payload.role as UserRole,
    };
    next();
  } catch (error) {
    if (error instanceof AppError) {
      next(error);
      return;
    }
    const jose = await import("jose");
    if (error instanceof jose.errors.JOSEError) {
      next(new AppError("Invalid or expired access token.", 401));
      return;
    }
    next(new AppError("Authentication service is unavailable.", 503));
  }
};

export function requireRole(...roles: UserRole[]): RequestHandler {
  return (request, _response, next) => {
    if (!request.auth) {
      next(new AppError("Authentication required.", 401));
      return;
    }
    if (!roles.includes(request.auth.role)) {
      next(new AppError("You do not have permission to perform this action.", 403));
      return;
    }
    next();
  };
}
