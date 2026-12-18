import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import {
  getMyNotifications,
  patchNotificationRead,
} from "./notification.controller.js";
import { notificationIdValidation } from "./notification.validation.js";

export const notificationRouter = Router();

notificationRouter.get("/", requireAuth, getMyNotifications);
notificationRouter.patch(
  "/:id/read",
  requireAuth,
  validateRequest(notificationIdValidation),
  patchNotificationRead,
);
