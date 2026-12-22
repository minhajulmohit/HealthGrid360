import { AppointmentModel } from "../appointment/appointment.model.js";
import { PaymentModel } from "../payment/payment.model.js";
import { Slot } from "../slot/slot.model.js";
import { UserModel } from "../user/user.model.js";
import { DoctorModel } from "../doctor/doctor.model.js";

type DateRange = { fromDate: string; toDate: string };
type PaymentRecord = {
  _id: unknown;
  appointmentId: string;
  providerTransactionId: string;
  provider: "stripe";
  amount: number;
  currency: string;
  status: "UNPAID" | "PENDING" | "PAID" | "FAILED" | "CANCELLED";
  createdAt: Date;
  mode: "ONLINE" | "IN_PERSON";
  appointmentDate: string;
  startTime: string;
  endTime: string;
  appointmentStatus: string;
  patientId: string;
};

type OperatorAppointmentRecord = {
  patientId: string;
  date: string;
  startTime: string;
  endTime: string;
  fee: number;
  currency: string;
  mode: "ONLINE" | "IN_PERSON";
  status: string;
};

type OperatorCoreAnalytics = {
  appointments: OperatorAppointmentRecord[];
  previousAppointments: Array<{ patientId: string }>;
  appointmentSummary: Array<{
    totalAppointments: number;
    completedConsultations: number;
  }>;
  paidByCurrency: Array<{ currency: string; amount: number }>;
  previousPaidByCurrency: Array<{ currency: string; amount: number }>;
  paidPayments: PaymentRecord[];
  transactions: PaymentRecord[];
  volumeTrend: Array<{ key: string; consultations: number }>;
  revenueTrend: Array<{
    key: string;
    currency: string;
    revenue: number;
  }>;
  doctorRating: Array<{ rating: number; reviewCount: number }>;
};

