import mongoose, { Types } from "mongoose";
import { AppError } from "../../utils/AppError.js";
import { UserModel } from "../user/user.model.js";
import {
  calculateProfileScore,
  checkProfileCompleteness,
} from "../user/profileCompleteness.js";
import {
  createDoctorApplicationNotifications,
  createVerificationNotification,
} from "../notification/notification.service.js";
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

function getApprovedDoctorFilter() {
  return {
    isSuspended: { $ne: true },
    verificationStatus: "APPROVED",
  };
}

function isApprovedDoctor(doctor: {
  verificationStatus?: string;
}) {
  return doctor.verificationStatus === "APPROVED";
}

export async function searchDoctors(query: DoctorSearchQuery) {
  const filter: Record<string, unknown> = getApprovedDoctorFilter();
  const skip =
    query.page === undefined
      ? query.skip
      : (query.page - 1) * query.limit;

  if (query.topRated) filter.isVerified = true;

  if (query.search) {
    const escapedSearch = escapeRegex(query.search);
    const departmentSlug = query.search
      .toLowerCase()
      .replace(/&/g, " ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const matchingDepartment = await DepartmentModel.findOne({
      isActive: true,
      $or: [
        { slug: departmentSlug },
        { name: new RegExp(`^${escapedSearch}$`, "i") },
      ],
    })
      .select("_id")
      .lean();
    const searchConditions: Record<string, unknown>[] = [
      { name: new RegExp(escapedSearch, "i") },
      { bio: new RegExp(escapedSearch, "i") },
      { qualifications: new RegExp(escapedSearch, "i") },
      { location: new RegExp(escapedSearch, "i") },
      { clinicAffiliation: new RegExp(escapedSearch, "i") },
    ];
    if (matchingDepartment) {
      searchConditions.push({ departmentId: matchingDepartment._id });
    }
    filter.$or = searchConditions;
  }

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
          pagination: { skip, limit: query.limit, total: 0 },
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
  if (query.mode) {
    const availableDoctorIds = await Slot.distinct("doctorId", {
      mode: query.mode,
      isAvailable: true,
      date: { $gte: new Date().toISOString().slice(0, 10) },
      $expr: {
        $lt: [{ $ifNull: ["$bookedCount", 0] }, "$capacity"],
      },
    });
    filter.userId = { $in: availableDoctorIds };
  }

  const sortDirection: 1 | -1 = query.sortOrder === "asc" ? 1 : -1;
  const sort: Record<string, 1 | -1> =
    query.sortBy === "fee"
      ? { consultationFee: sortDirection, rating: -1, name: 1 }
      : { rating: sortDirection, reviewCount: -1, name: 1 };

  const [doctors, total] = await Promise.all([
    DoctorModel.find(filter)
      .select("-phoneNumber -bmdcCertificateUrl -rejectionReason -verificationStatus -isSuspended -__v")
      .populate("departmentId", "name slug")
      .sort(sort)
      .skip(skip)
      .limit(query.limit)
      .lean(),
    DoctorModel.countDocuments(filter),
  ]);
  const doctorIds = doctors.map(({ userId }) => userId);
  const availableSlots =
    doctorIds.length > 0
      ? await Slot.find({
          doctorId: { $in: doctorIds },
          isAvailable: true,
          date: { $gte: new Date().toISOString().slice(0, 10) },
          $expr: {
            $lt: [{ $ifNull: ["$bookedCount", 0] }, "$capacity"],
          },
        })
          .select("doctorId mode")
          .lean()
      : [];
  const modesByDoctor = new Map<string, Set<"ONLINE" | "IN_PERSON">>();
  for (const slot of availableSlots) {
    const modes = modesByDoctor.get(slot.doctorId) ?? new Set();
    modes.add(slot.mode);
    modesByDoctor.set(slot.doctorId, modes);
  }

  return {
    doctors: doctors.map((doctor) => ({
      ...doctor,
      currency: doctor.currency ?? "USD",
      averageRating: doctor.averageRating ?? doctor.rating,
      availableModes: [...(modesByDoctor.get(doctor.userId) ?? [])],
    })),
    pagination: { skip, limit: query.limit, total },
  };
}

