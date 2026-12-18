import { AppError } from "../../utils/AppError.js";
import type {
  UpdateUserProfileInput,
  UserListQuery,
  UserListResponse,
  UserProfile,
} from "./user.interface.js";
import { UserModel } from "./user.model.js";

function toUserProfile(user: {
  _id: string;
  name: string;
  email: string;
  role: UserProfile["role"];
  image?: string | null;
  clinicAffiliation?: string;
  emailVerified: boolean;
}): UserProfile {
  return {
    id: user._id,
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
  if (input.clinicAffiliation !== undefined && role !== "OPERATOR") {
    throw new AppError("Only operators can update a clinic affiliation.", 403);
  }

  const update: UpdateUserProfileInput = {
    name: input.name,
    image: input.image,
  };
  if (role === "OPERATOR" && input.clinicAffiliation !== undefined) {
    update.clinicAffiliation = input.clinicAffiliation;
  }

  const user = await UserModel.findOneAndUpdate(
    { _id: userId, banned: { $ne: true } },
    { $set: update },
    { new: true, runValidators: true },
  ).lean();
  if (!user) {
    throw new AppError("User not found.", 404);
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
    users: users.map(toUserProfile),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
    },
  };
}
