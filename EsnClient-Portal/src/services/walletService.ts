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

export interface TopUpResponse {
    message: string;
    balance: number;
    reference: string;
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
 * Top up the current authenticated user's wallet.
 * POST /client/wallet/top-up
 */
export const topUpWalletApi = async (amount: number): Promise<TopUpResponse> => {
    const response = await api.post<TopUpResponse>('/client/wallet/top-up', { amount });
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
