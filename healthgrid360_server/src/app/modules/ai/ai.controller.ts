import type { Request, Response } from "express";
import { AppError } from "../../utils/AppError.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { triageSymptoms } from "./ai.service.js";

export const triageController = catchAsync(async (request: Request, response: Response) => {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  const result = await triageSymptoms(request.auth.userId, request.body);
  sendResponse(response, 200, { success: true, data: result });
});
