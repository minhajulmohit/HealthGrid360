import { Router } from "express";
import { requireAuth, requireRole } from "../../middlewares/auth.js";
import { validateRequest } from "../../middlewares/validateRequest.js";
import { AppError } from "../../utils/AppError.js";
import { catchAsync } from "../../utils/catchAsync.js";
import { sendResponse } from "../../utils/sendResponse.js";
import { AITriage } from "../ai/ai.model.js";
import { getMyAppointments } from "../appointment/appointment.controller.js";
import { AppointmentModel } from "../appointment/appointment.model.js";
import { DoctorModel } from "../doctor/doctor.model.js";
import { DepartmentModel } from "../department/department.model.js";
import { PaymentModel } from "../payment/payment.model.js";
import { getMyProfile, patchMyProfile } from "./user.controller.js";
import { updateUserProfileSchema } from "./user.validation.js";
import {
  getPatientWishlistController,
  togglePatientWishlistController,
} from "./patient-wishlist.controller.js";
import { togglePatientWishlistValidation } from "./patient-wishlist.validation.js";

export const patientRouter = Router();

patientRouter.get(
  "/wishlist",
  requireAuth,
  requireRole("PATIENT"),
  getPatientWishlistController,
);

patientRouter.post(
  "/wishlist",
  requireAuth,
  requireRole("PATIENT"),
  validateRequest(togglePatientWishlistValidation),
  togglePatientWishlistController,
);

patientRouter.get(
  "/profile",
  requireAuth,
  requireRole("PATIENT"),
  catchAsync(getMyProfile),
);

patientRouter.patch(
  "/profile",
  requireAuth,
  requireRole("PATIENT"),
  validateRequest(updateUserProfileSchema),
  catchAsync(patchMyProfile),
);

patientRouter.get(
  "/appointments",
  requireAuth,
  requireRole("PATIENT"),
  getMyAppointments,
);

patientRouter.get(
  "/dashboard-stats",
  requireAuth,
  requireRole("PATIENT"),
  catchAsync(async (request, response) => {
    if (!request.auth) throw new AppError("Authentication required.", 401);
    const patientId = request.auth.userId;

    const [appointments, paidPayments, aiTriageCount] = await Promise.all([
      AppointmentModel.find({ patientId }).sort({ createdAt: -1 }).lean(),
      PaymentModel.find({ patientId, status: "PAID" })
        .select("amount currency")
        .lean(),
      AITriage.countDocuments({ patientId }),
    ]);

    const doctorIds = Array.from(
      new Set(appointments.map((appt) => appt.doctorId).filter(Boolean)),
    );
    const doctors = doctorIds.length
      ? await DoctorModel.find({ userId: { $in: doctorIds } })
          .select("userId name avatarUrl departmentId degrees clinicAffiliation location")
          .lean()
      : [];
    const doctorById = new Map(doctors.map((doc) => [doc.userId, doc]));
    const departmentIds = [
      ...new Set(
        doctors
          .map((doctor) => doctor.departmentId?.toString())
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const departments =
      departmentIds.length > 0
        ? await DepartmentModel.find({ _id: { $in: departmentIds } })
            .select("_id name")
            .lean()
        : [];
    const departmentById = new Map(
      departments.map((department) => [
        department._id.toString(),
        department.name,
      ]),
    );

    let upcomingCount = 0;
    let completedCount = 0;

    const enrichedAppointments = appointments.map((appt) => {
      if (
        appt.paymentStatus === "PAID" &&
        (appt.status === "CONFIRMED" || appt.status === "IN_PROGRESS")
      ) {
        upcomingCount += 1;
      } else if (appt.status === "COMPLETED") {
        completedCount += 1;
      }

      const doctor = doctorById.get(appt.doctorId);
      const specialty =
        doctor?.departmentId
          ? departmentById.get(doctor.departmentId.toString()) || "Specialist"
          : "Specialist";
      return {
        id: appt._id.toString(),
        doctorId: appt.doctorId,
        doctorName: doctor?.name || appt.doctorName || "Specialist",
        specialty,
        avatarUrl: doctor?.avatarUrl ?? null,
        degrees: doctor?.degrees || "",
        clinicAffiliation:
          doctor?.clinicAffiliation || appt.clinicAffiliation || "",
        location: doctor?.location || "",
        date: appt.date,
        startTime: appt.startTime,
        endTime: appt.endTime,
        fee: appt.fee,
        currency: appt.currency,
        mode: appt.mode,
        status: appt.status,
        paymentStatus: appt.paymentStatus ?? "UNPAID",
        transactionId: appt.transactionId ?? null,
        videoRoomUrl: null,
        createdAt: appt.createdAt,
      };
    });

    const nextUpcomingVisit =
      enrichedAppointments
        .filter(
          (appt) =>
            appt.paymentStatus === "PAID" && appt.status === "CONFIRMED",
        )
        .sort((a, b) =>
          `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`),
        )[0] ?? null;

    const totalSpent = paidPayments.reduce(
      (sum, payment) => sum + (Number(payment.amount) || 0),
      0,
    );
    const primaryCurrency = "USD";
    const medicalId = `PID-${patientId.slice(-5).toUpperCase()}`;

    sendResponse(response, 200, {
      medicalId,
      upcomingCount,
      completedCount,
      totalSpent,
      currency: primaryCurrency,
      aiTriageCount,
      nextUpcomingVisit,
      recentAppointments: enrichedAppointments.slice(0, 4),
    });
  }),
);
