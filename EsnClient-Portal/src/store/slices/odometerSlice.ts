import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import { getVehiclePerformance, type VehiclePerformance, getAnalyticsSummary, type AnalyticsSummary, getRefuelingHistory, type RefuelingEvent, getVehicleMaintenance, type VehicleMaintenance, getVehicleAlarms, type VehicleAlarm, getVehiclePredictiveAnalytics, type PredictiveAnalytics, getDriverScorecard, type DriverPerformance, getVehicleEfficiencies, type VehicleEfficiency, getOdometerReadings, type RawOdometerReading, getVehicleIncidents, type SafetyIncident } from '@/services/vehicleService';
import { sanitizeConcatenatedNumber } from '@/utils/numberUtils';

export interface OdometerReading {
  id: string;
  vehicleId: string;
  vehiclePlateNumber: string;
  date: Date;
  time: string;
  location: string;
  previousOdometer: number;
  currentOdometer: number;
  distanceTraveled: number;
  fuelConsumed: number;
  cost: string;
  fuelEfficiency: number; // km/L
  costPerKm: number;
  costPerLiter: number;
  driver?: {
    id: string;
    name: string;
  };
  createdAt: Date;
  updatedAt: Date;
}

// Removed local VehicleEfficiency interface, now using the one from vehicleService

interface OdometerState {
  readings: OdometerReading[];
  vehicleEfficiencies: VehicleEfficiency[];
  rawReadings: RawOdometerReading[];
  selectedReading: OdometerReading | null;
  performance: VehiclePerformance | null;
  analyticsSummary: AnalyticsSummary | null;
  refuelingHistory: RefuelingEvent[];
  maintenance: VehicleMaintenance | null;
  alarms: VehicleAlarm[];
  predictiveAnalytics: PredictiveAnalytics | null;
  driverScorecard: DriverPerformance[];
  isLoading: boolean;
  isPerformanceLoading: boolean;
  isMaintenanceLoading: boolean;
  isAnalyticsSummaryLoading: boolean;
  isRefuelingHistoryLoading: boolean;
  isAlarmsLoading: boolean;
  isPredictiveLoading: boolean;
  isDriverScorecardLoading: boolean;
  isRawReadingsLoading: boolean;
  incidents: SafetyIncident[];
  isIncidentsLoading: boolean;
  error: string | null;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  filters: {
    vehicleId: string;
    startDate: string;
    endDate: string;
    location: string;
  };
}

const initialState: OdometerState = {
  readings: [],
  vehicleEfficiencies: [],
  rawReadings: [],
  selectedReading: null,
  performance: null,
  analyticsSummary: null,
  refuelingHistory: [],
  maintenance: null,
  alarms: [],
  isLoading: false,
  isPerformanceLoading: false,
  isMaintenanceLoading: false,
  isAnalyticsSummaryLoading: false,
  isRefuelingHistoryLoading: false,
  isAlarmsLoading: false,
  error: null,
  pagination: {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  },
  filters: {
    vehicleId: '',
    startDate: '',
    endDate: '',
    location: '',
  },
  predictiveAnalytics: null,
  isPredictiveLoading: false,
  driverScorecard: [],
  isDriverScorecardLoading: false,
  isRawReadingsLoading: false,
  incidents: [],
  isIncidentsLoading: false,
};

