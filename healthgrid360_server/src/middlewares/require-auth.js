const joseModule = import("jose");
const validRoles = new Set(["PATIENT", "OPERATOR", "ADMIN"]);
let remoteJwks;
let cachedIssuer;

function getIssuer() {
  const configuredUrl = process.env.BETTER_AUTH_URL || process.env.CLIENT_URL;

  if (!configuredUrl) {
    throw new Error("BETTER_AUTH_URL or CLIENT_URL is not configured");
  }

  const url = new URL(configuredUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("The Better Auth URL must use HTTP or HTTPS");
  }

  return url.origin;
}

async function getJwks(issuer) {
  if (cachedIssuer !== issuer) {
    const { createRemoteJWKSet } = await joseModule;
    remoteJwks = createRemoteJWKSet(new URL("/api/auth/jwks", issuer));
    cachedIssuer = issuer;
  }

  return remoteJwks;
}

function isValidRole(role) {
  return typeof role === "string" && validRoles.has(role);
}

async function requireAuth(request, response, next) {
  const authorization = request.get("authorization") || "";
  const bearerMatch = /^Bearer\s+([^\s]+)$/i.exec(authorization);

  if (!bearerMatch) {
    return response.status(401).json({ message: "Authentication required" });
  }

  const jose = await joseModule;

  try {
    const issuer = getIssuer();
    const { payload } = await jose.jwtVerify(
      bearerMatch[1],
      await getJwks(issuer),
      {
        issuer,
        audience: issuer,
        algorithms: ["EdDSA"],
      },
    );

    if (typeof payload.sub !== "string" || payload.sub.length === 0) {
      return response.status(401).json({ message: "Invalid access token" });
    }

    request.auth = {
      userId: payload.sub,
      role: isValidRole(payload.role) ? payload.role : null,
    };

    return next();
  } catch (error) {
    if (
      error instanceof jose.errors.JOSEError &&
      error.code !== "ERR_JWKS_TIMEOUT"
    ) {
      return response.status(401).json({ message: "Invalid or expired access token" });
    }

    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`JWT verification unavailable (${errorName}).`);
    return response.status(503).json({ message: "Authentication service unavailable" });
  }
}

function requireRole(...roles) {
  return (request, response, next) => {
    if (!request.auth) {
      return response.status(401).json({ message: "Authentication required" });
    }

    if (!roles.includes(request.auth.role)) {
      return response.status(403).json({ message: "Forbidden" });
    }

    return next();
  };
}

module.exports = { requireAuth, requireRole };
