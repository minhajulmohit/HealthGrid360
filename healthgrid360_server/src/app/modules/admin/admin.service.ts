import mongoose from "mongoose";
import { DepartmentModel } from "../department/department.model.js";
import { UserModel } from "../user/user.model.js";
import { AppointmentModel } from "../appointment/appointment.model.js";
import { DoctorModel } from "../doctor/doctor.model.js";
import { PaymentModel } from "../payment/payment.model.js";
import type {
  AdminDateRange,
  AdminListQuery,
  AdminTransactionList,
} from "./admin.interface.js";

type DoctorDirectoryQuery = {
  search?: string;
  department?: string;
  status: "ALL" | "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  page: number;
  limit: number;
};

function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function listAdminDoctors(query: DoctorDirectoryQuery) {
  const filter: Record<string, unknown> = {};
  const clauses: Record<string, unknown>[] = [];
  if (query.status === "PENDING") {
    clauses.push(
      {
        $or: [
          { verificationStatus: "PENDING" },
          { verificationStatus: { $exists: false } },
        ],
      },
      { isSuspended: { $ne: true } },
    );
  } else if (query.status === "APPROVED") {
    clauses.push(
      { verificationStatus: "APPROVED" },
      { isSuspended: { $ne: true } },
    );
  } else if (query.status === "REJECTED") {
    clauses.push(
      { verificationStatus: "REJECTED" },
      { isSuspended: { $ne: true } },
    );
  } else if (query.status === "SUSPENDED") {
    clauses.push({ isSuspended: true });
  }

  if (query.department) {
    const department = await DepartmentModel.findOne({
      isActive: true,
      $or: [
        { slug: query.department },
        ...(mongoose.Types.ObjectId.isValid(query.department)
          ? [{ _id: new mongoose.Types.ObjectId(query.department) }]
          : []),
      ],
    })
      .select("_id")
      .lean();
    filter.departmentId = department?._id ?? null;
  }

  if (query.search) {
    const expression = new RegExp(escapeRegex(query.search), "i");
    const matchingUsers = await UserModel.find({
      $or: [{ email: expression }, { phoneNumber: expression }],
    })
      .select("_id")
      .lean();
    clauses.push({
      $or: [
        { name: expression },
        { bmdcNumber: expression },
        { userId: { $in: matchingUsers.map((user) => user._id.toString()) } },
      ],
    });
  }
  if (clauses.length > 0) filter.$and = clauses;

  const [doctors, total, pendingVerifications, verifiedActive, suspended, registered] =
    await Promise.all([
      DoctorModel.find(filter)
        .populate("departmentId", "name slug")
        .sort({ createdAt: -1 })
        .skip((query.page - 1) * query.limit)
        .limit(query.limit)
        .lean(),
      DoctorModel.countDocuments(filter),
      DoctorModel.countDocuments({
        $or: [
          { verificationStatus: "PENDING" },
          { verificationStatus: { $exists: false } },
        ],
        isSuspended: { $ne: true },
      }),
      DoctorModel.countDocuments({
        isSuspended: { $ne: true },
        verificationStatus: "APPROVED",
      }),
      DoctorModel.countDocuments({ isSuspended: true }),
      DoctorModel.countDocuments({}),
    ]);

  const users = await UserModel.find({
    _id: { $in: doctors.map((doctor) => doctor.userId) },
  })
    .select("email phoneNumber image")
    .lean();
  const userById = new Map(users.map((user) => [user._id.toString(), user]));

  return {
    doctors: doctors.map((doctor) => {
      const user = userById.get(doctor.userId);
      return {
        ...doctor,
        email: user?.email ?? null,
        phoneNumber: user?.phoneNumber ?? null,
        avatarUrl: doctor.avatarUrl || user?.image || null,
        bmdcCertificateUrl: doctor.bmdcCertificateUrl ?? null,
        isSuspended: doctor.isSuspended === true,
        verificationStatus: doctor.verificationStatus || "PENDING",
      };
    }),
    stats: {
      pendingVerifications,
      verifiedActive,
      suspended,
      registered,
    },
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
    },
  };
}

function getDateFilter(range: AdminDateRange) {
  if (!range.fromDate && !range.toDate) return {};
  const createdAt: { $gte?: Date; $lte?: Date } = {};
  if (range.fromDate) createdAt.$gte = new Date(`${range.fromDate}T00:00:00.000Z`);
  if (range.toDate) createdAt.$lte = new Date(`${range.toDate}T23:59:59.999Z`);
  return { createdAt };
}

export async function getAnalytics(range: AdminDateRange) {
  const dateFilter = getDateFilter(range);
  const appointmentFilter = dateFilter;
  const [totalUsers, patients, operators, doctors, verifiedDoctors, statuses, revenue, topDoctorAppointments] =
    await Promise.all([
      UserModel.countDocuments({ banned: { $ne: true } }),
      UserModel.countDocuments({ role: "PATIENT", banned: { $ne: true } }),
      UserModel.countDocuments({ role: "OPERATOR", banned: { $ne: true } }),
      DoctorModel.countDocuments({}),
      DoctorModel.countDocuments({
        isSuspended: { $ne: true },
        verificationStatus: "APPROVED",
      }),
      AppointmentModel.aggregate([
        { $match: appointmentFilter },
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      PaymentModel.aggregate([
        { $match: { ...dateFilter, status: "PAID" } },
        {
          $group: {
            _id: "$currency",
            total: { $sum: "$amount" },
            transactions: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      AppointmentModel.aggregate([
        { $match: appointmentFilter },
        {
          $group: {
            _id: "$doctorId",
            appointments: { $sum: 1 },
          },
        },
        { $sort: { appointments: -1 } },
        { $limit: 5 },
      ]),
    ]);

  const topDoctors = await Promise.all(
    topDoctorAppointments.map(async (item) => {
      const doctor = await DoctorModel.findOne({ userId: String(item._id) })
        .select({ name: 1 })
        .lean();
      return {
        doctorId: String(item._id),
        doctorName: doctor?.name || "Specialist",
        appointments: item.appointments as number,
      };
    }),
  );

  return {
    users: {
      total: totalUsers,
      patients,
      operators,
    },
    doctors: {
      total: doctors,
      verified: verifiedDoctors,
      pendingVerification: Math.max(doctors - verifiedDoctors, 0),
    },
    appointments: {
      total: statuses.reduce(
        (total: number, item: { count: number }) => total + item.count,
        0,
      ),
      byStatus: Object.fromEntries(
        statuses.map((item: { _id: string; count: number }) => [
          item._id,
          item.count,
        ]),
      ),
    },
    revenue: revenue.map(
      (item: { _id: string; total: number; transactions: number }) => ({
        currency: item._id || "BDT",
        total: item.total,
        transactions: item.transactions,
      }),
    ),
    topDoctors,
  };
}

export async function getTransactions(
  query: AdminListQuery & { status?: string },
): Promise<AdminTransactionList> {
  const filter = {
    ...getDateFilter(query),
    ...(query.status ? { status: query.status } : {}),
  };
  const [payments, total] = await Promise.all([
    PaymentModel.find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    PaymentModel.countDocuments(filter),
  ]);

  return {
    transactions: payments.map((payment) => ({
      id: String(payment._id),
      appointmentId: String(payment.appointmentId),
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      provider: payment.provider,
      createdAt: payment.createdAt,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
    },
  };
}