export async function getTopRatedDoctors(limit = 8) {
  const doctors = await DoctorModel.find({
    ...getApprovedDoctorFilter(),
    isVerified: true,
  })
    .select("-phoneNumber -bmdcCertificateUrl -rejectionReason -verificationStatus -isSuspended -__v")
    .populate("departmentId", "name slug")
    .sort({ rating: -1, reviewCount: -1, name: 1 })
    .limit(limit)
    .lean();
  const doctorIds = doctors.map(({ userId }) => userId);
  const availableSlots =
    doctorIds.length > 0
      ? await Slot.find({
          doctorId: { $in: doctorIds },
          isAvailable: true,
          date: { $gte: new Date().toISOString().slice(0, 10) },
          $expr: {
            $lt: [{ $ifNull: ["$bookedCount", 0] }, "$capacity"],
          },
        })
          .select("doctorId mode")
          .lean()
      : [];
  const modesByDoctor = new Map<string, Set<"ONLINE" | "IN_PERSON">>();
  for (const slot of availableSlots) {
    const modes = modesByDoctor.get(slot.doctorId) ?? new Set();
    modes.add(slot.mode);
    modesByDoctor.set(slot.doctorId, modes);
  }

  return doctors.map((doctor) => ({
    ...doctor,
    currency: doctor.currency ?? "USD",
    averageRating: doctor.averageRating ?? doctor.rating,
    availableModes: [...(modesByDoctor.get(doctor.userId) ?? [])],
  }));
}

export async function getDoctorProfile(id: string) {
  const doctor = await DoctorModel.findById(id)
    .select("-phoneNumber -bmdcCertificateUrl -rejectionReason -verificationStatus -isSuspended -__v")
    .populate("departmentId", "name slug")
    .lean();
  if (!doctor || !isApprovedDoctor(doctor) || doctor.isSuspended) {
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
  return {
    doctor: {
      ...doctor,
      currency: doctor.currency ?? "USD",
      averageRating: doctor.averageRating ?? doctor.rating,
    },
    availableSlots,
  };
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
    phoneNumber?: string;
    city?: string;
    clinicAffiliation?: string;
    bio?: string;
    medicalRegistrationNumber?: string;
    bmdcCertificateUrl?: string | null;
    specialty?: string;
    degrees?: string;
    yearsExperience?: number | null;
    defaultConsultationFee?: number | null;
    languagesSpoken?: string;
    professionalLinks?: {
      linkedin?: string;
      researchGate?: string;
      website?: string;
    };
    videoIntroUrl?: string;
  },
  verificationDetailsChanged: boolean,
  submitForVerification = false,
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
  if (!existing && !submitForVerification) return null;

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

  const verificationStatus =
    submitForVerification ||
    (verificationDetailsChanged &&
      existing?.verificationStatus === "APPROVED")
    ? "PENDING"
    : existing?.verificationStatus || "PENDING";
  const isVerified =
    verificationStatus === "APPROVED" && (existing?.isVerified ?? true);
  const update = {
    name: user.name,
    phoneNumber: user.phoneNumber || undefined,
    departmentId: department._id,
    qualifications: (user.degrees || "")
      .split(/[,\n;]/)
      .map((qualification) => qualification.trim())
      .filter(Boolean),
    experienceYears: user.yearsExperience ?? undefined,
    consultationFee: user.defaultConsultationFee ?? 0,
    currency: existing?.currency ?? "USD",
    location:
      user.city?.trim() || user.clinicAffiliation?.trim() || undefined,
    clinicAffiliation: user.clinicAffiliation || "",
    bio: user.bio || "",
    bmdcNumber: user.medicalRegistrationNumber,
    bmdcCertificateUrl: user.bmdcCertificateUrl || undefined,
    avatarUrl: user.image ?? undefined,
    languagesSpoken: user.languagesSpoken
      ?.split(",")
      .map((language) => language.trim())
      .filter(Boolean),
    professionalLinks: user.professionalLinks,
    videoIntroUrl: user.videoIntroUrl || undefined,
    verificationStatus,
    isVerified,
    rejectionReason: submitForVerification
      ? undefined
      : existing?.rejectionReason,
  } satisfies Partial<Doctor>;

  try {
    if (existing) {
      Object.assign(existing, update);
      return await existing.save();
    }

    return await DoctorModel.create({
      userId,
      ...update,
      rating: 0,
      reviewCount: 0,
    });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError("A doctor profile or BMDC number already exists.", 409);
    }
    throw error;
  }
}

