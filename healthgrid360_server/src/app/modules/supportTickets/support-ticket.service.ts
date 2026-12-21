import { AppError } from "../../utils/AppError.js";
import { SupportTicketModel } from "./support-ticket.model.js";
import type { SupportTicketStatus } from "./support-ticket.model.js";
import type { CreateSupportTicketInput } from "./support-ticket.validation.js";

export async function createSupportTicket(
  input: Omit<CreateSupportTicketInput, "website">,
) {
  const ticket = await SupportTicketModel.create(input);
  return {
    ticketId: ticket._id.toString(),
    createdAt: ticket.createdAt,
  };
}

function serializeSupportTicket(ticket: {
  _id: { toString(): string };
  name: string;
  email: string;
  subject: string;
  message: string;
  status: SupportTicketStatus;
  createdAt: Date;
  updatedAt: Date;
}) {
  return {
    id: ticket._id.toString(),
    name: ticket.name,
    email: ticket.email,
    subject: ticket.subject,
    message: ticket.message,
    status: ticket.status,
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
  };
}

export async function listSupportTickets() {
  const tickets = await SupportTicketModel.find()
    .sort({ createdAt: -1 })
    .lean();
  return tickets.map(serializeSupportTicket);
}

export async function updateSupportTicketStatus(
  ticketId: string,
  status: SupportTicketStatus,
) {
  const ticket = await SupportTicketModel.findByIdAndUpdate(
    ticketId,
    { status },
    { new: true, runValidators: true },
  ).lean();

  if (!ticket) throw new AppError("Support ticket not found.", 404);
  return serializeSupportTicket(ticket);
}
