import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { app } from "../src/app.js";
import {
  appointmentRatingValidation,
  appointmentAttendanceValidation,
  createAppointmentValidation,
  appointmentPrescriptionValidation,
  updateAppointmentStatusValidation,
} from "../src/app/modules/appointment/appointment.validation.js";
import { AppointmentModel } from "../src/app/modules/appointment/appointment.model.js";
import { DoctorModel } from "../src/app/modules/doctor/doctor.model.js";
import { operatorAnalyticsQueryValidation } from "../src/app/modules/operatorAnalytics/operatorAnalytics.validation.js";
import {
  createSlotValidation,
  updateSlotScheduleValidation,
} from "../src/app/modules/slot/slot.validation.js";
import { triageResultSchema } from "../src/app/modules/ai/ai.validation.js";
import { updateUserProfileSchema } from "../src/app/modules/user/user.validation.js";
import { togglePatientWishlistValidation } from "../src/app/modules/user/patient-wishlist.validation.js";
import { UserModel } from "../src/app/modules/user/user.model.js";
import {
  calculateProfileScore,
  checkProfileCompleteness,
} from "../src/app/modules/user/profileCompleteness.js";
import {
  adminProfileUpdateSchema,
  doctorBadgeUpdateSchema,
  doctorDirectoryQuerySchema,
  doctorSuspensionUpdateSchema,
  doctorVerificationUpdateSchema,
  transactionsQuerySchema,
  userDirectoryQuerySchema,
  userRoleUpdateSchema,
} from "../src/app/modules/admin/admin.validation.js";
import {
  initiateStripePaymentValidation,
  verifyPaymentReturnValidation,
  verifyStripeValidation,
} from "../src/app/modules/payment/payment.validation.js";
import { generateTransactionId } from "../src/app/modules/payment/stripe.config.js";
import { doctorSearchValidation } from "../src/app/modules/doctor/doctor.validation.js";
import {
  createSupportTicketSchema,
  updateSupportTicketStatusSchema,
} from "../src/app/modules/supportTickets/support-ticket.validation.js";

let server: ReturnType<typeof app.listen>;
let baseUrl: string;

before(async () => {
  server = app.listen(0);
  await once(server, "listening");
  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

test("root route returns a simple server status without database connection", async () => {
  const response = await fetch(`${baseUrl}/`);
  const payload = await response.text();

  assert.equal(response.status, 200);
  assert.equal(payload, "HealthGrid360 API is running.");
});

test("health reports when MongoDB is not connected", async () => {
  const response = await fetch(`${baseUrl}/api/health`);
  const payload = await response.json();

  assert.equal(response.status, 503);
  assert.equal(payload.database, "disconnected");
});

test("protected appointment routes reject missing credentials", async () => {
  const response = await fetch(`${baseUrl}/api/appointments/my-appointments`);
  const payload = await response.json();

  assert.equal(response.status, 401);
  assert.equal(payload.message, "Authentication required.");
});

test("patient consultation rating route requires patient authentication", async () => {
  const response = await fetch(
    `${baseUrl}/api/appointments/507f1f77bcf86cd799439011/rate`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rating: 5 }),
    },
  );

  assert.equal(response.status, 401);
});

test("active doctor appointment index is unique and excludes cancelled appointments", () => {
  assert.equal(AppointmentModel.schema.options.autoIndex, false);
  const index = AppointmentModel.schema.indexes().find(
    ([, options]) =>
      options.name === "unique_active_doctor_appointment_time",
  );

  assert.ok(index);
  assert.deepEqual(index[0], { doctorId: 1, date: 1, startTime: 1 });
  assert.equal(index[1].unique, true);
  assert.deepEqual(index[1].partialFilterExpression, {
    status: {
      $in: ["PENDING", "CONFIRMED", "IN_PROGRESS", "COMPLETED"],
    },
  });
});

