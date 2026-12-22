"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BellRing, Inbox, LoaderCircle, RefreshCw } from "lucide-react";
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
import { Skeleton } from "@/components/ui/skeleton";
import { apiFetch } from "@/lib/api-client";
import {
  formatNotificationDate,
  getUserNotifications,
  markAllUserNotificationsRead,
  notificationsReadEvent,
  type UserNotification,
} from "@/lib/notifications";

const ticketsResponseSchema = z.object({
  tickets: z.array(
    z.object({
      status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"]),
    }),
  ),
});

type AdminNotificationsPanelProps = {
  isActive: boolean;
};

export function AdminNotificationsPanel({
  isActive,
}: AdminNotificationsPanelProps) {
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [unresolvedTickets, setUnresolvedTickets] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    if (!isActive) return;

    const controller = new AbortController();
    let active = true;

    async function loadNotifications() {
      setIsLoading(true);
      setLoadError("");
      try {
        const [notificationData, ticketResponse] = await Promise.all([
          getUserNotifications({ signal: controller.signal }),
          apiFetch("/api/support/tickets", { signal: controller.signal }),
        ]);

        if (!ticketResponse.ok) {
          throw new Error(`Unable to load unresolved tickets (HTTP ${ticketResponse.status}).`);
        }
        const ticketsPayload: unknown = await ticketResponse.json();
        const parsedTickets = ticketsResponseSchema.safeParse(ticketsPayload);
        if (!parsedTickets.success) {
          throw new Error("The ticket inbox returned an invalid response.");
        }
        if (!active) return;

        setNotifications(notificationData.notifications);
        setUnresolvedTickets(
          parsedTickets.data.tickets.filter(
            (ticket) => ticket.status !== "RESOLVED",
          ).length,
        );
        if (notificationData.unreadCount > 0) {
          await markAllUserNotificationsRead(notificationData.notifications);
          if (!active) return;
          setNotifications((current) =>
            current.map((notification) => ({ ...notification, isRead: true })),
          );
          window.dispatchEvent(new Event(notificationsReadEvent));
        }
      } catch (error) {
        if (!active || controller.signal.aborted) return;
        setLoadError(
          error instanceof Error
            ? error.message
            : "Unable to load administrator notifications.",
        );
      } finally {
        if (active) setIsLoading(false);
      }
    }

    void loadNotifications();
    return () => {
      active = false;
      controller.abort();
    };
  }, [isActive, refreshKey]);

  return (
    <div className="mt-5 space-y-5">
      <Card className="border-slate-200 bg-white/80 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
        <CardHeader className="flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-white">
              <Inbox className="size-5 text-teal-600 dark:text-teal-300" aria-hidden="true" />
              Support tickets
            </CardTitle>
            <CardDescription className="mt-1 text-slate-600 dark:text-slate-400">
              Tickets remain counted here until they are resolved.
            </CardDescription>
          </div>
          <Button
            render={<Link href="/dashboard/admin/tickets" />}
            className="shrink-0 bg-teal-600 text-white hover:bg-teal-500"
          >
            Ticket inbox
            <ArrowUpRight className="size-4" aria-hidden="true" />
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading && unresolvedTickets === null ? (
            <Skeleton
              role="status"
              aria-label="Loading unresolved tickets"
              className="h-8 w-24 bg-slate-200 dark:bg-slate-800"
            />
          ) : loadError && unresolvedTickets === null ? (
            <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
              {loadError}
            </p>
          ) : (
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {unresolvedTickets === 0
                ? "No unresolved tickets."
                : `${unresolvedTickets} unresolved ticket${unresolvedTickets === 1 ? "" : "s"}.`}
            </p>
          )}
        </CardContent>
      </Card>

      <Card className="border-slate-200 bg-white/80 backdrop-blur-xl dark:border-slate-800 dark:bg-slate-900/60">
        <CardHeader className="flex-row items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-slate-900 dark:text-white">
              <BellRing className="size-5 text-teal-600 dark:text-teal-300" aria-hidden="true" />
              Notifications
            </CardTitle>
            <CardDescription className="mt-1 text-slate-600 dark:text-slate-400">
              New practitioner verification applications appear here.
            </CardDescription>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={() => setRefreshKey((key) => key + 1)}
            disabled={isLoading}
            aria-label="Refresh admin notifications"
          >
            {isLoading ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-4" aria-hidden="true" />
            )}
            Refresh
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {isLoading && notifications.length === 0 ? (
            Array.from({ length: 2 }, (_, index) => (
              <Skeleton
                key={index}
                role="status"
                aria-label="Loading notifications"
                className="h-20 w-full bg-slate-100 dark:bg-slate-800/70"
              />
            ))
          ) : loadError && notifications.length === 0 ? (
            <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">
              {loadError}
            </p>
          ) : notifications.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              You&apos;re all caught up. New doctor applications will show here.
            </p>
          ) : (
            notifications.map((notification) => (
              <Link
                key={notification.id}
                href={
                  notification.category === "DOCTOR_APPLICATION"
                    ? "/dashboard/admin/doctors"
                    : "/dashboard/admin/tickets"
                }
                className="block rounded-xl border border-slate-200 p-4 transition hover:border-teal-400 hover:bg-teal-50/50 dark:border-slate-800 dark:hover:border-teal-500/40 dark:hover:bg-teal-500/5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {notification.title}
                  </span>
                  <Badge variant="outline">
                    {formatNotificationDate(notification.createdAt)}
                  </Badge>
                </div>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {notification.message}
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-teal-700 dark:text-teal-300">
                  Review application
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </span>
              </Link>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
