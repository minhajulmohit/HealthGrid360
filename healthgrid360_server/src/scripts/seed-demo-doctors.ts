import "dotenv/config";
import { createHash } from "node:crypto";
import mongoose, { Types } from "mongoose";
import { connectDatabase } from "../app/config/db.js";
import { listDepartments } from "../app/modules/department/department.service.js";
import { DoctorModel } from "../app/modules/doctor/doctor.model.js";
import { Slot } from "../app/modules/slot/slot.model.js";
import { UserModel } from "../app/modules/user/user.model.js";

const demoDoctors = [
  {
    name: "Dr. Demo Ayesha Rahman",
    email: "demo.doctor01@example.test",
    phoneNumber: "+880 0000 000001",
    departmentSlug: "cardiology",
    departmentName: "Cardiology",
    qualifications: ["MBBS (Demo)", "FCPS (Cardiology) (Demo)"],
    experienceYears: 12,
    consultationFee: 1200,
    location: "Dhanmondi, Dhaka",
    slotTime: "09:00",
    mode: "ONLINE" as const,
  },
  {
    name: "Dr. Demo Imran Chowdhury",
    email: "demo.doctor02@example.test",
    phoneNumber: "+880 0000 000002",
    departmentSlug: "dermatology",
    departmentName: "Dermatology",
    qualifications: ["MBBS (Demo)", "DDV (Demo)"],
    experienceYears: 9,
    consultationFee: 900,
    location: "Uttara, Dhaka",
    slotTime: "10:00",
    mode: "IN_PERSON" as const,
  },
  {
    name: "Dr. Demo Farhana Sultana",
    email: "demo.doctor03@example.test",
    phoneNumber: "+880 0000 000003",
    departmentSlug: "neurology",
    departmentName: "Neurology",
    qualifications: ["MBBS (Demo)", "MD (Neurology) (Demo)"],
    experienceYears: 14,
    consultationFee: 1500,
    location: "Mirpur, Dhaka",
    slotTime: "11:00",
    mode: "ONLINE" as const,
  },
  {
    name: "Dr. Demo Tanvir Hasan",
    email: "demo.doctor04@example.test",
    phoneNumber: "+880 0000 000004",
    departmentSlug: "pediatrics",
    departmentName: "Pediatrics",
    qualifications: ["MBBS (Demo)", "FCPS (Pediatrics) (Demo)"],
    experienceYears: 10,
    consultationFee: 1000,
    location: "Mohammadpur, Dhaka",
    slotTime: "12:00",
    mode: "IN_PERSON" as const,
  },
  {
    name: "Dr. Demo Nusrat Jahan",
    email: "demo.doctor05@example.test",
    phoneNumber: "+880 0000 000005",
    departmentSlug: "general-medicine",
    departmentName: "General Medicine",
    qualifications: ["MBBS (Demo)", "MCPS (Medicine) (Demo)"],
    experienceYears: 8,
    consultationFee: 700,
    location: "Bashundhara, Dhaka",
    slotTime: "13:00",
    mode: "ONLINE" as const,
  },
  {
    name: "Dr. Demo Mahmudul Islam",
    email: "demo.doctor06@example.test",
    phoneNumber: "+880 0000 000006",
    departmentSlug: "obstetrics-gynecology",
    departmentName: "Obstetrics & Gynecology",
    qualifications: ["MBBS (Demo)", "FCPS (Gynecology) (Demo)"],
    experienceYears: 16,
    consultationFee: 1300,
    location: "Banani, Dhaka",
    slotTime: "14:00",
    mode: "IN_PERSON" as const,
  },
  {
    name: "Dr. Demo Sadia Ahmed",
    email: "demo.doctor07@example.test",
    phoneNumber: "+880 0000 000007",
    departmentSlug: "orthopedics",
    departmentName: "Orthopedics",
    qualifications: ["MBBS (Demo)", "MS (Orthopedics) (Demo)"],
    experienceYears: 11,
    consultationFee: 1100,
    location: "Shyamoli, Dhaka",
    slotTime: "15:00",
    mode: "ONLINE" as const,
  },
  {
    name: "Dr. Demo Rafiq Uddin",
    email: "demo.doctor08@example.test",
    phoneNumber: "+880 0000 000008",
    departmentSlug: "ophthalmology",
    departmentName: "Ophthalmology",
    qualifications: ["MBBS (Demo)", "DO (Demo)"],
    experienceYears: 7,
    consultationFee: 850,
    location: "Wari, Dhaka",
    slotTime: "16:00",
    mode: "IN_PERSON" as const,
  },
  {
    name: "Dr. Demo Samira Kabir",
    email: "demo.doctor09@example.test",
    phoneNumber: "+880 0000 000009",
    departmentSlug: "psychiatry",
    departmentName: "Psychiatry",
    qualifications: ["MBBS (Demo)", "MD (Psychiatry) (Demo)"],
    experienceYears: 13,
    consultationFee: 1250,
    location: "Gulshan, Dhaka",
    slotTime: "17:00",
    mode: "ONLINE" as const,
  },
  {
    name: "Dr. Demo Arif Hossain",
    email: "demo.doctor10@example.test",
    phoneNumber: "+880 0000 000010",
    departmentSlug: "endocrinology",
    departmentName: "Endocrinology",
    qualifications: ["MBBS (Demo)", "MD (Endocrinology) (Demo)"],
    experienceYears: 15,
    consultationFee: 1400,
    location: "Baily Road, Dhaka",
    slotTime: "18:00",
    mode: "IN_PERSON" as const,
  },
] as const;

