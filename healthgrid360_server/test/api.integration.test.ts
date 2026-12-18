import assert from "node:assert/strict";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { app } from "../src/app.js";
import {
  appointmentPrescriptionValidation,
  updateAppointmentStatusValidation,
} from "../src/app/modules/appointment/appointment.validation.js";
import { createSlotValidation } from "../src/app/modules/slot/slot.validation.js";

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