test("doctor schema stores an average rating and review count", () => {
  assert.equal(DoctorModel.schema.path("averageRating")?.options.default, 0);
  assert.equal(DoctorModel.schema.path("reviewCount")?.options.default, 0);
});

test("consultation rating accepts only integer values from one to five", () => {
  const valid = appointmentRatingValidation.safeParse({
    params: { id: "507f1f77bcf86cd799439011" },
    body: { rating: 4 },
  });
  const invalid = appointmentRatingValidation.safeParse({
    params: { id: "507f1f77bcf86cd799439011" },
    body: { rating: 5.5 },
  });

  assert.equal(valid.success, true);
  assert.equal(invalid.success, false);
});

test("patient payment history requires authentication", async () => {
  const response = await fetch(`${baseUrl}/api/payments/my-payments`);
  const payload = await response.json();

  assert.equal(response.status, 401);
  assert.equal(payload.message, "Authentication required.");
});

test("patient wishlist endpoints require authentication", async () => {
  const [getResponse, postResponse] = await Promise.all([
    fetch(`${baseUrl}/api/patient/wishlist`),
    fetch(`${baseUrl}/api/patient/wishlist`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ doctorId: "507f1f77bcf86cd799439011" }),
    }),
  ]);

  assert.equal(getResponse.status, 401);
  assert.equal(postResponse.status, 401);
});

test("patient payment methods require authentication", async () => {
  const response = await fetch(`${baseUrl}/api/payments/methods`);
  const payload = await response.json();

  assert.equal(response.status, 401);
  assert.equal(payload.message, "Authentication required.");
});

test("admin profile endpoints require authentication", async () => {
  const [getResponse, patchResponse] = await Promise.all([
    fetch(`${baseUrl}/api/admin/profile`),
    fetch(`${baseUrl}/api/admin/profile`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Admin" }),
    }),
  ]);

  assert.equal(getResponse.status, 401);
  assert.equal(patchResponse.status, 401);
});

