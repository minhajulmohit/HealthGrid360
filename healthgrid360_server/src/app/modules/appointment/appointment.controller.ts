import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  bookAppointmentWithStripe,
  cancelAppointment,
  cancelOperatorAppointment,
  createAppointment,
  issueAppointmentPrescription,
  listOperatorQueue,
  listPatientAppointments,
  rateCompletedAppointment,
  setAppointmentAttendance,
  updateAppointmentStatus,
} from "./appointment.service.js";

function authenticated(request: Parameters<RequestHandler>[0]) {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  return request.auth;
}

function routeParam(request: Parameters<RequestHandler>[0], name: string) {
  const value = request.params[name];
  return Array.isArray(value) ? value[0] || "" : value || "";
}

export const postAppointment: RequestHandler = catchAsync(
  async (request, response) => {
    const appointment = await createAppointment(
      request.body,
      authenticated(request),
    );
    return sendResponse(response, 201, { appointment });
  },
);

export const postBookAppointment: RequestHandler = catchAsync(
  async (request, response) => {
    const result = await bookAppointmentWithStripe(
      request.body,
      authenticated(request),
    );
    return sendResponse(response, 201, result);
  },
);

export const getMyAppointments: RequestHandler = catchAsync(
  async (request, response) => {
    const appointments = await listPatientAppointments(
      authenticated(request).userId,
    );
    return sendResponse(response, 200, { appointments });
  },
);

export const getOperatorQueue: RequestHandler = catchAsync(
  async (request, response) => {
    const appointments = await listOperatorQueue(
      authenticated(request).doctorId,
    );
    return sendResponse(response, 200, { appointments });
  },
);

export const patchAppointmentStatus: RequestHandler = catchAsync(
  async (request, response) => {
    const appointment = await updateAppointmentStatus(
      routeParam(request, "id"),
      request.body.status,
      authenticated(request),
    );
    return sendResponse(response, 200, { appointment });
  },
);

export const patchAppointmentAttendance: RequestHandler = catchAsync(
  async (request, response) => {
    const appointment = await setAppointmentAttendance(
      routeParam(request, "id"),
      request.body.status,
      authenticated(request).doctorId,
    );
    return sendResponse(response, 200, { appointment });
  },
);

export const postAppointmentRating: RequestHandler = catchAsync(
  async (request, response) => {
    const appointment = await rateCompletedAppointment(
      routeParam(request, "id"),
      request.body.rating,
      authenticated(request).userId,
    );
    return sendResponse(response, 201, { appointment });
  },
);

export const patchAppointmentPrescription: RequestHandler = catchAsync(
  async (request, response) => {
    const appointment = await issueAppointmentPrescription(
      routeParam(request, "id"),
      request.body,
      authenticated(request),
    );
    return sendResponse(response, 200, { appointment });
  },
);

export const patchAppointmentCancellation: RequestHandler = catchAsync(
  async (request, response) => {
    const appointment = await cancelAppointment(
      routeParam(request, "id"),
      authenticated(request).userId,
    );
    return sendResponse(response, 200, { appointment });
  },
);

export const patchOperatorAppointmentCancellation: RequestHandler = catchAsync(
  async (request, response) => {
    const appointment = await cancelOperatorAppointment(
      routeParam(request, "id"),
      authenticated(request).doctorId,
    );
    return sendResponse(response, 200, { appointment });
  },
);
