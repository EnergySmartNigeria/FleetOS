import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import { getWalletTransactions, topUpWalletApi, loadCardApi, getWalletBalance } from '@/services/walletService';

export interface WalletTransaction {
  id: string;
  type: 'credit' | 'debit';
  category: 'top_up' | 'fuel_purchase' | 'refund' | 'card_load' | 'withdrawal' | 'fee';
  amount: number;
  balance: number; // Balance after transaction
  description: string;
  reference: string;
  status: 'completed' | 'pending' | 'failed';
  paymentMethod?: 'bank_transfer' | 'card' | 'ussd' | 'wallet';
  metadata?: {
    vehicleId?: string;
    cardNumber?: string;
    transactionId?: string;
  };
  createdAt: Date;
}

export interface WalletStats {
  totalBalance: number;
  totalCredits: number;
  totalDebits: number;
  monthlySpending: number;
  pendingTransactions: number;
  lastTopUp?: Date;
  averageMonthlySpend: number;
  cardsLoaded: number;
}

export interface TopUpRequest {
  amount: number;
  paymentMethod: 'bank_transfer' | 'card' | 'ussd';
  reference?: string;
}

interface WalletState {
  balance: number;
  transactions: WalletTransaction[];
  stats: WalletStats;
  selectedTransaction: WalletTransaction | null;
  isLoading: boolean;
  error: string | null;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  filters: {
    type: string;
    category: string;
    status: string;
    startDate: string;
    endDate: string;
  };
}

const initialState: WalletState = {
  balance: 0,
  transactions: [],
  stats: {
    totalBalance: 0,
    totalCredits: 0,
    totalDebits: 0,
    monthlySpending: 0,
    pendingTransactions: 0,
    averageMonthlySpend: 0,
    cardsLoaded: 0,
  },
  selectedTransaction: null,
  isLoading: false,
  error: null,
  pagination: {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  },
  filters: {
    type: '',
    category: '',
    status: '',
    startDate: '',
    endDate: '',
  },
};

// Async thunks
export const fetchWalletBalance = createAsyncThunk(
  'wallet/fetchBalance',
  async (_, { rejectWithValue }) => {
    try {
      const data = await getWalletBalance();
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch wallet balance');
    }
  }
);

export const fetchWalletTransactions = createAsyncThunk(
  'wallet/fetchTransactions',
  async (params: { page?: number; limit?: number; type?: string; category?: string }, { rejectWithValue }) => {
    try {
      const data = await getWalletTransactions(params);

      // Map the generic data to WalletTransaction if necessary, 
      // or assume the API returns the correct shape.
      // For now, we use a simple mapper if the API returns snake_case
      const transactions: WalletTransaction[] = (data.data || []).map((t: any) => {
        const rawType = String(t.type || '').toUpperCase();
        const isCredit =
          rawType === 'CREDIT' ||
          rawType === 'WALLET_FUNDING' ||
          rawType === 'TOP_UP' ||
          rawType === 'REFUND';
        const rawStatus = String(t.status || 'completed').toLowerCase();
        const status: 'completed' | 'pending' | 'failed' =
          rawStatus === 'completed' || rawStatus === 'success' || rawStatus === 'approved'
            ? 'completed'
            : rawStatus === 'pending'
              ? 'pending'
              : 'failed';
        return {
          id: t.id || t.reference,
          type: isCredit ? 'credit' : 'debit',
          category:
            rawType === 'WALLET_FUNDING'
              ? 'top_up'
              : rawType === 'CARD_LOAD' || rawType === 'CARD_FUNDING'
                ? 'card_load'
                : t.category || 'fuel_purchase',
          amount: Number(t.amount || 0),
          balance: Number(t.balance || 0),
          description: t.description || 'Transaction',
          reference: t.reference || '',
          status,
          paymentMethod: t.payment_method || t.paymentMethod,
          metadata: t.metadata,
          createdAt: new Date(t.created_at || t.createdAt || Date.now()),
        };
      });

      return {
        transactions,
        pagination: {
          page: data.page,
          limit: data.limit,
          total: data.total,
          totalPages: Math.ceil(data.total / data.limit),
        },
      };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch wallet transactions');
    }
  }
);

export const topUpWallet = createAsyncThunk(
  'wallet/topUp',
  async (amount: number, { rejectWithValue }) => {
    try {
      const data = await topUpWalletApi(amount);

      return {
        newBalance: data.balance,
        reference: data.reference,
        message: data.message
      };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to top up wallet');
    }
  }
);

export const loadCardFromWallet = createAsyncThunk(
  'wallet/loadCard',
  async ({ vehicleId, amount }: { vehicleId: string; amount: number }, { dispatch, rejectWithValue }) => {
    try {
      const data = await loadCardApi(vehicleId, amount);

      // Refresh balance after successful load
      dispatch(fetchWalletBalance());

      return {
        status: data.status,
        reference: data.reference,
        message: data.message
      };
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || error.message || 'Failed to load card');
    }
  }
);

