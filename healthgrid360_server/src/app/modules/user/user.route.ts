import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  getMyProfile,
  getUsers,
  patchMyProfile,
} from "./user.controller.js";
import {
  listUsersSchema,
  updateUserProfileSchema,
} from "./user.validation.js";

export const userRouter = Router();

userRouter.get("/me", requireAuth, catchAsync(getMyProfile));
userRouter.patch(
  "/me",
  requireAuth,
  validateRequest(updateUserProfileSchema),
  catchAsync(patchMyProfile),
);
userRouter.get(
  "/",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(listUsersSchema),
  catchAsync(getUsers),
);
