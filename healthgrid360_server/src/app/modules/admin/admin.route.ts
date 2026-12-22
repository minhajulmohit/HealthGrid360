import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  getAdminProfile,
  getAdminAnalytics,
  getAdminDoctors,
  getAdminTransactions,
  getAdminUsers,
  patchAdminProfile,
  patchAdminDoctorBadge,
  patchAdminDoctorSuspension,
  patchAdminDoctorVerification,
  patchAdminUserRole,
  patchAdminUserSuspension,
} from "./admin.controller.js";
import {
  adminProfileUpdateSchema,
  analyticsQuerySchema,
  doctorBadgeUpdateSchema,
  doctorDirectoryQuerySchema,
  doctorSuspensionUpdateSchema,
  doctorVerificationUpdateSchema,
  transactionsQuerySchema,
  userDirectoryQuerySchema,
  userRoleUpdateSchema,
  userSuspensionUpdateSchema,
} from "./admin.validation.js";

export const adminRouter = Router();

adminRouter.get(
  "/profile",
  requireAuth,
  requireRole("ADMIN"),
  catchAsync(getAdminProfile),
);
adminRouter.patch(
  "/profile",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(adminProfileUpdateSchema),
  catchAsync(patchAdminProfile),
);
adminRouter.get(
  "/doctors",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(doctorDirectoryQuerySchema),
  getAdminDoctors,
);
adminRouter.get(
  "/users",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(userDirectoryQuerySchema),
  catchAsync(getAdminUsers),
);
adminRouter.patch(
  "/users/:id/role",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(userRoleUpdateSchema),
  catchAsync(patchAdminUserRole),
);
adminRouter.patch(
  "/users/:id/suspension",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(userSuspensionUpdateSchema),
  catchAsync(patchAdminUserSuspension),
);
adminRouter.patch(
  "/doctors/:id/verify",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(doctorVerificationUpdateSchema),
  patchAdminDoctorVerification,
);
adminRouter.patch(
  "/doctors/:id/suspension",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(doctorSuspensionUpdateSchema),
  patchAdminDoctorSuspension,
);
adminRouter.patch(
  "/doctors/:id/verified-badge",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(doctorBadgeUpdateSchema),
  patchAdminDoctorBadge,
);
adminRouter.get(
  "/analytics",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(analyticsQuerySchema),
  catchAsync(getAdminAnalytics),
);
adminRouter.get(
  "/transactions",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(transactionsQuerySchema),
  catchAsync(getAdminTransactions),
);
