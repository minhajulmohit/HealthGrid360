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

type ValidateRequestOptions = {
  cleanErrorMessage?: boolean;
};

export function validateRequest(
  schema: ZodType<RequestParts>,
  options: ValidateRequestOptions = {},
): RequestHandler {
  return (request, _response, next) => {
    const result = schema.safeParse({
      body: request.body,
      params: request.params,
      query: request.query,
    });

    if (!result.success) {
      const message = options.cleanErrorMessage
        ? (result.error.issues[0]?.message ?? "Please check the form and try again.")
        : result.error.issues
            .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
            .join("; ");
      next(new AppError(message, 400));
      return;
    }

    if (result.data.body !== undefined) request.body = result.data.body;
    request.validated = result.data;
    next();
  };
}
