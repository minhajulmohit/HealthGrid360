import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { requireActiveOperator } from "../../middlewares/operatorAccess.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { getOperatorAnalytics } from "./operatorAnalytics.controller.js";
import { operatorAnalyticsQueryValidation } from "./operatorAnalytics.validation.js";

export const operatorAnalyticsRouter = Router();

operatorAnalyticsRouter.get(
  "/",
  requireAuth,
  requireRole("OPERATOR"),
  requireActiveOperator,
  validateRequest(operatorAnalyticsQueryValidation),
  catchAsync(getOperatorAnalytics),
);
