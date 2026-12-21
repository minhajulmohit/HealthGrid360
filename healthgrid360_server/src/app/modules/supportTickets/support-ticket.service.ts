import { SupportTicketModel } from "./support-ticket.model.js";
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
