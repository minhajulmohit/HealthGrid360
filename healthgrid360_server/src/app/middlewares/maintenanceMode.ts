import type { RequestHandler } from "express";
import mongoose from "mongoose";
import { AdminSettingsModel } from "../modules/admin/admin-settings.model.js";

export const maintenanceModeGate: RequestHandler = async (
  request,
  response,
  next,
) => {
  if (
    mongoose.connection.readyState !== 1 ||
    request.path === "/auth" ||
    request.path.startsWith("/auth/")
  ) {
    next();
    return;
  }

  try {
    const settings = await AdminSettingsModel.findById("platform")
      .select("maintenanceMode")
      .lean();
    if (settings?.maintenanceMode !== true || request.auth?.role === "ADMIN") {
      next();
      return;
    }

    response.status(503).json({
      success: false,
      code: "MAINTENANCE_MODE",
      message: "HealthGrid 360 is temporarily unavailable for maintenance.",
    });
  } catch (error) {
    next(error);
  }
};
