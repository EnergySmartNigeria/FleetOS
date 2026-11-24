import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';
import {
  getMaintenanceOverview,
  getAnalyticsSummary,
  getVehiclePredictiveAnalytics,
  getWorkOrders,
  createWorkOrder,
  updateWorkOrder,
  type MaintenanceOverview,
  type AnalyticsSummary,
  type PredictiveAnalytics,
  type WorkOrder,
  type CreateWorkOrderDto
} from '@/services/vehicleService';

export interface MaintenanceRecord {
  id: string;
  vehicleId: string;
  vehiclePlateNumber: string;
  type: 'routine' | 'repair' | 'inspection' | 'emergency';
  status: 'scheduled' | 'in_progress' | 'completed' | 'cancelled';
  description: string;
  serviceProvider: string;
  cost: number;
  scheduledDate: Date;
  completedDate?: Date;
  odometer: number;
  nextServiceOdometer?: number;
  parts?: string[];
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

interface VehicleMaintenanceState {
  records: MaintenanceRecord[];
  selectedRecord: MaintenanceRecord | null;
  overview: MaintenanceOverview | null;
  analyticsSummary: AnalyticsSummary | null;
  predictiveAnalytics: PredictiveAnalytics | null;
  workOrders: WorkOrder[];
  isLoading: boolean;
  isPredictiveLoading: boolean;
  error: string | null;
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  filters: {
    vehicleId: string;
    type: string;
    status: string;
    startDate: string;
    endDate: string;
  };
  stats: {
    totalRecords: number;
    scheduledMaintenance: number;
    completedMaintenance: number;
    totalCost: number;
  };
}

const initialState: VehicleMaintenanceState = {
  records: [],
  selectedRecord: null,
  overview: null,
  analyticsSummary: null,
  predictiveAnalytics: null,
  workOrders: [],
  isLoading: false,
  isPredictiveLoading: false,
  error: null,
  pagination: {
    page: 1,
    limit: 10,
    total: 0,
    totalPages: 0,
  },
  filters: {
    vehicleId: '',
    type: '',
    status: '',
    startDate: '',
    endDate: '',
  },
  stats: {
    totalRecords: 0,
    scheduledMaintenance: 0,
    completedMaintenance: 0,
    totalCost: 0,
  },
};

export const fetchMaintenanceOverview = createAsyncThunk(
  'vehicleMaintenance/fetchOverview',
  async (_, { rejectWithValue }) => {
    try {
      return await getMaintenanceOverview();
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch maintenance overview');
    }
  }
);

export const fetchAnalyticsSummary = createAsyncThunk(
  'vehicleMaintenance/fetchAnalyticsSummary',
  async (_, { rejectWithValue }) => {
    try {
      return await getAnalyticsSummary();
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch analytics summary');
    }
  }
);

export const fetchPredictiveAnalytics = createAsyncThunk(
  'vehicleMaintenance/fetchPredictiveAnalytics',
  async (vehicleId: string, { rejectWithValue }) => {
    try {
      return await getVehiclePredictiveAnalytics(vehicleId);
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch predictive analytics');
    }
  }
);

export const fetchWorkOrders = createAsyncThunk(
  'vehicleMaintenance/fetchWorkOrders',
  async (_, { rejectWithValue }) => {
    try {
      return await getWorkOrders();
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch work orders');
    }
  }
);

export const createWorkOrderThunk = createAsyncThunk(
  'vehicleMaintenance/createWorkOrder',
  async (data: CreateWorkOrderDto, { rejectWithValue }) => {
    try {
      return await createWorkOrder(data);
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to create work order');
    }
  }
);

export const updateWorkOrderThunk = createAsyncThunk(
  'vehicleMaintenance/updateWorkOrder',
  async ({ id, status }: { id: string; status: string }, { rejectWithValue }) => {
    try {
      return await updateWorkOrder(id, { status });
    } catch (error: any) {
      return rejectWithValue(error.response?.data?.message || 'Failed to update work order status');
    }
  }
);

export const fetchMaintenanceRecords = createAsyncThunk(
  'vehicleMaintenance/fetchRecords',
  async (params: { page?: number; limit?: number; vehicleId?: string }, { rejectWithValue }) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));
      
      const mockRecords: MaintenanceRecord[] = [
        {
          id: '1',
          vehicleId: '1',
          vehiclePlateNumber: 'KJA 734 DE',
          type: 'routine',
          status: 'completed',
          description: 'Oil change and filter replacement',
          serviceProvider: 'Toyota Service Center',
          cost: 45000,
          scheduledDate: new Date('2025-11-15'),
          completedDate: new Date('2025-11-15'),
          odometer: 44500,
          nextServiceOdometer: 49500,
          parts: ['Engine Oil', 'Oil Filter', 'Air Filter'],
          notes: 'All systems checked, no issues found',
          createdAt: new Date('2025-11-01'),
          updatedAt: new Date('2025-11-15'),
        },
        {
          id: '2',
          vehicleId: '1',
          vehiclePlateNumber: 'KJA 734 DE',
          type: 'inspection',
          status: 'scheduled',
          description: 'Annual vehicle inspection',
          serviceProvider: 'FRSC Inspection Center',
          cost: 15000,
          scheduledDate: new Date('2025-12-20'),
          odometer: 45023,
          createdAt: new Date('2025-12-01'),
          updatedAt: new Date('2025-12-01'),
        },
      ];

      const totalCost = mockRecords.reduce((sum, r) => sum + r.cost, 0);

      return {
        records: mockRecords,
        pagination: {
          page: params.page || 1,
          limit: params.limit || 10,
          total: mockRecords.length,
          totalPages: 1,
        },
        stats: {
          totalRecords: mockRecords.length,
          scheduledMaintenance: mockRecords.filter(r => r.status === 'scheduled').length,
          completedMaintenance: mockRecords.filter(r => r.status === 'completed').length,
          totalCost,
        },
      };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch maintenance records');
    }
  }
);

