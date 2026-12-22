import { Router } from "express";
import mongoose from "mongoose";
import { catchAsync } from "../utils/catchAsync.js";
import { sendResponse } from "../utils/sendResponse.js";
import { optionalAuth } from "../middlewares/auth.js";
import { maintenanceModeGate } from "../middlewares/maintenanceMode.js";
import { AdminSettingsModel } from "../modules/admin/admin-settings.model.js";
import { adminRouter } from "../modules/admin/admin.route.js";
import { aiRouter } from "../modules/ai/ai.route.js";
import { appointmentRouter } from "../modules/appointment/appointment.route.js";
import { authRouter } from "../modules/auth/auth.route.js";
import { departmentRouter } from "../modules/department/department.route.js";
import { doctorRouter } from "../modules/doctor/doctor.route.js";
import { paymentRouter } from "../modules/payment/payment.route.js";
import { notificationRouter } from "../modules/notification/notification.route.js";
import { operatorAnalyticsRouter } from "../modules/operatorAnalytics/operatorAnalytics.route.js";
import { slotRouter } from "../modules/slot/slot.route.js";
import { userRouter } from "../modules/user/user.route.js";
import { patientRouter } from "../modules/user/patient.route.js";
import { uploadRouter } from "../modules/upload/upload.route.js";
import { supportTicketRouter } from "../modules/supportTickets/support-ticket.route.js";

export const apiRouter = Router();

apiRouter.get("/health", (_request, response) => {
  const isDatabaseConnected = mongoose.connection.readyState === 1;
  response.status(isDatabaseConnected ? 200 : 503).json({
    status: isDatabaseConnected ? "ok" : "unavailable",
    service: "healthgrid360-server",
    database: isDatabaseConnected ? "connected" : "disconnected",
  });
});

apiRouter.get(
  "/system/maintenance-status",
  catchAsync(async (_request, response) => {
    const settings = await AdminSettingsModel.findById("platform")
      .select("maintenanceMode")
      .lean();
    return sendResponse(response, 200, {
      maintenanceMode: settings?.maintenanceMode === true,
    });
  }),
);

apiRouter.use(optionalAuth, maintenanceModeGate);
apiRouter.use("/auth", authRouter);
apiRouter.use("/users", userRouter);
apiRouter.use("/patient", patientRouter);
apiRouter.use("/upload", uploadRouter);
apiRouter.use("/support-tickets", supportTicketRouter);
apiRouter.use("/support/tickets", supportTicketRouter);
apiRouter.use("/doctors", doctorRouter);
apiRouter.use("/departments", departmentRouter);
apiRouter.use("/slots", slotRouter);
apiRouter.use("/appointments", appointmentRouter);
apiRouter.use("/payments", paymentRouter);
apiRouter.use("/notifications", notificationRouter);
apiRouter.use("/ai", aiRouter);
apiRouter.use("/admin", adminRouter);
apiRouter.use("/analytics/operator", operatorAnalyticsRouter);
apiRouter.use("/operator-analytics", operatorAnalyticsRouter);
