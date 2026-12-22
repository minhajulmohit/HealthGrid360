import { AppError } from "../../utils/AppError.js";
import { DoctorModel } from "../doctor/doctor.model.js";
import type {
  CreateDepartmentInput,
  UpdateDepartmentInput,
} from "./department.interface.js";
import { DepartmentModel } from "./department.model.js";

const defaultDepartments = [
  { name: "Cardiology", slug: "cardiology" },
  { name: "Dermatology", slug: "dermatology" },
  { name: "Endocrinology", slug: "endocrinology" },
  { name: "Emergency Medicine", slug: "emergency-medicine" },
  { name: "Family Medicine", slug: "family-medicine" },
  { name: "Gastroenterology", slug: "gastroenterology" },
  { name: "General Medicine", slug: "general-medicine" },
  { name: "Hematology", slug: "hematology" },
  { name: "Infectious Disease", slug: "infectious-disease" },
  { name: "Nephrology", slug: "nephrology" },
  { name: "Neurology", slug: "neurology" },
  { name: "Neurosurgery", slug: "neurosurgery" },
  { name: "Obstetrics & Gynecology", slug: "obstetrics-gynecology" },
  { name: "Oncology", slug: "oncology" },
  { name: "Ophthalmology", slug: "ophthalmology" },
  { name: "Orthopedics", slug: "orthopedics" },
  { name: "Otolaryngology (ENT)", slug: "otolaryngology-ent" },
  { name: "Pediatrics", slug: "pediatrics" },
  { name: "Psychiatry", slug: "psychiatry" },
  { name: "Pulmonology", slug: "pulmonology" },
  { name: "Radiology", slug: "radiology" },
  { name: "Rheumatology", slug: "rheumatology" },
  { name: "Urology", slug: "urology" },
];

function isDuplicateKeyError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  );
}

function slugify(name: string): string {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function toDepartmentSummary(department: {
  _id: unknown;
  name: string;
  slug: string;
  description?: string;
  icon?: string;
  isActive: boolean;
}) {
  return {
    _id: String(department._id),
    name: department.name,
    slug: department.slug,
    description: department.description ?? "",
    icon: department.icon ?? "",
    isActive: department.isActive,
  };
}

async function ensureDefaultDepartments(): Promise<void> {
  try {
    await DepartmentModel.bulkWrite(
      defaultDepartments.map((department) => ({
        updateOne: {
          filter: { slug: department.slug },
          update: {
            $setOnInsert: { ...department, isActive: true },
          },
          upsert: true,
        },
      })),
      { ordered: false },
    );
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;
    const existingDefaults = await DepartmentModel.countDocuments({
      slug: { $in: defaultDepartments.map(({ slug }) => slug) },
    });
    if (existingDefaults < defaultDepartments.length) {
      throw error;
    }
  }
}

export async function listDepartments() {
  await ensureDefaultDepartments();
  const [departments, counts] = await Promise.all([
    DepartmentModel.find({ isActive: true }).sort({ name: 1 }).lean(),
    DoctorModel.aggregate<{ _id: string; doctorCount: number }>([
      {
        $match: {
          isSuspended: { $ne: true },
          verificationStatus: "APPROVED",
          isVerified: true,
        },
      },
      { $group: { _id: "$departmentId", doctorCount: { $sum: 1 } } },
    ]),
  ]);
  const doctorCounts = new Map(
    counts.map((entry) => [String(entry._id), entry.doctorCount]),
  );
  return departments.map((department) => ({
    ...department,
    doctorCount: doctorCounts.get(String(department._id)) || 0,
  }));
}

export async function createDepartment(input: CreateDepartmentInput) {
  const slug = input.slug || slugify(input.name);
  if (!slug) throw new AppError("A valid department slug is required.", 400);

  try {
    return await DepartmentModel.create({ ...input, slug });
  } catch (error) {
    if (!isDuplicateKeyError(error)) throw error;

    const inactiveDepartment = await DepartmentModel.findOne({
      slug,
      isActive: false,
    });
    if (inactiveDepartment) {
      return DepartmentModel.findByIdAndUpdate(
        inactiveDepartment._id,
        {
          $set: {
            name: input.name,
            description: input.description,
            icon: input.icon,
            isActive: true,
          },
        },
        { new: true, runValidators: true },
      ).lean();
    }

    throw new AppError("A department with this name or slug already exists.", 409);
  }
}

export async function updateDepartment(
  id: string,
  input: UpdateDepartmentInput,
) {
  const existing = await DepartmentModel.findOne({
    _id: id,
    isActive: true,
  }).lean();
  if (!existing) throw new AppError("Department not found.", 404);

  const update: Record<string, string> = {};
  if (input.name !== undefined) update.name = input.name;
  if (input.slug !== undefined && input.slug !== existing.slug) {
    update.slug = input.slug;
  }
  if (input.description !== undefined) update.description = input.description;
  if (input.icon !== undefined) update.icon = input.icon;

  if (Object.keys(update).length === 0) {
    return toDepartmentSummary({
      ...existing,
      _id: existing._id,
    });
  }

  try {
    const department = await DepartmentModel.findByIdAndUpdate(
      id,
      { $set: update },
      { new: true, runValidators: true },
    ).lean();
    if (!department) throw new AppError("Department not found.", 404);
    return toDepartmentSummary({ ...department, _id: department._id });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(
        "A department with this name or slug already exists.",
        409,
      );
    }
    throw error;
  }
}

export async function deactivateDepartment(id: string) {
  const existing = await DepartmentModel.findOne({
    _id: id,
    isActive: true,
  }).lean();
  if (!existing) throw new AppError("Department not found.", 404);

  const assignedDoctors = await DoctorModel.countDocuments({
    departmentId: existing._id,
    isSuspended: { $ne: true },
    verificationStatus: "APPROVED",
    isVerified: true,
  });
  if (assignedDoctors > 0) {
    throw new AppError(
      `Cannot delete ${existing.name}: ${assignedDoctors} specialist${
        assignedDoctors === 1 ? " is" : "s are"
      } still assigned to it.`,
      409,
    );
  }

  const department = await DepartmentModel.findByIdAndUpdate(
    existing._id,
    { $set: { isActive: false } },
    { new: true },
  ).lean();
  if (!department) throw new AppError("Department not found.", 404);

  return toDepartmentSummary({ ...department, _id: department._id });
}
