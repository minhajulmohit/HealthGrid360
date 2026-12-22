import { z } from "zod";
import { apiFetch } from "@/lib/api-client";

const notificationSchema = z.object({
  id: z.string(),
  title: z.string(),
  message: z.string(),
  type: z.enum(["SUCCESS", "INFO", "WARNING", "ERROR"]),
  category: z.enum(["VERIFICATION", "SYSTEM", "DOCTOR_APPLICATION"]),
  relatedEntityId: z.string().nullable().optional(),
  isRead: z.boolean(),
  createdAt: z.string(),
});

const notificationsResponseSchema = z.object({
  notifications: z.array(notificationSchema),
  unreadCount: z.number().int().nonnegative(),
});

export type UserNotification = z.infer<typeof notificationSchema>;

export const notificationsReadEvent = "healthgrid:notifications-read";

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

export async function getUserNotifications(init: RequestInit = {}) {
  const response = await apiFetch("/api/notifications", init);
  if (!response.ok) {
    throw new Error(
      await getResponseError(response, "Unable to load notifications"),
    );
  }
  const payload: unknown = await response.json();
  const parsed = notificationsResponseSchema.safeParse(payload);
  if (!parsed.success) {
    throw new Error("The server returned an invalid notifications response.");
  }
  return parsed.data;
}

export async function markAllUserNotificationsRead(
  notifications: UserNotification[],
) {
  const response = await apiFetch("/api/notifications/read-all", {
    method: "PATCH",
  });
  if (response.status === 404) {
    for (const notification of notifications) {
      if (notification.isRead) continue;
      const readResponse = await apiFetch(
        `/api/notifications/${encodeURIComponent(notification.id)}/read`,
        { method: "PATCH" },
      );
      if (!readResponse.ok) {
        throw new Error(
          await getResponseError(readResponse, "Unable to update notification"),
        );
      }
    }
    return;
  }
  if (!response.ok) {
    throw new Error(
      await getResponseError(response, "Unable to update notifications"),
    );
  }
}

export function formatNotificationDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Recently"
    : new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(date);
}