// Async thunks
export const fetchOdometerReadings = createAsyncThunk(
  'odometer/fetchReadings',
  async (params: { page?: number; limit?: number; vehicleId?: string }, { rejectWithValue }) => {
    try {
      const allReadings = await getOdometerReadings();

      // Basic transformation from RawOdometerReading to OdometerReading
      // Since the raw API lacks many fields, we provide defaults for now
      const transformedReadings: OdometerReading[] = allReadings.map(raw => ({
        id: raw.id,
        vehicleId: raw.vehicleId,
        vehiclePlateNumber: '---', // Not in raw data
        date: new Date(raw.createdAt),
        time: new Date(raw.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        location: '---', // Not in raw data
        previousOdometer: 0, // Not in raw data
        currentOdometer: raw.reading,
        distanceTraveled: 0, // Not in raw data
        fuelConsumed: 0, // Not in raw data
        cost: '₦0', // Not in raw data
        fuelEfficiency: 0, // Not in raw data
        costPerKm: 0, // Not in raw data
        costPerLiter: 0, // Not in raw data
        createdAt: new Date(raw.createdAt),
        updatedAt: new Date(raw.createdAt),
      }));

      // Filter by vehicleId if provided
      const filteredReadings = params.vehicleId
        ? transformedReadings.filter(r => r.vehicleId === params.vehicleId)
        : transformedReadings;

      // Handle pagination locally for now
      const page = params.page || 1;
      const limit = params.limit || 10;
      const startIndex = (page - 1) * limit;
      const paginatedReadings = filteredReadings.slice(startIndex, startIndex + limit);

      return {
        readings: paginatedReadings,
        pagination: {
          page,
          limit,
          total: filteredReadings.length,
          totalPages: Math.ceil(filteredReadings.length / limit),
        },
      };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch odometer readings');
    }
  }
);

export const fetchVehiclePerformance = createAsyncThunk(
  'odometer/fetchPerformance',
  async (id: string, { rejectWithValue }) => {
    try {
      const data = await getVehiclePerformance(id);

      // Sanitize totalFuelCost if it comes as a concatenated string (backend bug)
      // Example observed: "025000.005000.0010000.00"
      if (typeof data.totalFuelCost === 'string' || (data.totalFuelCost as any).toString().includes('.')) {
        const rawValue = String(data.totalFuelCost);
        // If there's more than one dot and it's long, or if it matches the pattern of many decimals
        if ((rawValue.match(/\./g) || []).length > 1) {
          const components = rawValue.match(/\d+(\.\d+)?/g);
          if (components) {
            const sum = components.reduce((acc, val) => acc + parseFloat(val), 0);
            console.log(`DEBUG: Fixed concatenated Total Fuel Cost. Raw: ${rawValue}, Sum: ${sum}`);
            data.totalFuelCost = sum;

            // Recalculate derived metrics if they look broken
            if ((!data.averageFuelPrice || data.averageFuelPrice === 0) && data.totalFuelConsumed > 0) {
              data.averageFuelPrice = data.totalFuelCost / data.totalFuelConsumed;
            }
            if ((!data.costPerKm || data.costPerKm === 0) && data.totalDistance && data.totalDistance > 0) {
              data.costPerKm = data.totalFuelCost / data.totalDistance;
            }
          }
        }
      }

      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch vehicle performance');
    }
  }
);

export const fetchVehicleMaintenance = createAsyncThunk(
  'odometer/fetchMaintenance',
  async (id: string, { rejectWithValue }) => {
    try {
      const data = await getVehicleMaintenance(id);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch vehicle maintenance');
    }
  }
);

export const fetchAnalyticsSummary = createAsyncThunk(
  'odometer/fetchAnalyticsSummary',
  async (_, { rejectWithValue }) => {
    try {
      const data = await getAnalyticsSummary();

      if (data) {
        data.monthlyFuelCost = sanitizeConcatenatedNumber(data.monthlyFuelCost);
        data.lastMonthFuelCost = sanitizeConcatenatedNumber(data.lastMonthFuelCost);
        data.monthlyTotalDistance = sanitizeConcatenatedNumber(data.monthlyTotalDistance);
        data.lastMonthTotalDistance = sanitizeConcatenatedNumber(data.lastMonthTotalDistance);
        data.todaysDistance = sanitizeConcatenatedNumber(data.todaysDistance);
        data.averageEfficiency = sanitizeConcatenatedNumber(data.averageEfficiency);
      }

      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch analytics summary');
    }
  }
);

export const fetchRefuelingHistory = createAsyncThunk(
  'odometer/fetchRefuelingHistory',
  async (id: string, { rejectWithValue }) => {
    try {
      const data = await getRefuelingHistory(id);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch refueling history');
    }
  }
);

export const fetchVehicleAlarms = createAsyncThunk(
  'odometer/fetchAlarms',
  async (id: string, { rejectWithValue }) => {
    try {
      const data = await getVehicleAlarms(id);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch vehicle alarms');
    }
  }
);

export const fetchPredictiveAnalytics = createAsyncThunk(
  'odometer/fetchPredictiveAnalytics',
  async (id: string, { rejectWithValue }) => {
    try {
      const data = await getVehiclePredictiveAnalytics(id);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch predictive analytics');
    }
  }
);

export const fetchVehicleIncidents = createAsyncThunk(
  'odometer/fetchIncidents',
  async (id: string, { rejectWithValue }) => {
    try {
      const data = await getVehicleIncidents(id);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch vehicle incidents');
    }
  }
);

export const fetchDriverScorecard = createAsyncThunk(
  'odometer/fetchDriverScorecard',
  async (_, { rejectWithValue }) => {
    try {
      const data = await getDriverScorecard();
      return data.drivers;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch driver scorecard');
    }
  }
);


export const fetchVehicleEfficiencies = createAsyncThunk(
  'odometer/fetchVehicleEfficiencies',
  async (_, { rejectWithValue }) => {
    try {
      const data = await getVehicleEfficiencies();
      return data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch vehicle efficiencies');
    }
  }
);

export const fetchRawOdometerReadings = createAsyncThunk(
  'odometer/fetchRawReadings',
  async (_, { rejectWithValue }) => {
    try {
      const data = await getOdometerReadings();
      return data;
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to fetch odometer readings');
    }
  }
);

export const createOdometerReading = createAsyncThunk(
  'odometer/createReading',
  async (readingData: Omit<OdometerReading, 'id' | 'createdAt' | 'updatedAt'>, { rejectWithValue }) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));

      const newReading: OdometerReading = {
        ...readingData,
        id: Date.now().toString(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      return newReading;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to create odometer reading');
    }
  }
);

