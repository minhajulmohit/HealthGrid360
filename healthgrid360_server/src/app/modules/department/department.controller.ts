import type { RequestHandler } from "express";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import type { UpdateDepartmentInput } from "./department.interface.js";
import {
  createDepartment,
  deactivateDepartment,
  listDepartments,
  updateDepartment,
} from "./department.service.js";

export const listDepartmentsController: RequestHandler = catchAsync(
  async (_request, response) => {
    const departments = await listDepartments();
    return sendResponse(response, 200, { departments });
  },
);

export const createDepartmentController: RequestHandler = catchAsync(
  async (request, response) => {
    const department = await createDepartment(request.body);
    return sendResponse(response, 201, { department });
  },
);

export const updateDepartmentController: RequestHandler = catchAsync(
  async (request, response) => {
    const department = await updateDepartment(
      String(request.params.id),
      request.body as UpdateDepartmentInput,
    );
    return sendResponse(response, 200, { department });
  },
);

export const deleteDepartmentController: RequestHandler = catchAsync(
  async (request, response) => {
    const department = await deactivateDepartment(String(request.params.id));
    return sendResponse(response, 200, { department });
  },
);
