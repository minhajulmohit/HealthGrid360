import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  getUserProfile,
  listUsers,
  updateUserProfile,
} from "./user.service.js";

export const getMyProfile: RequestHandler = async (request, response) => {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  return sendResponse(
    response,
    200,
    await getUserProfile(request.auth.userId),
  );
};

export const patchMyProfile: RequestHandler = async (request, response) => {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  return sendResponse(
    response,
    200,
    await updateUserProfile(
      request.auth.userId,
      request.auth.role,
      request.body,
    ),
  );
};

export const getUsers: RequestHandler = async (request, response) => {
  const query = request.validated?.query as
    | { page?: number; limit?: number }
    | undefined;
  if (!query) {
    throw new AppError("Validated pagination query is unavailable.", 500);
  }
  return sendResponse(
    response,
    200,
    await listUsers({ page: query.page ?? 1, limit: query.limit ?? 25 }),
  );
};