test("public support ticket submissions validate input and honeypot", async () => {
  const invalidResponse = await fetch(`${baseUrl}/api/support-tickets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "not-an-email" }),
  });
  const invalidPayload = await invalidResponse.json();

  assert.equal(invalidResponse.status, 400);
  assert.match(invalidPayload.message, /body\.name/);

  const honeypotResponse = await fetch(`${baseUrl}/api/support-tickets`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Visitor",
      email: "visitor@example.com",
      subject: "Platform question",
      message: "I would like to know more about the platform.",
      website: "https://spam.example",
    }),
  });
  const honeypotPayload = await honeypotResponse.json();

  assert.equal(honeypotResponse.status, 400);
  assert.match(honeypotPayload.message, /rejected/i);
});

test("admin support ticket inbox and updates require authentication", async () => {
  const [listResponse, updateResponse] = await Promise.all([
    fetch(`${baseUrl}/api/support/tickets`),
    fetch(
      `${baseUrl}/api/support/tickets/507f1f77bcf86cd799439011/status`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "RESOLVED" }),
      },
    ),
  ]);

  assert.equal(listResponse.status, 401);
  assert.equal(updateResponse.status, 401);
});

test("support ticket validation accepts complete public ticket details", () => {
  const valid = createSupportTicketSchema.safeParse({
    body: {
      name: "  Visitor Name  ",
      email: "visitor@example.com",
      subject: "Platform question",
      message: "I would like to know more about the platform.",
      website: "",
    },
  });

  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.body.name, "Visitor Name");
  }
});

test("support ticket status updates accept only valid ticket IDs and states", () => {
  const valid = updateSupportTicketStatusSchema.safeParse({
    params: { ticketId: "507f1f77bcf86cd799439011" },
    body: { status: "RESOLVED" },
  });
  const invalid = updateSupportTicketStatusSchema.safeParse({
    params: { ticketId: "not-an-id" },
    body: { status: "CLOSED" },
  });

  assert.equal(valid.success, true);
  assert.equal(invalid.success, false);
});

test("admin profile updates validate profile and platform settings", () => {
  const valid = adminProfileUpdateSchema.safeParse({
    body: {
      name: "  Admin User  ",
      phoneNumber: "",
      officeLocation: "HQ",
      settings: {
        maintenanceMode: true,
      },
    },
  });
  const invalid = adminProfileUpdateSchema.safeParse({
    body: { settings: { maintenanceMode: "enabled" } },
  });
  const removedAlertSetting = adminProfileUpdateSchema.safeParse({
    body: { settings: { doctorApplicationAlerts: true } },
  });

  assert.equal(valid.success, true);
  assert.equal(invalid.success, false);
  assert.equal(removedAlertSetting.success, false);
  if (valid.success) {
    assert.equal(valid.data.body.name, "Admin User");
  }
});

test("appointment booking validates and accepts optional patient notes", () => {
  const result = createAppointmentValidation.safeParse({
    body: {
      slotId: "507f1f77bcf86cd799439011",
      patientNotes: "  Persistent cough and fever.  ",
    },
  });
  const tooLong = createAppointmentValidation.safeParse({
    body: {
      slotId: "507f1f77bcf86cd799439011",
      patientNotes: "x".repeat(2001),
    },
  });

  assert.equal(result.success, true);
  assert.equal(tooLong.success, false);
  if (result.success) {
    assert.equal(result.data.body.patientNotes, "Persistent cough and fever.");
  }
});

test("AI triage responses require a valid preliminary severity and guidance", () => {
  const valid = triageResultSchema.safeParse({
    severity: "MODERATE",
    summary: "Chest discomfort may need specialist assessment.",
    recommendedDepartment: "Cardiology",
    immediateAdvice: "Seek prompt medical advice if symptoms persist.",
    disclaimer:
      "This guidance is generated by AI for preliminary triage only and does not replace professional medical evaluation.",
  });
  const invalidSeverity = triageResultSchema.safeParse({
    summary: "Needs assessment.",
    severity: "CRITICAL",
    recommendedDepartment: "Cardiology",
    immediateAdvice: "Seek care.",
    disclaimer:
      "This guidance is generated by AI for preliminary triage only and does not replace professional medical evaluation.",
  });

  assert.equal(valid.success, true);
  assert.equal(invalidSeverity.success, false);
});

test("appointment booking validates optional AI symptom summaries", () => {
  const valid = createAppointmentValidation.safeParse({
    body: {
      slotId: "507f1f77bcf86cd799439011",
      symptomsLog: "Chest discomfort may need specialist assessment.",
    },
  });
  const tooLong = createAppointmentValidation.safeParse({
    body: {
      slotId: "507f1f77bcf86cd799439011",
      symptomsLog: "x".repeat(501),
    },
  });

  assert.equal(valid.success, true);
  assert.equal(tooLong.success, false);
});

test("public doctor search validates catalog filters without authentication", async () => {
  const response = await fetch(
    `${baseUrl}/api/doctors/public?minFee=not-a-number`,
  );
  const payload = await response.json();

  assert.equal(response.status, 400);
  assert.match(payload.message, /minFee/);
});

test("public doctor search accepts top-rated and free-text filters", () => {
  const result = doctorSearchValidation.safeParse({
    query: {
      topRated: "true",
      search: "  Cardiology  ",
      location: "  Dhaka  ",
      page: "2",
      mode: "ONLINE",
      limit: "8",
      sortBy: "fee",
      sortOrder: "asc",
    },
  });

  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.query.topRated, true);
    assert.equal(result.data.query.search, "Cardiology");
    assert.equal(result.data.query.location, "Dhaka");
    assert.equal(result.data.query.page, 2);
    assert.equal(result.data.query.mode, "ONLINE");
    assert.equal(result.data.query.limit, 8);
    assert.equal(result.data.query.sortBy, "fee");
    assert.equal(result.data.query.sortOrder, "asc");
  }
});

test("operator analytics requires operator authentication", async () => {
  const [requiredPath, legacyPath] = await Promise.all([
    fetch(
      `${baseUrl}/api/analytics/operator?fromDate=2026-12-01&toDate=2026-12-18`,
    ),
    fetch(
      `${baseUrl}/api/operator-analytics?fromDate=2026-12-01&toDate=2026-12-18`,
    ),
  ]);
  const [requiredPayload, legacyPayload] = await Promise.all([
    requiredPath.json(),
    legacyPath.json(),
  ]);

  assert.equal(requiredPath.status, 401);
  assert.equal(requiredPayload.message, "Authentication required.");
  assert.equal(legacyPath.status, 401);
  assert.equal(legacyPayload.message, "Authentication required.");
});

test("operator appointment cancellation requires operator authentication", async () => {
  const response = await fetch(
    `${baseUrl}/api/appointments/507f1f77bcf86cd799439011/operator-cancel`,
    { method: "PATCH" },
  );
  const payload = await response.json();

  assert.equal(response.status, 401);
  assert.equal(payload.message, "Authentication required.");
});

test("admin doctor management routes reject missing credentials", async () => {
  const [directory, verification] = await Promise.all([
    fetch(`${baseUrl}/api/admin/doctors`),
    fetch(`${baseUrl}/api/admin/doctors/507f1f77bcf86cd799439011/verify`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "APPROVED" }),
    }),
  ]);
  const [directoryPayload, verificationPayload] = await Promise.all([
    directory.json(),
    verification.json(),
  ]);

  assert.equal(directory.status, 401);
  assert.equal(directoryPayload.message, "Authentication required.");
  assert.equal(verification.status, 401);
  assert.equal(verificationPayload.message, "Authentication required.");
});

test("admin user management routes reject missing credentials", async () => {
  const [directory, roleUpdate] = await Promise.all([
    fetch(`${baseUrl}/api/admin/users?role=PATIENT&page=1&limit=10`),
    fetch(`${baseUrl}/api/admin/users/507f1f77bcf86cd799439011/role`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ role: "OPERATOR" }),
    }),
  ]);
  const [directoryPayload, rolePayload] = await Promise.all([
    directory.json(),
    roleUpdate.json(),
  ]);

  assert.equal(directory.status, 401);
  assert.equal(directoryPayload.message, "Authentication required.");
  assert.equal(roleUpdate.status, 401);
  assert.equal(rolePayload.message, "Authentication required.");
});

test("operator attendance updates reject missing credentials", async () => {
  const response = await fetch(
    `${baseUrl}/api/appointments/507f1f77bcf86cd799439011/attendance`,
    {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ status: "ATTENDED" }),
    },
  );
  const payload = await response.json();

  assert.equal(response.status, 401);
  assert.equal(payload.message, "Authentication required.");
});

test("admin doctor directory validation defaults pagination and status", () => {
  const result = doctorDirectoryQuerySchema.safeParse({ query: {} });

  assert.equal(result.success, true);
  if (result.success) {
    assert.deepEqual(result.data.query, {
      status: "ALL",
      page: 1,
      limit: 20,
    });
  }
});

test("admin user and appointment attendance validations accept supported values", () => {
  const userQuery = userDirectoryQuerySchema.safeParse({ query: {} });
  const userRole = userRoleUpdateSchema.safeParse({
    params: { id: "507f1f77bcf86cd799439011" },
    body: { role: "OPERATOR" },
  });
  const attendance = appointmentAttendanceValidation.safeParse({
    params: { id: "507f1f77bcf86cd799439011" },
    body: { status: "NO_SHOW" },
  });
  const invalidAttendance = appointmentAttendanceValidation.safeParse({
    params: { id: "507f1f77bcf86cd799439011" },
    body: { status: "ABSENT" },
  });

  assert.equal(userQuery.success, true);
  if (userQuery.success) {
    assert.deepEqual(userQuery.data.query, {
      role: "ALL",
      page: 1,
      limit: 20,
    });
  }
  assert.equal(userRole.success, true);
  assert.equal(attendance.success, true);
  assert.equal(invalidAttendance.success, false);
});

test("admin doctor mutations validate rejection reasons and boolean controls", () => {
  const params = { id: "507f1f77bcf86cd799439011" };
  const missingReason = doctorVerificationUpdateSchema.safeParse({
    params,
    body: { status: "REJECTED" },
  });
  const approved = doctorVerificationUpdateSchema.safeParse({
    params,
    body: { status: "APPROVED" },
  });
  const invalidBadge = doctorBadgeUpdateSchema.safeParse({
    params,
    body: { isVerified: "true" },
  });
  const validSuspension = doctorSuspensionUpdateSchema.safeParse({
    params,
    body: { isSuspended: true },
  });

  assert.equal(missingReason.success, false);
  assert.equal(approved.success, true);
  assert.equal(invalidBadge.success, false);
  assert.equal(validSuspension.success, true);
});

test("operator image upload rejects missing credentials", async () => {
  const response = await fetch(`${baseUrl}/api/upload`, { method: "POST" });
  const payload = await response.json();

  assert.equal(response.status, 401);
  assert.equal(payload.message, "Authentication required.");
});

test("notification and slot-access routes reject missing credentials", async () => {
  const [notifications, notificationsReadAll, slotAccess] = await Promise.all([
    fetch(`${baseUrl}/api/notifications`),
    fetch(`${baseUrl}/api/notifications/read-all`, { method: "PATCH" }),
    fetch(`${baseUrl}/api/slots/access`),
  ]);
  const [notificationPayload, readAllPayload, slotAccessPayload] = await Promise.all([
    notifications.json(),
    notificationsReadAll.json(),
    slotAccess.json(),
  ]);

  assert.equal(notifications.status, 401);
  assert.equal(notificationPayload.message, "Authentication required.");
  assert.equal(notificationsReadAll.status, 401);
  assert.equal(readAllPayload.message, "Authentication required.");
  assert.equal(slotAccess.status, 401);
  assert.equal(slotAccessPayload.message, "Authentication required.");
});

test("doctor verification requests require operator authentication", async () => {
  const response = await fetch(`${baseUrl}/api/doctors/verification-request`, {
    method: "POST",
  });
  const payload = await response.json();

  assert.equal(response.status, 401);
  assert.equal(payload.message, "Authentication required.");
});

test("malformed JSON receives a client error", async () => {
  const response = await fetch(`${baseUrl}/api/slots`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{",
  });
  const payload = await response.json();

  assert.equal(response.status, 400);
  assert.equal(payload.message, "Request body contains invalid JSON.");
});

test("unknown API routes return 404", async () => {
  const response = await fetch(`${baseUrl}/api/not-a-route`);
  const payload = await response.json();

  assert.equal(response.status, 404);
  assert.match(payload.message, /Route not found/);
});

test("slot validation rejects overlapping start and end times", () => {
  const result = createSlotValidation.safeParse({
    body: {
      date: "2026-12-20",
      startTime: "14:00",
      endTime: "13:30",
      fee: 1000,
      currency: "BDT",
      mode: "ONLINE",
      capacity: 1,
    },
  });

  assert.equal(result.success, false);
});

test("slot validation accepts a valid consultation time window", () => {
  const result = createSlotValidation.safeParse({
    body: {
      date: "2026-12-20",
      startTime: "14:00",
      endTime: "14:30",
      fee: 1000,
      currency: "USD",
      mode: "ONLINE",
      capacity: 1,
    },
  });

  assert.equal(result.success, true);
});

test("slot schedule updates validate dates, fees, and interval order", () => {
  const valid = updateSlotScheduleValidation.safeParse({
    params: { id: "507f1f77bcf86cd799439011" },
    body: {
      date: "2026-12-20",
      startTime: "14:00",
      endTime: "14:30",
      fee: 1000,
      currency: "USD",
      mode: "ONLINE",
      capacity: 1,
    },
  });
  const overlappingInterval = updateSlotScheduleValidation.safeParse({
    params: { id: "507f1f77bcf86cd799439011" },
    body: {
      date: "2026-12-20",
      startTime: "14:30",
      endTime: "14:00",
      fee: 1000,
      currency: "USD",
      mode: "ONLINE",
      capacity: 1,
    },
  });

  assert.equal(valid.success, true);
  assert.equal(overlappingInterval.success, false);
});

test("appointment status validation accepts consultation progress", () => {
  const result = updateAppointmentStatusValidation.safeParse({
    params: { id: "507f1f77bcf86cd799439011" },
    body: { status: "IN_PROGRESS" },
  });

  assert.equal(result.success, true);
});

test("prescription validation rejects invalid duration and calendar dates", () => {
  const result = appointmentPrescriptionValidation.safeParse({
    params: { id: "507f1f77bcf86cd799439011" },
    body: {
      diagnosis: "Seasonal allergy",
      notes: "",
      medications: [
        {
          name: "Example medicine",
          dosage: "1-0-1",
          timing: "AFTER_MEAL",
          durationDays: 0,
        },
      ],
      recommendedTests: ["Blood test"],
      advice: "",
      followUpDate: "2026-02-31",
    },
  });

  assert.equal(result.success, false);
});

test("operator analytics validation rejects reversed or oversized date ranges", () => {
  const reversed = operatorAnalyticsQueryValidation.safeParse({
    query: { fromDate: "2026-12-20", toDate: "2026-12-01" },
  });
  const oversized = operatorAnalyticsQueryValidation.safeParse({
    query: { fromDate: "2025-01-01", toDate: "2026-12-31" },
  });

  assert.equal(reversed.success, false);
  assert.equal(oversized.success, false);
});

test("operator profile validation accepts typed accessibility preferences", () => {
  const result = updateUserProfileSchema.safeParse({
    body: {
      medicalRegistrationNumber: "A-12345",
      yearsExperience: 8,
      defaultConsultationFee: 1200,
      city: "  Dhaka  ",
      accessibilityPreferences: {
        isSoundEnabled: true,
        isSpeechEnabled: false,
        highContrast: false,
        reducedMotion: true,
      },
    },
  });

  assert.equal(result.success, true);
  if (result.success) assert.equal(result.data.body.city, "Dhaka");
});

test("patient profile validation accepts health details and rejects invalid age", () => {
  const valid = updateUserProfileSchema.safeParse({
    body: {
      age: 34,
      gender: "PREFER_NOT_TO_SAY",
      bloodGroup: "O+",
      emergencyContactName: "Emergency contact",
      emergencyContactPhone: "+8801700000000",
      homeAddress: "Dhaka",
      knownAllergies: "None known",
      chronicConditions: "Hypertension",
      pastSurgeries: "",
      accessibilityPreferences: {
        isSoundEnabled: true,
        isSpeechEnabled: false,
        highContrast: false,
        reducedMotion: false,
      },
    },
  });
  const invalidAge = updateUserProfileSchema.safeParse({
    body: { age: 131 },
  });

  assert.equal(valid.success, true);
  assert.equal(invalidAge.success, false);
});

test("operator profile validation accepts incomplete draft fields and optional details", () => {
  const result = updateUserProfileSchema.safeParse({
    body: {
      phoneNumber: "",
      medicalRegistrationNumber: "",
      specialty: "",
      degrees: "",
      defaultConsultationFee: null,
      languagesSpoken: "Bengali, English",
      professionalLinks: {
        linkedin: "",
        researchGate: "https://www.researchgate.net/profile/Example",
        website: "",
      },
      videoIntroUrl: "https://youtu.be/example",
    },
  });

  assert.equal(result.success, true);
});

test("profile completeness reports required medical fields and accepts a complete profile", () => {
  const complete = checkProfileCompleteness({
    name: "Dr Example",
    phoneNumber: "+8801712345678",
    medicalRegistrationNumber: "A-12345",
    bmdcCertificateUrl: "https://example.com/bmdc-certificate.pdf",
    specialty: "Cardiology",
    degrees: "MBBS, FCPS",
    defaultConsultationFee: 1200,
    image: "https://example.com/avatar.png",
  });
  const incomplete = checkProfileCompleteness({
    name: "",
    phoneNumber: "",
    image: "",
    medicalRegistrationNumber: "",
    specialty: "Cardiology",
    degrees: "",
    defaultConsultationFee: null,
    image: "",
  });

  assert.deepEqual(complete, { isComplete: true, missingFields: [] });
  assert.deepEqual(incomplete, {
    isComplete: false,
    missingFields: [
      "Full Name",
      "Phone Number",
      "Profile Photo / Avatar",
      "BMDC Registration Number",
      "BMDC Certificate Document Link",
      "Educational Degrees",
      "Default Consultation Fee (USD)",
    ],
  });
});

test("profile score assigns 70 percent across eight required fields and 30 percent to optional fields", () => {
  const requiredProfile = {
    name: "Dr Example",
    phoneNumber: "+8801712345678",
    image: "https://example.com/avatar.png",
    medicalRegistrationNumber: "A-12345",
    bmdcCertificateUrl: "https://example.com/bmdc-certificate.pdf",
    specialty: "Cardiology",
    degrees: "MBBS, FCPS",
    defaultConsultationFee: 1200,
  };
  const requiredOnly = calculateProfileScore(requiredProfile);
  const complete = calculateProfileScore({
    ...requiredProfile,
    bio: "Cardiologist with a patient-first approach.",
    yearsExperience: 8,
    clinicAffiliation: "Care Clinic, Dhaka",
    languagesSpoken: "Bengali, English",
    professionalLinks: {
      linkedin: "https://www.linkedin.com/in/example",
    },
    videoIntroUrl: "https://youtu.be/example",
  });

  assert.equal(requiredOnly.totalPercentage, 70);
  assert.equal(requiredOnly.isVerificationEligible, true);
  assert.equal(requiredOnly.missingRequired.length, 0);
  assert.equal(complete.totalPercentage, 100);
  assert.equal(complete.missingOptional.length, 0);
});

test("a missing or non-HTTPS BMDC certificate prevents verification eligibility", () => {
  const profile = {
    name: "Dr Example",
    phoneNumber: "+8801712345678",
    image: "https://example.com/avatar.png",
    medicalRegistrationNumber: "A-12345",
    specialty: "Cardiology",
    degrees: "MBBS, FCPS",
    defaultConsultationFee: 1200,
  };

  assert.deepEqual(
    checkProfileCompleteness(profile).missingFields,
    ["BMDC Certificate Document Link"],
  );
  assert.deepEqual(
    checkProfileCompleteness({
      ...profile,
      bmdcCertificateUrl: "http://example.com/bmdc-certificate.pdf",
    }).missingFields,
    ["BMDC Certificate Document Link"],
  );
});

test("user model uses the ObjectId format stored by Better Auth MongoDB", () => {
  assert.equal(UserModel.schema.path("_id")?.instance, "ObjectId");
  assert.equal(UserModel.schema.path("wishlist")?.instance, "Array");
});

test("Stripe checkout and verification endpoints require authentication", async () => {
  const [
    bookRes,
    verifyStripeRes,
    verifyReturnRes,
    stripeCheckoutRes,
    oldStripeRouteRes,
    oldInitiateRouteRes,
    sslInitRes,
  ] = await Promise.all([
    fetch(`${baseUrl}/api/appointments/book`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ slotId: "507f1f77bcf86cd799439011" }),
    }),
    fetch(`${baseUrl}/api/payments/verify-stripe?session_id=cs_test_123`),
    fetch(`${baseUrl}/api/payments/verify?session_id=cs_test_123`),
    fetch(`${baseUrl}/api/payments/stripe/create-checkout-session`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        appointmentId: "507f1f77bcf86cd799439011",
        currency: "USD",
      }),
    }),
    fetch(`${baseUrl}/api/payments/stripe`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        appointmentId: "507f1f77bcf86cd799439011",
        currency: "USD",
      }),
    }),
    fetch(`${baseUrl}/api/payments/initiate`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ appointmentId: "507f1f77bcf86cd799439011" }),
    }),
    fetch(`${baseUrl}/api/payments/sslcommerz`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ appointmentId: "507f1f77bcf86cd799439011" }),
    }),
  ]);

  assert.equal(bookRes.status, 401);
  assert.equal(verifyStripeRes.status, 401);
  assert.equal(verifyReturnRes.status, 401);
  assert.equal(stripeCheckoutRes.status, 401);
  assert.equal(oldStripeRouteRes.status, 404);
  assert.equal(oldInitiateRouteRes.status, 404);
  assert.equal(sslInitRes.status, 404);
});

test("Stripe webhook route accepts raw JSON and rejects missing signature header", async () => {
  const response = await fetch(`${baseUrl}/api/payments/webhook`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ id: "evt_test_1", type: "checkout.session.completed" }),
  });
  const payload = await response.json();

  assert.equal(response.status, 400);
  assert.match(payload.message, /Stripe-Signature/i);
});

test("Stripe validations and transaction ID generator match Assignment 10 specs", () => {
  const booking = createAppointmentValidation.safeParse({
    body: {
      slotId: "507f1f77bcf86cd799439011",
      doctorId: "doc_123",
      date: "2026-12-25",
      patientNotes: "Fever and headache",
    },
  });
  const badVerify = verifyStripeValidation.safeParse({ query: {} });
  const goodVerify = verifyStripeValidation.safeParse({
    query: { session_id: "cs_test_abc123" },
  });
  const goodReturnVerify = verifyPaymentReturnValidation.safeParse({
    query: { tran_id: "HG360-test" },
  });
  const badReturnVerify = verifyPaymentReturnValidation.safeParse({
    query: {},
  });
  const stripeUsd = initiateStripePaymentValidation.safeParse({
    body: {
      appointmentId: "507f1f77bcf86cd799439011",
      currency: "USD",
    },
  });
  const nonUsdStripe = initiateStripePaymentValidation.safeParse({
    body: {
      appointmentId: "507f1f77bcf86cd799439011",
      currency: "EUR",
    },
  });
  const adminQuery = transactionsQuerySchema.safeParse({
    query: { search: "TXN-", provider: "stripe", status: "UNPAID" },
  });
  const txnId = generateTransactionId();

  assert.equal(booking.success, true);
  assert.equal(badVerify.success, false);
  assert.equal(goodVerify.success, true);
  assert.equal(goodReturnVerify.success, true);
  assert.equal(badReturnVerify.success, false);
  assert.equal(stripeUsd.success, true);
  assert.equal(nonUsdStripe.success, false);
  assert.equal(adminQuery.success, true);
  assert.match(txnId, /^TXN-\d+-[A-F0-9]{6}$/);
});

test("patient wishlist validation accepts valid doctor IDs only", () => {
  const valid = togglePatientWishlistValidation.safeParse({
    body: { doctorId: "507f1f77bcf86cd799439011" },
  });
  const invalid = togglePatientWishlistValidation.safeParse({
    body: { doctorId: "not-an-object-id" },
  });

  assert.equal(valid.success, true);
  assert.equal(invalid.success, false);
});
