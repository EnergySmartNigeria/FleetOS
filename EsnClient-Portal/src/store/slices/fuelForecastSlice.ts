import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { getFuelForecasts, type FuelForecastResponse } from '@/services/fuelService';
import { sanitizeConcatenatedNumber } from '@/utils/numberUtils';

interface FuelForecastState {
  data: FuelForecastResponse | null;
  isLoading: boolean;
  error: string | null;
}

const initialState: FuelForecastState = {
  data: null,
  isLoading: false,
  error: null,
};

export const fetchFuelForecasts = createAsyncThunk(
  'fuelForecast/fetchForecasts',
  async (_, { rejectWithValue }) => {
    try {
      const rawData = await getFuelForecasts();

      // Sanitize all numeric fields
      const data: FuelForecastResponse = {
        ...rawData,
        monthlyForecast: rawData.monthlyForecast.map(m => ({
          ...m,
          value: sanitizeConcatenatedNumber(m.value)
        })),
        averageConsumption: sanitizeConcatenatedNumber(rawData.averageConsumption),
        vehiclePredictions: rawData.vehiclePredictions.map(v => ({
          ...v,
          currentConsumption: sanitizeConcatenatedNumber(v.currentConsumption),
          predictedConsumption: sanitizeConcatenatedNumber(v.predictedConsumption)
        })),
        scenarios: rawData.scenarios.map(s => ({
          ...s,
          fuelNeed: sanitizeConcatenatedNumber(s.fuelNeed),
          cost: sanitizeConcatenatedNumber(s.cost),
          efficiency: sanitizeConcatenatedNumber(s.efficiency)
        })),
        costOptimizations: rawData.costOptimizations.map(o => ({
          ...o,
          currentMonthlySpend: sanitizeConcatenatedNumber(o.currentMonthlySpend),
          potentialMonthlySavings: sanitizeConcatenatedNumber(o.potentialMonthlySavings),
          annualImpact: sanitizeConcatenatedNumber(o.annualImpact)
        })),
        weeklyPattern: rawData.weeklyPattern.map(w => ({
          ...w,
          consumption: sanitizeConcatenatedNumber(w.consumption)
        })),
        budgetRecommendations: (rawData.budgetRecommendations || []).map(b => {
          const res: any = { ...b };
          if (b.investmentRequired !== undefined && b.investmentRequired !== null) {
            res.investmentRequired = sanitizeConcatenatedNumber(b.investmentRequired);
          }
          if (b.potentialSavings !== undefined && b.potentialSavings !== null) {
            res.potentialSavings = sanitizeConcatenatedNumber(b.potentialSavings);
          }
          return res;
        })
      };

      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch fuel forecasts');
    }
  }
);

export const generateFuelForecastsThunk = createAsyncThunk(
  'fuelForecast/generateForecasts',
  async (_, { rejectWithValue }) => {
    try {
      const rawData = await import('@/services/fuelService').then(m => m.generateFuelForecasts());

      // Sanitize all numeric fields
      const data: FuelForecastResponse = {
        ...rawData,
        monthlyForecast: rawData.monthlyForecast.map(m => ({
          ...m,
          value: sanitizeConcatenatedNumber(m.value)
        })),
        averageConsumption: sanitizeConcatenatedNumber(rawData.averageConsumption),
        vehiclePredictions: rawData.vehiclePredictions.map(v => ({
          ...v,
          currentConsumption: sanitizeConcatenatedNumber(v.currentConsumption),
          predictedConsumption: sanitizeConcatenatedNumber(v.predictedConsumption)
        })),
        scenarios: rawData.scenarios.map(s => ({
          ...s,
          fuelNeed: sanitizeConcatenatedNumber(s.fuelNeed),
          cost: sanitizeConcatenatedNumber(s.cost),
          efficiency: sanitizeConcatenatedNumber(s.efficiency)
        })),
        costOptimizations: rawData.costOptimizations.map(o => ({
          ...o,
          currentMonthlySpend: sanitizeConcatenatedNumber(o.currentMonthlySpend),
          potentialMonthlySavings: sanitizeConcatenatedNumber(o.potentialMonthlySavings),
          annualImpact: sanitizeConcatenatedNumber(o.annualImpact)
        })),
        weeklyPattern: rawData.weeklyPattern.map(w => ({
          ...w,
          consumption: sanitizeConcatenatedNumber(w.consumption)
        })),
        budgetRecommendations: (rawData.budgetRecommendations || []).map(b => {
          const res: any = { ...b };
          if (b.investmentRequired !== undefined && b.investmentRequired !== null) {
            res.investmentRequired = sanitizeConcatenatedNumber(b.investmentRequired);
          }
          if (b.potentialSavings !== undefined && b.potentialSavings !== null) {
            res.potentialSavings = sanitizeConcatenatedNumber(b.potentialSavings);
          }
          return res;
        })
      };

      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to generate fuel forecasts');
    }
  }
);

const fuelForecastSlice = createSlice({
  name: 'fuelForecast',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchFuelForecasts.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchFuelForecasts.fulfilled, (state, action) => {
        state.isLoading = false;
        state.data = action.payload;
      })
      .addCase(fetchFuelForecasts.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      .addCase(generateFuelForecastsThunk.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(generateFuelForecastsThunk.fulfilled, (state, action) => {
        state.isLoading = false;
        state.data = action.payload;
      })
      .addCase(generateFuelForecastsThunk.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearError } = fuelForecastSlice.actions;
export default fuelForecastSlice.reducer;
