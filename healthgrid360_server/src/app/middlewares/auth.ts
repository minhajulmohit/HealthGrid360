import type { Request, RequestHandler } from "express";
import type { createRemoteJWKSet as CreateRemoteJWKSet } from "jose";
import { AppError } from "../utils/AppError.js";
import type { AuthContext, UserRole } from "../interfaces/auth.js";

const validRoles = new Set<UserRole>(["PATIENT", "OPERATOR", "ADMIN"]);
type RemoteJwks = ReturnType<typeof CreateRemoteJWKSet>;
const remoteJwksByIssuer = new Map<string, RemoteJwks>();

/**
 * Returns the trusted Better Auth origins. Better Auth runs on the frontend
 * origin, so BETTER_AUTH_URL and CLIENT_URL are both accepted candidates.
 * This keeps token verification working when either variable points at the
 * frontend origin and the other is missing or misconfigured.
 */
function getIssuers(): string[] {
  const configuredUrls = [process.env.BETTER_AUTH_URL, process.env.CLIENT_URL]
    .map((value) => value?.trim())
    .filter((value): value is string => Boolean(value));
  if (configuredUrls.length === 0) {
    throw new AppError("Authentication issuer is not configured.", 503);
  }

  const origins = new Set<string>();
  for (const configuredUrl of configuredUrls) {
    let url: URL;
    try {
      url = new URL(configuredUrl);
    } catch {
      throw new AppError("Authentication issuer must be a valid URL.", 503);
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new AppError("Authentication issuer must use HTTP or HTTPS.", 503);
    }
    origins.add(url.origin);
  }
  return [...origins];
}

async function getJwks(issuer: string) {
  const cached = remoteJwksByIssuer.get(issuer);
  if (cached) return cached;
  const { createRemoteJWKSet } = await import("jose");
  const jwks = createRemoteJWKSet(new URL("/api/auth/jwks", issuer));
  remoteJwksByIssuer.set(issuer, jwks);
  return jwks;
}

async function authenticateRequest(
  request: Request,
): Promise<AuthContext | undefined> {
  const authorization = request.headers.authorization || "";
  const match = /^Bearer\s+([^\s]+)$/i.exec(authorization);
  if (!authorization) return undefined;
  if (!match) throw new AppError("Authentication required.", 401);

  try {
    const jose = await import("jose");
    const issuers = getIssuers();

    let tokenIssuer = "";
    try {
      const decoded = jose.decodeJwt(match[1]);
      if (typeof decoded.iss === "string") tokenIssuer = decoded.iss;
    } catch {
      // Malformed tokens are rejected by jwtVerify below.
    }
    const orderedIssuers = [
      ...issuers.filter((issuer) => issuer === tokenIssuer),
      ...issuers.filter((issuer) => issuer !== tokenIssuer),
    ];

    let payload: Record<string, unknown> | undefined;
    let lastError: unknown;
    for (const issuer of orderedIssuers) {
      try {
        const verified = await jose.jwtVerify(
          match[1],
          await getJwks(issuer),
          {
            issuer,
            audience: issuer,
            algorithms: ["EdDSA"],
          },
        );
        payload = verified.payload;
        break;
      } catch (error) {
        lastError = error;
      }
    }
    if (!payload) {
      if (lastError instanceof jose.errors.JOSEError) {
        throw new AppError("Invalid or expired access token.", 401);
      }
      throw new AppError("Authentication service is unavailable.", 503);
    }

    if (
      typeof payload.sub !== "string" ||
      payload.sub.length === 0 ||
      typeof payload.email !== "string" ||
      typeof payload.role !== "string" ||
      !validRoles.has(payload.role as UserRole)
    ) {
      throw new AppError("Invalid access token.", 401);
    }

    return {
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
  } catch (error) {
    if (error instanceof AppError) {
      throw error;
    }
    const jose = await import("jose");
    if (error instanceof jose.errors.JOSEError) {
      throw new AppError("Invalid or expired access token.", 401);
    }
    throw new AppError("Authentication service is unavailable.", 503);
  }
}

export const optionalAuth: RequestHandler = async (request, _response, next) => {
  try {
    request.auth = await authenticateRequest(request);
    next();
  } catch (error) {
    next(error);
  }
};

export const requireAuth: RequestHandler = async (request, _response, next) => {
  if (request.auth) {
    next();
    return;
  }

  try {
    const auth = await authenticateRequest(request);
    if (!auth) throw new AppError("Authentication required.", 401);
    request.auth = auth;
    next();
  } catch (error) {
    next(error);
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
