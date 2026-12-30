import api from './api';

export type ProposalSeverity = 'LOW' | 'MEDIUM' | 'HIGH';
export type ProposalStatus = 'PENDING' | 'APPROVED' | 'DISMISSED' | 'EXECUTED';
export type CreditPackCode = 'AI_STARTER' | 'AI_BUSINESS' | 'AI_ENTERPRISE';
export type CreditPaymentMethod = 'PAYSTACK' | 'BANK_TRANSFER';

export interface AiProposal {
  id: string;
  companyId: string;
  agentName: string;
  severity: ProposalSeverity;
  title: string;
  summary: string;
  evidence: Record<string, any> | null;
  proposedAction: Record<string, any> | null;
  status: ProposalStatus;
  decidedByUserId: string | null;
  decidedAt: string | null;
  createdAt: string;
}

export interface AiUsageLogItem {
  id: string;
  agentName: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  creditsDeducted: number;
  usedByok: boolean;
  estimatedCostUsd: string | number;
  createdAt: string;
}

export interface CreditPack {
  packCode: CreditPackCode;
  displayName: string;
  priceNgn: number;
  credits: number;
  tokenAllotment: number;
  effectiveRateNgn: number;
  mostPopular?: boolean;
}

export interface AiCreditRequestItem {
  id: string;
  packCode: CreditPackCode;
  credits: number;
  amountNgn: string | number;
  paymentMethod: CreditPaymentMethod;
  reference: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
}

export interface AiBillingStatus {
  aiCreditsBalance: number;
  aiCreditsTotalPurchased: number;
  isLowBalance: boolean;
  isExhausted: boolean;
  byok: {
    enabled: boolean;
    isConfigured: boolean;
    maskedKey: string | null;
  };
  packs: CreditPack[];
  recentRequests: AiCreditRequestItem[];
  recentUsage: AiUsageLogItem[];
}

export const getProposals = async (status?: string): Promise<AiProposal[]> => {
  const res = await api.get<AiProposal[]>('/client/ai-agents/proposals', {
    ...(status ? { params: { status } } : {}),
  });
  return res.data;
};

export const approveProposal = async (id: string) => {
  const res = await api.post(`/client/ai-agents/proposals/${id}/approve`);
  return res.data;
};

export const dismissProposal = async (id: string) => {
  const res = await api.post(`/client/ai-agents/proposals/${id}/dismiss`);
  return res.data;
};

export const getActivityLog = async (): Promise<{
  decisions: AiProposal[];
  usageLogs: AiUsageLogItem[];
}> => {
  const res = await api.get('/client/ai-agents/activity');
  return res.data;
};

export const getLatestBriefing = async (): Promise<AiProposal | null> => {
  const res = await api.get<AiProposal | null>('/client/ai-agents/briefing');
  return res.data;
};

export const generateBriefing = async (): Promise<AiProposal> => {
  const res = await api.post<AiProposal>('/client/ai-agents/briefing/generate');
  return res.data;
};

export const runRuleAgents = async (): Promise<{ proposalsCreated: number }> => {
  const res = await api.post<{ proposalsCreated: number }>('/client/ai-agents/run-rules');
  return res.data;
};

export const askYourFleet = async (
  question: string,
): Promise<{
  answer: string;
  toolsUsed: string[];
  creditsDeducted: number;
  usedByok: boolean;
}> => {
  const res = await api.post('/client/ai-agents/ask', { question });
  return res.data;
};

export const getAiBillingStatus = async (): Promise<AiBillingStatus> => {
  const res = await api.get<AiBillingStatus>('/client/ai-agents/billing');
  return res.data;
};

export const updateByokSettings = async (payload: {
  enabled?: boolean;
  apiKey?: string;
}) => {
  const res = await api.put('/client/ai-agents/byok', payload);
  return res.data;
};

export const purchaseAiCredits = async (payload: {
  packCode: CreditPackCode;
  paymentMethod: CreditPaymentMethod;
  reference?: string;
  receiptUrl?: string;
}): Promise<{ request: AiCreditRequestItem; authorizationUrl: string | null }> => {
  const res = await api.post('/client/ai-agents/credits/purchase', payload);
  return res.data;
};

export const verifyPaystackCredits = async (reference: string) => {
  const res = await api.post('/client/ai-agents/credits/verify-paystack', { reference });
  return res.data;
};

export interface MultimodalVisionResponse<T = any> {
  mode: 'FUEL_RECEIPT' | 'DASHCAM_FRAME' | 'WORKSHOP_SCAN';
  model: string;
  creditsDeducted: number;
  usedByok: boolean;
  analysis: T;
}

export const analyzeFuelReceiptImage = async (payload: {
  imageDataUrl: string;
  vehiclePlate?: string | undefined;
  cardDebitAmountNgn?: number | undefined;
  expectedFuelType?: string | undefined;
}): Promise<MultimodalVisionResponse> => {
  const res = await api.post('/client/ai-agents/multimodal/fuel-receipt', payload);
  return res.data;
};

export const analyzeDashcamFrameImage = async (payload: {
  imageDataUrl: string;
  vehiclePlate?: string | undefined;
  alarmType?: string | undefined;
  speedKmh?: number | undefined;
}): Promise<MultimodalVisionResponse> => {
  const res = await api.post('/client/ai-agents/multimodal/dashcam-frame', payload);
  return res.data;
};

export const analyzeWorkshopScanImage = async (payload: {
  imageDataUrl: string;
  vehiclePlate?: string | undefined;
  vehicleModel?: string | undefined;
}): Promise<MultimodalVisionResponse> => {
  const res = await api.post('/client/ai-agents/multimodal/workshop-scan', payload);
  return res.data;
};

export const getMultimodalPipelineFeed = async (): Promise<{
  stats: {
    total: number;
    verified_count: number;
    fraud_count: number;
    dashcam_count: number;
    work_orders_count: number;
    dataset_feeds_count: number;
  };
  events: any[];
}> => {
  const res = await api.get('/client/ai-agents/multimodal/feed');
  return res.data;
};

export const runDashcamAutoSweep = async (): Promise<{
  ok: boolean;
  candidatesFound: number;
  processed: number;
}> => {
  const res = await api.post('/client/ai-agents/multimodal/ingest/dashcam-sweep');
  return res.data;
};
