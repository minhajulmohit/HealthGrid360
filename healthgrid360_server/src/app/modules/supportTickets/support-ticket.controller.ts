import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { createSupportTicket } from "./support-ticket.service.js";
import type { CreateSupportTicketInput } from "./support-ticket.validation.js";

export const postSupportTicket: RequestHandler = async (
  request,
  response,
) => {
  const body = request.validated?.body as CreateSupportTicketInput | undefined;
  if (!body) {
    throw new AppError("Validated support ticket details are unavailable.", 500);
  }
  if (body.website?.trim()) {
    throw new AppError("Support ticket submission was rejected.", 400);
  }

  const ticket = await createSupportTicket({
    name: body.name,
    email: body.email,
    subject: body.subject,
    message: body.message,
  });
  return sendResponse(response, 201, { ticket });
};
