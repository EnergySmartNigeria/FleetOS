import api from './api';

export interface WalletBalanceResponse {
    balance: number;
    currency: string;
}

export interface WalletResponse {
    id: string;
    balance: number;
    currency: string;
    userId: string;
    createdAt: string;
    updatedAt: string;
}

export interface WalletTransactionsResponse {
    data: any[];
    total: number;
    page: number;
    limit: number;
}

export interface TopUpPayload {
    amount: number;
    method?: 'BANK_TRANSFER' | 'PAYSTACK' | undefined;
    transferReference?: string | undefined;
    bankName?: string | undefined;
    receiptDataUrl?: string | undefined;
    receiptFileName?: string | undefined;
    notes?: string | undefined;
}

export interface TopUpResponse {
    mode?: 'BANK_TRANSFER' | 'PAYSTACK';
    status?: string;
    requestId?: string;
    authorizationUrl?: string;
    message: string;
    balance: number;
    reference: string;
}

export interface WalletFundingConfig {
    paystackEnabled: boolean;
    collectionBank: {
        bankName: string;
        accountNumber: string;
        accountName: string;
    };
}

export interface WalletFundingRequestRecord {
    id: string;
    amount: number | string;
    method: 'BANK_TRANSFER' | 'PAYSTACK' | string;
    status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
    reference: string;
    transferReference?: string | null;
    bankName?: string | null;
    receiptUrl?: string | null;
    receiptFileName?: string | null;
    notes?: string | null;
    rejectionReason?: string | null;
    reviewedBy?: string | null;
    reviewedAt?: string | null;
    createdAt: string;
}

export interface LoadCardResponse {
    status: string;
    reference: string;
    message: string;
}

/**
 * Get the current authenticated user's wallet balance.
 * GET /client/wallet/balance
 */
export const getWalletBalance = async (): Promise<WalletBalanceResponse> => {
    const response = await api.get<WalletBalanceResponse>('/client/wallet/balance');
    return response.data;
};

/**
 * Get comprehensive wallet records.
 * GET /client/wallet
 */
export const getWallet = async (): Promise<WalletResponse> => {
    const response = await api.get<WalletResponse>('/client/wallet');
    return response.data;
};

/**
 * Get the current authenticated user's wallet transactions.
 * GET /client/wallet/transactions
 */
export const getWalletTransactions = async (params: { page?: number; limit?: number } = {}): Promise<WalletTransactionsResponse> => {
    const response = await api.get<WalletTransactionsResponse>('/client/wallet/transactions', { params });
    return response.data;
};

/**
 * Top up the current authenticated user's wallet (Hybrid: Corporate Bank Transfer or Paystack).
 * POST /client/wallet/top-up
 */
export const topUpWalletApi = async (payload: number | TopUpPayload): Promise<TopUpResponse> => {
    const body = typeof payload === 'number' ? { amount: payload, method: 'BANK_TRANSFER' } : payload;
    const response = await api.post<TopUpResponse>('/client/wallet/top-up', body);
    return response.data;
};

/**
 * Get wallet funding configuration (Paystack availability + ESN collection bank details).
 * GET /client/wallet/funding-config
 */
export const getWalletFundingConfig = async (): Promise<WalletFundingConfig> => {
    const response = await api.get<WalletFundingConfig>('/client/wallet/funding-config');
    return response.data;
};

/**
 * List the authenticated client's wallet funding requests.
 * GET /client/wallet/funding-requests
 */
export const getMyFundingRequests = async (): Promise<WalletFundingRequestRecord[]> => {
    const response = await api.get<WalletFundingRequestRecord[]>('/client/wallet/funding-requests');
    return Array.isArray(response.data) ? response.data : [];
};

/**
 * Verify a Paystack callback reference and credit wallet idempotently.
 * GET /client/wallet/verify-paystack/:reference
 */
export const verifyPaystackTopUp = async (reference: string): Promise<{ success: boolean; balance: number; alreadyVerified?: boolean }> => {
    const response = await api.get(`/client/wallet/verify-paystack/${encodeURIComponent(reference)}`);
    return response.data;
};

/**
 * Load fuel card from the current authenticated user's wallet.
 * POST /client/wallet/load-card
 */
export const loadCardApi = async (vehicleId: string, amount: number): Promise<LoadCardResponse> => {
    const response = await api.post<LoadCardResponse>('/client/wallet/load-card', { vehicleId, amount });
    return response.data;
};
