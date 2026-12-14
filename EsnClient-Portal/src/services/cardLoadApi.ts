import api from './api';

export type CardLoadMode = 'DIRECT' | 'THREE_LEVEL';
export type CardLoadViewerRole = 'INITIATOR' | 'REVIEWER' | 'APPROVER' | 'HQ_ADMIN';
export type CardLoadAccessRole = 'CARD_LOAD_INITIATOR' | 'CARD_LOAD_REVIEWER' | 'CARD_LOAD_APPROVER';

export interface ApprovalTeamMember {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  accessRole: CardLoadAccessRole;
  status: string;
  createdAt?: string;
}

export interface CardLoadBatchItem {
  rowNumber: number;
  vehicleId: string | null;
  plateNumber: string;
  cardId: string;
  cardReference: string;
  lastFour: string;
  amount: number;
  status: 'PENDING' | 'LOADED' | 'FAILED';
  reference?: string | null;
  error?: string | null;
  reconciled?: boolean;
}

export interface CardLoadBatch {
  id: string;
  companyId: string;
  batchReference: string;
  source: 'BATCH_CSV' | 'ONE_CARD';
  mode: CardLoadMode;
  status: 'PENDING_REVIEW' | 'PENDING_APPROVAL' | 'COMPLETED' | 'PARTIAL' | 'REJECTED';
  fileName: string | null;
  totalAmount: number;
  totalCards: number;
  loadedCount: number;
  failedCount: number;
  items: CardLoadBatchItem[];
  initiatedByEmail: string | null;
  initiatedAt: string | null;
  reviewedByEmail: string | null;
  reviewedAt: string | null;
  reviewNotes: string | null;
  approvalCodeHint: string | null;
  approvalCodeSentTo: string | null;
  approvalCodeExpiresAt: string | null;
  approvedByEmail: string | null;
  approvedAt: string | null;
  rejectedByEmail: string | null;
  rejectedAt: string | null;
  rejectionReason: string | null;
  reconciliationStatus: 'UNRECONCILED' | 'MATCHED' | 'DISCREPANCY';
  reconciliationNotes: string | null;
  lastReconciledAt: string | null;
  createdAt: string;
}

export interface CardLoadOverviewResponse {
  mode: CardLoadMode;
  viewerRole: CardLoadViewerRole;
  company?: {
    name: string;
    logoUrl: string | null;
  };
  batches: CardLoadBatch[];
  lastReconciledAt: string | null;
  teamSummary?: {
    initiatorCount: number;
    reviewerCount: number;
    approverCount: number;
  };
  team?: ApprovalTeamMember[];
  summary: {
    pendingReview: number;
    pendingApproval: number;
    completedCount: number;
    discrepancies: number;
  };
}

export const getCardLoadOverview = async (): Promise<CardLoadOverviewResponse> => {
  const res = await api.get<CardLoadOverviewResponse>('/client/card-loads');
  return res.data;
};

export const updateCardLoadMode = async (mode: CardLoadMode): Promise<{ mode: CardLoadMode }> => {
  const res = await api.put<{ mode: CardLoadMode }>('/client/card-loads/mode', { mode });
  return res.data;
};

export const submitOneCardLoad = async (payload: {
  cardId: string;
  amount: number;
  notes?: string;
}): Promise<{ batch: CardLoadBatch; message: string }> => {
  const res = await api.post('/client/card-loads/one-card', payload);
  return res.data;
};

export const submitBatchCsvLoad = async (payload: {
  csvText: string;
  fileName?: string;
}): Promise<{ batch: CardLoadBatch; message: string }> => {
  const res = await api.post('/client/card-loads/batch-csv', payload);
  return res.data;
};

export const reviewCardLoadBatch = async (
  batchId: string,
  payload: { decision: 'APPROVE' | 'REJECT'; notes?: string }
): Promise<{ batch: CardLoadBatch; message: string }> => {
  const res = await api.post(`/client/card-loads/${batchId}/review`, payload);
  return res.data;
};

export const reviseCardLoadCsv = async (
  batchId: string,
  payload: { csvText: string; fileName?: string; notes?: string }
): Promise<{ batch: CardLoadBatch; message: string }> => {
  const res = await api.post(`/client/card-loads/${batchId}/revise-csv`, payload);
  return res.data;
};

export const approveCardLoadBatch = async (
  batchId: string,
  payload: { decision?: 'APPROVE' | 'REJECT'; notes?: string }
): Promise<{ batch: CardLoadBatch; message: string }> => {
  const res = await api.post(`/client/card-loads/${batchId}/approve`, payload);
  return res.data;
};

export const runCardLoadReconciliation = async (): Promise<{
  checkedBatches: number;
  matchedItems: number;
  discrepancies: number;
  lastReconciledAt: string;
  message: string;
}> => {
  const res = await api.post('/client/card-loads/reconcile');
  return res.data;
};

export const getApprovalTeam = async (): Promise<{ members: ApprovalTeamMember[] }> => {
  const res = await api.get<{ members: ApprovalTeamMember[] }>('/client/card-loads/team');
  return res.data;
};

export const createApprovalTeamMember = async (payload: {
  fullName: string;
  email: string;
  password: string;
  accessRole: CardLoadAccessRole;
}): Promise<{ member: ApprovalTeamMember; message: string }> => {
  const res = await api.post('/client/card-loads/team', payload);
  return res.data;
};

export const removeApprovalTeamMember = async (userId: string): Promise<{ message: string }> => {
  const res = await api.delete(`/client/card-loads/team/${userId}`);
  return res.data;
};

export const downloadBatchCorrespondence = async (
  batchId: string,
  batchReference: string
): Promise<void> => {
  const res = await api.get(`/client/card-loads/${batchId}/correspondence`, {
    responseType: 'blob',
  });
  const blob = new Blob([res.data], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${batchReference}-correspondence.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
