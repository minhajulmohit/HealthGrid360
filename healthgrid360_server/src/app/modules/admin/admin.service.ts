import { UserModel } from "../user/user.model.js";
import { AppointmentModel } from "../appointment/appointment.model.js";
import { DoctorModel } from "../doctor/doctor.model.js";
import { PaymentModel } from "../payment/payment.model.js";
import type {
  AdminDateRange,
  AdminListQuery,
  AdminTransactionList,
} from "./admin.interface.js";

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
      DoctorModel.countDocuments({ isVerified: true }),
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
