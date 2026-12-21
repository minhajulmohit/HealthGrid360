import { AppError } from "../../utils/AppError.js";
import { AppointmentModel } from "./appointment.model.js";

type BookingTime = {
  doctorId: string;
  date: string;
  startTime: string;
  excludeAppointmentId?: string;
};

export async function assertNoActiveDoctorBooking({
  doctorId,
  date,
  startTime,
  excludeAppointmentId,
}: BookingTime): Promise<void> {
  const query: Record<string, unknown> = {
    doctorId,
    date,
    startTime,
    status: { $ne: "CANCELLED" },
  };
  if (excludeAppointmentId) {
    query._id = { $ne: excludeAppointmentId };
  }

  if (await AppointmentModel.exists(query)) {
    throw new AppError(
      "This doctor already has an active appointment at this time.",
      409,
    );
  }
}
