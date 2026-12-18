import { betterAuth } from "better-auth";
import { MongoClient } from "mongodb";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { z } from "zod";

const client = new MongoClient(process.env.MONGODB_URL as string);
const db = client.db("HealthGrid360");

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
    },
  },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 6,
  },
  database: mongodbAdapter(db, {
    client,
  }),
});
