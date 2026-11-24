import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import { getFuelHistory, type FuelHistoryLog, type FuelHistoryParams } from '@/services/fuelService';
import { sanitizeConcatenatedNumber } from '@/utils/numberUtils';

interface FuelLogsState {
  logs: FuelHistoryLog[];
  total: number;
  fraudAlertsCount: number;
  isLoading: boolean;
  error: string | null;
  params: FuelHistoryParams;
}

const initialState: FuelLogsState = {
  logs: [],
  total: 0,
  fraudAlertsCount: 0,
  isLoading: false,
  error: null,
  params: {
    page: 1,
    limit: 10,
    search: '',
    vehicleId: '',
    product: '',
    fraudOnly: false,
    startDate: '',
    endDate: '',
  },
};

export const fetchFuelLogs = createAsyncThunk(
  'fuelLogs/fetchLogs',
  async (params: FuelHistoryParams, { rejectWithValue }) => {
    try {
      const data = await getFuelHistory(params);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch fuel history');
    }
  }
);

const fuelLogsSlice = createSlice({
  name: 'fuelLogs',
  initialState,
  reducers: {
    setParams: (state, action: PayloadAction<Partial<FuelHistoryParams>>) => {
      state.params = { ...state.params, ...action.payload };
    },
    resetParams: (state) => {
      state.params = initialState.params;
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchFuelLogs.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchFuelLogs.fulfilled, (state, action) => {
        state.isLoading = false;
        state.logs = action.payload.data.map(log => ({
          ...log,
          cost: sanitizeConcatenatedNumber(log.cost),
          litres: sanitizeConcatenatedNumber(log.litres),
          balance: sanitizeConcatenatedNumber(log.balance)
        }));
        state.total = sanitizeConcatenatedNumber(action.payload.total);
        state.fraudAlertsCount = sanitizeConcatenatedNumber(action.payload.fraudAlertsCount);
      })
      .addCase(fetchFuelLogs.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const { setParams, resetParams, clearError } = fuelLogsSlice.actions;
export default fuelLogsSlice.reducer;
