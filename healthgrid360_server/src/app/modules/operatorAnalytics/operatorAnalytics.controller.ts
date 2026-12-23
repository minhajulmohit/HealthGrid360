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

  const today = new Date().toISOString().slice(0, 10);
  const range = {
    fromDate: query?.fromDate ?? "1970-01-01",
    toDate: query?.toDate ?? today,
  };

  const analytics = await getOperatorAnalyticsData(request.auth.doctorId, range);
  return sendResponse(response, 200, { analytics });
};
