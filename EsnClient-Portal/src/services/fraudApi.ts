import api from './api';

export type FraudCategory = 'INTERNAL_DRIVER' | 'COLLUSION_STATION' | 'EXTERNAL_CYBER';
export type FraudSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type FraudAlertStatus = 'OPEN' | 'INVESTIGATING' | 'CONFIRMED_FRAUD' | 'FALSE_POSITIVE' | 'RESOLVED';

export interface FraudAlertRecord {
  id: string;
  companyId: string;
  vehicleId: string | null;
  vehiclePlate: string | null;
  driverName: string | null;
  cardId: string | null;
  cardReference: string | null;
  cardStatus: string | null;
  transactionId: string | null;
  category: FraudCategory;
  fraudType: string;
  severity: FraudSeverity;
  riskScore: number;
  status: FraudAlertStatus;
  title: string;
  description: string;
  amount: number;
  merchantName: string | null;
  expectedLiters: number | null;
  actualLiters: number | null;
  distanceKm: number | null;
  evidence: Record<string, any> | null;
  resolutionNotes: string | null;
  resolvedBy: string | null;
  resolvedAt: string | null;
  detectedAt: string;
}

export interface FraudRulesConfig {
  proximityRadiusMeters: number;
  volumeVariancePct: number;
  tankCapacityTolerancePct: number;
  splitWindowMinutes: number;
  velocityMaxSwipesPerHour: number;
  impossibleTravelMaxKmh: number;
  odometerDivergencePct: number;
  flagOffHours: boolean;
  flagNonFuelKeywords: boolean;
  flagUnverifiedMerchants: boolean;
  flagMaintenanceRefuel: boolean;
  autoFreezeOnCritical: boolean;
}

export interface FraudOverviewResponse {
  kpis: {
    totalAlerts: number;
    openAlerts: number;
    criticalAlerts: number;
    confirmedFraud: number;
    amountAtRisk: number;
    avgRiskScore: number;
    monitoredVehicles: number;
    lockedCards: number;
  };
  byCategory: Record<string, number>;
  byType: Record<string, number>;
  topRiskVehicles: Array<{
    plate: string;
    driver: string | null;
    count: number;
    amount: number;
    maxRisk: number;
  }>;
  topRiskStations: Array<{
    merchant: string;
    count: number;
    amount: number;
    maxRisk: number;
  }>;
  alerts: FraudAlertRecord[];
  rules: FraudRulesConfig;
}

export interface AuditChecklistRow {
  id: string;
  reference: string;
  timestamp: string;
  vehicleId: string | null;
  plateNumber: string;
  driverName: string;
  tankCapacity: number | null;
  merchantName: string;
  merchantVerified: boolean;
  amount: number;
  expectedLiters: number | null;
  actualLiters: number | null;
  distanceKm: number | null;
  offHours: boolean;
  flags: Array<{
    id: string;
    fraudType: string;
    severity: FraudSeverity;
    title: string;
    status: FraudAlertStatus;
  }>;
  auditStatus: 'PASS' | 'REVIEW' | 'FLAGGED';
}

export interface AuditChecklistResponse {
  regionalPrice: number;
  days: number;
  summary: {
    total: number;
    flagged: number;
    review: number;
    pass: number;
  };
  rows: AuditChecklistRow[];
}

export const getFraudOverview = async (params?: {
  category?: string;
  status?: string;
  severity?: string;
  fraudType?: string;
  search?: string;
}): Promise<FraudOverviewResponse> => {
  const { data } = await api.get<FraudOverviewResponse>('/client/fraud/overview', { params });
  return data;
};

export const runFraudAuditScan = async (days = 30): Promise<{
  scannedTransactions: number;
  alertsCreated: number;
  odometerAlerts: number;
}> => {
  const { data } = await api.post('/client/fraud/scan', { days });
  return data;
};

export const getFraudAuditLogs = async (days = 30): Promise<AuditChecklistResponse> => {
  const { data } = await api.get<AuditChecklistResponse>('/client/fraud/audit-logs', {
    params: { days },
  });
  return data;
};

export const updateFraudAlertStatus = async (
  alertId: string,
  status: FraudAlertStatus,
  resolutionNotes?: string,
): Promise<FraudAlertRecord> => {
  const { data } = await api.patch<FraudAlertRecord>(`/client/fraud/alerts/${alertId}`, {
    status,
    resolutionNotes,
  });
  return data;
};

export const freezeCardForFraudAlert = async (alertId: string, reason?: string) => {
  const { data } = await api.post(`/client/fraud/alerts/${alertId}/freeze-card`, { reason });
  return data;
};

export const updateFraudRules = async (rules: Partial<FraudRulesConfig>) => {
  const { data } = await api.put('/client/fraud/rules', rules);
  return data;
};

// ── Phase 2: JC181 Dashcam Clips, Station Watchlist & Receipt Reconciliation ──

