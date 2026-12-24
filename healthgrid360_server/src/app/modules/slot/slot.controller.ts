import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createSlot,
  deleteSlot,
  listDoctorSlots,
  listSlotsForAuth,
  setSlotAvailability,
  updateSlotSchedule,
} from "./slot.service.js";
import { getOperatorSlotAccess } from "./slotAccess.service.js";

function authenticated(request: Parameters<RequestHandler>[0]) {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  return request.auth;
}

function routeParam(request: Parameters<RequestHandler>[0], name: string) {
  const value = request.params[name];
  return Array.isArray(value) ? value[0] || "" : value || "";
}

export const getDoctorSlots: RequestHandler = catchAsync(
  async (request, response) => {
    const slots = await listDoctorSlots(routeParam(request, "doctorId"));
    return sendResponse(response, 200, { slots });
  },
);

export const getSlots: RequestHandler = catchAsync(
  async (request, response) => {
    const slots = await listSlotsForAuth(authenticated(request));
    return sendResponse(response, 200, { slots });
  },
);

export const getSlotAccessStatus: RequestHandler = catchAsync(
  async (request, response) => {
    const auth = authenticated(request);
    return sendResponse(
      response,
      200,
      await getOperatorSlotAccess(auth.userId),
    );
  },
);

export const postSlot: RequestHandler = catchAsync(
  async (request, response) => {
    const slot = await createSlot(request.body, authenticated(request));
    return sendResponse(response, 201, { slot });
  },
);

export const patchSlot: RequestHandler = catchAsync(
  async (request, response) => {
    const slot = await setSlotAvailability(
      routeParam(request, "id"),
      request.body.isAvailable,
      authenticated(request),
    );
    return sendResponse(response, 200, { slot });
  },
);

export const patchSlotSchedule: RequestHandler = catchAsync(
  async (request, response) => {
    const slot = await updateSlotSchedule(
      routeParam(request, "id"),
      request.body,
      authenticated(request),
    );
    return sendResponse(response, 200, { slot });
  },
);

export const removeSlot: RequestHandler = catchAsync(
  async (request, response) => {
    await deleteSlot(routeParam(request, "id"), authenticated(request));
    return sendResponse(response, 200, { message: "Slot deleted." });
  },
);
