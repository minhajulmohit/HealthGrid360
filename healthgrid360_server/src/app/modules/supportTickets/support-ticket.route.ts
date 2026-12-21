import { Router } from "express";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { postSupportTicket } from "./support-ticket.controller.js";
import { createSupportTicketSchema } from "./support-ticket.validation.js";

export const supportTicketRouter = Router();

supportTicketRouter.post(
  "/",
  validateRequest(createSupportTicketSchema),
  catchAsync(postSupportTicket),
);
