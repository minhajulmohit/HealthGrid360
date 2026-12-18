import mongoose, { Types } from "mongoose";
import { AppError } from "../../utils/AppError.js";
import { UserModel } from "../user/user.model.js";
import { checkProfileCompleteness } from "../user/profileCompleteness.js";
import { createVerificationNotification } from "../notification/notification.service.js";
import type { CreateDoctorInput, Doctor, DoctorSearchQuery } from "./doctor.interface.js";
import { Slot } from "../slot/slot.model.js";
import { DoctorModel } from "./doctor.model.js";
import { DepartmentModel } from "../department/department.model.js";
import { listDepartments } from "../department/department.service.js";

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function searchDoctors(query: DoctorSearchQuery) {
  const filter: Record<string, unknown> = { isVerified: true };

  if (query.department) {
    if (Types.ObjectId.isValid(query.department)) {
      filter.departmentId = new Types.ObjectId(query.department);
    } else {
      const escapedDepartment = escapeRegex(query.department);
      const department = await DepartmentModel.findOne({
        $or: [
          { slug: query.department.toLowerCase() },
          { name: new RegExp(`^${escapedDepartment}$`, "i") },
        ],
      })
        .select("_id")
        .lean();
      if (!department) {
        return {
          doctors: [],
          pagination: { skip: query.skip, limit: query.limit, total: 0 },
        };
      }
      filter.departmentId = department._id;
    }
  }

  if (query.minFee !== undefined || query.maxFee !== undefined) {
    filter.consultationFee = {
      ...(query.minFee === undefined ? {} : { $gte: query.minFee }),
      ...(query.maxFee === undefined ? {} : { $lte: query.maxFee }),
    };
  }
  if (query.location) {
    filter.location = new RegExp(escapeRegex(query.location), "i");
  }
  if (query.rating !== undefined) filter.rating = { $gte: query.rating };

  const [doctors, total] = await Promise.all([
    DoctorModel.find(filter)
      .populate("departmentId", "name slug")
      .sort({ rating: -1, reviewCount: -1, name: 1 })
      .skip(query.skip)
      .limit(query.limit)
      .lean(),
    DoctorModel.countDocuments(filter),
  ]);
  return {
    doctors,
    pagination: { skip: query.skip, limit: query.limit, total },
  };
}

export async function getTopRatedDoctors(limit = 8) {
  return DoctorModel.find({ isVerified: true, rating: { $gt: 0 } })
    .populate("departmentId", "name slug")
    .sort({ rating: -1, reviewCount: -1, name: 1 })
    .limit(limit)
    .lean();
}

export async function getDoctorProfile(id: string) {
  const doctor = await DoctorModel.findById(id)
    .populate("departmentId", "name slug")
    .lean();
  if (!doctor || !doctor.isVerified) {
    throw new AppError("Doctor not found.", 404);
  }

  const availableSlots = await Slot.find({
    doctorId: doctor.userId,
    isAvailable: true,
    date: { $gte: new Date().toISOString().slice(0, 10) },
    $expr: {
      $lt: [{ $ifNull: ["$bookedCount", 0] }, "$capacity"],
    },
  })
    .sort({ date: 1, startTime: 1 })
    .lean();
  return { doctor, availableSlots };
}

export async function createDoctorProfile(
  input: CreateDoctorInput,
  authenticatedUserId: string,
  isAdmin: boolean,
) {
  if (!isAdmin && input.userId && input.userId !== authenticatedUserId) {
    throw new AppError("Operators can only create their own doctor profile.", 403);
  }
  if (!(await DepartmentModel.exists({ _id: input.departmentId, isActive: true }))) {
    throw new AppError("Department not found.", 404);
  }

  try {
    const doctor = await DoctorModel.create({
      ...input,
      userId: isAdmin ? input.userId || authenticatedUserId : authenticatedUserId,
      departmentId: new mongoose.Types.ObjectId(input.departmentId),
    });
    return DoctorModel.findById(doctor._id)
      .populate("departmentId", "name slug")
      .lean();
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError("A doctor profile or BMDC number already exists.", 409);
    }
    throw error;
  }
}

