import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { app } from "../src/app.js";
import {
  createAppointmentValidation,
  appointmentPrescriptionValidation,
  updateAppointmentStatusValidation,
} from "../src/app/modules/appointment/appointment.validation.js";
import { operatorAnalyticsQueryValidation } from "../src/app/modules/operatorAnalytics/operatorAnalytics.validation.js";
import {
  createSlotValidation,
  updateSlotScheduleValidation,
} from "../src/app/modules/slot/slot.validation.js";
import { triageResultSchema } from "../src/app/modules/ai/ai.validation.js";
import { updateUserProfileSchema } from "../src/app/modules/user/user.validation.js";
import { UserModel } from "../src/app/modules/user/user.model.js";
import {
  calculateProfileScore,
  checkProfileCompleteness,
} from "../src/app/modules/user/profileCompleteness.js";
import {
  doctorBadgeUpdateSchema,
  doctorDirectoryQuerySchema,
  doctorSuspensionUpdateSchema,
  doctorVerificationUpdateSchema,
} from "../src/app/modules/admin/admin.validation.js";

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

test("patient payment history requires authentication", async () => {
  const response = await fetch(`${baseUrl}/api/payments/my-payments`);
  const payload = await response.json();

  assert.equal(response.status, 401);
  assert.equal(payload.message, "Authentication required.");
});

test("patient payment methods require authentication", async () => {
  const response = await fetch(`${baseUrl}/api/payments/methods`);
  const payload = await response.json();

  assert.equal(response.status, 401);
  assert.equal(payload.message, "Authentication required.");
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
    suggestedDepartment: "Cardiology",
    reason: "Chest discomfort may need specialist assessment.",
    severity: "MODERATE",
    precautionaryAdvice: "Seek prompt medical advice if symptoms persist.",
  });
  const invalidSeverity = triageResultSchema.safeParse({
    suggestedDepartment: "Cardiology",
    reason: "Needs assessment.",
    severity: "CRITICAL",
    precautionaryAdvice: "Seek care.",
  });

  assert.equal(valid.success, true);
  assert.equal(invalidSeverity.success, false);
});

test("public doctor search validates catalog filters without authentication", async () => {
  const response = await fetch(
    `${baseUrl}/api/doctors/public?minFee=not-a-number`,
  );
  const payload = await response.json();

  assert.equal(response.status, 400);
  assert.match(payload.message, /minFee/);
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
      currency: "BDT",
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
      currency: "BDT",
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
      currency: "BDT",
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
      accessibilityPreferences: {
        isSoundEnabled: true,
        isSpeechEnabled: false,
        highContrast: false,
        reducedMotion: true,
      },
    },
  });

  assert.equal(result.success, true);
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
      "Default Consultation Fee (BDT)",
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
});
