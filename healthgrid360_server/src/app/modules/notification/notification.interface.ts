export type NotificationType = "SUCCESS" | "INFO" | "WARNING" | "ERROR";
export type NotificationCategory = "VERIFICATION" | "SYSTEM";

export interface NotificationRecord {
  recipientUserId: string;
  title: string;
  message: string;
  type: NotificationType;
  category: NotificationCategory;
  relatedEntityId?: string;
  eventKey?: string;
  isRead: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateVerificationNotificationInput {
  userId: string;
  doctorId: string;
  eventKey: string;
}
