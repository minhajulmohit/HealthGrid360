import mongoose, { Schema } from "mongoose";
import type { NotificationRecord } from "./notification.interface.js";

const notificationSchema = new Schema<NotificationRecord>(
  {
    recipientUserId: { type: String, required: true, index: true },
    title: { type: String, required: true, maxlength: 160 },
    message: { type: String, required: true, maxlength: 1000 },
    type: {
      type: String,
      enum: ["SUCCESS", "INFO", "WARNING", "ERROR"],
      required: true,
    },
    category: {
      type: String,
      enum: ["VERIFICATION", "SYSTEM", "DOCTOR_APPLICATION"],
      required: true,
    },
    relatedEntityId: { type: String },
    eventKey: { type: String, unique: true, sparse: true },
    isRead: { type: Boolean, default: false, index: true },
  },
  { timestamps: true },
);

notificationSchema.index({ recipientUserId: 1, createdAt: -1 });

export const NotificationModel =
  mongoose.models.Notification ||
  mongoose.model<NotificationRecord>("Notification", notificationSchema);
