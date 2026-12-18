import type { ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import { MulterError } from "multer";
import { AppError } from "../utils/AppError.js";

export const errorHandler: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  _next,
) => {
  if (
    typeof error === "object" &&
    error !== null &&
    "type" in error &&
    error.type === "entity.parse.failed"
  ) {
    response.status(400).json({ message: "Request body contains invalid JSON." });
    return;
  }

  if (error instanceof MulterError) {
    const isFileTooLarge = error.code === "LIMIT_FILE_SIZE";
    response.status(isFileTooLarge ? 413 : 400).json({
      message: isFileTooLarge
        ? "Image must be 5 MB or smaller."
        : "The image upload could not be processed.",
    });
    return;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  ) {
    response.status(409).json({ message: "A record with these details already exists." });
    return;
  }

  if (error instanceof mongoose.Error.ValidationError) {
    response.status(400).json({ message: error.message });
    return;
  }

  if (error instanceof mongoose.Error.CastError) {
    response.status(400).json({ message: "Invalid resource identifier." });
    return;
  }

  if (error instanceof AppError) {
    response.status(error.statusCode).json({ message: error.message });
    return;
  }

  const errorName = error instanceof Error ? error.name : "UnknownError";
  console.error(`Unhandled API error (${errorName}).`);
  response.status(500).json({ message: "Internal server error." });
};
