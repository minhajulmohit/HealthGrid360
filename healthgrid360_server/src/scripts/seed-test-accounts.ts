import "dotenv/config";
import { betterAuth } from "better-auth";
import { hashPassword } from "better-auth/crypto";
import { mongodbAdapter } from "@better-auth/mongo-adapter";
import { MongoClient, ObjectId, type Db } from "mongodb";

const TEST_ACCOUNTS = [
  {
    email: "demo.admin@healthgrid360.com",
    password: "DemoAdmin@1234",
    name: "Demo Admin",
    role: "ADMIN" as const,
  },
  {
    email: "demo.operator@healthgrid360.com",
    password: "DemoOperator@1234",
    name: "Dr. Demo Operator",
    role: "OPERATOR" as const,
  },
  {
    email: "demo.patient@healthgrid360.com",
    password: "DemoPatient@1234",
    name: "Demo Patient",
    role: "PATIENT" as const,
  },
];

const OPERATOR_EMAIL = "demo.operator@healthgrid360.com";

function assertSeedAllowed() {
  if (process.env.ALLOW_TEST_SEED !== "1") {
    throw new Error(
      "Set ALLOW_TEST_SEED=1 to explicitly create or update the documented test accounts.",
    );
  }
  const mongoUri = (process.env.MONGODB_URI || process.env.MONGODB_URL || "").trim();
  if (!/^mongodb(?:\+srv)?:\/\/\S+/.test(mongoUri)) {
    throw new Error("Configure a valid MongoDB URI before seeding test accounts.");
  }
}

function makeDemoSvg(label: string) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><rect width="160" height="160" rx="20" fill="#0f766e"/><text x="80" y="94" text-anchor="middle" font-family="Arial,sans-serif" font-size="28" font-weight="700" fill="#ffffff">${label}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function getDhakaDateAfterDays(days: number) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  const date = new Date(
    Date.UTC(
      Number(value("year")),
      Number(value("month")) - 1,
      Number(value("day")) + days,
    ),
  );

  return [
    date.getUTCFullYear(),
    String(date.getUTCMonth() + 1).padStart(2, "0"),
    String(date.getUTCDate()).padStart(2, "0"),
  ].join("-");
}

async function createAuth(client: MongoClient, db: Db) {
  return betterAuth({
    secret:
      process.env.BETTER_AUTH_SECRET ||
      "healthgrid360-test-account-seed-secret-000000000000000000000000",
    baseURL: process.env.BETTER_AUTH_URL || "http://localhost:3000",
    emailAndPassword: { enabled: true, minPasswordLength: 6 },
    database: mongodbAdapter(db, { client }),
  });
}

