import cors from "cors";
import express from "express";
import { errorHandler } from "./app/middlewares/errorHandler.js";
import { notFound } from "./app/middlewares/notFound.js";
import { stripeWebhookController } from "./app/modules/payment/payment.controller.js";
import { apiRouter } from "./app/routes/index.js";
import { createRateLimiter } from "./app/middlewares/rateLimit.js";

export const app = express();

// Disable Express version disclosure
app.disable("x-powered-by");

// Trust Vercel forwarded headers for accurate IP rate limiting
app.set("trust proxy", 1);

// Simple in-memory rate limiter (per IP, window 15 min)
// Apply strictly to sensitive endpoints.
app.use("/api/support-tickets", createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: "support" }));
app.use("/api/ai/triage", createRateLimiter({ windowMs: 15 * 60 * 1000, max: 30, keyPrefix: "ai" }));
app.use("/api/upload", createRateLimiter({ windowMs: 15 * 60 * 1000, max: 60, keyPrefix: "upload" }));
app.use("/api/payments/success", createRateLimiter({ windowMs: 15 * 60 * 1000, max: 20, keyPrefix: "payment" }));
app.use("/api/payments/fail", createRateLimiter({ windowMs: 15 * 60 * 1000, max: 10, keyPrefix: "payment" }));

// Security headers (OWASP recommended)
app.use((_request, response, next) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  response.setHeader("X-DNS-Prefetch-Control", "cross-origin");
  response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
});

app.use(
  cors({
    origin: process.env.CLIENT_URL || "http://localhost:3000",
    credentials: true,
  }),
);

// Mount Stripe webhook BEFORE express.json() so signature verification receives the raw Buffer.
app.post(
  "/api/payments/webhook",
  express.raw({ type: "application/json" }),
  stripeWebhookController,
);

app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));
app.get("/", (_request, response) => {
  response.status(200).type("text/plain").send("HealthGrid360 API is running.");
});
app.use("/api", apiRouter);
app.use(notFound);
app.use(errorHandler);
