import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import type { AdminProfileUpdate } from "./admin.interface.js";
import type { UserRole } from "../../interfaces/auth.js";
import {
  approveDoctor,
  rejectDoctor,
  setDoctorSuspension,
  setDoctorVerifiedBadge,
} from "../doctor/doctor.service.js";
import {
  getAdminProfile as loadAdminProfile,
  getAnalytics,
  getTransactions,
  listAdminDoctors,
  listAdminUsers,
  updateAdminProfile,
  updateAdminUserRole,
  updateAdminUserSuspension,
} from "./admin.service.js";

export const getAdminProfile: RequestHandler = async (request, response) => {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  return sendResponse(
    response,
    200,
    await loadAdminProfile(request.auth.userId),
  );
};

export const patchAdminProfile: RequestHandler = async (
  request,
  response,
) => {
  if (!request.auth) throw new AppError("Authentication required.", 401);
  const body = request.validated?.body as AdminProfileUpdate | undefined;
  if (!body) throw new AppError("Validated admin profile is unavailable.", 500);
  return sendResponse(
    response,
    200,
    await updateAdminProfile(request.auth.userId, body),
  );
};

export const getAdminAnalytics: RequestHandler = async (request, response) => {
  const range = request.validated?.query as
    | { fromDate?: string; toDate?: string }
    | undefined;
  if (!range) throw new AppError("Validated date range is unavailable.", 500);
  return sendResponse(response, 200, await getAnalytics(range));
};

export const getAdminTransactions: RequestHandler = async (
  request,
  response,
) => {
  const query = request.validated?.query as
    | {
        page?: number;
        limit?: number;
        fromDate?: string;
        toDate?: string;
        status?: string;
        provider?: string;
        search?: string;
      }
    | undefined;
  if (!query) throw new AppError("Validated transaction query is unavailable.", 500);
  return sendResponse(
    response,
    200,
    await getTransactions({
      page: query.page ?? 1,
      limit: query.limit ?? 25,
      fromDate: query.fromDate,
      toDate: query.toDate,
      status: query.status,
      provider: query.provider,
      search: query.search,
    }),
  );
};

export const getAdminDoctors: RequestHandler = async (request, response) => {
  const query = request.validated?.query as
    | {
        search?: string;
        department?: string;
        status: "ALL" | "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
        page: number;
        limit: number;
      }
    | undefined;
  if (!query) throw new AppError("Validated doctor query is unavailable.", 500);
  return sendResponse(response, 200, await listAdminDoctors(query));
};

export const getAdminUsers: RequestHandler = async (request, response) => {
  const query = request.validated?.query as
    | {
        search?: string;
        role: "ALL" | UserRole;
        page: number;
        limit: number;
      }
    | undefined;
  if (!query) throw new AppError("Validated user query is unavailable.", 500);
  return sendResponse(response, 200, await listAdminUsers(query));
};

export const patchAdminUserRole: RequestHandler = async (
  request,
  response,
) => {
  const params = request.validated?.params as { id?: string } | undefined;
  const body = request.validated?.body as { role?: UserRole } | undefined;
  if (!params?.id || !body?.role) {
    throw new AppError("Validated user role details are unavailable.", 500);
  }
  const user = await updateAdminUserRole(params.id, body.role);
  return sendResponse(response, 200, { user });
};

export const patchAdminUserSuspension: RequestHandler = async (
  request,
  response,
) => {
  const params = request.validated?.params as { id?: string } | undefined;
  const body = request.validated?.body as { isSuspended?: boolean } | undefined;
  if (!params?.id || body?.isSuspended === undefined) {
    throw new AppError("Validated suspension details are unavailable.", 500);
  }
  const user = await updateAdminUserSuspension(params.id, body.isSuspended);
  return sendResponse(response, 200, { user });
};

export const patchAdminDoctorVerification: RequestHandler = async (
  request,
  response,
) => {
  const params = request.validated?.params as { id?: string } | undefined;
  const body = request.validated?.body as
    | { status: "APPROVED" | "REJECTED"; rejectionReason?: string }
    | undefined;
  if (!params?.id || !body) {
    throw new AppError("Validated doctor review details are unavailable.", 500);
  }
  const doctor =
    body.status === "APPROVED"
      ? await approveDoctor(params.id)
      : await rejectDoctor(params.id, body.rejectionReason || "");
  return sendResponse(response, 200, { doctor });
};

export const patchAdminDoctorSuspension: RequestHandler = async (
  request,
  response,
) => {
  const params = request.validated?.params as { id?: string } | undefined;
  const body = request.validated?.body as
    | { isSuspended: boolean }
    | undefined;
  if (!params?.id || !body) {
    throw new AppError("Validated suspension details are unavailable.", 500);
  }
  const doctor = await setDoctorSuspension(params.id, body.isSuspended);
  return sendResponse(response, 200, { doctor });
};

export const patchAdminDoctorBadge: RequestHandler = async (
  request,
  response,
) => {
  const params = request.validated?.params as { id?: string } | undefined;
  const body = request.validated?.body as
    | { isVerified: boolean }
    | undefined;
  if (!params?.id || !body) {
    throw new AppError("Validated badge details are unavailable.", 500);
  }
  const doctor = await setDoctorVerifiedBadge(params.id, body.isVerified);
  return sendResponse(response, 200, { doctor });
};
