import mongoose, { Schema } from "mongoose";
import type { AdminPlatformSettings } from "./admin.interface.js";

export interface AdminSettingsDocument extends AdminPlatformSettings {
  _id: string;
}

const adminSettingsSchema = new Schema<AdminSettingsDocument>(
  {
    _id: { type: String, required: true },
    maintenanceMode: { type: Boolean, default: false },
    doctorApplicationAlerts: { type: Boolean, default: true },
    securityAuditAlerts: { type: Boolean, default: true },
  },
  { collection: "adminSettings", versionKey: false },
);

export const AdminSettingsModel =
  mongoose.models.HealthGridAdminSettings ||
  mongoose.model<AdminSettingsDocument>(
    "HealthGridAdminSettings",
    adminSettingsSchema,
  );
