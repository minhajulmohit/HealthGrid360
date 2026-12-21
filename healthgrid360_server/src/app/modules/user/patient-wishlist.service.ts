import mongoose from "mongoose";
import { AppError } from "../../utils/AppError.js";
import { DoctorModel } from "../doctor/doctor.model.js";
import { UserModel } from "./user.model.js";

function normalizeDoctorId(doctorId: string) {
  if (!mongoose.Types.ObjectId.isValid(doctorId)) {
    throw new AppError("Invalid doctor id.", 400);
  }
  return new mongoose.Types.ObjectId(doctorId).toString();
}

async function findPatient(patientId: string) {
  const patient = await UserModel.findOne({
    _id: patientId,
    role: "PATIENT",
  })
    .select("wishlist")
    .lean();
  if (!patient) throw new AppError("Patient account not found.", 404);
  return patient;
}

function containsDoctorId(wishlist: unknown, doctorId: string) {
  return (
    Array.isArray(wishlist) &&
    wishlist.some((savedDoctorId: unknown) => String(savedDoctorId) === doctorId)
  );
}

export async function listPatientWishlist(patientId: string) {
  const patient = await findPatient(patientId);
  const savedDoctorIds: string[] = (patient.wishlist ?? [])
    .map((doctorId: unknown) => String(doctorId))
    .filter((doctorId: string) => mongoose.Types.ObjectId.isValid(doctorId));

  if (savedDoctorIds.length === 0) {
    return { savedDoctorIds: [], doctors: [] };
  }

  const doctors = await DoctorModel.find({
    _id: { $in: savedDoctorIds },
    verificationStatus: "APPROVED",
    isSuspended: { $ne: true },
  })
    .select(
      "name userId departmentId qualifications experienceYears consultationFee currency location bio bmdcNumber avatarUrl clinicAffiliation rating reviewCount isVerified verificationStatus",
    )
    .populate("departmentId", "name slug")
    .lean();
  const doctorsById = new Map(
    doctors.map((doctor) => [doctor._id.toString(), doctor]),
  );

  return {
    savedDoctorIds,
    doctors: savedDoctorIds.flatMap((doctorId: string) => {
      const doctor = doctorsById.get(doctorId);
      return doctor ? [doctor] : [];
    }),
  };
}

export async function togglePatientWishlist(
  patientId: string,
  doctorId: string,
) {
  const normalizedDoctorId = normalizeDoctorId(doctorId);
  const patient = await findPatient(patientId);
  const currentlySaved = containsDoctorId(patient.wishlist, normalizedDoctorId);

  if (!currentlySaved) {
    const doctor = await DoctorModel.findOne({
      _id: normalizedDoctorId,
      verificationStatus: "APPROVED",
      isSuspended: { $ne: true },
    })
      .select("_id")
      .lean();
    if (!doctor) {
      throw new AppError("This verified specialist is not available.", 404);
    }
  }

  const updatedPatient = await UserModel.findOneAndUpdate(
    { _id: patientId, role: "PATIENT" },
    currentlySaved
      ? { $pull: { wishlist: normalizedDoctorId } }
      : { $addToSet: { wishlist: normalizedDoctorId } },
    { new: true },
  )
    .select("wishlist")
    .lean();
  if (!updatedPatient) throw new AppError("Patient account not found.", 404);

  return {
    doctorId: normalizedDoctorId,
    saved: containsDoctorId(updatedPatient.wishlist, normalizedDoctorId),
  };
}
