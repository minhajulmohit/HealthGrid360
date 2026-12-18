import type { RequestHandler } from "express";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { createDepartment, listDepartments } from "./department.service.js";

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
