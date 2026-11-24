import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import {
  getFleetSummary,
  getVehicleDashboard,
  getVehiclePlayback,
  getVehicleIncidents,
  addVehicleApi,
  createAdminVehicleApi,
  updateVehicleApi,
  deleteVehicleApi,
  assignCardToVehicleApi,
  type FleetVehicle,
  type VehicleDashboardResponse,
  type VehiclePlaybackResponse,
  type SafetyIncident,
  type CreateVehicleRequest,
  type AdminCreateVehicleRequest,
  type AdminVehicleResponse,
} from '@/services/vehicleService';
import { resolveFuelConsumption } from '@/utils/fuelConsumptionTracker';

export interface Vehicle {
  id: string;
  plateNumber: string;
  make: string;
  model: string;
  year: number;
  vin: string;
  fuelType: 'petrol' | 'diesel' | 'electric' | 'hybrid';
  status: 'active' | 'inactive' | 'maintenance';
  driver?: {
    id: string;
    name: string;
  };
  department?: string;
  assignedDriver?: string;
  contractId?: string;
  baseOdometer?: number;
  lastService?: Date;
  nextService?: Date;
  mileage: number;
  fuelCardNumber?: string;
  accountId?: string;
  currentRPM?: number | undefined;
  coolantTemp?: number | undefined;
  remainingFuel?: number | undefined;
  fuelLevel?: number | undefined;
  tankCapacity?: number | undefined;
  fuelBaseline?: number | undefined;
  remainingFuelPercentage?: number | undefined;
  deviceAccumulatedMileage?: number | undefined;
  runningBalance?: number;
  currentMileage?: number | undefined;
  iccid?: string | undefined;
  imei?: string | undefined;
  trackerModel?: string | undefined;
  serviceExpiry?: string | undefined;
  activatedAt?: string | undefined;
  trackerOil?: number | undefined;
  timeSinceEngineStart?: number | undefined;
  airFlow?: number | undefined;
  intakeAirTemp?: number | undefined;
  acceleratorPedalPosition?: number | undefined;
  relativeThrottleOpening?: number | undefined;
  absoluteThrottleOpening?: number | undefined;
  currentFuelConsumption?: number | null;
  currentConsumptionMethod?: string | null;
  useVirtualFuelTracking?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface VehiclesState {
  vehicles: Vehicle[];
  fleetSummary: FleetVehicle[];
  selectedVehicle: Vehicle | null;
  vehicleDashboard: VehicleDashboardResponse | null;
  playbackData: VehiclePlaybackResponse | null;
  createdAdminVehicle: AdminVehicleResponse | null;
  isLoading: boolean;
  dashboardLoading: boolean;
  playbackLoading: boolean;
  incidentsLoading: boolean;
  adminIsLoading: boolean;
  cardSwapLoading: boolean;
  cardSwapError: string | null;
  incidents: SafetyIncident[];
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
    fuelType: string;
    department: string;
  };
}

const initialState: VehiclesState = {
  vehicles: [],
  fleetSummary: [],
  selectedVehicle: null,
  vehicleDashboard: null,
  playbackData: null,
  createdAdminVehicle: null,
  isLoading: false,
  dashboardLoading: false,
  playbackLoading: false,
  incidentsLoading: false,
  adminIsLoading: false,
  cardSwapLoading: false,
  cardSwapError: null,
  incidents: [],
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
    fuelType: '',
    department: '',
  },
};

// Async thunks
export const fetchVehicles = createAsyncThunk(
  'vehicles/fetchVehicles',
  async (params: { page?: number; limit?: number; search?: string; status?: string }, { rejectWithValue }) => {
    try {
      // Use getFleetSummary as the actual API call for vehicles
      const fleetVehicles = await getFleetSummary();
      // Map FleetVehicle to Vehicle interface
      const mappedVehicles: Vehicle[] = fleetVehicles.map(fv => ({
        id: fv.vehicleId,
        plateNumber: fv.plateNumber,
        make: fv.make,
        model: fv.model,
        year: fv.year,
        vin: '',
        // fuelType: 'diesel', 
        status: 'active',
        department: fv.department,
        contractId: fv.contractId,
        mileage: fv.currentMileage ?? fv.deviceAccumulatedMileage ?? 0,
        currentRPM: fv.currentRPM,
        coolantTemp: fv.coolantTemp,
        remainingFuel: fv.remainingFuel,
        fuelLevel: fv.fuelLevel,
        tankCapacity: (fv as any).tankCapacity,
        fuelBaseline: fv.fuelBaseline,
        remainingFuelPercentage: fv.remainingFuelPercentage,
        deviceAccumulatedMileage: fv.deviceAccumulatedMileage,
        currentMileage: fv.currentMileage,
        iccid: fv.iccid,
        trackerModel: fv.trackerModel,
        serviceExpiry: fv.serviceExpiry,
        activatedAt: fv.activationDate,
        trackerOil: fv.trackerOil,
        runningBalance: fv.runningBalance,
        timeSinceEngineStart: fv.timeSinceEngineStart,
        airFlow: fv.airFlow,
        intakeAirTemp: fv.intakeAirTemp,
        acceleratorPedalPosition: fv.acceleratorPedalPosition,
        relativeThrottleOpening: fv.relativeThrottleOpening,
        absoluteThrottleOpening: fv.absoluteThrottleOpening,
        currentFuelConsumption: resolveFuelConsumption(
          fv.vehicleId,
          fv.fuelLevel ?? fv.remainingFuelPercentage ?? 0,
          fv.remainingFuel,
          (fv as any).tankCapacity,
          fv.currentFuelConsumption,
          fv.fuelBaseline,
        ),
        currentConsumptionMethod: fv.currentConsumptionMethod ?? 'L/h',
        fuelCardNumber: fv.cardReference,
        createdAt: new Date(),
        updatedAt: new Date(),
        ...(fv.assignedDriver ? { driver: { id: '', name: fv.assignedDriver } } : {}),
      } as Vehicle));

      return {
        vehicles: mappedVehicles,
        pagination: {
          page: params.page || 1,
          limit: params.limit || 10,
          total: mappedVehicles.length,
          totalPages: 1,
        },
      };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch vehicles');
    }
  }
);

