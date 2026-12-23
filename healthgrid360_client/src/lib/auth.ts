import { betterAuth } from "better-auth";
import {
  APIError,
  createAuthMiddleware,
  getOAuthState,
} from "better-auth/api";
import { MongoClient } from "mongodb";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { jwt } from "better-auth/plugins";
import { z } from "zod";

const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim();
const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();

if (Boolean(googleClientId) !== Boolean(googleClientSecret)) {
  throw new Error(
    "GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must both be configured for Google sign-in.",
  );
}

const mongoUri = process.env.MONGODB_URL || process.env.MONGODB_URI;

if (!mongoUri) {
  throw new Error("MONGODB_URL or MONGODB_URI must be configured for Better Auth.");
}

const client = new MongoClient(mongoUri);
const db = (await client.connect()).db(process.env.MONGODB_DATABASE || "HealthGrid360");
const authIssuer = process.env.BETTER_AUTH_URL
  ? new URL(process.env.BETTER_AUTH_URL).origin
  : undefined;

export const auth = betterAuth({
  ...(authIssuer
    ? {
        baseURL: authIssuer,
        trustedOrigins: [authIssuer],
      }
    : {}),
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: true,
        defaultValue: "PATIENT",
        input: true,
        validator: {
          input: z.enum(["PATIENT", "OPERATOR"]),
        },
      },
      clinicAffiliation: {
        type: "string",
        required: false,
        input: false,
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (context) => {
      if (context.path !== "/sign-up/email") return;

      const password = context.body?.password;
      if (
        typeof password !== "string" ||
        password.length < 6 ||
        !/[A-Z]/.test(password) ||
        !/[a-z]/.test(password)
      ) {
        throw new APIError("BAD_REQUEST", {
          message:
            "Password must be at least 6 characters and include at least one uppercase and one lowercase letter.",
        });
      }
    }),
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
  },
  databaseHooks: {
    user: {
      create: {
        before: async (user, context) => {
          if (!context?.path.startsWith("/callback/")) return;

          const oauthState = await getOAuthState<{ role?: unknown }>();
          const role =
            oauthState?.role === "OPERATOR" ? "OPERATOR" : "PATIENT";

          return {
            data: {
              ...user,
              role,
            },
          };
        },
      },
    },
  },
  ...(googleClientId && googleClientSecret
    ? {
        socialProviders: {
          google: {
            clientId: googleClientId,
            clientSecret: googleClientSecret,
          },
        },
      }
    : {}),
  database: mongodbAdapter(db, {
    client,
    transaction: false,
  }),
  plugins: [
    jwt({
      jwks: {
        keyPairConfig: {
          alg: "EdDSA",
          crv: "Ed25519",
        },
      },
      jwt: {
        issuer: authIssuer,
        audience: authIssuer,
        expirationTime: "15m",
        definePayload: ({ user }) => ({
          email: user.email,
          role: user.role,
          doctorId: user.id,
          doctorName: user.name,
          clinicAffiliation: user.clinicAffiliation ?? "",
        }),
      },
    }),
  ],
});