export interface AlertDashcamResponse {
  alertId: string;
  vehicleId?: string;
  plateNumber?: string;
  driverName?: string | null;
  cameraImei?: string;
  hasCamera: boolean;
  windowStart?: string;
  windowEnd?: string;
  message: string;
  events: any[];
}

export interface StationWatchlistItem {
  id: string;
  companyId: string | null;
  merchantName: string;
  status: 'BLACKLISTED' | 'WHITELISTED' | 'WATCHLIST';
  reason: string | null;
  addedBy: string | null;
  createdAt: string;
}

export interface SkimmingClusterItem {
  merchantName: string;
  alertCount: number;
  distinctVehicles: number;
  totalAmount: number;
  lastSeen: string;
}

export interface ReceiptReconciliationItem {
  id: string;
  transactionId: string | null;
  vehiclePlate: string | null;
  merchantName: string | null;
  receiptNumber: string;
  receiptAmount: number;
  webhookAmount: number | null;
  receiptDate: string | null;
  receiptUrl: string | null;
  status: 'MATCHED' | 'MISMATCH' | 'DUPLICATE' | 'PENDING';
  discrepancyNotes: string | null;
  submittedBy: string | null;
  createdAt: string;
}

export interface ApprovalRequestItem {
  id: string;
  companyId: string;
  actionType: 'CARD_LIMIT_RAISE' | 'BULK_CARD_LOAD' | 'NEW_CARD_ORDER' | 'CARD_UNLOCK' | 'POLICY_OVERRIDE';
  targetLabel: string;
  amount: number;
  reason: string | null;
  requestedByEmail: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewedByEmail: string | null;
  reviewNotes: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface TwoFactorStatusResponse {
  enabled: boolean;
  channel: string;
  updatedAt: string | null;
  recentLogins: Array<{
    id: string;
    email: string;
    ipAddress: string | null;
    status: string;
    reason: string | null;
    createdAt: string;
  }>;
}

export const getAlertDashcamEvidence = async (alertId: string): Promise<AlertDashcamResponse> => {
  const { data } = await api.get<AlertDashcamResponse>(`/client/fraud/alerts/${alertId}/dashcam`);
  return data;
};

export const getStationControls = async (): Promise<{
  watchlists: StationWatchlistItem[];
  skimmingClusters: SkimmingClusterItem[];
}> => {
  const { data } = await api.get('/client/fraud/stations/watchlist');
  return data;
};

export const upsertStationWatchlist = async (payload: {
  merchantName: string;
  status: 'BLACKLISTED' | 'WHITELISTED' | 'WATCHLIST';
  reason?: string;
}) => {
  const { data } = await api.post('/client/fraud/stations/watchlist', payload);
  return data;
};

export const removeStationWatchlist = async (id: string) => {
  const { data } = await api.delete(`/client/fraud/stations/watchlist/${id}`);
  return data;
};

export const listReceiptReconciliations = async (): Promise<ReceiptReconciliationItem[]> => {
  const { data } = await api.get<ReceiptReconciliationItem[]>('/client/fraud/receipts');
  return data;
};

export const uploadFraudReceiptPhoto = async (file: File): Promise<{ receiptUrl: string; filename: string }> => {
  const formData = new FormData();
  formData.append('file', file);
  const { data } = await api.post<{ receiptUrl: string; filename: string }>('/client/fraud/receipts/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
  });
  return data;
};

export const submitReceiptReconciliation = async (payload: {
  transactionId?: string;
  vehiclePlate?: string;
  merchantName?: string;
  receiptNumber: string;
  receiptAmount: number;
  webhookAmount?: number;
  receiptDate?: string;
  receiptUrl?: string;
}) => {
  const { data } = await api.post('/client/fraud/receipts', payload);
  return data;
};

export const listApprovals = async (): Promise<ApprovalRequestItem[]> => {
  const { data } = await api.get<ApprovalRequestItem[]>('/client/fraud/approvals');
  return data;
};

export const createApprovalRequest = async (payload: {
  actionType: ApprovalRequestItem['actionType'];
  targetLabel: string;
  amount?: number;
  reason?: string;
}) => {
  const { data } = await api.post('/client/fraud/approvals', payload);
  return data;
};

export const reviewApprovalRequest = async (
  id: string,
  decision: 'APPROVED' | 'REJECTED',
  reviewNotes?: string,
) => {
  const { data } = await api.patch(`/client/fraud/approvals/${id}`, { decision, reviewNotes });
  return data;
};

export const get2FAStatus = async (): Promise<TwoFactorStatusResponse> => {
  const { data } = await api.get<TwoFactorStatusResponse>('/client/fraud/security/2fa');
  return data;
};

export const toggle2FA = async (enabled: boolean) => {
  const { data } = await api.post('/client/fraud/security/2fa/toggle', { enabled, channel: 'EMAIL' });
  return data;
};
