"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Check,
  CircleAlert,
  Clock3,
  Inbox,
  LoaderCircle,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ApiFetchError, apiFetch } from "@/lib/api-client";

const supportTicketSchema = z.object({
  id: z.string(),
  name: z.string(),
  email: z.string().email(),
  subject: z.string(),
  message: z.string(),
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

const ticketsResponseSchema = z.object({
  tickets: z.array(supportTicketSchema),
});

const ticketResponseSchema = z.object({
  ticket: supportTicketSchema,
});

type SupportTicket = z.infer<typeof supportTicketSchema>;

async function getResponseMessage(response: Response, fallback: string) {
  const payload: unknown = await response.json().catch(() => null);
  if (
    typeof payload === "object" &&
    payload !== null &&
    "message" in payload &&
    typeof payload.message === "string"
  ) {
    return payload.message;
  }
  return fallback;
}

function getErrorMessage(error: unknown) {
  if (error instanceof ApiFetchError) return error.message;
  return error instanceof Error
    ? error.message
    : "Unable to load support tickets.";
}

function getStatusLabel(status: SupportTicket["status"]) {
  if (status === "OPEN") return "NEW";
  if (status === "IN_PROGRESS") return "IN PROGRESS";
  return "RESOLVED";
}

function getStatusClassName(status: SupportTicket["status"]) {
  if (status === "RESOLVED") {
    return "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-400/20 dark:bg-emerald-400/10 dark:text-emerald-200";
  }
  if (status === "IN_PROGRESS") {
    return "border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-400/20 dark:bg-amber-400/10 dark:text-amber-200";
  }
  return "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-400/20 dark:bg-sky-400/10 dark:text-sky-200";
}

function formatCreatedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

export default function AdminTicketsPage() {
  const [tickets, setTickets] = useState<SupportTicket[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [updatingTicketId, setUpdatingTicketId] = useState<string | null>(null);

  const loadTickets = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setLoadError(null);

    try {
      const response = await apiFetch("/api/support/tickets", { signal });
      if (!response.ok) {
        throw new Error(
          await getResponseMessage(response, "Unable to load support tickets."),
        );
      }

      const payload: unknown = await response.json();
      const result = ticketsResponseSchema.safeParse(payload);
      if (!result.success) {
        throw new Error("The support ticket API returned an invalid response.");
      }
      if (!signal?.aborted) setTickets(result.data.tickets);
    } catch (error) {
      if (!signal?.aborted) {
        setLoadError(getErrorMessage(error));
        setTickets([]);
      }
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const timer = window.setTimeout(
      () => void loadTickets(controller.signal),
      0,
    );
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [loadTickets]);

  async function toggleTicketStatus(ticket: SupportTicket) {
    const status = ticket.status === "RESOLVED" ? "OPEN" : "RESOLVED";
    setUpdatingTicketId(ticket.id);

    try {
      const response = await apiFetch(
        `/api/support/tickets/${encodeURIComponent(ticket.id)}/status`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status }),
        },
      );
      if (!response.ok) {
        throw new Error(
          await getResponseMessage(response, "Unable to update ticket status."),
        );
      }

      const payload: unknown = await response.json();
      const result = ticketResponseSchema.safeParse(payload);
      if (!result.success) {
        throw new Error("The ticket update API returned an invalid response.");
      }

      setTickets((currentTickets) =>
        currentTickets.map((currentTicket) =>
          currentTicket.id === ticket.id ? result.data.ticket : currentTicket,
        ),
      );
      toast.success(
        status === "RESOLVED"
          ? "Ticket marked as resolved."
          : "Ticket reopened.",
      );
    } catch (error) {
      toast.error(getErrorMessage(error));
    } finally {
      setUpdatingTicketId(null);
    }
  }

  const newCount = tickets.filter((ticket) => ticket.status === "OPEN").length;
  const resolvedCount = tickets.filter(
    (ticket) => ticket.status === "RESOLVED",
  ).length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-teal-700 dark:text-teal-300">
            <Inbox className="size-5" aria-hidden="true" />
            <p className="text-xs font-semibold uppercase tracking-[0.16em]">
              Support
            </p>
          </div>
          <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-950 dark:text-white sm:text-3xl">
            Ticket Inbox
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
            Review contact requests and keep each ticket&apos;s status up to date.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          onClick={() => void loadTickets()}
          disabled={isLoading}
          className="gap-2 border-slate-300 dark:border-slate-700"
        >
          {isLoading ? (
            <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
          ) : (
            <RefreshCw className="size-4" aria-hidden="true" />
          )}
          Refresh
        </Button>
      </header>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="border-sky-200 bg-sky-50/80 dark:border-sky-400/20 dark:bg-sky-400/5">
          <CardContent className="flex items-center gap-3 p-5">
            <CircleAlert
              className="size-5 text-sky-700 dark:text-sky-300"
              aria-hidden="true"
            />
            <div>
              <p className="text-2xl font-bold text-slate-950 dark:text-white">
                {newCount}
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                New tickets
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="border-emerald-200 bg-emerald-50/80 dark:border-emerald-400/20 dark:bg-emerald-400/5">
          <CardContent className="flex items-center gap-3 p-5">
            <Check
              className="size-5 text-emerald-700 dark:text-emerald-300"
              aria-hidden="true"
            />
            <div>
              <p className="text-2xl font-bold text-slate-950 dark:text-white">
                {resolvedCount}
              </p>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Resolved tickets
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      {loadError ? (
        <Card className="border-rose-200 bg-rose-50 dark:border-rose-400/20 dark:bg-rose-400/5">
          <CardContent className="space-y-3 p-5">
            <p role="alert" className="text-sm text-rose-800 dark:text-rose-200">
              {loadError}
            </p>
            <Button
              type="button"
              variant="outline"
              onClick={() => void loadTickets()}
              className="border-rose-300 dark:border-rose-400/30"
            >
              Try again
            </Button>
          </CardContent>
        </Card>
      ) : isLoading ? (
        <div role="status" className="flex items-center gap-3 py-10">
          <LoaderCircle
            className="size-5 animate-spin text-teal-600 dark:text-teal-300"
            aria-hidden="true"
          />
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Loading support tickets...
          </p>
        </div>
      ) : tickets.length === 0 ? (
        <Card className="border-slate-200 bg-white/80 dark:border-slate-800 dark:bg-slate-900/60">
          <CardContent className="flex flex-col items-center px-6 py-12 text-center">
            <Inbox
              className="size-9 text-slate-400 dark:text-slate-500"
              aria-hidden="true"
            />
            <h2 className="mt-4 text-lg font-semibold text-slate-900 dark:text-slate-100">
              Your inbox is clear
            </h2>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Contact form submissions will appear here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {tickets.map((ticket) => {
            const isUpdating = updatingTicketId === ticket.id;
            const isResolved = ticket.status === "RESOLVED";

            return (
              <Card
                key={ticket.id}
                className="border-slate-200 bg-white/80 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <CardHeader className="gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0">
                    <CardTitle className="break-words text-base font-semibold text-slate-950 dark:text-white">
                      {ticket.subject}
                    </CardTitle>
                    <CardDescription className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span>{ticket.name}</span>
                      <a
                        href={`mailto:${ticket.email}`}
                        className="text-teal-700 underline-offset-2 hover:underline dark:text-teal-300"
                      >
                        {ticket.email}
                      </a>
                    </CardDescription>
                  </div>
                  <Badge
                    variant="outline"
                    className={getStatusClassName(ticket.status)}
                  >
                    {getStatusLabel(ticket.status)}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-700 dark:text-slate-300">
                    {ticket.message}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-slate-800">
                    <p className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <Clock3 className="size-3.5" aria-hidden="true" />
                      {formatCreatedAt(ticket.createdAt)}
                    </p>
                    <Button
                      type="button"
                      variant={isResolved ? "outline" : "secondary"}
                      onClick={() => void toggleTicketStatus(ticket)}
                      disabled={isUpdating}
                      aria-label={
                        isResolved
                          ? `Reopen ticket: ${ticket.subject}`
                          : `Resolve ticket: ${ticket.subject}`
                      }
                      className="gap-2"
                    >
                      {isUpdating ? (
                        <LoaderCircle
                          className="size-4 animate-spin"
                          aria-hidden="true"
                        />
                      ) : isResolved ? (
                        <RotateCcw className="size-4" aria-hidden="true" />
                      ) : (
                        <Check className="size-4" aria-hidden="true" />
                      )}
                      {isResolved ? "Reopen" : "Mark resolved"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
