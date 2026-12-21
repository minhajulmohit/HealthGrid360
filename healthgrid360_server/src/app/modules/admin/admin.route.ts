import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  getAdminProfile,
  getAdminAnalytics,
  getAdminDoctors,
  getAdminTransactions,
  patchAdminProfile,
  patchAdminDoctorBadge,
  patchAdminDoctorSuspension,
  patchAdminDoctorVerification,
} from "./admin.controller.js";
import {
  adminProfileUpdateSchema,
  analyticsQuerySchema,
  doctorBadgeUpdateSchema,
  doctorDirectoryQuerySchema,
  doctorSuspensionUpdateSchema,
  doctorVerificationUpdateSchema,
  transactionsQuerySchema,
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
