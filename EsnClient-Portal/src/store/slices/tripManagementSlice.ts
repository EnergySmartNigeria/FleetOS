import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import * as tripService from '@/services/tripService';
import { type Trip, type TripSummary, type ScheduleTripDto, type PlanTripFuelDto, type TripFuelPlanResponse } from '@/services/tripService';

interface TripManagementState {
  trips: Trip[];
  activeTrips: Trip[];
  summary: TripSummary | null;
  fuelPlanResult: TripFuelPlanResponse | null;
  isCalculatingFuel: boolean;
  isLoading: boolean;
  error: string | null;
}

const initialState: TripManagementState = {
  trips: [],
  activeTrips: [],
  summary: null,
  fuelPlanResult: null,
  isCalculatingFuel: false,
  isLoading: false,
  error: null,
};

export const fetchTrips = createAsyncThunk(
  'tripManagement/fetchTrips',
  async (_, { rejectWithValue }) => {
    try {
      return await tripService.getAllTrips();
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch trips');
    }
  }
);

export const fetchActiveTrips = createAsyncThunk(
  'tripManagement/fetchActiveTrips',
  async (_, { rejectWithValue }) => {
    try {
      return await tripService.getActiveTrips();
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch active trips');
    }
  }
);

export const fetchTripSummary = createAsyncThunk(
  'tripManagement/fetchTripSummary',
  async (_, { rejectWithValue }) => {
    try {
      return await tripService.getTripSummary();
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch trip summary');
    }
  }
);

export const createTrip = createAsyncThunk(
  'tripManagement/createTrip',
  async (data: ScheduleTripDto, { rejectWithValue }) => {
    try {
      return await tripService.scheduleTrip(data);
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to schedule trip');
    }
  }
);

export const updateTripStatus = createAsyncThunk(
  'tripManagement/updateTripStatus',
  async ({ id, action }: { id: string; action: 'start' | 'pause' | 'cancel' }, { rejectWithValue }) => {
    try {
      return await tripService.updateTripStatus(id, action);
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to update trip status');
    }
  }
);

export const deleteTrip = createAsyncThunk(
  'tripManagement/deleteTrip',
  async (id: string, { rejectWithValue }) => {
    try {
      await tripService.deleteTrip(id);
      return id;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to delete trip');
    }
  }
);

export const calculateTripFuelPlan = createAsyncThunk(
  'tripManagement/calculateTripFuelPlan',
  async (data: PlanTripFuelDto, { rejectWithValue }) => {
    try {
      return await tripService.planTripFuel(data);
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to calculate trip fuel plan');
    }
  }
);

const tripManagementSlice = createSlice({
  name: 'tripManagement',
  initialState,
  reducers: {
    clearError: (state) => {
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchTrips.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchTrips.fulfilled, (state, action) => {
        state.isLoading = false;
        state.trips = action.payload;
      })
      .addCase(fetchTrips.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    builder
      .addCase(fetchActiveTrips.fulfilled, (state, action) => {
        state.activeTrips = action.payload;
      });

    builder
      .addCase(fetchTripSummary.fulfilled, (state, action) => {
        state.summary = action.payload;
      });

    builder
      .addCase(createTrip.fulfilled, (state, action) => {
        state.trips.unshift(action.payload);
        if (state.summary) {
          state.summary.scheduledUpcoming += 1;
        }
      });

    builder
      .addCase(updateTripStatus.fulfilled, (state, action) => {
        const index = state.trips.findIndex((t) => t.id === action.payload.id);
        if (index !== -1) {
          state.trips[index] = action.payload;
        }
        // Refresh active trips if status changed to in-progress
        if (action.payload.status === 'in-progress') {
           const exists = state.activeTrips.find(t => t.id === action.payload.id);
           if (!exists) state.activeTrips.unshift(action.payload);
        }
      });

    builder
      .addCase(deleteTrip.fulfilled, (state, action) => {
        state.trips = state.trips.filter((t) => t.id !== action.payload);
        state.activeTrips = state.activeTrips.filter((t) => t.id !== action.payload);
      });

    builder
      .addCase(calculateTripFuelPlan.pending, (state) => {
        state.isCalculatingFuel = true;
        state.error = null;
      })
      .addCase(calculateTripFuelPlan.fulfilled, (state, action) => {
        state.isCalculatingFuel = false;
        state.fuelPlanResult = action.payload;
      })
      .addCase(calculateTripFuelPlan.rejected, (state, action) => {
        state.isCalculatingFuel = false;
        state.error = action.payload as string;
      });
  },
});

export const { clearError } = tripManagementSlice.actions;
export default tripManagementSlice.reducer;
