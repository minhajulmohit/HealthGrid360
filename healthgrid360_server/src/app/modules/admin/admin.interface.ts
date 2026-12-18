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
  amount: number;
  currency: string;
  status: string;
  provider: string;
  createdAt: Date;
}

export interface AdminTransactionList {
  transactions: AdminTransaction[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    pages: number;
  };
}
