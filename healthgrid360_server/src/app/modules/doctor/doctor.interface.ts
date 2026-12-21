import type { HydratedDocument, Types } from "mongoose";

export interface Doctor {
  userId: string;
  name: string;
  phoneNumber?: string;
  departmentId: Types.ObjectId;
  qualifications: string[];
  experienceYears?: number;
  consultationFee: number;
  currency?: "USD" | "BDT";
  location?: string;
  bio?: string;
  bmdcNumber?: string;
  bmdcCertificateUrl?: string;
  avatarUrl?: string;
  clinicAffiliation?: string;
  languagesSpoken?: string[];
  professionalLinks?: {
    linkedin?: string;
    researchGate?: string;
    website?: string;
  };
  videoIntroUrl?: string;
  averageRating?: number;
  rating: number;
  reviewCount: number;
  isVerified: boolean;
  isSuspended: boolean;
  verificationStatus: "PENDING" | "APPROVED" | "REJECTED";
  rejectionReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type DoctorDocument = HydratedDocument<Doctor>;

export interface CreateDoctorInput {
  userId?: string;
  name: string;
  departmentId: string;
  qualifications: string[];
  phoneNumber?: string;
  experienceYears?: number;
  consultationFee: number;
  currency?: "USD" | "BDT";
  location?: string;
  bio?: string;
  bmdcNumber?: string;
  bmdcCertificateUrl?: string;
  avatarUrl?: string;
  clinicAffiliation?: string;
  languagesSpoken?: string[];
  professionalLinks?: {
    linkedin?: string;
    researchGate?: string;
    website?: string;
  };
  videoIntroUrl?: string;
}

export interface DoctorSearchQuery {
  search?: string;
  topRated?: boolean;
  page?: number;
  mode?: "ONLINE" | "IN_PERSON";
  department?: string;
  minFee?: number;
  maxFee?: number;
  location?: string;
  rating?: number;
  sortBy?: "fee" | "rating";
  sortOrder?: "asc" | "desc";
  skip: number;
  limit: number;
}

export interface AvailableSlot {
  _id: Types.ObjectId;
  doctorId: string;
  date: string;
  startTime: string;
  endTime: string;
  fee: number;
  currency: "BDT" | "USD";
  mode: "ONLINE" | "IN_PERSON";
  capacity: number;
  bookedCount: number;
  isAvailable: boolean;
}