export const fetchVehicleDashboard = createAsyncThunk(
  'vehicles/fetchVehicleDashboard',
  async (id: string, { rejectWithValue }) => {
    try {
      const data = await getVehicleDashboard(id);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch vehicle dashboard');
    }
  }
);

export const fetchVehiclePlayback = createAsyncThunk(
  'vehicles/fetchVehiclePlayback',
  async ({ id, startTime, endTime }: { id: string; startTime?: string; endTime?: string }, { rejectWithValue }) => {
    try {
      const data = await getVehiclePlayback(id, startTime, endTime);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch vehicle playback');
    }
  }
);
 
export const fetchVehicleIncidents = createAsyncThunk(
  'vehicles/fetchVehicleIncidents',
  async (id: string, { rejectWithValue }) => {
    try {
      const data = await getVehicleIncidents(id);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch vehicle incidents');
    }
  }
);

export const fetchFleetSummary = createAsyncThunk(
  'vehicles/fetchFleetSummary',
  async (_, { rejectWithValue }) => {
    try {
      const data = await getFleetSummary();
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch fleet summary');
    }
  }
);

export const fetchVehicleById = createAsyncThunk(
  'vehicles/fetchVehicleById',
  async (id: string, { rejectWithValue }) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 300));

      const mockVehicle: Vehicle = {
        id,
        plateNumber: 'KJA 734 DE',
        make: 'Toyota',
        model: 'Hilux',
        year: 2022,
        vin: '1HGBH41JXMN109186',
        fuelType: 'diesel',
        status: 'active',
        driver: { id: '1', name: 'John Doe' },
        department: 'Logistics',
        mileage: 45023,
        createdAt: new Date('2022-01-15'),
        updatedAt: new Date(),
      };

      return mockVehicle;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch vehicle');
    }
  }
);

export const createVehicle = createAsyncThunk(
  'vehicles/createVehicle',
  async (vehicleData: CreateVehicleRequest, { rejectWithValue }) => {
    try {
      const data = await addVehicleApi(vehicleData);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to create vehicle');
    }
  }
);

export const updateVehicle = createAsyncThunk(
  'vehicles/updateVehicle',
  async ({ id, data }: { id: string; data: Partial<Vehicle> }, { rejectWithValue }) => {
    try {
      const updated = await updateVehicleApi(id, data as any);
      return { id, data: updated as any };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to update vehicle');
    }
  }
);

export const deleteVehicle = createAsyncThunk(
  'vehicles/deleteVehicle',
  async (id: string, { rejectWithValue }) => {
    try {
      await deleteVehicleApi(id);
      return id;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to delete vehicle');
    }
  }
);

export const adminCreateVehicle = createAsyncThunk(
  'vehicles/adminCreateVehicle',
  async (vehicleData: AdminCreateVehicleRequest, { rejectWithValue }) => {
    try {
      const data = await createAdminVehicleApi(vehicleData);
      return data;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to create vehicle');
    }
  }
);

export const swapVehicleCard = createAsyncThunk(
  'vehicles/swapVehicleCard',
  async ({ vehicleId, cardId }: { vehicleId: string; cardId: string }, { rejectWithValue }) => {
    try {
      await assignCardToVehicleApi(vehicleId, cardId);
      return { vehicleId, cardId };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to assign card to vehicle');
    }
  }
);

