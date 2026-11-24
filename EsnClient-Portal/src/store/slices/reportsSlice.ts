import { createSlice, createAsyncThunk, type PayloadAction } from '@reduxjs/toolkit';

export interface Report {
  id: string;
  name: string;
  type: 'fuel_consumption' | 'vehicle_performance' | 'driver_behavior' | 'cost_analysis' | 'maintenance' | 'custom';
  format: 'pdf' | 'excel' | 'csv';
  status: 'generating' | 'ready' | 'failed';
  dateRange: {
    start: Date;
    end: Date;
  };
  filters?: {
    vehicleIds?: string[];
    driverIds?: string[];
    departments?: string[];
  };
  generatedBy: string;
  fileUrl?: string;
  fileSize?: number;
  createdAt: Date;
  expiresAt?: Date;
}

export interface ReportTemplate {
  id: string;
  name: string;
  type: Report['type'];
  description: string;
  defaultFormat: 'pdf' | 'excel' | 'csv';
  isCustom: boolean;
}

interface ReportsState {
  reports: Report[];
  templates: ReportTemplate[];
  selectedReport: Report | null;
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
    status: string;
    startDate: string;
    endDate: string;
  };
}

const initialState: ReportsState = {
  reports: [],
  templates: [],
  selectedReport: null,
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
    status: '',
    startDate: '',
    endDate: '',
  },
};

export const fetchReports = createAsyncThunk(
  'reports/fetchReports',
  async (params: { page?: number; limit?: number; type?: string }, { rejectWithValue }) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));

      const mockReports: Report[] = [
        {
          id: '1',
          name: 'Monthly Fuel Consumption - November 2025',
          type: 'fuel_consumption',
          format: 'pdf',
          status: 'ready',
          dateRange: {
            start: new Date('2025-11-01'),
            end: new Date('2025-11-30'),
          },
          generatedBy: 'Admin User',
          fileUrl: '/reports/fuel-consumption-nov-2025.pdf',
          fileSize: 2456789,
          createdAt: new Date('2025-12-01'),
          expiresAt: new Date('2026-01-01'),
        },
        {
          id: '2',
          name: 'Vehicle Performance Report - Q4 2025',
          type: 'vehicle_performance',
          format: 'excel',
          status: 'ready',
          dateRange: {
            start: new Date('2025-10-01'),
            end: new Date('2025-12-31'),
          },
          filters: {
            vehicleIds: ['1', '2'],
          },
          generatedBy: 'Admin User',
          fileUrl: '/reports/vehicle-performance-q4-2025.xlsx',
          fileSize: 1234567,
          createdAt: new Date('2025-12-03'),
          expiresAt: new Date('2026-03-03'),
        },
      ];

      return {
        reports: mockReports,
        pagination: {
          page: params.page || 1,
          limit: params.limit || 10,
          total: mockReports.length,
          totalPages: 1,
        },
      };
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch reports');
    }
  }
);

export const fetchReportTemplates = createAsyncThunk(
  'reports/fetchTemplates',
  async (_, { rejectWithValue }) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 300));

      const mockTemplates: ReportTemplate[] = [
        {
          id: '1',
          name: 'Fuel Consumption Report',
          type: 'fuel_consumption',
          description: 'Detailed analysis of fuel consumption across all vehicles',
          defaultFormat: 'pdf',
          isCustom: false,
        },
        {
          id: '2',
          name: 'Vehicle Performance Report',
          type: 'vehicle_performance',
          description: 'Performance metrics including efficiency, mileage, and maintenance',
          defaultFormat: 'excel',
          isCustom: false,
        },
        {
          id: '3',
          name: 'Driver Behavior Analysis',
          type: 'driver_behavior',
          description: 'Driver performance, fuel efficiency, and safety metrics',
          defaultFormat: 'pdf',
          isCustom: false,
        },
        {
          id: '4',
          name: 'Cost Analysis Report',
          type: 'cost_analysis',
          description: 'Comprehensive cost breakdown including fuel, maintenance, and operations',
          defaultFormat: 'excel',
          isCustom: false,
        },
        {
          id: '5',
          name: 'Maintenance Schedule Report',
          type: 'maintenance',
          description: 'Upcoming and completed maintenance activities',
          defaultFormat: 'pdf',
          isCustom: false,
        },
      ];

      return mockTemplates;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch report templates');
    }
  }
);

export const generateReport = createAsyncThunk(
  'reports/generateReport',
  async (
    reportData: {
      templateId: string;
      name: string;
      format: 'pdf' | 'excel' | 'csv';
      dateRange: { start: Date; end: Date };
      filters?: Report['filters'];
    },
    { rejectWithValue }
  ) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 2000));

      const template = {
        id: '1',
        type: 'fuel_consumption' as const,
      };

      const newReport: Report = {
        id: Date.now().toString(),
        name: reportData.name,
        type: template.type,
        format: reportData.format,
        status: 'ready',
        dateRange: reportData.dateRange,
        ...(reportData.filters && { filters: reportData.filters }),
        generatedBy: 'Admin User',
        fileUrl: `/reports/${reportData.name.toLowerCase().replace(/\s+/g, '-')}.${reportData.format}`,
        fileSize: Math.floor(Math.random() * 5000000) + 1000000,
        createdAt: new Date(),
        expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000), // 90 days
      };

      return newReport;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to generate report');
    }
  }
);

export const deleteReport = createAsyncThunk(
  'reports/deleteReport',
  async (id: string, { rejectWithValue }) => {
    try {
      await new Promise((resolve) => setTimeout(resolve, 500));
      return id;
    } catch (error) {
      return rejectWithValue(error instanceof Error ? error.message : 'Failed to delete report');
    }
  }
);

const reportsSlice = createSlice({
  name: 'reports',
  initialState,
  reducers: {
    setSelectedReport: (state, action: PayloadAction<Report | null>) => {
      state.selectedReport = action.payload;
    },
    setFilters: (state, action: PayloadAction<Partial<ReportsState['filters']>>) => {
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
    // Fetch reports
    builder
      .addCase(fetchReports.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchReports.fulfilled, (state, action) => {
        state.isLoading = false;
        state.reports = action.payload.reports;
        state.pagination = action.payload.pagination;
      })
      .addCase(fetchReports.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Fetch templates
    builder
      .addCase(fetchReportTemplates.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(fetchReportTemplates.fulfilled, (state, action) => {
        state.isLoading = false;
        state.templates = action.payload;
      })
      .addCase(fetchReportTemplates.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Generate report
    builder
      .addCase(generateReport.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(generateReport.fulfilled, (state, action) => {
        state.isLoading = false;
        state.reports.unshift(action.payload);
        state.pagination.total += 1;
      })
      .addCase(generateReport.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });

    // Delete report
    builder
      .addCase(deleteReport.pending, (state) => {
        state.isLoading = true;
        state.error = null;
      })
      .addCase(deleteReport.fulfilled, (state, action) => {
        state.isLoading = false;
        state.reports = state.reports.filter((r) => r.id !== action.payload);
        state.pagination.total -= 1;
      })
      .addCase(deleteReport.rejected, (state, action) => {
        state.isLoading = false;
        state.error = action.payload as string;
      });
  },
});

export const { setSelectedReport, setFilters, clearFilters, clearError } = reportsSlice.actions;
export default reportsSlice.reducer;
