import type { Response } from "express";

export function sendResponse<T>(
  response: Response,
  statusCode: number,
  data: T,
): Response {
  return response.status(statusCode).json(data);
}
