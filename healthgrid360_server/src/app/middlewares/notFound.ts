import type { RequestHandler } from "express";
import { AppError } from "../utils/AppError.js";

export const notFound: RequestHandler = (request, _response, next) => {
  next(new AppError(`Route not found: ${request.method} ${request.path}`, 404));
};
