import { createAuthClient } from "better-auth/react";
import {
  inferAdditionalFields,
  jwtClient,
} from "better-auth/client/plugins";
import type { auth } from "@/lib/auth";

export const authClient = createAuthClient({
  baseURL: process.env.BETTER_AUTH_URL,
  plugins: [inferAdditionalFields<typeof auth>(), jwtClient()],
});

export const { signIn, signOut, signUp, useSession } = authClient;

export async function getApiAccessToken() {
  const { data, error } = await authClient.token();

  if (error) {
    throw new Error(error.message || "Unable to retrieve an access token.");
  }

  if (!data?.token) {
    throw new Error("No access token was returned.");
  }

  return data.token;
}