async function ensureUser(
  db: Db,
  auth: Awaited<ReturnType<typeof createAuth>>,
  account: (typeof TEST_ACCOUNTS)[number],
) {
  const now = new Date();
  let user = await db.collection("user").findOne({ email: account.email });

  if (!user) {
    try {
      await auth.api.signUpEmail({
        body: {
          name: account.name,
          email: account.email,
          password: account.password,
        },
      });
    } catch (error) {
      throw new Error(
        `Could not create ${account.email}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
    user = await db.collection("user").findOne({ email: account.email });
  }

  if (!user) {
    throw new Error(`User record for ${account.email} was not created.`);
  }

  const userId = user._id as ObjectId;
  const userIdString = String(userId);
  const passwordHash = await hashPassword(account.password);

  await db.collection("user").updateOne(
    { _id: userId },
    {
      $set: {
        name: account.name,
        role: account.role,
        emailVerified: true,
        updatedAt: now,
        ...(account.role === "OPERATOR"
          ? { clinicAffiliation: "HealthGrid 360 Demo Clinic, Dhaka" }
          : {}),
      },
    },
  );

  const existingAccount = await db.collection("account").findOne({
    userId,
    providerId: "credential",
  });

  if (existingAccount) {
    await db.collection("account").updateOne(
      { _id: existingAccount._id },
      { $set: { password: passwordHash, updatedAt: now } },
    );
  } else {
    await db.collection("account").insertOne({
      accountId: userIdString,
      providerId: "credential",
      userId,
      password: passwordHash,
      createdAt: now,
      updatedAt: now,
    });
  }

  return userIdString;
}

async function ensureOperatorProfile(db: Db, operatorUserId: string) {
  const now = new Date();
  let department = await db
    .collection("departments")
    .findOne({ slug: "cardiology" });

  if (!department) {
    const inserted = await db.collection("departments").insertOne({
      name: "Cardiology",
      slug: "cardiology",
      description:
        "Heart and circulatory care, from preventive guidance to specialist evaluation.",
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    department = await db
      .collection("departments")
      .findOne({ _id: inserted.insertedId });
  }
  if (!department) {
    throw new Error("Could not prepare the Cardiology department.");
  }

  const avatar = makeDemoSvg("DO");
  const certificate = makeDemoSvg("BMDC");
  await db.collection("doctors").updateOne(
    { userId: operatorUserId },
    {
      $set: {
        userId: operatorUserId,
        name: "Dr. Demo Operator",
        phoneNumber: "+880 1700 000000",
        departmentId: department._id,
        qualifications: ["MBBS (Demo)", "FCPS (Cardiology) (Demo)"],
        experienceYears: 10,
        consultationFee: 1200,
        currency: "USD",
        location: "Dhanmondi, Dhaka",
        bio: "DEMO DATA ONLY. This synthetic profile is for testing and is not a real clinician or medical service.",
        bmdcNumber: "DEMO-BMDC-HG360-001",
        bmdcCertificateUrl: certificate,
        avatarUrl: avatar,
        clinicAffiliation: "HealthGrid 360 Demo Clinic, Dhaka",
        languagesSpoken: ["Bengali", "English"],
        averageRating: 5,
        rating: 5,
        reviewCount: 0,
        isVerified: true,
        isSuspended: false,
        verificationStatus: "APPROVED",
        rejectionReason: undefined,
        updatedAt: now,
      },
      $setOnInsert: {
        _id: new ObjectId(),
        createdAt: now,
        __v: 0,
      },
    },
    { upsert: true },
  );

  const slotDate = getDhakaDateAfterDays(1);
  await db.collection("slots").updateOne(
    {
      doctorId: operatorUserId,
      date: slotDate,
      startTime: "10:00",
    },
    {
      $set: {
        doctorId: operatorUserId,
        doctorName: "Dr. Demo Operator",
        clinicAffiliation: "HealthGrid 360 Demo Clinic, Dhaka",
        date: slotDate,
        startTime: "10:00",
        endTime: "10:30",
        fee: 1200,
        currency: "USD",
        mode: "ONLINE",
        capacity: 1,
        bookedCount: 0,
        isAvailable: true,
        updatedAt: now,
      },
      $setOnInsert: {
        _id: new ObjectId(),
        createdAt: now,
        __v: 0,
      },
    },
    { upsert: true },
  );
}

async function seedTestAccounts() {
  assertSeedAllowed();
  const client = new MongoClient(
    process.env.MONGODB_URL || process.env.MONGODB_URI || "",
  );
  await client.connect();

  try {
    const db = client.db(process.env.MONGODB_DATABASE || "HealthGrid360");
    const auth = await createAuth(client, db);

    for (const account of TEST_ACCOUNTS) {
      const userId = await ensureUser(db, auth, account);
      if (account.email === OPERATOR_EMAIL) {
        await ensureOperatorProfile(db, userId);
      }
      console.info(`Ready: ${account.role} -> ${account.email}`);
    }

    console.info(
      "Test accounts are ready. Credentials are documented in the root README.md.",
    );
  } finally {
    await client.close();
  }
}

seedTestAccounts().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Test account seeding failed.",
  );
  process.exitCode = 1;
});
