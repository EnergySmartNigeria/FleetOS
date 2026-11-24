import api from './api';

export interface DashboardSummary {
    vehicleCount: number;
    cardsIssued: number;
    lowBalanceCards: number;
    runningBalance: number;
}

export interface FuelSpendPoint {
    month: string;
    amount: number;
}

export interface TopVehicle {
    vehicleId: string;
    plateNumber: string;
    totalSpend: number;
    consumptionRate?: number | null;
    totalLiters?: number;
    hasIot?: boolean;
}

export interface TrendWeek {
    week: string;
    topUp: number;
    consumption: number;
}

export interface PhysicalTrendWeek {
    week: string;
    pumpedLiters: number;
    consumedLiters: number;
    consumptionRate?: number | null;
    hasIotData?: boolean;
}

export interface DashboardTransaction {
    id: string;
    amount: number;
    type: string;
    status: string;
    reference: string;
    merchantName: string;
    description: string;
    vehicleId: string;
    plateNumber: string;
    createdAt: string;
}

export interface DashboardData {
    summary: DashboardSummary;
    fuelSpendOvertime: FuelSpendPoint[];
    topVehiclesByFuelUsage: TopVehicle[];
    topVehiclesByConsumption?: { plateNumber: string; vehicleId: string; totalLiters: number }[];
    topUpVsConsumptionTrend: TrendWeek[];
    physicalTopUpVsConsumptionTrend?: PhysicalTrendWeek[];
    recentTransactions: DashboardTransaction[];
}

/**
 * Get all data required for the client dashboard.
 * GET /client/dashboard
 */
export const getDashboardData = async (): Promise<DashboardData> => {
    const response = await api.get<DashboardData>('/client/dashboard');
    return response.data;
};