export const withdrawFromWallet = createAsyncThunk(
  'wallet/withdraw',
  async ({ amount, bankAccount }: { amount: number; bankAccount: string }, { rejectWithValue }) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 1500));

      const newTransaction: WalletTransaction = {
        id: Date.now().toString(),
        type: 'debit',
        category: 'withdrawal',
        amount,
        balance: 2500000 - amount,
        description: `Withdrawal to ${bankAccount}`,
        reference: `WTH-${Date.now()}`,
        status: 'pending',
        paymentMethod: 'bank_transfer',
        createdAt: new Date(),
      };

      return {
        transaction: newTransaction,
        newBalance: newTransaction.balance,
      };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to withdraw from wallet');
    }
  }
);

export const fetchTransactionById = createAsyncThunk(
  'wallet/fetchTransactionById',
  async (id: string, { rejectWithValue }) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 300));

      const mockTransaction: WalletTransaction = {
        id,
        type: 'credit',
        category: 'top_up',
        amount: 500000,
        balance: 2500000,
        description: 'Wallet top-up via bank transfer',
        reference: 'TOP-2025-001234',
        status: 'completed',
        paymentMethod: 'bank_transfer',
        createdAt: new Date('2025-12-03T10:30:00'),
      };

      return mockTransaction;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch transaction');
    }
  }
);

const walletSlice = createSlice({
  name: 'wallet',
  initialState,
  reducers: {
    setSelectedTransaction: (state, action: PayloadAction<WalletTransaction | null>) => {
      state.selectedTransaction = action.payload;
    },
    setFilters: (state, action: PayloadAction<Partial<WalletState['filters']>>) => {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearFilters: (state) => {
      state.filters = initialState.filters;
    },
    clearError: (state) => {
      state.error = null;
    },
    updateBalance: (state, action: PayloadAction<number>) => {
      state.balance = action.payload;
      state.stats.totalBalance = action.payload;
    },
  },
  extraReducers: (builder) => {
    // Fetch wallet balance
    builder
      .addCase(fetchWalletBalance.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchWalletBalance.fulfilled, (state, action) => {
        state.isLoading = false;
        console.log('DEBUG: Wallet balance fetched:', action.payload);
        state.balance = action.payload.balance;
        state.stats.totalBalance = action.payload.balance;
      })
      .addCase(fetchWalletBalance.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Fetch wallet transactions
    builder
      .addCase(fetchWalletTransactions.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchWalletTransactions.fulfilled, (state, action) => {
        state.isLoading = false;
        state.transactions = action.payload.transactions;
        state.pagination = action.payload.pagination;

        // Calculate stats from transactions (limited to current set)
        const credits = action.payload.transactions
          .filter((t: WalletTransaction) => t.type === 'credit')
          .reduce((sum: number, t: WalletTransaction) => sum + t.amount, 0);

        const debits = action.payload.transactions
          .filter((t: WalletTransaction) => t.type === 'debit')
          .reduce((sum: number, t: WalletTransaction) => sum + t.amount, 0);

        const cardsLoaded = action.payload.transactions
          .filter((t: WalletTransaction) => t.category === 'card_load')
          .length;

        state.stats.totalCredits = credits;
        state.stats.totalDebits = debits;
        state.stats.cardsLoaded = cardsLoaded;
        state.stats.pendingTransactions = action.payload.transactions.filter((t: WalletTransaction) => t.status === 'pending').length;
        // In a real app, 'totalLoaded' might be different from 'totalDebits', 
        // but for now we'll use a derived count or sum. 
        // We'll add a 'cardsLoaded' field to stats if needed, or just repurpose an existing one.
        // For now, let's keep it simple.
      })
      .addCase(fetchWalletTransactions.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Top up wallet
    builder
      .addCase(topUpWallet.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(topUpWallet.fulfilled, (state, action) => {
        state.isLoading = false;
        state.balance = action.payload.newBalance;
        state.stats.totalBalance = action.payload.newBalance;
        // The API might not return the full transaction object yet, 
        // so we might need to fetch transactions again to update the list.
      })
      .addCase(topUpWallet.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Load card from wallet
    builder
      .addCase(loadCardFromWallet.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(loadCardFromWallet.fulfilled, (state) => {
        state.isLoading = false;
        // Balance is updated via fetchWalletBalance dispatch in the thunk
      })
      .addCase(loadCardFromWallet.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Withdraw from wallet
    builder
      .addCase(withdrawFromWallet.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(withdrawFromWallet.fulfilled, (state, action) => {
        state.isLoading = false;
        state.transactions.unshift(action.payload.transaction);
        state.balance = action.payload.newBalance;
        state.stats.totalBalance = action.payload.newBalance;
        state.stats.totalDebits += action.payload.transaction.amount;
        state.stats.pendingTransactions += 1;
        state.pagination.total += 1;
      })
      .addCase(withdrawFromWallet.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Fetch transaction by ID
    builder
      .addCase(fetchTransactionById.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchTransactionById.fulfilled, (state, action) => {
        state.isLoading = false;
        state.selectedTransaction = action.payload;
      })
      .addCase(fetchTransactionById.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const {
  setSelectedTransaction,
  setFilters,
  clearFilters,
  clearError,
  updateBalance,
} = walletSlice.actions;

export default walletSlice.reducer;