const vehiclesSlice = createSlice({
  name: 'vehicles',
  initialState,
  reducers: {
    setSelectedVehicle: (state, action: PayloadAction<Vehicle | null>) => {
      state.selectedVehicle = action.payload;
    },
    setFilters: (state, action: PayloadAction<Partial<VehiclesState['filters']>>) => {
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
    // Fetch vehicles
    builder
      .addCase(fetchVehicles.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchVehicles.fulfilled, (state, action) => {
        state.isLoading = false;
        state.vehicles = action.payload.vehicles;
        state.pagination = action.payload.pagination;
      })
      .addCase(fetchVehicles.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Fetch Fleet Summary
    builder
      .addCase(fetchFleetSummary.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchFleetSummary.fulfilled, (state, action) => {
        state.isLoading = false;
        console.log('DEBUG: Fleet Summary raw data:', action.payload);
        // Enrich each FleetVehicle with derived consumption when API value is absent
        state.fleetSummary = action.payload.map((fv) => ({
          ...fv,
          currentFuelConsumption: resolveFuelConsumption(
            fv.vehicleId,
            fv.fuelLevel ?? fv.remainingFuelPercentage ?? 0,
            fv.remainingFuel,
            (fv as any).tankCapacity,
            fv.currentFuelConsumption,
            fv.fuelBaseline,
          ),
          currentConsumptionMethod: fv.currentConsumptionMethod ?? 'L/h',
        }));
      })
      .addCase(fetchFleetSummary.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Fetch vehicle by ID
    builder
      .addCase(fetchVehicleById.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchVehicleById.fulfilled, (state, action) => {
        state.isLoading = false;
        state.selectedVehicle = action.payload;
      })
      .addCase(fetchVehicleById.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Create vehicle
    builder
      .addCase(createVehicle.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(createVehicle.fulfilled, (state, action) => {
        state.isLoading = false;
        state.fleetSummary.unshift(action.payload);
      })
      .addCase(createVehicle.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Admin create vehicle
    builder
      .addCase(adminCreateVehicle.pending, (state) => {
        state.adminIsLoading = true;
        state.error = null;
      })
      .addCase(adminCreateVehicle.fulfilled, (state, action) => {
        state.adminIsLoading = false;
        state.createdAdminVehicle = action.payload;
      })
      .addCase(adminCreateVehicle.rejected, (state, action) => {
        state.adminIsLoading = false;
        state.error = action.payload as string;
      });

    // Update vehicle
    builder
      .addCase(updateVehicle.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(updateVehicle.fulfilled, (state, action) => {
        state.isLoading = false;
        const index = state.vehicles.findIndex((v) => v.id === action.payload.id);
        if (index !== -1) {
          state.vehicles[index] = { ...state.vehicles[index], ...action.payload.data };
        }
        if (state.selectedVehicle?.id === action.payload.id) {
          state.selectedVehicle = { ...state.selectedVehicle, ...action.payload.data };
        }
        if (state.vehicleDashboard?.vehicle && state.vehicleDashboard.vehicle.id === action.payload.id) {
          state.vehicleDashboard.vehicle = { ...state.vehicleDashboard.vehicle, ...action.payload.data } as any;
        }
      })
      .addCase(updateVehicle.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Fetch Vehicle Dashboard
    builder
      .addCase(fetchVehicleDashboard.pending, (state) => {
        state.dashboardLoading = true;
        state.error = null;
      })
      .addCase(fetchVehicleDashboard.fulfilled, (state, action) => {
        state.dashboardLoading = false;
        state.vehicleDashboard = action.payload;
      })
      .addCase(fetchVehicleDashboard.rejected, (state, action) => {
        state.dashboardLoading = false;
        state.error = action.payload as string;
      });

    // Fetch Vehicle Playback
    builder
      .addCase(fetchVehiclePlayback.pending, (state) => {
        state.playbackLoading = true;
        state.error = null;
      })
      .addCase(fetchVehiclePlayback.fulfilled, (state, action) => {
        state.playbackLoading = false;
        state.playbackData = action.payload;
      })
      .addCase(fetchVehiclePlayback.rejected, (state, action) => {
        state.playbackLoading = false;
        state.error = action.payload as string;
      });
 
    // Fetch Vehicle Incidents
    builder
      .addCase(fetchVehicleIncidents.pending, (state) => {
        state.incidentsLoading = true;
        state.error = null;
      })
      .addCase(fetchVehicleIncidents.fulfilled, (state, action) => {
        state.incidentsLoading = false;
        state.incidents = action.payload;
      })
      .addCase(fetchVehicleIncidents.rejected, (state, action) => {
        state.incidentsLoading = false;
        state.error = action.payload as string;
      });

    // Delete vehicle
    builder
      .addCase(deleteVehicle.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(deleteVehicle.fulfilled, (state, action) => {
        state.isLoading = false;
        state.vehicles = state.vehicles.filter((v) => v.id !== action.payload);
        state.pagination.total -= 1;
        if (state.selectedVehicle?.id === action.payload) {
          state.selectedVehicle = null;
        }
      })
      .addCase(deleteVehicle.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Swap vehicle card
    builder
      .addCase(swapVehicleCard.pending, (state) => {
        state.cardSwapLoading = true;
        state.cardSwapError = null;
      })
      .addCase(swapVehicleCard.fulfilled, (state) => {
        state.cardSwapLoading = false;
      })
      .addCase(swapVehicleCard.rejected, (state, action) => {
        state.cardSwapLoading = false;
        state.cardSwapError = action.payload as string;
      });
  },
});

export const { setSelectedVehicle, setFilters, clearFilters, clearError } = vehiclesSlice.actions;
export default vehiclesSlice.reducer;
