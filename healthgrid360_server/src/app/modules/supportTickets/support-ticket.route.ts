import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { catchAsync } from "../../utils/catchAsync.js";
import {
  getSupportTickets,
  patchSupportTicketStatus,
  postSupportTicket,
} from "./support-ticket.controller.js";
import {
  createSupportTicketSchema,
  updateSupportTicketStatusSchema,
} from "./support-ticket.validation.js";

export const supportTicketRouter = Router();

supportTicketRouter.get(
  "/",
  requireAuth,
  requireRole("ADMIN"),
  catchAsync(getSupportTickets),
);
supportTicketRouter.post(
  "/",
  validateRequest(createSupportTicketSchema, { cleanErrorMessage: true }),
  catchAsync(postSupportTicket),
);
supportTicketRouter.patch(
  "/:ticketId/status",
  requireAuth,
  requireRole("ADMIN"),
  validateRequest(updateSupportTicketStatusSchema),
  catchAsync(patchSupportTicketStatus),
);
