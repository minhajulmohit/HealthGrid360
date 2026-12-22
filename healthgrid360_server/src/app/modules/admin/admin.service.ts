import mongoose from "mongoose";
import { DepartmentModel } from "../department/department.model.js";
import { UserModel } from "../user/user.model.js";
import type { UserRole } from "../../interfaces/auth.js";
import type { UserSummary } from "../user/user.interface.js";
import { AppointmentModel } from "../appointment/appointment.model.js";
import { DoctorModel } from "../doctor/doctor.model.js";
import { PaymentModel } from "../payment/payment.model.js";
import { AppError } from "../../utils/AppError.js";
import type {
  AdminPlatformSettings,
  AdminProfileUpdate,
  AdminDateRange,
  AdminListQuery,
  AdminUserDirectoryQuery,
  AdminTransactionList,
} from "./admin.interface.js";
import { AdminSettingsModel } from "./admin-settings.model.js";

const DEFAULT_ADMIN_SETTINGS: AdminPlatformSettings = {
  maintenanceMode: false,
};

function getAdminSettings(
  settings?: Partial<AdminPlatformSettings> | null,
): AdminPlatformSettings {
  return {
    maintenanceMode:
      settings?.maintenanceMode ?? DEFAULT_ADMIN_SETTINGS.maintenanceMode,
  };
}

function toAdminProfile(
  user: {
    name: string;
    email: string;
    image?: string | null;
    phoneNumber?: string;
    officeLocation?: string;
    department?: string;
  },
  settings?: Partial<AdminPlatformSettings> | null,
) {
  return {
    name: user.name,
    email: user.email,
    image: user.image ?? null,
    phoneNumber: user.phoneNumber ?? "",
    officeLocation: user.officeLocation ?? "",
    department: user.department ?? "",
    settings: getAdminSettings(settings),
  };
}

export async function getAdminProfile(userId: string) {
  const [user, settings] = await Promise.all([
    UserModel.findOne({
      _id: userId,
      role: "ADMIN",
      banned: { $ne: true },
    })
      .select("name email image phoneNumber officeLocation department")
      .lean(),
    AdminSettingsModel.findById("platform").lean(),
  ]);
  if (!user) throw new AppError("Admin profile not found.", 404);
  return toAdminProfile(user, settings);
}

export async function updateAdminProfile(
  userId: string,
  input: AdminProfileUpdate,
) {
  const query = {
    _id: userId,
    role: "ADMIN",
    banned: { $ne: true },
  };
  const currentUser = await UserModel.findOne(query)
    .select("name email image phoneNumber officeLocation department")
    .lean();
  if (!currentUser) throw new AppError("Admin profile not found.", 404);

  const userUpdate: Record<string, string | null> = {};
  if (input.name !== undefined) userUpdate.name = input.name;
  if (input.image !== undefined) userUpdate.image = input.image;
  if (input.phoneNumber !== undefined) {
    userUpdate.phoneNumber = input.phoneNumber;
  }
  if (input.officeLocation !== undefined) {
    userUpdate.officeLocation = input.officeLocation;
  }
  if (input.department !== undefined) userUpdate.department = input.department;

  const user =
    Object.keys(userUpdate).length > 0
      ? await UserModel.findOneAndUpdate(query, { $set: userUpdate }, {
          new: true,
          runValidators: true,
        })
          .select("name email image phoneNumber officeLocation department")
          .lean()
      : currentUser;
  if (!user) throw new AppError("Admin profile not found.", 404);

  const savedSettings = input.settings
    ? await AdminSettingsModel.findByIdAndUpdate(
        "platform",
        { $set: input.settings },
        { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
      ).lean()
    : await AdminSettingsModel.findById("platform").lean();

  return toAdminProfile(user, savedSettings);
}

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
        { location: expression },
        { clinicAffiliation: expression },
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

export async function listAdminUsers(
  query: AdminUserDirectoryQuery,
): Promise<{
  users: UserSummary[];
  pagination: { page: number; limit: number; total: number; pages: number };
}> {
  const filter: Record<string, unknown> = {};
  if (query.role !== "ALL") filter.role = query.role;
  if (query.search) {
    const expression = new RegExp(escapeRegex(query.search), "i");
    filter.$or = [
      { name: expression },
      { email: expression },
      { phoneNumber: expression },
    ];
  }

  const [users, total] = await Promise.all([
    UserModel.find(filter)
      .select("name email role image clinicAffiliation emailVerified banned")
      .sort({ name: 1, _id: 1 })
      .skip((query.page - 1) * query.limit)
      .limit(query.limit)
      .lean(),
    UserModel.countDocuments(filter),
  ]);

  return {
    users: users.map((user) => ({
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      image: user.image ?? null,
      clinicAffiliation: user.clinicAffiliation ?? null,
      emailVerified: user.emailVerified,
      isSuspended: user.banned === true,
    })),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
    },
  };
}