function stableObjectId(seed: string) {
  const hex = createHash("sha256").update(seed).digest("hex").slice(0, 24);
  return new Types.ObjectId(hex);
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

function getThirtyMinuteEndTime(startTime: string) {
  const [hours, minutes] = startTime.split(":").map(Number);
  const totalMinutes = hours * 60 + minutes + 30;
  return `${String(Math.floor(totalMinutes / 60) % 24).padStart(2, "0")}:${String(totalMinutes % 60).padStart(2, "0")}`;
}

function makeDemoAvatar(name: string) {
  const initials = name
    .replace(/^Dr\.\s*Demo\s*/i, "")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? "")
    .join("")
    .toUpperCase();
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160"><rect width="160" height="160" rx="80" fill="#0f766e"/><text x="80" y="94" text-anchor="middle" font-family="Arial,sans-serif" font-size="48" font-weight="700" fill="#ffffff">${initials}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function assertSafeSeedTarget() {
  if (process.env.ALLOW_DEMO_SEED !== "1") {
    throw new Error(
      "Set ALLOW_DEMO_SEED=1 to explicitly enable this demo-data seeder.",
    );
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error("Demo doctor data cannot be seeded in production.");
  }

  const databaseName = process.env.MONGODB_DATABASE || "HealthGrid360";
  if (/(^|[-_])prod(uction)?($|[-_])/i.test(databaseName)) {
    throw new Error("The configured database name appears to be production.");
  }

  const mongoUri = process.env.MONGODB_URI || process.env.MONGODB_URL || "";
  let hostname = "";
  try {
    hostname = new URL(mongoUri).hostname.toLowerCase();
  } catch {
    throw new Error("Configure a valid MongoDB URI before seeding demo data.");
  }
  const isLocalDatabase = ["localhost", "127.0.0.1", "::1"].includes(hostname);
  if (!isLocalDatabase && process.env.ALLOW_REMOTE_DEMO_SEED !== "1") {
    throw new Error(
      "Remote MongoDB blocked. Set ALLOW_REMOTE_DEMO_SEED=1 only for a disposable staging database.",
    );
  }
}

