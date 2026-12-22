import { AppError } from "../../utils/AppError.js";
import mongoose from "mongoose";
import type {
  UpdateUserProfileInput,
  UserListQuery,
  UserListResponse,
  VerificationStatus,
  UserProfile,
  UserSummary,
} from "./user.interface.js";
import { UserModel } from "./user.model.js";
import { syncOperatorDoctorProfile } from "../doctor/doctor.service.js";
import { DoctorModel } from "../doctor/doctor.model.js";

async function getVerificationStatus(
  userId: string,
  role: UserProfile["role"],
): Promise<VerificationStatus> {
  if (role !== "OPERATOR") return "NOT_SUBMITTED";
  const doctor = await DoctorModel.findOne({ userId })
    .select("verificationStatus")
    .lean();
  if (!doctor) return "NOT_SUBMITTED";
  return doctor.verificationStatus || "PENDING";
}

function toUserProfile(user: {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  role: UserProfile["role"];
  image?: string | null;
  city?: string;
  clinicAffiliation?: string;
  emailVerified: boolean;
  phoneNumber?: string;
  dateOfBirth?: string;
  age?: UserProfile["age"];
  gender?: UserProfile["gender"];
  bloodGroup?: UserProfile["bloodGroup"];
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  emergencyContactRelation?: string;
  homeAddress?: string;
  height?: string;
  weight?: string;
  knownAllergies?: string;
  chronicConditions?: string;
  currentMedications?: string;
  pastSurgeries?: string;
  notificationPreferences?: UserProfile["notificationPreferences"];
  bio?: string;
  medicalRegistrationNumber?: string;
  bmdcCertificateUrl?: string | null;
  specialty?: string;
  degrees?: string;
  yearsExperience?: number | null;
  defaultConsultationFee?: number | null;
  languagesSpoken?: string;
  professionalLinks?: UserProfile["professionalLinks"];
  videoIntroUrl?: string;
  accessibilityPreferences?: UserProfile["accessibilityPreferences"];
}, verificationStatus: VerificationStatus): UserProfile {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    image: user.image ?? null,
    city: user.city ?? "",
    clinicAffiliation: user.clinicAffiliation || null,
    emailVerified: user.emailVerified,
    phoneNumber: user.phoneNumber ?? "",
    dateOfBirth: user.dateOfBirth ?? "",
    age: user.age ?? null,
    gender: user.gender ?? null,
    bloodGroup: user.bloodGroup ?? null,
    emergencyContactName: user.emergencyContactName ?? "",
    emergencyContactPhone: user.emergencyContactPhone ?? "",
    emergencyContactRelation: user.emergencyContactRelation ?? "",
    homeAddress: user.homeAddress ?? "",
    height: user.height ?? "",
    weight: user.weight ?? "",
    knownAllergies: user.knownAllergies ?? "",
    chronicConditions: user.chronicConditions ?? "",
    currentMedications: user.currentMedications ?? "",
    pastSurgeries: user.pastSurgeries ?? "",
    notificationPreferences: {
      emailAppointmentReminders:
        user.notificationPreferences?.emailAppointmentReminders ?? true,
      smsAlerts: user.notificationPreferences?.smsAlerts ?? false,
      telehealthUpdates:
        user.notificationPreferences?.telehealthUpdates ?? true,
    },
    bio: user.bio ?? "",
    medicalRegistrationNumber: user.medicalRegistrationNumber ?? "",
    bmdcCertificateUrl: user.bmdcCertificateUrl ?? "",
    specialty: user.specialty ?? "",
    degrees: user.degrees ?? "",
    yearsExperience: user.yearsExperience ?? null,
    defaultConsultationFee: user.defaultConsultationFee ?? null,
    languagesSpoken: user.languagesSpoken ?? "",
    professionalLinks: {
      linkedin: user.professionalLinks?.linkedin ?? "",
      researchGate: user.professionalLinks?.researchGate ?? "",
      website: user.professionalLinks?.website ?? "",
    },
    videoIntroUrl: user.videoIntroUrl ?? "",
    verificationStatus,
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
  banned?: boolean;
}): UserSummary {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    image: user.image ?? null,
    clinicAffiliation: user.clinicAffiliation || null,
    emailVerified: user.emailVerified,
    isSuspended: user.banned === true,
  };
}

export async function getUserProfile(userId: string) {
  const user = await UserModel.findById(userId).lean();
  if (!user || user.banned) {
    throw new AppError("User not found.", 404);
  }
  return toUserProfile(user, await getVerificationStatus(userId, user.role));
}

export async function updateUserProfile(
  userId: string,
  role: UserProfile["role"],
  input: UpdateUserProfileInput,
) {
  const operatorFields: (keyof UpdateUserProfileInput)[] = [
    "city",
    "clinicAffiliation",
    "bio",
    "medicalRegistrationNumber",
    "bmdcCertificateUrl",
    "specialty",
    "degrees",
    "yearsExperience",
    "defaultConsultationFee",
    "languagesSpoken",
    "professionalLinks",
    "videoIntroUrl",
  ];
  const patientFields: (keyof UpdateUserProfileInput)[] = [
    "dateOfBirth",
    "age",
    "gender",
    "bloodGroup",
    "emergencyContactName",
    "emergencyContactPhone",
    "emergencyContactRelation",
    "homeAddress",
    "height",
    "weight",
    "knownAllergies",
    "chronicConditions",
    "currentMedications",
    "pastSurgeries",
    "notificationPreferences",
  ];
  const sharedFields: (keyof UpdateUserProfileInput)[] = [
    "phoneNumber",
    "accessibilityPreferences",
  ];
  const roleRestrictedFields =
    role === "PATIENT"
      ? operatorFields
      : role === "OPERATOR"
        ? patientFields
        : [...operatorFields, ...patientFields, ...sharedFields];
  if (roleRestrictedFields.some((field) => input[field] !== undefined)) {
    throw new AppError("These profile fields are not editable for your role.", 403);
  }

  const update: UpdateUserProfileInput = {};
  for (const field of [
    "name",
    "image",
    ...sharedFields,
    ...operatorFields,
    ...patientFields,
  ] as const) {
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
      "name",
      "image",
      "phoneNumber",
      "medicalRegistrationNumber",
      "specialty",
      "degrees",
      "defaultConsultationFee",
    ] as const;
    const verificationDetailsChanged = verificationFields.some((field) => {
      if (input[field] === undefined) return false;
      const previousValue = previousUser?.[field];
      const nextValue = user[field];
      return String(previousValue ?? "").trim() !== String(nextValue ?? "").trim();
    });
    await syncOperatorDoctorProfile(user, verificationDetailsChanged);
  }

  return toUserProfile(user, await getVerificationStatus(userId, role));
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
