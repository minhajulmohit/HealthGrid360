import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import {
  createDepartmentController,
  deleteDepartmentController,
  listDepartmentsController,
  updateDepartmentController,
} from "./department.controller.js";
import {
  createDepartmentValidation,
  deleteDepartmentValidation,
  updateDepartmentValidation,
} from "./department.validation.js";

export const departmentRouter = Router();

departmentRouter.get("/", listDepartmentsController);
departmentRouter.post(
  "/",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(createDepartmentValidation),
  createDepartmentController,
);
departmentRouter.patch(
  "/:id",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(updateDepartmentValidation),
  updateDepartmentController,
);
departmentRouter.delete(
  "/:id",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(deleteDepartmentValidation),
  deleteDepartmentController,
);
