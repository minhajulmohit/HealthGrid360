import type { RequestHandler } from "express";
import { sendResponse } from "../../utils/sendResponse.js";
import { getAuthenticatedUser } from "./auth.service.js";

export const getMe: RequestHandler = (request, response) => {
  return sendResponse(response, 200, getAuthenticatedUser(request.auth));
};