async function seedDemoDoctors() {
  assertSafeSeedTarget();
  await connectDatabase();

  try {
    const departments = await listDepartments();
    const missingDepartments = demoDoctors.filter(
      (doctor) =>
        !departments.some(
          (department) => department.slug === doctor.departmentSlug,
        ),
    );
    if (missingDepartments.length > 0) {
      throw new Error(
        `Missing departments: ${missingDepartments.map((doctor) => doctor.departmentName).join(", ")}.`,
      );
    }

    for (const [index, fixture] of demoDoctors.entries()) {
      const avatar = makeDemoAvatar(fixture.name);
      const user = await UserModel.findOneAndUpdate(
        { email: fixture.email },
        {
          $set: {
            name: fixture.name,
            email: fixture.email,
            role: "OPERATOR",
            image: avatar,
            phoneNumber: fixture.phoneNumber,
            bio: "DEMO DATA ONLY. This synthetic profile is for testing and is not a real clinician or medical service.",
            medicalRegistrationNumber: `DEMO-BMDC-2026-${String(index + 1).padStart(3, "0")}`,
            specialty: fixture.departmentName,
            degrees: fixture.qualifications.join(", "),
            yearsExperience: fixture.experienceYears,
            defaultConsultationFee: fixture.consultationFee,
            languagesSpoken: "Bengali, English",
            clinicAffiliation: "HealthGrid 360 Demo Clinic, Dhaka",
            emailVerified: false,
          },
          $setOnInsert: {
            _id: stableObjectId(fixture.email),
          },
        },
        { new: true, upsert: true, runValidators: true },
      );
      if (!user) throw new Error(`Could not create fixture user ${fixture.email}.`);

      const department = departments.find(
        (candidate) => candidate.slug === fixture.departmentSlug,
      );
      if (!department) {
        throw new Error(`Department ${fixture.departmentName} disappeared.`);
      }

      const userId = user._id.toString();
      const doctor = await DoctorModel.findOneAndUpdate(
        { userId },
        {
          $set: {
            userId,
            name: fixture.name,
            phoneNumber: fixture.phoneNumber,
            departmentId: department._id,
            qualifications: fixture.qualifications,
            experienceYears: fixture.experienceYears,
            consultationFee: fixture.consultationFee,
            currency: "BDT",
            location: fixture.location,
            bio: "DEMO DATA ONLY. This synthetic profile is for testing and is not a real clinician or medical service.",
            bmdcNumber: `DEMO-BMDC-2026-${String(index + 1).padStart(3, "0")}`,
            avatarUrl: avatar,
            clinicAffiliation: "HealthGrid 360 Demo Clinic, Dhaka",
            languagesSpoken: ["Bengali", "English"],
            rating: 0,
            reviewCount: 0,
            isVerified: false,
            isSuspended: false,
            verificationStatus: "APPROVED",
            rejectionReason: undefined,
          },
        },
        { new: true, upsert: true, runValidators: true },
      );
      if (!doctor) throw new Error(`Could not create profile for ${fixture.name}.`);

      const slotId = stableObjectId(`${fixture.email}:slot`);
      await Slot.findOneAndUpdate(
        { _id: slotId },
        {
          $set: {
            doctorId: userId,
            doctorName: fixture.name,
            clinicAffiliation: "HealthGrid 360 Demo Clinic, Dhaka",
            date: getDhakaDateAfterDays(index + 1),
            startTime: fixture.slotTime,
            endTime: getThirtyMinuteEndTime(fixture.slotTime),
            fee: fixture.consultationFee,
            currency: "BDT",
            mode: fixture.mode,
            capacity: 1,
            bookedCount: 0,
            isAvailable: true,
          },
        },
        { new: true, upsert: true, runValidators: true },
      );

      console.info(
        `Seeded ${fixture.name}: ${fixture.departmentName}, slot ${getDhakaDateAfterDays(index + 1)} at ${fixture.slotTime} Dhaka time.`,
      );
    }

    console.info(
      `Ready: ${demoDoctors.length} fictional directory profiles and one future slot each. No login accounts or credentials were created; demo verified badges are disabled.`,
    );
  } finally {
    await mongoose.disconnect();
  }
}

seedDemoDoctors().catch((error: unknown) => {
  console.error(
    error instanceof Error ? error.message : "Demo data seeding failed.",
  );
  process.exitCode = 1;
});