export async function approveDoctor(id: string) {
  let doctor = await DoctorModel.findById(id);
  if (!doctor) throw new AppError("Doctor not found.", 404);

  const user = await UserModel.findById(doctor.userId).lean();
  const completeness = checkProfileCompleteness(user);
  if (!completeness.isComplete) {
    throw new AppError(
      `Cannot approve an incomplete profile. Missing: ${completeness.missingFields.join(", ")}.`,
      409,
    );
  }

  if (user) {
    await syncOperatorDoctorProfile(user, false);
    doctor = await DoctorModel.findById(id);
    if (!doctor) throw new AppError("Doctor not found.", 404);
  }

  if (doctor.verificationStatus !== "APPROVED") {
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

export async function submitDoctorForVerification(userId: string) {
  const user = await UserModel.findOne({
    _id: userId,
    role: "OPERATOR",
    banned: { $ne: true },
  }).lean();
  if (!user) throw new AppError("Operator profile not found.", 404);

  const completeness = calculateProfileScore(user);
  if (!completeness.isVerificationEligible) {
    throw new AppError(
      `Complete these required fields before requesting verification: ${completeness.missingRequired.join(", ")}.`,
      400,
    );
  }

  const existing = await DoctorModel.findOne({ userId });
  if (existing?.isSuspended) {
    throw new AppError(
      "A suspended specialist cannot submit a verification request.",
      403,
    );
  }
  if (
    existing &&
    existing.verificationStatus === "APPROVED"
  ) {
    return (await syncOperatorDoctorProfile(user, false)) || existing;
  }

  const alreadyPending = existing?.verificationStatus === "PENDING";
  const doctor = await syncOperatorDoctorProfile(user, false, true);
  if (!doctor) {
    throw new AppError("Could not create the specialist verification profile.", 500);
  }
  if (!alreadyPending) {
    await createDoctorApplicationNotifications({
      doctorId: doctor.id,
      doctorName: doctor.name,
      eventKey: `doctor-application:${doctor.id}:${doctor.updatedAt.getTime()}`,
    });
  }
  return doctor;
}

export async function rejectDoctor(id: string, rejectionReason: string) {
  const doctor = await DoctorModel.findById(id);
  if (!doctor) throw new AppError("Doctor not found.", 404);
  doctor.isVerified = false;
  doctor.verificationStatus = "REJECTED";
  doctor.rejectionReason = rejectionReason;
  await doctor.save();
  return DoctorModel.findById(id)
    .populate("departmentId", "name slug")
    .lean();
}

export async function setDoctorSuspension(id: string, isSuspended: boolean) {
  const doctor = await DoctorModel.findByIdAndUpdate(
    id,
    { $set: { isSuspended } },
    { new: true, runValidators: true },
  )
    .populate("departmentId", "name slug")
    .lean();
  if (!doctor) throw new AppError("Doctor not found.", 404);
  return doctor;
}

export async function setDoctorVerifiedBadge(id: string, isVerified: boolean) {
  const doctor = await DoctorModel.findById(id);
  if (!doctor) throw new AppError("Doctor not found.", 404);
  if (isVerified && doctor.verificationStatus !== "APPROVED") {
    throw new AppError(
      "Only an approved specialist can receive a public verified badge.",
      409,
    );
  }
  doctor.isVerified = isVerified;
  await doctor.save();
  return DoctorModel.findById(id)
    .populate("departmentId", "name slug")
    .lean();
}

export async function listDoctorsPendingVerification(skip: number, limit: number) {
  const filter = {
    $or: [
      { verificationStatus: "PENDING" },
      { verificationStatus: { $exists: false } },
    ],
  };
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
