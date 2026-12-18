import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import {
  createDepartmentController,
  listDepartmentsController,
} from "./department.controller.js";
import { createDepartmentValidation } from "./department.validation.js";

export const departmentRouter = Router();

departmentRouter.get("/", listDepartmentsController);
departmentRouter.post(
  "/",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(createDepartmentValidation),
  createDepartmentController,
);
