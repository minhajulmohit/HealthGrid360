import { randomBytes } from "node:crypto";
import Stripe from "stripe";
import { AppError } from "../../utils/AppError.js";

let cachedStripeClient: Stripe | null = null;
let cachedSecretKey = "";

/**
 * Returns a configured Stripe SDK client using STRIPE_SECRET_KEY.
 * Throws a clean 503 error if Stripe credentials are missing.
 */
export function getStripeClient(): Stripe {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  if (!secretKey) {
    throw new AppError("Stripe secret key is not configured on the server.", 503);
  }

  if (!cachedStripeClient || cachedSecretKey !== secretKey) {
    cachedStripeClient = new Stripe(secretKey);
    cachedSecretKey = secretKey;
  }

  return cachedStripeClient;
}

/**
 * Reads STRIPE_WEBHOOK_SECRET used to verify Stripe webhook signatures.
 */
export function getStripeWebhookSecret(): string {
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!webhookSecret) {
    throw new AppError("Stripe webhook secret is not configured on the server.", 503);
  }
  return webhookSecret;
}

/**
 * Returns the normalized client base URL (no trailing slash).
 */
export function getClientBaseUrl(): string {
  const configured = process.env.CLIENT_URL?.trim() || "http://localhost:3000";
  return configured.replace(/\/+$/, "");
}

/**
 * Generates a unique human-readable transaction ID (e.g. TXN-1734631400000-A1B2C3).
 */
export function generateTransactionId(): string {
  const randomSuffix = randomBytes(3).toString("hex").toUpperCase();
  return `TXN-${Date.now()}-${randomSuffix}`;
}
