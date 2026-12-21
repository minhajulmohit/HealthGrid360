import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  listPatientWishlist,
  togglePatientWishlist,
} from "./patient-wishlist.service.js";

function patientId(request: Parameters<RequestHandler>[0]) {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  return request.auth.userId;
}

export const getPatientWishlistController: RequestHandler = catchAsync(
  async (request, response) => {
    const result = await listPatientWishlist(patientId(request));
    sendResponse(response, 200, result);
  },
);

export const togglePatientWishlistController: RequestHandler = catchAsync(
  async (request, response) => {
    const result = await togglePatientWishlist(
      patientId(request),
      request.body.doctorId,
    );
    sendResponse(response, 200, result);
  },
);
