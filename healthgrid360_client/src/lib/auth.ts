import { betterAuth } from "better-auth";
import { MongoClient } from "mongodb";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { jwt } from "better-auth/plugins";
import { z } from "zod";

const mongoUri = process.env.MONGODB_URL || process.env.MONGODB_URI;

if (!mongoUri) {
  throw new Error("MONGODB_URL or MONGODB_URI must be configured for Better Auth.");
}

const client = new MongoClient(mongoUri);
const db = client.db(process.env.MONGODB_DATABASE || "HealthGrid360");
const authIssuer = process.env.BETTER_AUTH_URL
  ? new URL(process.env.BETTER_AUTH_URL).origin
  : undefined;

export const auth = betterAuth({
  user: {
    additionalFields: {
      role: {
        type: "string",
        required: true,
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
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
  },
  database: mongodbAdapter(db, {
    client,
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