export async function updateAdminUserRole(id: string, role: UserRole) {
  const user = await UserModel.findByIdAndUpdate(
    id,
    { $set: { role } },
    { new: true, runValidators: true },
  )
    .select("name email role image clinicAffiliation emailVerified banned")
    .lean();
  if (!user) throw new AppError("User not found.", 404);

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    image: user.image ?? null,
    clinicAffiliation: user.clinicAffiliation ?? null,
    emailVerified: user.emailVerified,
    isSuspended: user.banned === true,
  } satisfies UserSummary;
}

export async function updateAdminUserSuspension(id: string, isSuspended: boolean) {
  const user = await UserModel.findByIdAndUpdate(
    id,
    { $set: { banned: isSuspended } },
    { new: true, runValidators: true },
  )
    .select("name email role image clinicAffiliation emailVerified banned")
    .lean();
  if (!user) throw new AppError("User not found.", 404);

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    image: user.image ?? null,
    clinicAffiliation: user.clinicAffiliation ?? null,
    emailVerified: user.emailVerified,
    isSuspended: user.banned === true,
  } satisfies UserSummary;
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
  const now = new Date();
  const trendStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1),
  );
  const [
    totalUsers,
    patients,
    doctorUserIds,
    doctors,
    verifiedDoctors,
    statuses,
    revenue,
    revenueByProvider,
    monthlyRevenue,
    specialtyDistribution,
    topDoctorAppointments,
  ] =
    await Promise.all([
      UserModel.countDocuments({ banned: { $ne: true } }),
      UserModel.countDocuments({ role: "PATIENT", banned: { $ne: true } }),
      DoctorModel.distinct("userId"),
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
      PaymentModel.aggregate([
        { $match: { ...dateFilter, status: "PAID" } },
        {
          $group: {
            _id: { provider: "$provider", currency: "$currency" },
            total: { $sum: "$amount" },
            transactions: { $sum: 1 },
          },
        },
        { $sort: { "_id.provider": 1, "_id.currency": 1 } },
      ]),
      PaymentModel.aggregate([
        {
          $match: {
            createdAt: { $gte: trendStart },
            status: "PAID",
          },
        },
        {
          $group: {
            _id: {
              year: { $year: "$createdAt" },
              month: { $month: "$createdAt" },
              currency: "$currency",
            },
            total: { $sum: "$amount" },
          },
        },
        { $sort: { "_id.year": 1, "_id.month": 1, "_id.currency": 1 } },
      ]),
      AppointmentModel.aggregate([
        { $match: appointmentFilter },
        {
          $group: {
            _id: "$doctorId",
            consultations: { $sum: 1 },
          },
        },
        {
          $lookup: {
            from: DoctorModel.collection.name,
            localField: "_id",
            foreignField: "userId",
            as: "doctor",
          },
        },
        { $unwind: "$doctor" },
        {
          $lookup: {
            from: DepartmentModel.collection.name,
            localField: "doctor.departmentId",
            foreignField: "_id",
            as: "department",
          },
        },
        { $unwind: "$department" },
        {
          $group: {
            _id: "$department.name",
            consultations: { $sum: "$consultations" },
          },
        },
        { $sort: { consultations: -1, _id: 1 } },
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

  const [doctorOperators, admins] = await Promise.all([
    UserModel.countDocuments({
      banned: { $ne: true },
      $or: [
        { role: "OPERATOR" },
        {
          _id: {
            $in: doctorUserIds
              .filter((userId): userId is string => mongoose.isValidObjectId(userId))
              .map((userId) => new mongoose.Types.ObjectId(userId)),
          },
        },
      ],
    }),
    UserModel.countDocuments({ role: "ADMIN", banned: { $ne: true } }),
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
      doctorOperators,
      admins,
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
        currency: item._id || "USD",
        total: item.total,
        transactions: item.transactions,
      }),
    ),
    revenueByProvider: revenueByProvider.map(
      (item: {
        _id: { provider: string; currency: string };
        total: number;
        transactions: number;
      }) => ({
        provider: item._id.provider,
        currency: item._id.currency || "USD",
        total: Math.round(item.total * 100) / 100,
        transactions: item.transactions,
      }),
    ),
    monthlyRevenue: monthlyRevenue.map(
      (item: {
        _id: { year: number; month: number; currency: string };
        total: number;
      }) => ({
        month: `${item._id.year}-${String(item._id.month).padStart(2, "0")}`,
        currency: item._id.currency || "USD",
        total: Math.round(item.total * 100) / 100,
      }),
    ),
    specialtyDistribution: specialtyDistribution.map(
      (item: { _id: string; consultations: number }) => ({
        specialty: item._id,
        consultations: item.consultations,
      }),
    ),
    topDoctors,
  };
}

export async function getTransactions(
  query: AdminListQuery & {
    status?: string;
    provider?: string;
    search?: string;
  },
): Promise<AdminTransactionList> {
  const baseDateFilter = getDateFilter(query);
  const filter: Record<string, unknown> = {
    ...baseDateFilter,
    ...(query.provider ? { provider: query.provider } : {}),
  };

  if (query.search) {
    const expression = new RegExp(escapeRegex(query.search), "i");
    const [matchingPatients, matchingDoctors] = await Promise.all([
      UserModel.find({
        $or: [{ email: expression }, { name: expression }],
      })
        .select("_id")
        .lean(),
      DoctorModel.find({ name: expression }).select("userId").lean(),
    ]);
    const patientIds = matchingPatients.map((user) => user._id.toString());
    const doctorIds = matchingDoctors.map((doctor) => doctor.userId);
    const matchingAppointments = doctorIds.length
      ? await AppointmentModel.find({ doctorId: { $in: doctorIds } })
          .select("_id")
          .lean()
      : [];
    filter.$or = [
      { providerTransactionId: expression },
      ...(patientIds.length > 0 ? [{ patientId: { $in: patientIds } }] : []),
      ...(matchingAppointments.length > 0
        ? [
            {
              appointmentId: {
                $in: matchingAppointments.map((appointment) =>
                  String(appointment._id),
                ),
              },
            },
          ]
        : []),
    ];
  }

  const allPayments = await PaymentModel.find(filter).sort({ createdAt: -1 }).lean();
  const byAppointment = new Map<string, (typeof allPayments)[number]>();
  for (const payment of allPayments) {
    const current = byAppointment.get(payment.appointmentId);
    if (!current) {
      byAppointment.set(payment.appointmentId, payment);
      continue;
    }
    if (current.status !== "PAID" && payment.status === "PAID") {
      byAppointment.set(payment.appointmentId, payment);
    }
  }
  let uniquePayments = [...byAppointment.values()];
  if (query.status) {
    uniquePayments =
      query.status === "UNPAID"
        ? uniquePayments.filter(
            (payment) =>
              payment.status === "UNPAID" || payment.status === "PENDING",
          )
        : uniquePayments.filter((payment) => payment.status === query.status);
  }
  uniquePayments.sort(
    (left, right) =>
      new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
  );
  const total = uniquePayments.length;
  const payments = uniquePayments.slice(
    (query.page - 1) * query.limit,
    query.page * query.limit,
  );

  const totalTransactions = uniquePayments.length;
  const paidCount = uniquePayments.filter(
    (payment) => payment.status === "PAID",
  ).length;
  const unpaidCount = uniquePayments.filter(
    (payment) =>
      payment.status === "UNPAID" || payment.status === "PENDING",
  ).length;
  const failedCount = uniquePayments.filter(
    (payment) => payment.status === "FAILED",
  ).length;
  const stripeCount = uniquePayments.filter(
    (payment) => payment.provider === "stripe",
  ).length;

  const [volumeByCurrencyAgg, volumeByProviderAgg] = await Promise.all([
    PaymentModel.aggregate([
      { $match: { ...baseDateFilter, status: "PAID" } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$appointmentId",
          payment: { $first: "$$ROOT" },
        },
      },
      { $replaceRoot: { newRoot: "$payment" } },
      {
        $group: {
          _id: "$currency",
          total: { $sum: "$amount" },
          transactions: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]),
    PaymentModel.aggregate([
      { $match: { ...baseDateFilter, status: "PAID" } },
      { $sort: { createdAt: -1 } },
      {
        $group: {
          _id: "$appointmentId",
          payment: { $first: "$$ROOT" },
        },
      },
      { $replaceRoot: { newRoot: "$payment" } },
      {
        $group: {
          _id: { provider: "$provider", currency: "$currency" },
          total: { $sum: "$amount" },
          transactions: { $sum: 1 },
        },
      },
      { $sort: { "_id.provider": 1, "_id.currency": 1 } },
    ]),
  ]);

  const patientIds = [
    ...new Set(
      payments
        .map((payment) => payment.patientId)
        .filter((id): id is string => Boolean(id) && mongoose.isValidObjectId(id)),
    ),
  ];
  const appointmentIds = [
    ...new Set(
      payments
        .map((payment) => String(payment.appointmentId))
        .filter((id) => mongoose.isValidObjectId(id)),
    ),
  ];

  const [patients, appointments] = await Promise.all([
    patientIds.length > 0
      ? UserModel.find({ _id: { $in: patientIds } })
          .select("_id name email image")
          .lean()
      : Promise.resolve([]),
    appointmentIds.length > 0
      ? AppointmentModel.find({ _id: { $in: appointmentIds } })
          .select("_id doctorId doctorName date mode")
          .lean()
      : Promise.resolve([]),
  ]);

  const doctorIds = [
    ...new Set(appointments.map((appointment) => appointment.doctorId)),
  ];
  const [doctors, doctorUsers] = await Promise.all([
    doctorIds.length > 0
      ? DoctorModel.find({ userId: { $in: doctorIds } })
          .select("userId name avatarUrl bmdcNumber departmentId")
          .lean()
      : Promise.resolve([]),
    doctorIds.length > 0
      ? UserModel.find({ _id: { $in: doctorIds } })
          .select("_id email image")
          .lean()
      : Promise.resolve([]),
  ]);
  const departmentIds = [
    ...new Set(doctors.map((doctor) => doctor.departmentId.toString())),
  ];
  const departments =
    departmentIds.length > 0
      ? await DepartmentModel.find({ _id: { $in: departmentIds } })
          .select("_id name")
          .lean()
      : [];

  const patientsById = new Map(
    patients.map((patient) => [patient._id.toString(), patient]),
  );
  const appointmentsById = new Map(
    appointments.map((appointment) => [String(appointment._id), appointment]),
  );
  const doctorsById = new Map(
    doctors.map((doctor) => [doctor.userId, doctor]),
  );
  const doctorUsersById = new Map(
    doctorUsers.map((user) => [user._id.toString(), user]),
  );
  const departmentsById = new Map(
    departments.map((department) => [department._id.toString(), department]),
  );

  const totalVolumeByCurrency = volumeByCurrencyAgg.map(
    (item: { _id: string; total: number; transactions: number }) => ({
      currency: item._id || "USD",
      total: Math.round(item.total * 100) / 100,
      transactions: item.transactions,
    }),
  );
  const revenueByProvider = volumeByProviderAgg.map(
    (item: {
      _id: { provider: string; currency: string };
      total: number;
      transactions: number;
    }) => ({
      provider: item._id.provider,
      currency: item._id.currency || "USD",
      total: Math.round(item.total * 100) / 100,
      transactions: item.transactions,
    }),
  );
  const usdEntry = totalVolumeByCurrency.find((entry) => entry.currency === "USD");

  return {
    transactions: payments.map((payment) => {
      const patient = patientsById.get(payment.patientId);
      const appointment = appointmentsById.get(String(payment.appointmentId));
      const doctor = appointment
        ? doctorsById.get(appointment.doctorId)
        : undefined;
      const doctorUser = appointment
        ? doctorUsersById.get(appointment.doctorId)
        : undefined;
      const department = doctor
        ? departmentsById.get(doctor.departmentId.toString())
        : undefined;

      return {
        id: String(payment._id),
        appointmentId: String(payment.appointmentId),
        transactionId: payment.providerTransactionId,
        amount: payment.amount,
        currency: payment.currency,
        status: payment.status,
        provider: payment.provider,
        createdAt: payment.createdAt,
        appointmentDate: appointment?.date ?? null,
        mode: appointment?.mode ?? null,
        patient: patient
          ? {
              id: patient._id.toString(),
              name: patient.name,
              email: patient.email,
              image: patient.image ?? null,
            }
          : null,
        doctor: appointment
          ? {
              name: doctor?.name || appointment.doctorName || "Specialist",
              email: doctorUser?.email ?? null,
              image: doctor?.avatarUrl ?? doctorUser?.image ?? null,
              bmdcNumber: doctor?.bmdcNumber ?? null,
              specialty: department?.name ?? null,
            }
          : null,
      };
    }),
    summary: {
      totalRevenueUsd: usdEntry?.total ?? 0,
      totalVolumeByCurrency,
      revenueByProvider,
      totalTransactions,
      paidCount,
      unpaidCount,
      failedCount,
      stripeCount,
    },
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      pages: Math.ceil(total / query.limit),
    },
  };
}
