import { AppError } from "../../utils/AppError.js";
import { DoctorModel } from "../doctor/doctor.model.js";
import type { CreateDepartmentInput } from "./department.interface.js";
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
  const slug =
    input.slug ||
    input.name
      .normalize("NFKD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
  if (!slug) throw new AppError("A valid department slug is required.", 400);

  try {
    return await DepartmentModel.create({ ...input, slug });
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError("A department with this name or slug already exists.", 409);
    }
    throw error;
  }
}
