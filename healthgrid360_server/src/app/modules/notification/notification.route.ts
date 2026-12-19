import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import {
  getMyNotifications,
  patchAllNotificationsRead,
  patchNotificationRead,
} from "./notification.controller.js";
import { notificationIdValidation } from "./notification.validation.js";

export const notificationRouter = Router();

notificationRouter.get("/", requireAuth, getMyNotifications);
notificationRouter.patch("/read-all", requireAuth, patchAllNotificationsRead);
notificationRouter.patch(
  "/:id/read",
  requireAuth,
  validateRequest(notificationIdValidation),
  patchNotificationRead,
);
