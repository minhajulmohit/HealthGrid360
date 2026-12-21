import type { RequestHandler } from "express";
import { AppError } from "../../utils/AppError.js";
import { sendResponse } from "../../utils/sendResponse.js";
import {
  createSupportTicket,
  listSupportTickets,
  updateSupportTicketStatus,
} from "./support-ticket.service.js";
import type {
  CreateSupportTicketInput,
  UpdateSupportTicketStatusInput,
} from "./support-ticket.validation.js";

export const getSupportTickets: RequestHandler = async (_request, response) => {
  const tickets = await listSupportTickets();
  return sendResponse(response, 200, { tickets });
};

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

export const patchSupportTicketStatus: RequestHandler = async (
  request,
  response,
) => {
  const params = request.validated?.params as
    | { ticketId: string }
    | undefined;
  const body = request.validated?.body as
    | UpdateSupportTicketStatusInput
    | undefined;
  if (!params || !body) {
    throw new AppError("Validated support ticket status is unavailable.", 500);
  }

  const ticket = await updateSupportTicketStatus(params.ticketId, body.status);
  return sendResponse(response, 200, { ticket });
};
