"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import { useSession } from "@/lib/auth-client";
import {
  getUserNotifications,
  notificationsReadEvent,
} from "@/lib/notifications";

function countUpcomingAppointments(payload: unknown): number {
  if (typeof payload !== "object" || payload === null) return 0;
  const record = payload as Record<string, unknown>;
  const list = Array.isArray(record.appointments)
    ? record.appointments
    : Array.isArray(record.data)
      ? record.data
      : [];
  const now = Date.now();
  return list.filter((item) => {
    if (typeof item !== "object" || item === null) return false;
    const appt = item as Record<string, unknown>;
    const status = String(appt.status ?? "").toUpperCase();
    if (status === "CANCELLED" || status === "COMPLETED") return false;
    const slot = appt.slotId as Record<string, unknown> | undefined;
    const dateStr =
      typeof slot?.date === "string"
        ? slot.date
        : typeof appt.appointmentDate === "string"
          ? appt.appointmentDate
          : "";
    if (!dateStr) return status === "BOOKED" || status === "CONFIRMED";
    const parsed = Date.parse(dateStr);
    return Number.isNaN(parsed) || parsed >= now - 24 * 60 * 60 * 1000;
  }).length;
}

export function NotificationBell() {
  const pathname = usePathname();
  const { data: session, isPending: isSessionPending } = useSession();
  const [unreadCount, setUnreadCount] = useState(0);
  const [upcomingCount, setUpcomingCount] = useState(0);
  const unreadRequestId = useRef(0);

  const role = session?.user.role;
  const targetHref =
    role === "ADMIN"
      ? "/dashboard/admin/settings#notifications"
      : role === "PATIENT"
        ? "/dashboard/patient/settings#notifications"
        : "/dashboard/operator/profile#notifications";
  const targetPath =
    role === "ADMIN"
      ? "/dashboard/admin/settings"
      : role === "PATIENT"
        ? "/dashboard/patient/settings"
        : "/dashboard/operator/profile";

  useEffect(() => {
    if (isSessionPending || !session) return;

    let active = true;
    const refreshCounts = () => {
      const requestId = ++unreadRequestId.current;
      void getUserNotifications()
        .then(({ unreadCount: nextUnreadCount }) => {
          if (active && requestId === unreadRequestId.current) {
            setUnreadCount(nextUnreadCount);
          }
        })
        .catch((error: unknown) => {
          if (active) {
            console.error("Loading notification count failed", error);
          }
        });

      if (session.user.role === "PATIENT") {
        void apiFetch("/api/appointments/my-appointments")
          .then((res) => (res.ok ? res.json() : null))
          .then((data) => {
            if (active && data) {
              setUpcomingCount(countUpcomingAppointments(data));
            }
          })
          .catch(() => {
            // Keep silent if appointments endpoint is temporarily unavailable
          });
      }
    };
    const handleNotificationsRead = () => {
      unreadRequestId.current += 1;
      setUnreadCount(0);
    };

    refreshCounts();
    const timer = window.setInterval(refreshCounts, 45_000);
    window.addEventListener(notificationsReadEvent, handleNotificationsRead);

    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener(
        notificationsReadEvent,
        handleNotificationsRead,
      );
    };
  }, [isSessionPending, session]);

  if (!session) return null;

  const badgeCount = unreadCount + upcomingCount;

  return (
    <Link
      href={targetHref}
      onClick={(event) => {
        if (
          pathname === targetPath &&
          window.location.hash !== "#notifications"
        ) {
          event.preventDefault();
          window.location.hash = "notifications";
          window.dispatchEvent(new HashChangeEvent("hashchange"));
        }
      }}
      aria-label={
        badgeCount
          ? `Open notifications, ${badgeCount} alerts`
          : "Open notifications"
      }
      className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white dark:focus-visible:ring-teal-400"
    >
      <Bell className="size-5" aria-hidden="true" />
      {badgeCount > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 flex min-h-4 min-w-4 items-center justify-center rounded-full border-2 border-white bg-rose-500 px-1 text-[9px] font-bold leading-none text-white dark:border-slate-950"
        >
          {badgeCount}
        </span>
      )}
    </Link>
  );
}
