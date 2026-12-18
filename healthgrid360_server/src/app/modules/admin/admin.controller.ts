import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { getAnalytics, getTransactions } from "./admin.service.js";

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
    }),
  );
};
