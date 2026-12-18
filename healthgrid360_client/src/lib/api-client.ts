import { getApiAccessToken } from "@/lib/auth-client";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export async function apiFetch(path: string, init: RequestInit = {}) {
  if (!path.startsWith("/api/")) {
    throw new Error("API requests must use a path beginning with /api/.");
  }

  const baseUrl = new URL(API_BASE_URL);
  const requestUrl = new URL(path, baseUrl);

  if (requestUrl.origin !== baseUrl.origin) {
    throw new Error("API request URL must use the configured API origin.");
  }

  const token = await getApiAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);

  return fetch(requestUrl, {
    ...init,
    headers,
  });
}
