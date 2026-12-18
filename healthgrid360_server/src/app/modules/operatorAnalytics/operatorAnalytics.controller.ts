import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { getOperatorAnalyticsData } from "./operatorAnalytics.service.js";

export const getOperatorAnalytics: RequestHandler = async (
  request,
  response,
) => {
  if (!request.auth) throw new AppError("Authentication required.", 401);

  const query = request.validated?.query as
    | { fromDate?: string; toDate?: string }
    | undefined;
  if (!query?.fromDate || !query.toDate) {
    throw new AppError("Validated analytics date range is unavailable.", 500);
  }

  const analytics = await getOperatorAnalyticsData(request.auth.doctorId, {
    fromDate: query.fromDate,
    toDate: query.toDate,
  });
  return sendResponse(response, 200, { analytics });
};
