import { getApiAccessToken } from "@/lib/auth-client";

function getApiBaseUrl() {
  const configuredUrl = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (process.env.NODE_ENV !== "production") {
    return configuredUrl || "http://localhost:5000";
  }

  if (!configuredUrl) {
    return "https://healthgrid360server.vercel.app";
  }

  try {
    const hostname = new URL(configuredUrl).hostname.toLowerCase();
    if (["localhost", "127.0.0.1", "::1", "[::1]"].includes(hostname)) {
      return "https://healthgrid360server.vercel.app";
    }
  } catch {
    return configuredUrl;
  }

  return configuredUrl;
}

const API_BASE_URL = getApiBaseUrl();

function getConnectionErrorMessage(origin: string) {
  const hint =
    process.env.NODE_ENV === "development"
      ? 'Run "npm run dev" from the project root to start both apps.'
      : "Check that NEXT_PUBLIC_API_BASE_URL points to the deployed backend and that it is available.";

  return `Could not connect to the backend at ${origin}. ${hint}`;
}

export class ApiFetchError extends Error {
  constructor(
    message: string,
    readonly code: "CONFIGURATION" | "AUTHENTICATION" | "NETWORK",
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ApiFetchError";
  }
}

export async function apiFetch(path: string, init: RequestInit = {}) {
  if (!path.startsWith("/api/")) {
    throw new ApiFetchError(
      "API requests must use a path beginning with /api/.",
      "CONFIGURATION",
    );
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(API_BASE_URL);
  } catch (error) {
    throw new ApiFetchError(
      "The configured API URL is invalid. Check NEXT_PUBLIC_API_BASE_URL.",
      "CONFIGURATION",
      { cause: error },
    );
  }

  if (baseUrl.protocol !== "http:" && baseUrl.protocol !== "https:") {
    throw new ApiFetchError(
      "The API URL must use HTTP or HTTPS.",
      "CONFIGURATION",
    );
  }

  const requestUrl = new URL(path, baseUrl);

  if (requestUrl.origin !== baseUrl.origin) {
    throw new ApiFetchError(
      "API request URL must use the configured API origin.",
      "CONFIGURATION",
    );
  }

  let token: string;
  try {
    token = await getApiAccessToken();
  } catch (error) {
    throw new ApiFetchError(
      "Your API session could not be verified. Refresh the page or sign in again.",
      "AUTHENTICATION",
      { cause: error },
    );
  }

  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);

  try {
    return await fetch(requestUrl, {
      ...init,
      headers,
    });
  } catch (error) {
    throw new ApiFetchError(
      getConnectionErrorMessage(baseUrl.origin),
      "NETWORK",
      { cause: error },
    );
  }
}

export async function apiFetchPublic(path: string, init: RequestInit = {}) {
  if (!path.startsWith("/api/")) {
    throw new ApiFetchError(
      "API requests must use a path beginning with /api/.",
      "CONFIGURATION",
    );
  }

  let baseUrl: URL;
  try {
    baseUrl = new URL(API_BASE_URL);
  } catch (error) {
    throw new ApiFetchError(
      "The configured API URL is invalid. Check NEXT_PUBLIC_API_BASE_URL.",
      "CONFIGURATION",
      { cause: error },
    );
  }

  if (baseUrl.protocol !== "http:" && baseUrl.protocol !== "https:") {
    throw new ApiFetchError(
      "The API URL must use HTTP or HTTPS.",
      "CONFIGURATION",
    );
  }

  const requestUrl = new URL(path, baseUrl);
  if (requestUrl.origin !== baseUrl.origin) {
    throw new ApiFetchError(
      "API request URL must use the configured API origin.",
      "CONFIGURATION",
    );
  }

  try {
    return await fetch(requestUrl, init);
  } catch (error) {
    throw new ApiFetchError(
      getConnectionErrorMessage(baseUrl.origin),
      "NETWORK",
      { cause: error },
    );
  }
}
