import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import { getTransactions, type GeneralTransaction } from '@/services/transactionService';

export type Transaction = GeneralTransaction;

interface TransactionsState {
  transactions: Transaction[];
  selectedTransaction: Transaction | null;
  isLoading: boolean;
  error: string | null;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  filters: {
    search: string;
    status: string;
    type: string;
    vehicleId: string;
    startDate: string;
    endDate: string;
    plateNumber: string;
  };
  stats: {
    totalTransactions: number;
    totalAmount: number;
    totalQuantity: number;
    averagePerTransaction: number;
    remainingBalance?: number;
  };
}

const initialState: TransactionsState = {
  transactions: [],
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
    search: '',
    status: '',
    type: '',
    vehicleId: '',
    startDate: '',
    endDate: '',
    plateNumber: '',
  },
  stats: {
    totalTransactions: 0,
    totalAmount: 0,
    totalQuantity: 0,
    averagePerTransaction: 0,
  },
};

export const fetchTransactions = createAsyncThunk(
  'transactions/fetchTransactions',
  async (params: {
    page?: number;
    limit?: number;
    startDate?: string | undefined;
    endDate?: string | undefined;
    type?: string | undefined;
    status?: string | undefined;
    search?: string | undefined;
    cid?: string | undefined;
    plateNumber?: string | undefined;
  }, { rejectWithValue }) => {
    try {
      const data = await getTransactions(params);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch transactions');
    }
  }
);

export const fetchTransactionById = createAsyncThunk(
  'transactions/fetchTransactionById',
  async (id: string, { rejectWithValue }) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 300));

      const mockTransaction: Transaction = {
        id,
        amount: 25000,
        currency: 'NGN',
        type: 'card_spend',
        status: 'completed',
        reference: 'TXN-2025-001234',
        description: 'Payment for Fuel',
        createdAt: new Date('2025-12-03').toISOString(),
      };

      return mockTransaction;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch transaction');
    }
  }
);

const transactionsSlice = createSlice({
  name: 'transactions',
  initialState,
  reducers: {
    setSelectedTransaction: (state, action: PayloadAction<Transaction | null>) => {
      state.selectedTransaction = action.payload;
    },
    setFilters: (state, action: PayloadAction<Partial<TransactionsState['filters']>>) => {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearFilters: (state) => {
      state.filters = initialState.filters;
      state.pagination.page = 1;
    },
    setPage: (state, action: PayloadAction<number>) => {
      state.pagination.page = action.payload;
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchTransactions.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchTransactions.fulfilled, (state, action) => {
        state.isLoading = false;
        state.transactions = action.payload.data;
        state.pagination = {
          page: action.payload.page,
          limit: action.payload.limit,
          total: action.payload.total,
          totalPages: Math.ceil(action.payload.total / action.payload.limit),
        };
        if (action.payload.summary) {
          state.stats.totalAmount = action.payload.summary.totalAmount;
          state.stats.remainingBalance = action.payload.summary.remainingBalance;
        }
      })
      .addCase(fetchTransactions.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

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

export const { setSelectedTransaction, setFilters, clearFilters, setPage, clearError } = transactionsSlice.actions;
export default transactionsSlice.reducer;