export async function syncOperatorDoctorProfile(
  user: {
    _id: mongoose.Types.ObjectId;
    name: string;
    image?: string | null;
    clinicAffiliation?: string;
    bio?: string;
    medicalRegistrationNumber?: string;
    specialty?: string;
    degrees?: string;
    yearsExperience?: number | null;
    defaultConsultationFee?: number | null;
  },
  verificationDetailsChanged: boolean,
) {
  const userId = user._id.toString();
  const existing = await DoctorModel.findOne({ userId });
  const completeness = checkProfileCompleteness(user);

  if (!completeness.isComplete) {
    if (
      existing &&
      (existing.isVerified || existing.verificationStatus === "APPROVED")
    ) {
      existing.isVerified = false;
      existing.verificationStatus = "PENDING";
      await existing.save();
    }
    return existing;
  }

  await listDepartments();
  const normalizedSpecialty = user.specialty?.trim().toLowerCase() || "";
  const departmentSlug = normalizedSpecialty
    .replace(/&/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const department = await DepartmentModel.findOne({
    isActive: true,
    $or: [
      { slug: departmentSlug },
      { name: new RegExp(`^${escapeRegex(user.specialty?.trim() || "")}$`, "i") },
      ...(departmentSlug === "gynecology"
        ? [{ slug: "obstetrics-gynecology" }]
        : []),
    ],
  }).select("_id");

  if (!department) {
    throw new AppError(
      "Select a specialty that matches an active medical department.",
      400,
    );
  }

  const verificationStatus = verificationDetailsChanged
    ? "PENDING"
    : existing?.isVerified
      ? "APPROVED"
      : existing?.verificationStatus || "PENDING";
  const update = {
    name: user.name,
    departmentId: department._id,
    qualifications: (user.degrees || "")
      .split(/[,\n;]/)
      .map((qualification) => qualification.trim())
      .filter(Boolean),
    experienceYears: user.yearsExperience ?? 0,
    consultationFee: user.defaultConsultationFee ?? 0,
    location: user.clinicAffiliation?.trim() || "Location not provided",
    clinicAffiliation: user.clinicAffiliation || "",
    bio: user.bio || "",
    bmdcNumber: user.medicalRegistrationNumber,
    avatarUrl: user.image ?? undefined,
    verificationStatus,
    isVerified: verificationStatus === "APPROVED",
  } satisfies Partial<Doctor>;

  if (existing) {
    Object.assign(existing, update);
    return existing.save();
  }

  return DoctorModel.create({
    userId,
    ...update,
    rating: 0,
    reviewCount: 0,
  });
}

export async function approveDoctor(id: string) {
  const doctor = await DoctorModel.findById(id);
  if (!doctor) throw new AppError("Doctor not found.", 404);

  const user = await UserModel.findById(doctor.userId).lean();
  const completeness = checkProfileCompleteness(user);
  if (!completeness.isComplete) {
    throw new AppError(
      `Cannot approve an incomplete profile. Missing: ${completeness.missingFields.join(", ")}.`,
      409,
    );
  }

  if (!doctor.isVerified || doctor.verificationStatus !== "APPROVED") {
    doctor.isVerified = true;
    doctor.verificationStatus = "APPROVED";
    await doctor.save();
  }

  await createVerificationNotification({
    userId: doctor.userId,
    doctorId: doctor.id,
    eventKey: `doctor-approved:${doctor.id}:${doctor.updatedAt.getTime()}`,
  });

  return DoctorModel.findById(id)
    .populate("departmentId", "name slug")
    .lean();
}

export async function listDoctorsPendingVerification(skip: number, limit: number) {
  const filter = { isVerified: { $ne: true } };
  const [doctors, total] = await Promise.all([
    DoctorModel.find(filter)
      .populate("departmentId", "name slug")
      .sort({ createdAt: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    DoctorModel.countDocuments(filter),
  ]);
  const users = await UserModel.find({
    _id: { $in: doctors.map((doctor) => doctor.userId) },
  })
    .select("email")
    .lean();
  const emailByUserId = new Map(
    users.map((user) => [user._id.toString(), user.email]),
  );
  return {
    doctors: doctors.map((doctor) => ({
      ...doctor,
      email: emailByUserId.get(doctor.userId) ?? null,
    })),
    pagination: { skip, limit, total },
  };
}
