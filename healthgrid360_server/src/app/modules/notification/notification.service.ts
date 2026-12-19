import mongoose from "mongoose";
import { AppError } from "../../utils/AppError.js";
import type { CreateVerificationNotificationInput } from "./notification.interface.js";
import { NotificationModel } from "./notification.model.js";

export async function createVerificationNotification(
  input: CreateVerificationNotificationInput,
) {
  return NotificationModel.findOneAndUpdate(
    { eventKey: input.eventKey },
    {
      $setOnInsert: {
        recipientUserId: input.userId,
        title: "Account Verified Successfully! 🎉",
        message:
          "Your medical credentials have been approved by Admin. You can now create and manage patient consultation slots.",
        type: "SUCCESS",
        category: "VERIFICATION",
        relatedEntityId: input.doctorId,
        eventKey: input.eventKey,
        isRead: false,
      },
    },
    { upsert: true, new: true, runValidators: true },
  ).lean();
}

export async function listUserNotifications(userId: string) {
  const notifications = await NotificationModel.find({ recipientUserId: userId })
    .sort({ createdAt: -1 })
    .lean();
  const unreadCount = await NotificationModel.countDocuments({
    recipientUserId: userId,
    isRead: false,
  });

  return {
    notifications: notifications.map((notification) => ({
      id: notification._id.toString(),
      title: notification.title,
      message: notification.message,
      type: notification.type,
      category: notification.category,
      relatedEntityId: notification.relatedEntityId ?? null,
      isRead: notification.isRead,
      createdAt: notification.createdAt,
    })),
    unreadCount,
  };
}

export async function markAllNotificationsRead(userId: string) {
  const result = await NotificationModel.updateMany(
    { recipientUserId: userId, isRead: false },
    { $set: { isRead: true } },
  );
  return { modifiedCount: result.modifiedCount };
}

export async function markNotificationRead(
  userId: string,
  notificationId: string,
) {
  const notification = await NotificationModel.findOneAndUpdate(
    {
      _id: new mongoose.Types.ObjectId(notificationId),
      recipientUserId: userId,
    },
    { $set: { isRead: true } },
    { new: true, runValidators: true },
  ).lean();
  if (!notification) {
    throw new AppError("Notification not found.", 404);
  }
  return {
    id: notification._id.toString(),
    isRead: notification.isRead,
  };
}
