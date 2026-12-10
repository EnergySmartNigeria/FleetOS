import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { getFuelStatus, type FuelStatusResponse } from '@/services/fuelService';
import { getTransactions } from '@/services/transactionService';
import { getFleetSummary, type FleetVehicle } from '@/services/vehicleService';
import { startOfDay, startOfWeek } from 'date-fns';
import { sanitizeConcatenatedNumber } from '@/utils/numberUtils';

interface FuelStatusState {
  data: FuelStatusResponse | null;
  vehicles: FleetVehicle[];
  isLoading: boolean;
  error: string | null;
}

const initialState: FuelStatusState = {
  data: null,
  vehicles: [],
  isLoading: false,
  error: null,
};

export const fetchFuelStatuses = createAsyncThunk(
  'fuelStatus/fetchStatuses',
  async (_, { rejectWithValue }) => {
    try {
      const sevenDaysAgo = new Date();
      sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

      const [fuelStatus, vehicles, transactionsResponse] = await Promise.all([
        getFuelStatus(),
        getFleetSummary(),
        getTransactions({
          startDate: sevenDaysAgo.toISOString().split('T')[0],
          limit: 1000,
          type: 'card_spend',
          status: 'completed'
        })
      ]);

      const transactions = transactionsResponse.data;
      const today = startOfDay(new Date());
      const weekStart = startOfWeek(new Date(), { weekStartsOn: 1 }); // Monday start

      let todayTotal = 0;
      let weeklyTotal = 0;

      transactions.forEach(tx => {
        const txDate = new Date(tx.createdAt);
        if (isNaN(txDate.getTime())) return; // skip invalid dates

        const amount = sanitizeConcatenatedNumber(tx.amount);

        if (txDate.getTime() >= today.getTime()) {
          todayTotal += amount;
        }
        if (txDate.getTime() >= weekStart.getTime()) {
          weeklyTotal += amount;
        }
      });

      // Helper to sanitize and reformat a FuelStat value
      const sanitizeStat = (stat: any, prefix = '₦'): any => {
        if (!stat) return stat;
        const rawValue = String(stat.value).replace(/[^0-9.]/g, '');
        const sanitizedNum = sanitizeConcatenatedNumber(rawValue);
        return {
          ...stat,
          value: prefix ? `${prefix}${sanitizedNum.toLocaleString()}` : sanitizedNum.toLocaleString()
        };
      };

      // Update the fuelStatus with real-time calculated values and sanitized data
      const updatedData: FuelStatusResponse = {
        ...fuelStatus,
        todaySpend: {
          value: `₦${todayTotal.toLocaleString()}`,
          trend: fuelStatus.todaySpend.trend,
          isPositive: fuelStatus.todaySpend.isPositive
        },
        weeklySpend: {
          value: `₦${weeklyTotal.toLocaleString()}`,
          trend: fuelStatus.weeklySpend.trend,
          isPositive: fuelStatus.weeklySpend.isPositive
        },
        totalBalance: sanitizeStat(fuelStatus.totalBalance),
        activeVehicles: fuelStatus.activeVehicles,
        fleetUtilization: fuelStatus.fleetUtilization || {
          value: '0%',
          trend: 'No data available',
          isPositive: false,
        },
      };

      return {
        updatedData,
        vehicles: vehicles.map((fv) => {
          // Never fabricate a fake hourly burn rate when the engine is OFF.
          if (!fv.ignitionStatus) {
            return {
              ...fv,
              currentFuelConsumption: null,
              currentConsumptionMethod: null,
            };
          }
          const backendConsumption =
            fv.currentFuelConsumption != null && !isNaN(Number(fv.currentFuelConsumption))
              ? Number(fv.currentFuelConsumption)
              : null;
          return {
            ...fv,
            currentFuelConsumption: backendConsumption,
            currentConsumptionMethod:
              backendConsumption != null ? fv.currentConsumptionMethod || 'L/100KM' : null,
          };
        }),
      };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch fuel status');
    }
  }
);

const fuelStatusSlice = createSlice({
  name: 'fuelStatus',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchFuelStatuses.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchFuelStatuses.fulfilled, (state, action) => {
        state.isLoading = false;
        state.data = action.payload.updatedData;
        state.vehicles = action.payload.vehicles;
      })
      .addCase(fetchFuelStatuses.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearError } = fuelStatusSlice.actions;
export default fuelStatusSlice.reducer;
