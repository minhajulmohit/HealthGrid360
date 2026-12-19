import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  markAllNotificationsRead,
  listUserNotifications,
  markNotificationRead,
} from "./notification.service.js";

function authenticatedUserId(request: Parameters<RequestHandler>[0]) {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  return request.auth.userId;
}

export const getMyNotifications: RequestHandler = catchAsync(
  async (request, response) => {
    return sendResponse(
      response,
      200,
      await listUserNotifications(authenticatedUserId(request)),
    );
  },
);

export const patchAllNotificationsRead: RequestHandler = catchAsync(
  async (request, response) => {
    return sendResponse(
      response,
      200,
      await markAllNotificationsRead(authenticatedUserId(request)),
    );
  },
);

export const patchNotificationRead: RequestHandler = catchAsync(
  async (request, response) => {
    const params = request.validated?.params as { id?: string } | undefined;
    if (!params?.id) {
      throw new AppError("Validated notification identifier is unavailable.", 500);
    }
    return sendResponse(
      response,
      200,
      await markNotificationRead(authenticatedUserId(request), params.id),
    );
  },
);
