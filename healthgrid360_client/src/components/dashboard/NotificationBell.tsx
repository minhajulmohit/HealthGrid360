"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell } from "lucide-react";
import { useSession } from "@/lib/auth-client";
import {
  getUserNotifications,
  notificationsReadEvent,
} from "@/lib/notifications";

export function NotificationBell() {
  const pathname = usePathname();
  const { data: session, isPending: isSessionPending } = useSession();
  const [unreadCount, setUnreadCount] = useState(0);
  const unreadRequestId = useRef(0);

  useEffect(() => {
    if (isSessionPending || !session) return;

    let active = true;
    const refreshUnreadCount = () => {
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
    };
    const handleNotificationsRead = () => {
      unreadRequestId.current += 1;
      setUnreadCount(0);
    };

    refreshUnreadCount();
    const timer = window.setInterval(refreshUnreadCount, 45_000);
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

  return (
    <Link
      href="/dashboard/operator/profile#notifications"
      onClick={(event) => {
        if (
          pathname === "/dashboard/operator/profile" &&
          window.location.hash !== "#notifications"
        ) {
          event.preventDefault();
          window.location.hash = "notifications";
        }
      }}
      aria-label={
        unreadCount
          ? `Open notifications, ${unreadCount} unread`
          : "Open notifications"
      }
      className="relative inline-flex size-10 shrink-0 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white dark:focus-visible:ring-teal-400"
    >
      <Bell className="size-5" aria-hidden="true" />
      {unreadCount > 0 && (
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -top-0.5 flex min-h-4 min-w-4 items-center justify-center rounded-full border-2 border-white bg-rose-500 px-1 text-[9px] font-bold leading-none text-white dark:border-slate-950"
        >
          {unreadCount}
        </span>
      )}
    </Link>
  );
}
