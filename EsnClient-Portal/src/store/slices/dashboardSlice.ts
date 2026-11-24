import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { getDashboardData, type DashboardData } from '@/services/dashboardService';
import { sanitizeConcatenatedNumber } from '@/utils/numberUtils';

interface DashboardState {
    data: DashboardData | null;
    isLoading: boolean;
    error: string | null;
}

const initialState: DashboardState = {
    data: null,
    isLoading: false,
    error: null,
};

export const fetchDashboard = createAsyncThunk(
    'dashboard/fetchDashboard',
    async (_, { rejectWithValue }) => {
        try {
            const rawData = await getDashboardData();

            // Sanitize all numeric fields
            const data: DashboardData = {
                ...rawData,
                summary: {
                    vehicleCount: sanitizeConcatenatedNumber(rawData.summary.vehicleCount),
                    cardsIssued: sanitizeConcatenatedNumber(rawData.summary.cardsIssued),
                    lowBalanceCards: sanitizeConcatenatedNumber(rawData.summary.lowBalanceCards),
                    runningBalance: sanitizeConcatenatedNumber(rawData.summary.runningBalance),
                },
                fuelSpendOvertime: rawData.fuelSpendOvertime.map(d => ({
                    ...d,
                    amount: sanitizeConcatenatedNumber(d.amount)
                })),
                topVehiclesByFuelUsage: rawData.topVehiclesByFuelUsage.map(v => ({
                    ...v,
                    totalSpend: sanitizeConcatenatedNumber(v.totalSpend)
                })),
                topUpVsConsumptionTrend: rawData.topUpVsConsumptionTrend.map(t => ({
                    ...t,
                    topUp: sanitizeConcatenatedNumber(t.topUp),
                    consumption: sanitizeConcatenatedNumber(t.consumption)
                })),
                recentTransactions: rawData.recentTransactions.map(tx => ({
                    ...tx,
                    amount: sanitizeConcatenatedNumber(tx.amount)
                }))
            };

            return data;
        } catch (error) {
            return rejectWithValue(error instanceof Error ? error.message : 'Failed to fetch dashboard data');
        }
    }
);

const dashboardSlice = createSlice({
    name: 'dashboard',
    initialState,
    reducers: {},
    extraReducers: (builder) => {
        builder
            .addCase(fetchDashboard.pending, (state) => {
                state.isLoading = true;
                state.error = null;
            })
            .addCase(fetchDashboard.fulfilled, (state, action) => {
                state.isLoading = false;
                state.data = action.payload;
            })
            .addCase(fetchDashboard.rejected, (state, action) => {
                state.isLoading = false;
                state.error = action.payload as string;
            });
    },
});

export default dashboardSlice.reducer;
