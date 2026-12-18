import { AppError } from "../../utils/AppError.js";
import mongoose from "mongoose";
import type {
  UpdateUserProfileInput,
  UserListQuery,
  UserListResponse,
  UserProfile,
  UserSummary,
} from "./user.interface.js";
import { UserModel } from "./user.model.js";
import { syncOperatorDoctorProfile } from "../doctor/doctor.service.js";

function toUserProfile(user: {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  role: UserProfile["role"];
  image?: string | null;
  clinicAffiliation?: string;
  emailVerified: boolean;
  phoneNumber?: string;
  bio?: string;
  medicalRegistrationNumber?: string;
  specialty?: string;
  degrees?: string;
  yearsExperience?: number | null;
  defaultConsultationFee?: number | null;
  accessibilityPreferences?: UserProfile["accessibilityPreferences"];
}): UserProfile {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    image: user.image ?? null,
    clinicAffiliation: user.clinicAffiliation || null,
    emailVerified: user.emailVerified,
    phoneNumber: user.phoneNumber ?? "",
    bio: user.bio ?? "",
    medicalRegistrationNumber: user.medicalRegistrationNumber ?? "",
    specialty: user.specialty ?? "",
    degrees: user.degrees ?? "",
    yearsExperience: user.yearsExperience ?? null,
    defaultConsultationFee: user.defaultConsultationFee ?? null,
    accessibilityPreferences: {
      isSoundEnabled: user.accessibilityPreferences?.isSoundEnabled ?? false,
      isSpeechEnabled: user.accessibilityPreferences?.isSpeechEnabled ?? false,
      highContrast: user.accessibilityPreferences?.highContrast ?? false,
      reducedMotion: user.accessibilityPreferences?.reducedMotion ?? false,
    },
  };
}

function toUserSummary(user: {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  role: UserSummary["role"];
  image?: string | null;
  clinicAffiliation?: string;
  emailVerified: boolean;
}): UserSummary {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    image: user.image ?? null,
    clinicAffiliation: user.clinicAffiliation || null,
    emailVerified: user.emailVerified,
  };
}

export async function getUserProfile(userId: string) {
  const user = await UserModel.findById(userId).lean();
  if (!user || user.banned) {
    throw new AppError("User not found.", 404);
  }
  return toUserProfile(user);
}

export async function updateUserProfile(
  userId: string,
  role: UserProfile["role"],
  input: UpdateUserProfileInput,
) {
  const operatorFields: (keyof UpdateUserProfileInput)[] = [
    "clinicAffiliation",
    "phoneNumber",
    "bio",
    "medicalRegistrationNumber",
    "specialty",
    "degrees",
    "yearsExperience",
    "defaultConsultationFee",
    "accessibilityPreferences",
  ];
  if (
    role !== "OPERATOR" &&
    operatorFields.some((field) => input[field] !== undefined)
  ) {
    throw new AppError("Only operators can update these profile fields.", 403);
  }

  const update: UpdateUserProfileInput = {};
  for (const field of ["name", "image", ...operatorFields] as const) {
    const value = input[field];
    if (value !== undefined) {
      Object.assign(update, { [field]: value });
    }
  }

  const previousUser =
    role === "OPERATOR"
      ? await UserModel.findById(userId).lean()
      : null;
  const user = await UserModel.findOneAndUpdate(
    { _id: userId, banned: { $ne: true } },
    { $set: update },
    { new: true, runValidators: true },
  ).lean();
  if (!user) {
    throw new AppError("User not found.", 404);
  }

  if (role === "OPERATOR") {
    const verificationFields = [
      "medicalRegistrationNumber",
      "specialty",
      "degrees",
      "yearsExperience",
      "defaultConsultationFee",
      "image",
    ] as const;
    const verificationDetailsChanged = verificationFields.some((field) => {
      if (input[field] === undefined) return false;
      const previousValue = previousUser?.[field];
      const nextValue = user[field];
      return String(previousValue ?? "").trim() !== String(nextValue ?? "").trim();
    });
    await syncOperatorDoctorProfile(user, verificationDetailsChanged);
  }

  return toUserProfile(user);
}

export async function listUsers(query: UserListQuery): Promise<UserListResponse> {
  const filter = { banned: { $ne: true } };
  const [users, total] = await Promise.all([
    UserModel.find(filter)
      .sort({ name: 1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    UserModel.countDocuments(filter),
  ]);

  return {
    users: users.map(toUserSummary),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
    },
  };
}
