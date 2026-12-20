export interface AdminDateRange {
  fromDate?: string;
  toDate?: string;
}

export interface AdminListQuery extends AdminDateRange {
  page: number;
  limit: number;
}

export interface AdminAnalyticsResponse {
  users: {
    total: number;
    patients: number;
    operators: number;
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
  totalTransactions: number;
  paidCount: number;
  unpaidCount: number;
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