export const createMaintenanceRecord = createAsyncThunk(
  'vehicleMaintenance/createRecord',
  async (recordData: Omit<MaintenanceRecord, 'id' | 'createdAt' | 'updatedAt'>, { rejectWithValue }) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));
      
      const newRecord: MaintenanceRecord = {
        ...recordData,
        id: Date.now().toString(),
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      return newRecord;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to create maintenance record');
    }
  }
);

export const updateMaintenanceRecord = createAsyncThunk(
  'vehicleMaintenance/updateRecord',
  async ({ id, data }: { id: string; data: Partial<MaintenanceRecord> }, { rejectWithValue }) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return { id, data: { ...data, updatedAt: new Date() } };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to update maintenance record');
    }
  }
);

export const completeMaintenanceRecord = createAsyncThunk(
  'vehicleMaintenance/completeRecord',
  async ({ id, cost, notes }: { id: string; cost?: number; notes?: string }, { rejectWithValue }) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return { id, completedDate: new Date(), status: 'completed' as const, cost, notes };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to complete maintenance record');
    }
  }
);

const vehicleMaintenanceSlice = createSlice({
  name: 'vehicleMaintenance',
  initialState,
  reducers: {
    setSelectedRecord: (state, action: PayloadAction<MaintenanceRecord | null>) => {
      state.selectedRecord = action.payload;
    },
    setFilters: (state, action: PayloadAction<Partial<VehicleMaintenanceState['filters']>>) => {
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
    builder
      .addCase(fetchMaintenanceRecords.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchMaintenanceRecords.fulfilled, (state, action) => {
        state.isLoading = false;
        state.records = action.payload.records;
        state.pagination = action.payload.pagination;
        state.stats = action.payload.stats;
      })
      .addCase(fetchMaintenanceRecords.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    builder
      .addCase(fetchMaintenanceOverview.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(fetchMaintenanceOverview.fulfilled, (state, action) => {
        state.isLoading = false;
        state.overview = action.payload;
      })
      .addCase(fetchMaintenanceOverview.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    builder
      .addCase(fetchAnalyticsSummary.pending, (state) => {
        state.isLoading = true;
      })
      .addCase(fetchAnalyticsSummary.fulfilled, (state, action) => {
        state.isLoading = false;
        state.analyticsSummary = action.payload;
      })
      .addCase(fetchAnalyticsSummary.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    builder
      .addCase(fetchPredictiveAnalytics.pending, (state) => {
        state.isPredictiveLoading = true;
      })
      .addCase(fetchPredictiveAnalytics.fulfilled, (state, action) => {
        state.isPredictiveLoading = false;
        state.predictiveAnalytics = action.payload;
      })
      .addCase(fetchPredictiveAnalytics.rejected, (state, action) => {
        state.isPredictiveLoading = false;
        state.error = action.payload as string;
      });

    builder
      .addCase(createMaintenanceRecord.fulfilled, (state, action) => {
        state.records.unshift(action.payload);
        state.pagination.total += 1;
        state.stats.totalRecords += 1;
        if (action.payload.status === 'scheduled') state.stats.scheduledMaintenance += 1;
      });

    builder
      .addCase(updateMaintenanceRecord.fulfilled, (state, action) => {
        const index = state.records.findIndex((r) => r.id === action.payload.id);
        if (index !== -1) {
          state.records[index] = { ...state.records[index], ...action.payload.data };
        }
      });

    builder
      .addCase(completeMaintenanceRecord.fulfilled, (state, action) => {
        const index = state.records.findIndex((r) => r.id === action.payload.id);
        if (index !== -1) {
          const oldStatus = state.records[index].status;
          state.records[index] = {
            ...state.records[index],
            completedDate: action.payload.completedDate,
            status: action.payload.status,
            ...(action.payload.cost && { cost: action.payload.cost }),
            ...(action.payload.notes && { notes: action.payload.notes }),
            updatedAt: new Date(),
          };
          if (oldStatus === 'scheduled') state.stats.scheduledMaintenance -= 1;
          state.stats.completedMaintenance += 1;
          if (action.payload.cost) state.stats.totalCost += action.payload.cost;
        }
      });

    builder
      .addCase(fetchWorkOrders.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchWorkOrders.fulfilled, (state, action) => {
        state.isLoading = false;
        state.workOrders = action.payload;
      })
      .addCase(fetchWorkOrders.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    builder
      .addCase(createWorkOrderThunk.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(createWorkOrderThunk.fulfilled, (state, action) => {
        state.isLoading = false;
        state.workOrders.unshift(action.payload); // Add to the top of the list
      })
      .addCase(createWorkOrderThunk.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    builder
      .addCase(updateWorkOrderThunk.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(updateWorkOrderThunk.fulfilled, (state, action) => {
        state.isLoading = false;
        const index = state.workOrders.findIndex(order => order.id === action.payload.id);
        if (index !== -1) {
          state.workOrders[index] = action.payload;
        }
      })
      .addCase(updateWorkOrderThunk.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const { setSelectedRecord, setFilters, clearFilters, clearError } = vehicleMaintenanceSlice.actions;
export default vehicleMaintenanceSlice.reducer;
