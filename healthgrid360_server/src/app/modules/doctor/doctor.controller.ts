import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import type { CreateDoctorInput, DoctorSearchQuery } from "./doctor.interface.js";
import {
  createDoctorProfile,
  getDoctorProfile,
  listDoctorsPendingVerification,
  getTopRatedDoctors,
  searchDoctors,
  toggleDoctorVerification,
} from "./doctor.service.js";

export const searchDoctorsController: RequestHandler = catchAsync(
  async (request, response) => {
    const query = request.validated?.query as DoctorSearchQuery | undefined;
    if (!query) throw new AppError("Validated doctor query is unavailable.", 500);
    const result = await searchDoctors(query);
    return sendResponse(response, 200, result);
  },
);

export const pendingDoctorsController: RequestHandler = catchAsync(
  async (request, response) => {
    const query = request.validated?.query as
      | { skip: number; limit: number }
      | undefined;
    if (!query) {
      throw new AppError("Validated pagination query is unavailable.", 500);
    }
    const result = await listDoctorsPendingVerification(query.skip, query.limit);
    return sendResponse(response, 200, result);
  },
);

export const topRatedDoctorsController: RequestHandler = catchAsync(
  async (_request, response) => {
    const doctors = await getTopRatedDoctors();
    return sendResponse(response, 200, { doctors });
  },
);

export const doctorProfileController: RequestHandler = catchAsync(
  async (request, response) => {
    const id = request.params.id;
    const result = await getDoctorProfile(typeof id === "string" ? id : "");
    return sendResponse(response, 200, result);
  },
);

export const createDoctorController: RequestHandler = catchAsync(
  async (request, response) => {
    const doctor = await createDoctorProfile(
      request.body as CreateDoctorInput,
      request.auth!.userId,
      request.auth!.role === "ADMIN",
    );
    return sendResponse(response, 201, { doctor });
  },
);

export const toggleDoctorVerificationController: RequestHandler = catchAsync(
  async (request, response) => {
    const id = request.params.id;
    const doctor = await toggleDoctorVerification(typeof id === "string" ? id : "");
    return sendResponse(response, 200, { doctor });
  },
);
