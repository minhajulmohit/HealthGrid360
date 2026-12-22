import type { Request, RequestHandler } from "express";

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  keyPrefix?: string;
}): RequestHandler {
  return (request, response, next) => {
    const now = Date.now();
    const ip = request.ip || request.socket.remoteAddress || "unknown";
    const key = `${options.keyPrefix ?? "rl"}:${ip}`;
    const bucket = buckets.get(key);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      response.setHeader("X-RateLimit-Limit", String(options.max));
      response.setHeader("X-RateLimit-Remaining", String(options.max - 1));
      next();
      return;
    }

    if (bucket.count >= options.max) {
      response.setHeader("Retry-After", String(Math.ceil((bucket.resetAt - now) / 1000)));
      response.status(429).json({
        message: "Too many requests. Please try again later.",
      });
      return;
    }

    bucket.count += 1;
    response.setHeader("X-RateLimit-Limit", String(options.max));
    response.setHeader("X-RateLimit-Remaining", String(options.max - bucket.count));
    next();
  };
}
