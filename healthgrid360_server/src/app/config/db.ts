import mongoose from "mongoose";
import { AppointmentModel } from "../modules/appointment/appointment.model.js";
import { Slot } from "../modules/slot/slot.model.js";

const ACTIVE_APPOINTMENT_STATUSES = [
  "PENDING",
  "CONFIRMED",
  "IN_PROGRESS",
  "COMPLETED",
] as const;

type DuplicateAppointmentGroup = {
  _id: {
    doctorId: string | null;
    date: string | null;
    startTime: string | null;
  };
  count: number;
};

export class AppointmentIndexPreflightError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AppointmentIndexPreflightError";
  }
}

async function migrateLegacySlotCurrencies() {
  const result = await Slot.collection.updateMany(
    { currency: "BDT" },
    { $set: { currency: "USD" } },
  );
  if (result.modifiedCount > 0) {
    console.info(
      `Migrated ${result.modifiedCount} legacy slot(s) to USD without changing their fee amounts.`,
    );
  }
}

async function initializeAppointmentIndexes() {
  const [invalidStatusCount, invalidKeyCount, duplicateGroups] =
    await Promise.all([
      AppointmentModel.countDocuments({
        status: {
          $nin: [...ACTIVE_APPOINTMENT_STATUSES, "CANCELLED"],
        },
      }),
      AppointmentModel.countDocuments({
        status: { $in: ACTIVE_APPOINTMENT_STATUSES },
        $or: [
          { doctorId: { $in: [null, ""] } },
          { date: { $in: [null, ""] } },
          { startTime: { $in: [null, ""] } },
        ],
      }),
      AppointmentModel.aggregate<DuplicateAppointmentGroup>([
        {
          $match: {
            status: { $in: ACTIVE_APPOINTMENT_STATUSES },
          },
        },
        {
          $group: {
            _id: {
              doctorId: "$doctorId",
              date: "$date",
              startTime: "$startTime",
            },
            count: { $sum: 1 },
          },
        },
        { $match: { count: { $gt: 1 } } },
        { $sort: { count: -1 } },
        { $limit: 10 },
      ]),
    ]);

  if (invalidStatusCount > 0) {
    throw new AppointmentIndexPreflightError(
      `Appointment index initialization stopped: ${invalidStatusCount} appointment(s) have a missing or unsupported status. Normalize these records before restarting.`,
    );
  }

  if (invalidKeyCount > 0) {
    throw new AppointmentIndexPreflightError(
      `Appointment index initialization stopped: ${invalidKeyCount} active appointment(s) have a missing doctorId, date, or startTime. Repair these records before restarting.`,
    );
  }

  if (duplicateGroups.length > 0) {
    const examples = duplicateGroups
      .map(
        ({ _id, count }) =>
          `doctor=${_id.doctorId}, date=${_id.date}, startTime=${_id.startTime}, count=${count}`,
      )
      .join("; ");
    throw new AppointmentIndexPreflightError(
      `Appointment index initialization stopped: duplicate active doctor/date/startTime bookings exist (up to 10 groups shown): ${examples}. Resolve these records explicitly; no appointments were changed.`,
    );
  }

  await AppointmentModel.createIndexes();
}

export async function connectDatabase() {
  const uri = process.env.MONGODB_URI || process.env.MONGODB_URL;
  if (!uri) {
    throw new Error("MONGODB_URI or MONGODB_URL is not configured.");
  }

  const dbName = process.env.MONGODB_DATABASE || "HealthGrid360";
  await mongoose.connect(uri, { dbName });
  try {
    await migrateLegacySlotCurrencies();
    await initializeAppointmentIndexes();
  } catch (error) {
    try {
      await mongoose.disconnect();
    } catch (disconnectError) {
      console.error("MongoDB disconnect after initialization failure failed.");
      console.error(disconnectError);
    }
    throw error;
  }
  console.info("MongoDB connected.");
}