function getBusinessDate(date: Date) {
  const parts = new Intl.DateTimeFormat("en", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const read = (type: "year" | "month" | "day") =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${read("year")}-${read("month")}-${read("day")}`;
}

function getPreviousRange(range: DateRange): DateRange {
  const start = new Date(`${range.fromDate}T00:00:00.000Z`);
  const end = new Date(`${range.toDate}T00:00:00.000Z`);
  const dayCount =
    Math.floor((end.getTime() - start.getTime()) / 86_400_000) + 1;
  const previousEnd = new Date(start.getTime() - 86_400_000);
  const previousStart = new Date(
    previousEnd.getTime() - (dayCount - 1) * 86_400_000,
  );
  return {
    fromDate: previousStart.toISOString().slice(0, 10),
    toDate: previousEnd.toISOString().slice(0, 10),
  };
}

function getRangeStart(range: DateRange) {
  return new Date(`${range.fromDate}T00:00:00+06:00`);
}

function getRangeEnd(range: DateRange) {
  return new Date(`${range.toDate}T23:59:59.999+06:00`);
}

async function aggregateOperatorCoreAnalytics(
  doctorId: string,
  range: DateRange,
  previousRange: DateRange,
  daily: boolean,
) {
  const currentPaymentMatch = {
    "payments.createdAt": {
      $gte: getRangeStart(range),
      $lte: getRangeEnd(range),
    },
  };
  const previousPaymentMatch = {
    "payments.createdAt": {
      $gte: getRangeStart(previousRange),
      $lte: getRangeEnd(previousRange),
    },
  };
  const appointmentRangeMatch = {
    "appointment.date": { $gte: range.fromDate, $lte: range.toDate },
    "appointment.status": { $ne: "CANCELLED" },
  };

  const result = await DoctorModel.aggregate<OperatorCoreAnalytics>([
    { $match: { userId: doctorId } },
    {
      $lookup: {
        from: AppointmentModel.collection.name,
        localField: "userId",
        foreignField: "doctorId",
        as: "appointment",
      },
    },
    {
      $unwind: { path: "$appointment", preserveNullAndEmptyArrays: true },
    },
    {
      $lookup: {
        from: PaymentModel.collection.name,
        let: {
          appointmentId: { $toString: "$appointment._id" },
        },
        pipeline: [
          {
            $match: {
              $expr: {
                $and: [
                  { $eq: ["$appointmentId", "$$appointmentId"] },
                  { $gte: ["$createdAt", getRangeStart(previousRange)] },
                  { $lte: ["$createdAt", getRangeEnd(range)] },
                ],
              },
            },
          },
          {
            $project: {
              appointmentId: 1,
              providerTransactionId: 1,
              provider: 1,
              amount: 1,
              currency: 1,
              status: 1,
              createdAt: 1,
              patientId: 1,
            },
          },
        ],
        as: "payments",
      },
    },
    {
      $facet: {
        appointments: [
          { $match: appointmentRangeMatch },
          {
            $project: {
              _id: 0,
              patientId: "$appointment.patientId",
              date: "$appointment.date",
              startTime: "$appointment.startTime",
              endTime: "$appointment.endTime",
              fee: "$appointment.fee",
              currency: "$appointment.currency",
              mode: "$appointment.mode",
              status: "$appointment.status",
            },
          },
          { $sort: { date: 1, startTime: 1 } },
        ],
        previousAppointments: [
          {
            $match: {
              "appointment.date": {
                $gte: previousRange.fromDate,
                $lte: previousRange.toDate,
              },
              "appointment.status": { $ne: "CANCELLED" },
            },
          },
          {
            $project: {
              _id: 0,
              patientId: "$appointment.patientId",
            },
          },
        ],
        appointmentSummary: [
          { $match: appointmentRangeMatch },
          {
            $group: {
              _id: null,
              totalAppointments: { $sum: 1 },
              completedConsultations: {
                $sum: {
                  $cond: [
                    { $eq: ["$appointment.status", "COMPLETED"] },
                    1,
                    0,
                  ],
                },
              },
            },
          },
          {
            $project: {
              _id: 0,
              totalAppointments: 1,
              completedConsultations: 1,
            },
          },
        ],
        paidByCurrency: [
          { $unwind: "$payments" },
          { $match: { ...currentPaymentMatch, "payments.status": "PAID" } },
          { $sort: { "payments.createdAt": -1 } },
          {
            $group: {
              _id: "$payments.appointmentId",
              payment: { $first: "$payments" },
            },
          },
          {
            $group: {
              _id: { $toUpper: "$payment.currency" },
              amount: { $sum: "$payment.amount" },
            },
          },
          {
            $project: {
              _id: 0,
              currency: "$_id",
              amount: { $round: ["$amount", 2] },
            },
          },
        ],
        previousPaidByCurrency: [
          { $unwind: "$payments" },
          { $match: { ...previousPaymentMatch, "payments.status": "PAID" } },
          { $sort: { "payments.createdAt": -1 } },
          {
            $group: {
              _id: "$payments.appointmentId",
              payment: { $first: "$payments" },
            },
          },
          {
            $group: {
              _id: { $toUpper: "$payment.currency" },
              amount: { $sum: "$payment.amount" },
            },
          },
          {
            $project: {
              _id: 0,
              currency: "$_id",
              amount: { $round: ["$amount", 2] },
            },
          },
        ],
        paidPayments: [
          { $unwind: "$payments" },
          { $match: { ...currentPaymentMatch, "payments.status": "PAID" } },
          { $sort: { "payments.createdAt": -1 } },
          {
            $group: {
              _id: "$payments.appointmentId",
              payment: { $first: "$$ROOT" },
            },
          },
          { $replaceRoot: { newRoot: "$payment" } },
          { $project: paymentProjection },
        ],
        transactions: [
          { $unwind: "$payments" },
          { $match: currentPaymentMatch },
          {
            $addFields: {
              paidPriority: {
                $cond: [{ $eq: ["$payments.status", "PAID"] }, 1, 0],
              },
            },
          },
          { $sort: { paidPriority: -1, "payments.createdAt": -1 } },
          {
            $group: {
              _id: "$payments.appointmentId",
              payment: { $first: "$$ROOT" },
            },
          },
          { $replaceRoot: { newRoot: "$payment" } },
          { $sort: { "payments.createdAt": -1 } },
          { $limit: 5 },
          { $project: paymentProjection },
        ],
        volumeTrend: [
          { $match: appointmentRangeMatch },
          {
            $group: {
              _id: {
                $substrBytes: ["$appointment.date", 0, daily ? 10 : 7],
              },
              consultations: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              key: "$_id",
              consultations: 1,
            },
          },
          { $sort: { key: 1 } },
        ],
        revenueTrend: [
          { $unwind: "$payments" },
          {
            $match: {
              ...currentPaymentMatch,
              "payments.status": "PAID",
              "payments.currency": "USD",
            },
          },
          { $sort: { "payments.createdAt": -1 } },
          {
            $group: {
              _id: "$payments.appointmentId",
              payment: { $first: "$$ROOT" },
            },
          },
          { $replaceRoot: { newRoot: "$payment" } },
          {
            $group: {
              _id: {
                key: {
                  $dateToString: {
                    format: daily ? "%Y-%m-%d" : "%Y-%m",
                    date: "$payments.createdAt",
                    timezone: "Asia/Dhaka",
                  },
                },
                currency: { $toUpper: "$payments.currency" },
              },
              revenue: { $sum: "$payments.amount" },
            },
          },
          {
            $project: {
              _id: 0,
              key: "$_id.key",
              currency: "$_id.currency",
              revenue: { $round: ["$revenue", 2] },
            },
          },
          { $sort: { key: 1, currency: 1 } },
        ],
        doctorRating: [
          {
            $match: {
              "appointment.status": "COMPLETED",
              "appointment.patientRating": { $gte: 1, $lte: 5 },
              "appointment.patientRatedAt": {
                $gte: getRangeStart(range),
                $lte: getRangeEnd(range),
              },
            },
          },
          {
            $group: {
              _id: null,
              rating: { $avg: "$appointment.patientRating" },
              reviewCount: { $sum: 1 },
            },
          },
          {
            $project: {
              _id: 0,
              rating: { $round: ["$rating", 2] },
              reviewCount: 1,
            },
          },
        ],
      },
    },
  ]);

  return result[0];
}

const paymentProjection = {
  _id: "$payments._id",
  appointmentId: "$payments.appointmentId",
  providerTransactionId: "$payments.providerTransactionId",
  provider: "$payments.provider",
  amount: "$payments.amount",
  currency: "$payments.currency",
  status: "$payments.status",
  createdAt: "$payments.createdAt",
  mode: "$appointment.mode",
  appointmentDate: "$appointment.date",
  startTime: "$appointment.startTime",
  endTime: "$appointment.endTime",
  appointmentStatus: "$appointment.status",
  patientId: "$appointment.patientId",
};

function getTrendBucket(date: string, daily: boolean) {
  return daily ? date.slice(0, 10) : date.slice(0, 7);
}

function buildTrend(
  range: DateRange,
  volumeTrend: OperatorCoreAnalytics["volumeTrend"],
  revenueTrend: OperatorCoreAnalytics["revenueTrend"],
) {
  const daySpan =
    (Date.parse(`${range.toDate}T00:00:00.000Z`) -
      Date.parse(`${range.fromDate}T00:00:00.000Z`)) /
      86_400_000 +
    1;
  const daily = daySpan <= 45;
  const buckets = new Map<
    string,
    {
      label: string;
      revenue: number;
      revenueByCurrency: { USD: number };
      consultations: number;
    }
  >();

  const cursor = new Date(`${range.fromDate}T00:00:00.000Z`);
  const finalDate = new Date(`${range.toDate}T00:00:00.000Z`);
  while (cursor <= finalDate) {
    const dateKey = cursor.toISOString().slice(0, 10);
    const key = getTrendBucket(dateKey, daily);
    if (!buckets.has(key)) {
      buckets.set(key, {
        label: dateKey,
        revenue: 0,
        revenueByCurrency: { USD: 0 },
        consultations: 0,
      });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  for (const trend of volumeTrend) {
    const bucket = buckets.get(trend.key);
    if (bucket) bucket.consultations = trend.consultations;
  }
  for (const trend of revenueTrend) {
    const bucket = buckets.get(trend.key);
    if (!bucket) continue;
    const currency = trend.currency.toUpperCase();
    if (currency === "USD") {
      bucket.revenueByCurrency[currency] = trend.revenue;
      bucket.revenue = trend.revenue;
    }
  }

  return [...buckets.entries()].map(([key, value]) => ({
    key,
    label: daily
      ? new Intl.DateTimeFormat("en", {
          month: "short",
          day: "numeric",
          timeZone: "UTC",
        }).format(new Date(`${value.label}T12:00:00.000Z`))
      : new Intl.DateTimeFormat("en", {
          month: "short",
          year: "2-digit",
          timeZone: "UTC",
        }).format(new Date(`${key}-01T12:00:00.000Z`)),
    revenue: Math.round(value.revenue * 100) / 100,
    revenueByCurrency: {
      USD: Math.round(value.revenueByCurrency.USD * 100) / 100,
    },
    consultations: value.consultations,
  }));
}

function getTimeWindow(time: string) {
  const hour = Number(time.slice(0, 2));
  if (hour >= 8 && hour < 12) return "morning";
  if (hour >= 12 && hour < 16) return "afternoon";
  if (hour >= 16 && hour < 21) return "evening";
  return null;
}

function sumByCurrency<T extends { amount: number; currency: string }>(
  records: T[],
) {
  const totals = new Map<string, number>();
  for (const record of records) {
    const currency = record.currency.toUpperCase();
    totals.set(currency, (totals.get(currency) ?? 0) + record.amount);
  }
  return [...totals.entries()].map(([currency, amount]) => ({
    currency,
    amount: Math.round(amount * 100) / 100,
  }));
}

function getRepeatRate(appointments: Array<{ patientId: string }>) {
  const visitsByPatient = new Map<string, number>();
  for (const appointment of appointments) {
    visitsByPatient.set(
      appointment.patientId,
      (visitsByPatient.get(appointment.patientId) ?? 0) + 1,
    );
  }
  const uniquePatients = visitsByPatient.size;
  const repeatPatients = [...visitsByPatient.values()].filter(
    (count) => count > 1,
  ).length;
  return {
    uniquePatients,
    repeatPatients,
    rate: uniquePatients
      ? Math.round((repeatPatients / uniquePatients) * 1000) / 10
      : 0,
  };
}

export async function getOperatorAnalyticsData(
  doctorId: string,
  range: DateRange,
) {
  const previousRange = getPreviousRange(range);
  const today = getBusinessDate(new Date());
  const daySpan =
    (Date.parse(`${range.toDate}T00:00:00.000Z`) -
      Date.parse(`${range.fromDate}T00:00:00.000Z`)) /
      86_400_000 +
    1;
  const daily = daySpan <= 45;
  const [core, slots, upcomingAppointments] = await Promise.all([
    aggregateOperatorCoreAnalytics(doctorId, range, previousRange, daily),
    Slot.find({
      doctorId,
      date: { $gte: range.fromDate, $lte: range.toDate },
    })
      .select("date startTime capacity bookedCount")
      .lean(),
    AppointmentModel.find({
      doctorId,
      date: { $gte: today },
      status: { $in: ["PENDING", "CONFIRMED", "IN_PROGRESS"] },
    })
      .select("_id")
      .lean(),
  ]);
  const appointments = core?.appointments ?? [];
  const previousAppointments = core?.previousAppointments ?? [];
  const paidPayments = core?.paidPayments ?? [];
  const transactions = core?.transactions ?? [];
  const appointmentSummary = core?.appointmentSummary ?? [];
  const paidByCurrency = core?.paidByCurrency ?? [];
  const previousPaidByCurrency = core?.previousPaidByCurrency ?? [];
  const doctorRating = core?.doctorRating[0];

  const upcomingIds = upcomingAppointments.map(({ _id }) => String(_id));
  const escrowPayments = upcomingIds.length
    ? await PaymentModel.find({
        appointmentId: { $in: upcomingIds },
        status: "PAID",
      })
        .select("amount currency")
        .lean()
    : [];
  const patientIds = [
    ...new Set(transactions.map((transaction) => transaction.patientId)),
  ];
  const patients = patientIds.length
    ? await UserModel.find({ _id: { $in: patientIds } })
        .select("_id name image")
        .lean()
    : [];
  const patientNames = new Map(
    patients.map((patient) => [
      String(patient._id),
      { name: patient.name, image: patient.image ?? null },
    ]),
  );

  const escrowByCurrency = sumByCurrency(escrowPayments);
  const totalGrossRevenue = paidByCurrency.find(
    ({ currency }) => currency === "USD",
  )?.amount ?? 0;
  const previousGrossRevenue = previousPaidByCurrency.find(
    ({ currency }) => currency === "USD",
  )?.amount ?? 0;
  const completedAppointments = appointments.filter(
    (appointment) => appointment.status === "COMPLETED",
  );
  const completedUsdAppointments = completedAppointments.filter(
    (appointment) => appointment.currency === "USD",
  );
  const totalCompletedUsdFees = completedUsdAppointments.reduce(
    (sum, appointment) => sum + appointment.fee,
    0,
  );
  const currentRepeatRate = getRepeatRate(appointments);
  const previousRepeatRate = getRepeatRate(previousAppointments);
  const bucketByMode = new Map<"ONLINE" | "IN_PERSON", number>([
    ["ONLINE", 0],
    ["IN_PERSON", 0],
  ]);
  for (const payment of paidPayments) {
    if (payment.currency.toUpperCase() === "USD") {
      bucketByMode.set(
        payment.mode,
        (bucketByMode.get(payment.mode) ?? 0) + payment.amount,
      );
    }
  }

  const windowStats = new Map([
    ["morning", { appointments: 0, capacity: 0, booked: 0 }],
    ["afternoon", { appointments: 0, capacity: 0, booked: 0 }],
    ["evening", { appointments: 0, capacity: 0, booked: 0 }],
  ]);
  for (const appointment of appointments) {
    const key = getTimeWindow(appointment.startTime);
    if (!key) continue;
    const bucket = windowStats.get(key);
    if (bucket) bucket.appointments += 1;
  }
  for (const slot of slots) {
    const key = getTimeWindow(slot.startTime);
    if (!key) continue;
    const bucket = windowStats.get(key);
    if (bucket) {
      bucket.capacity += slot.capacity;
      bucket.booked += slot.bookedCount;
    }
  }

  const revenueChangePercent =
    previousGrossRevenue > 0
      ? Math.round(
          ((totalGrossRevenue - previousGrossRevenue) /
            previousGrossRevenue) *
            1000,
        ) / 10
      : null;

  return {
    range,
    metrics: {
      grossRevenue: paidByCurrency,
      previousGrossRevenue: previousPaidByCurrency,
      revenueChangePercent,
      totalAppointmentVolume: appointmentSummary[0]?.totalAppointments ?? 0,
      completedConsultations:
        appointmentSummary[0]?.completedConsultations ?? 0,
      averagePatientRating:
        doctorRating && doctorRating.reviewCount > 0
          ? doctorRating.rating
          : null,
      patientRatingCount: doctorRating?.reviewCount ?? 0,
      averageCompletedFeeBdt: completedUsdAppointments.length
        ? Math.round(
            (totalCompletedUsdFees / completedUsdAppointments.length) * 100,
          ) / 100
        : 0,
      escrowAwaitingCompletion: escrowByCurrency,
      upcomingBookedSlots: upcomingAppointments.length,
      repeatRatePercent: currentRepeatRate.rate,
      repeatRateChangePoints:
        Math.round(
          (currentRepeatRate.rate - previousRepeatRate.rate) * 10,
        ) / 10,
      uniquePatients: currentRepeatRate.uniquePatients,
      repeatPatients: currentRepeatRate.repeatPatients,
    },
    revenueTrend: buildTrend(
      range,
      core?.volumeTrend ?? [],
      core?.revenueTrend ?? [],
    ),
    revenueByMode: [
      {
        mode: "ONLINE",
        revenue: Math.round((bucketByMode.get("ONLINE") ?? 0) * 100) / 100,
      },
      {
        mode: "IN_PERSON",
        revenue: Math.round((bucketByMode.get("IN_PERSON") ?? 0) * 100) / 100,
      },
    ],
    slotEfficiency: [
      { key: "morning", label: "Morning · 8 AM–12 PM" },
      { key: "afternoon", label: "Afternoon · 12–4 PM" },
      { key: "evening", label: "Evening · 4–9 PM" },
    ].map(({ key, label }) => {
      const bucket = windowStats.get(key) ?? {
        appointments: 0,
        capacity: 0,
        booked: 0,
      };
      return {
        key,
        label,
        appointments: bucket.appointments,
        capacity: bucket.capacity,
        booked: bucket.booked,
        efficiencyPercent: bucket.capacity
          ? Math.round((bucket.booked / bucket.capacity) * 1000) / 10
          : 0,
      };
    }),
    transactions: transactions.map((transaction) => ({
      id: String(transaction._id),
      transactionId: transaction.providerTransactionId,
      patientId: transaction.patientId,
      patientName:
        patientNames.get(transaction.patientId)?.name || "Patient",
      patientImage: patientNames.get(transaction.patientId)?.image ?? null,
      mode: transaction.mode,
      provider: transaction.provider,
      amount: transaction.amount,
      currency: transaction.currency.toUpperCase(),
      status: transaction.status,
      createdAt: transaction.createdAt,
      appointmentDate: transaction.appointmentDate,
      startTime: transaction.startTime,
      endTime: transaction.endTime,
    })),
  };
}
