import api from './api';

export interface GeneralTransaction {
    id: string;
    amount: number;
    currency: string;
    type: 'card_spend' | 'wallet_funding' | 'withdrawal' | 'card_load' | 'fee' | 'service_charge';
    status: 'pending' | 'completed' | 'failed';
    reference: string;
    description: string;
    createdAt: string;
    metadata?: Record<string, any>;
    merchantName?: string;
    vehicleId?: string;
    fee?: number;
    totalAmount?: number;
    onafriqTransactionId?: string;
    onafriqAccountId?: string;
}

export interface TransactionsResponse {
    data: GeneralTransaction[];
    total: number;
    page: number;
    limit: number;
    summary?: {
        totalAmount: number;
        remainingBalance: number;
    };
}

export interface TransactionParams {
    page?: number;
    limit?: number;
    startDate?: string | undefined;
    endDate?: string | undefined;
    type?: string | undefined;
    status?: string | undefined;
    search?: string | undefined;
    cid?: string | undefined;
    plateNumber?: string | undefined;
}

/**
 * Get general transaction history.
 * GET /client/transactions
 */
export const getTransactions = async (params: TransactionParams): Promise<TransactionsResponse> => {
    const response = await api.get<TransactionsResponse>('/client/transactions', { params });
    return response.data;
};
