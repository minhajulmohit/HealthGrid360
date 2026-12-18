"use client";

import {
  Fragment,
  useCallback,
  useEffect,
  useState,
  type MouseEvent,
} from "react";
import { useRouter } from "next/navigation";
import { Bell, Check, LoaderCircle, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ApiFetchError, apiFetch } from "@/lib/api-client";
import { z } from "zod";

const notificationSchema = z.object({
  id: z.string(),
  title: z.string(),
  message: z.string(),
  type: z.enum(["SUCCESS", "INFO", "WARNING", "ERROR"]),
  category: z.enum(["VERIFICATION", "SYSTEM"]),
  isRead: z.boolean(),
  createdAt: z.string(),
});

const notificationResponseSchema = z.object({
  notifications: z.array(notificationSchema),
  unreadCount: z.number().int().nonnegative(),
});

type UserNotification = z.infer<typeof notificationSchema>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

async function getResponseError(response: Response, fallback: string) {
  try {
    const body: unknown = await response.json();
    if (isRecord(body) && typeof body.message === "string") {
      return body.message;
    }
    if (isRecord(body) && typeof body.error === "string") {
      return body.error;
    }
  } catch {
    // Keep an explicit HTTP status if the server response is not JSON.
  }
  return `${fallback} (HTTP ${response.status}).`;
}

async function requestNotifications() {
  const response = await apiFetch("/api/notifications");
  if (!response.ok) {
    throw new Error(
      await getResponseError(response, "Unable to load notifications"),
    );
  }
  const payload: unknown = await response.json();
  const parsed = notificationResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error("The server returned an invalid notifications response.");
  }
  return parsed.data;
}

function formatNotificationDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Recently"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}

export function NotificationBell() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<UserNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  const refreshNotifications = useCallback(async () => {
    setIsLoading(true);
    setLoadError("");
    try {
      const payload = await requestNotifications();
      setNotifications(payload.notifications);
      setUnreadCount(payload.unreadCount);
    } catch (error) {
      console.error("Loading notifications failed", error);
      const message =
        error instanceof ApiFetchError
          ? error.message
          : error instanceof Error
            ? error.message
            : "Unable to load notifications.";
      setLoadError(message);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const poll = () => {
      void requestNotifications()
        .then((payload) => {
          if (!active) return;
          setNotifications(payload.notifications);
          setUnreadCount(payload.unreadCount);
          setLoadError("");
        })
        .catch((error: unknown) => {
          if (!active) return;
          console.error("Loading notifications failed", error);
          setLoadError(
            error instanceof ApiFetchError
              ? error.message
              : error instanceof Error
                ? error.message
                : "Unable to load notifications.",
          );
        });
    };
    poll();
    const timer = window.setInterval(() => {
      poll();
    }, 45_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  async function markAsRead(notification: UserNotification) {
    if (notification.isRead) return;
    try {
      const response = await apiFetch(
        `/api/notifications/${encodeURIComponent(notification.id)}/read`,
        { method: "PATCH" },
      );
      if (!response.ok) {
        throw new Error(
          await getResponseError(response, "Unable to update notification"),
        );
      }
      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id ? { ...item, isRead: true } : item,
        ),
      );
      setUnreadCount((current) => Math.max(0, current - 1));
    } catch (error) {
      console.error("Marking notification as read failed", error);
      toast.error(
        error instanceof Error
          ? error.message
          : "Unable to update notification.",
      );
    }
  }

  function openSlots(notification: UserNotification) {
    void markAsRead(notification);
    router.push("/dashboard/operator/slots");
  }

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (open) void refreshNotifications();
      }}
    >
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={
              unreadCount
                ? `Notifications, ${unreadCount} unread`
                : "Notifications"
            }
            className="relative size-10 shrink-0 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
          />
        }
      >
        <Bell className="size-5" aria-hidden="true" />
        {unreadCount > 0 && (
          <span
            aria-hidden="true"
            className="absolute -right-0.5 -top-0.5 flex min-h-4 min-w-4 items-center justify-center rounded-full border-2 border-white bg-rose-500 px-0.5 text-[9px] font-bold leading-none text-white dark:border-slate-950"
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="max-h-[min(34rem,80vh)] w-[min(22rem,calc(100vw-2rem))] overflow-y-auto border-slate-200 bg-white text-slate-900 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
      >
        <DropdownMenuLabel className="flex items-center justify-between gap-3 px-2 py-2">
          <span>Notifications</span>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Refresh notifications"
            onClick={(event: MouseEvent<HTMLButtonElement>) => {
              event.preventDefault();
              event.stopPropagation();
              void refreshNotifications();
            }}
            disabled={isLoading}
          >
            {isLoading ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="size-4" aria-hidden="true" />
            )}
          </Button>
        </DropdownMenuLabel>
        <DropdownMenuSeparator className="bg-slate-200 dark:bg-slate-800" />
        {loadError ? (
          <div className="px-3 py-4 text-sm text-rose-700 dark:text-rose-300">
            <p>{loadError}</p>
            <button
              type="button"
              onClick={() => void refreshNotifications()}
              className="mt-2 font-semibold underline underline-offset-2"
            >
              Try again
            </button>
          </div>
        ) : notifications.length === 0 ? (
          <div className="px-3 py-8 text-center">
            <Check
              className="mx-auto mb-2 size-5 text-emerald-600 dark:text-emerald-400"
              aria-hidden="true"
            />
            <p className="text-sm font-medium">You are all caught up</p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              New account and system updates will appear here.
            </p>
          </div>
        ) : (
          notifications.map((notification) => (
            <Fragment key={notification.id}>
              <DropdownMenuItem
                onClick={() => void markAsRead(notification)}
                className="cursor-pointer items-start gap-2 whitespace-normal px-3 py-3 focus:bg-slate-50 dark:focus:bg-slate-800"
              >
                <span
                  aria-hidden="true"
                  className={`mt-1.5 size-2 shrink-0 rounded-full ${
                    notification.isRead
                      ? "bg-slate-300 dark:bg-slate-600"
                      : "bg-teal-500"
                  }`}
                />
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-5">
                    {notification.title}
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-slate-600 dark:text-slate-400">
                    {notification.message}
                  </span>
                  <time
                    className="mt-1.5 block text-[11px] text-slate-400 dark:text-slate-500"
                    dateTime={notification.createdAt}
                  >
                    {formatNotificationDate(notification.createdAt)}
                  </time>
                </span>
              </DropdownMenuItem>
              {notification.category === "VERIFICATION" && (
                <DropdownMenuItem
                  onClick={() => openSlots(notification)}
                  className="ml-5 cursor-pointer font-semibold text-teal-700 focus:bg-teal-50 focus:text-teal-800 dark:text-teal-300 dark:focus:bg-teal-500/10 dark:focus:text-teal-200"
                >
                  Create Your First Slot Now
                </DropdownMenuItem>
              )}
              <DropdownMenuSeparator className="bg-slate-100 dark:bg-slate-800" />
            </Fragment>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
