import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  getAdminAnalytics,
  getAdminTransactions,
} from "./admin.controller.js";
import {
  analyticsQuerySchema,
  transactionsQuerySchema,
} from "./admin.validation.js";

export const adminRouter = Router();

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
