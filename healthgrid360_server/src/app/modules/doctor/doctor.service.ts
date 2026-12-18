import mongoose, { Types } from "mongoose";
import { AppError } from "../../utils/AppError.js";
import type {
  CreateDoctorInput,
  DoctorSearchQuery,
} from "./doctor.interface.js";
import { Slot } from "../slot/slot.model.js";
import { DoctorModel } from "./doctor.model.js";
import { DepartmentModel } from "../department/department.model.js";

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

export async function toggleDoctorVerification(id: string) {
  const doctor = await DoctorModel.findById(id);
  if (!doctor) throw new AppError("Doctor not found.", 404);
  doctor.isVerified = !doctor.isVerified;
  await doctor.save();
  return DoctorModel.findById(id)
    .populate("departmentId", "name slug")
    .lean();
}

export async function listDoctorsPendingVerification(skip: number, limit: number) {
  const filter = { isVerified: false };
  const [doctors, total] = await Promise.all([
    DoctorModel.find(filter)
      .populate("departmentId", "name slug")
      .sort({ createdAt: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    DoctorModel.countDocuments(filter),
  ]);
  return { doctors, pagination: { skip, limit, total } };
}
