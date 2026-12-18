import type { RequestHandler } from "express";
import type { ZodType } from "zod";
import { AppError } from "../utils/AppError.js";

export type RequestParts = {
  body?: unknown;
  params?: unknown;
  query?: unknown;
};

declare global {
  namespace Express {
    interface Request {
      validated?: RequestParts;
    }
  }
}

export function validateRequest(
  schema: ZodType<RequestParts>,
): RequestHandler {
  return (request, _response, next) => {
    const result = schema.safeParse({
      body: request.body,
      params: request.params,
      query: request.query,
    });

    if (!result.success) {
      next(
        new AppError(
          result.error.issues
            .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
            .join("; "),
          400,
        ),
      );
      return;
    }

    if (result.data.body !== undefined) request.body = result.data.body;
    request.validated = result.data;
    next();
  };
}
