export interface AdminDateRange {
  fromDate?: string;
  toDate?: string;
}

export interface AdminPlatformSettings {
  maintenanceMode: boolean;
  doctorApplicationAlerts: boolean;
  securityAuditAlerts: boolean;
}

export interface AdminProfileUpdate {
  name?: string;
  image?: string | null;
  phoneNumber?: string;
  officeLocation?: string;
  department?: string;
  settings?: Partial<AdminPlatformSettings>;
}

export interface AdminUserDirectoryQuery {
  search?: string;
  role: "ALL" | "PATIENT" | "OPERATOR" | "ADMIN";
  page: number;
  limit: number;
}

export interface AdminListQuery extends AdminDateRange {
  page: number;
  limit: number;
}

export interface AdminAnalyticsResponse {
  users: {
    total: number;
    patients: number;
    doctorOperators: number;
    admins: number;
  };
  doctors: {
    total: number;
    verified: number;
    pendingVerification: number;
  };
  appointments: {
    total: number;
    byStatus: Record<string, number>;
  };
  revenue: Array<{
    total: number;
    currency: string;
    transactions: number;
  }>;
  revenueByProvider: Array<{
    provider: string;
    total: number;
    currency: string;
    transactions: number;
  }>;
  monthlyRevenue: Array<{
    month: string;
    total: number;
    currency: string;
  }>;
  specialtyDistribution: Array<{
    specialty: string;
    consultations: number;
  }>;
  topDoctors: Array<{
    doctorId: string;
    doctorName: string;
    appointments: number;
  }>;
}

export interface AdminTransaction {
  id: string;
  appointmentId: string;
  transactionId: string;
  amount: number;
  currency: string;
  status: string;
  provider: string;
  createdAt: Date;
  appointmentDate?: string | null;
  mode?: string | null;
  patient?: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
  } | null;
  doctor?: {
    name: string;
    email?: string | null;
    image?: string | null;
    bmdcNumber?: string | null;
    specialty?: string | null;
  } | null;
}

export interface AdminTransactionSummary {
  totalRevenueUsd: number;
  totalVolumeByCurrency: Array<{
    currency: string;
    total: number;
    transactions: number;
  }>;
  revenueByProvider: Array<{
    provider: string;
    currency: string;
    total: number;
    transactions: number;
  }>;
  totalTransactions: number;
  paidCount: number;
  unpaidCount: number;
  failedCount: number;
  stripeCount: number;
}

export interface AdminTransactionList {
  transactions: AdminTransaction[];
  summary: AdminTransactionSummary;
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}