export const updateOdometerReading = createAsyncThunk(
  'odometer/updateReading',
  async ({ id, data }: { id: string; data: Partial<OdometerReading> }, { rejectWithValue }) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));

      return { id, data: { ...data, updatedAt: new Date() } };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to update odometer reading');
    }
  }
);

export const deleteOdometerReading = createAsyncThunk(
  'odometer/deleteReading',
  async (id: string, { rejectWithValue }) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return id;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to delete odometer reading');
    }
  }
);

const odometerSlice = createSlice({
  name: 'odometer',
  initialState,
  reducers: {
    setSelectedReading: (state, action: PayloadAction<OdometerReading | null>) => {
      state.selectedReading = action.payload;
    },
    setFilters: (state, action: PayloadAction<Partial<OdometerState['filters']>>) => {
      state.filters = { ...state.filters, ...action.payload };
    },
    clearFilters: (state) => {
      state.filters = initialState.filters;
    },
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    // Fetch odometer readings
    builder
      .addCase(fetchOdometerReadings.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchOdometerReadings.fulfilled, (state, action) => {
        state.isLoading = false;
        state.readings = action.payload.readings;
        state.pagination = action.payload.pagination;
      })
      .addCase(fetchOdometerReadings.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Fetch Vehicle Performance
    builder
      .addCase(fetchVehiclePerformance.pending, (state) => {
        state.isPerformanceLoading = true;
        state.error = null;
      })
      .addCase(fetchVehiclePerformance.fulfilled, (state, action) => {
        state.isPerformanceLoading = false;
        state.performance = action.payload;
      })
      .addCase(fetchVehiclePerformance.rejected, (state, action) => {
        state.isPerformanceLoading = false;
        state.error = action.payload as string;
      });

    // Fetch Vehicle Maintenance
    builder
      .addCase(fetchVehicleMaintenance.pending, (state) => {
        state.isMaintenanceLoading = true;
        state.error = null;
      })
      .addCase(fetchVehicleMaintenance.fulfilled, (state, action) => {
        state.isMaintenanceLoading = false;
        state.maintenance = action.payload;
      })
      .addCase(fetchVehicleMaintenance.rejected, (state, action) => {
        state.isMaintenanceLoading = false;
        state.error = action.payload as string;
      });

    // Fetch Analytics Summary
    builder
      .addCase(fetchAnalyticsSummary.pending, (state) => {
        state.isAnalyticsSummaryLoading = true;
        state.error = null;
      })
      .addCase(fetchAnalyticsSummary.fulfilled, (state, action) => {
        state.isAnalyticsSummaryLoading = false;
        state.analyticsSummary = action.payload;
      })
      .addCase(fetchAnalyticsSummary.rejected, (state, action) => {
        state.isAnalyticsSummaryLoading = false;
        state.error = action.payload as string;
      });

    // Fetch Refueling History
    builder
      .addCase(fetchRefuelingHistory.pending, (state) => {
        state.isRefuelingHistoryLoading = true;
        state.error = null;
      })
      .addCase(fetchRefuelingHistory.fulfilled, (state, action) => {
        state.isRefuelingHistoryLoading = false;
        state.refuelingHistory = action.payload;
      })
      .addCase(fetchRefuelingHistory.rejected, (state, action) => {
        state.isRefuelingHistoryLoading = false;
        state.refuelingHistory = [];
        state.error = action.payload as string;
      });

    // Fetch Alarms
    builder
      .addCase(fetchVehicleAlarms.pending, (state) => {
        state.isAlarmsLoading = true;
        state.error = null;
      })
      .addCase(fetchVehicleAlarms.fulfilled, (state, action) => {
        state.isAlarmsLoading = false;
        state.alarms = action.payload;
      })
      .addCase(fetchVehicleAlarms.rejected, (state, action) => {
        state.isAlarmsLoading = false;
        state.alarms = [];
        state.error = action.payload as string;
      });

    // Fetch vehicle efficiencies
    builder
      .addCase(fetchVehicleEfficiencies.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchVehicleEfficiencies.fulfilled, (state, action) => {
        state.isLoading = false;
        state.vehicleEfficiencies = action.payload;
      })
      .addCase(fetchVehicleEfficiencies.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      })
      // Fetch Raw Readings
      .addCase(fetchRawOdometerReadings.pending, (state) => {
        state.isRawReadingsLoading = true;
        state.error = null;
      })
      .addCase(fetchRawOdometerReadings.fulfilled, (state, action) => {
        state.isRawReadingsLoading = false;
        state.rawReadings = action.payload;
      })
      .addCase(fetchRawOdometerReadings.rejected, (state, action) => {
        state.isRawReadingsLoading = false;
        state.error = action.payload as string;
      });

    // Create odometer reading
    builder
      .addCase(createOdometerReading.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(createOdometerReading.fulfilled, (state, action) => {
        state.isLoading = false;
        state.readings.unshift(action.payload);
        state.pagination.total += 1;
      })
      .addCase(createOdometerReading.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Update odometer reading
    builder
      .addCase(updateOdometerReading.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(updateOdometerReading.fulfilled, (state, action) => {
        state.isLoading = false;
        const index = state.readings.findIndex((r) => r.id === action.payload.id);
        if (index !== -1) {
          state.readings[index] = { ...state.readings[index], ...action.payload.data };
        }
      })
      .addCase(updateOdometerReading.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Delete odometer reading
    builder
      .addCase(deleteOdometerReading.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(deleteOdometerReading.fulfilled, (state, action) => {
        state.isLoading = false;
        state.readings = state.readings.filter((r) => r.id !== action.payload);
        state.pagination.total -= 1;
      })
      .addCase(deleteOdometerReading.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Fetch Predictive Analytics
    builder
      .addCase(fetchPredictiveAnalytics.pending, (state) => {
        state.isPredictiveLoading = true;
        state.error = null;
      })
      .addCase(fetchPredictiveAnalytics.fulfilled, (state, action) => {
        state.isPredictiveLoading = false;
        state.predictiveAnalytics = action.payload;
      })
      .addCase(fetchPredictiveAnalytics.rejected, (state, action) => {
        state.isPredictiveLoading = false;
        state.error = action.payload as string;
      })
      // Driver Scorecard
      .addCase(fetchDriverScorecard.pending, (state) => {
        state.isDriverScorecardLoading = true;
        state.error = null;
      })
      .addCase(fetchDriverScorecard.fulfilled, (state, action) => {
        state.isDriverScorecardLoading = false;
        state.driverScorecard = action.payload;
      })
      .addCase(fetchDriverScorecard.rejected, (state, action) => {
        state.isDriverScorecardLoading = false;
        state.error = action.payload as string;
      });

    // Fetch Vehicle Incidents
    builder
      .addCase(fetchVehicleIncidents.pending, (state) => {
        state.isIncidentsLoading = true;
        state.error = null;
      })
      .addCase(fetchVehicleIncidents.fulfilled, (state, action) => {
        state.isIncidentsLoading = false;
        state.incidents = action.payload;
      })
      .addCase(fetchVehicleIncidents.rejected, (state, action) => {
        state.isIncidentsLoading = false;
        state.incidents = [];
        state.error = action.payload as string;
      });
  },
});

export const { setSelectedReading, setFilters, clearFilters, clearError } = odometerSlice.actions;
export default odometerSlice.reducer;
