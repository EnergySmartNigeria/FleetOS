import api from './api';

export interface FuelAlert {
    type: 'critical' | 'warning' | 'info';
    title: string;
    message: string;
}

export interface FuelStat {
    value: string;
    trend: string;
    isPositive: boolean;
}

export interface FuelActivity {
    type: 'fueling' | 'location' | 'alert';
    title: string;
    description: string;
    time: string;
    badge?: string;
}

export interface FuelStatusResponse {
    alerts: FuelAlert[];
    todaySpend: FuelStat;
    weeklySpend: FuelStat;
    totalBalance: FuelStat;
    activeVehicles: FuelStat;
    fleetUtilization: FuelStat;
    activityFeed: FuelActivity[];
}

export interface FuelHistoryLog {
    id: string;
    dateTime: string;
    plateNumber: string;
    cardMask: string;
    driverName: string;
    productType: 'PMS' | 'AGO';
    litres: number;
    odometer: string;
    cost: number;
    balance: number;
    location: string;
    isFraud: boolean;
    fraudReason: string;
    kmBeforeNextFill?: number | null;
    hoursBeforeNextFill?: number | null;
    isOngoingPeriod?: boolean;
}

export interface FuelHistoryResponse {
    data: FuelHistoryLog[];
    total: number;
    fraudAlertsCount: number;
}

export interface FuelHistoryParams {
    page?: number;
    limit?: number;
    search?: string;
    vehicleId?: string;
    product?: string;
    fraudOnly?: boolean;
    startDate?: string;
    endDate?: string;
}

/**
 * Get current fuel status across fleet.
 * GET /client/fuel-status
 */
export const getFuelStatus = async (): Promise<FuelStatusResponse> => {
    const response = await api.get<FuelStatusResponse>('/client/fuel-status');
    return response.data;
};

/**
 * Get fuel logs transaction history.
 * GET /client/fuel-logs/history
 */
export const getFuelHistory = async (params: FuelHistoryParams): Promise<FuelHistoryResponse> => {
    const sanitizedParams = { ...params };
    if (!sanitizedParams.fraudOnly) {
        delete sanitizedParams.fraudOnly;
    }
    const response = await api.get<FuelHistoryResponse>('/client/fuel-logs/history', { params: sanitizedParams });
    return response.data;
};
export interface FuelForecastResponse {
    monthlyForecast: {
        label: string;
        value: number;
        efficiencyTrend: number;
        type: 'predicted' | 'historical';
    }[];
    performance: {
        accuracy: number;
        precision: number;
        recall: number;
        trainingPoints: number;
        lastUpdate: string;
    };
    vehiclePredictions: {
        vehiclePlate: string;
        currentConsumption: number;
        predictedConsumption: number;
        riskLevel: string;
        trend: string;
    }[];
    scenarios: {
        name: string;
        fuelNeed: number;
        cost: number;
        efficiency: number;
        impact: 'low' | 'medium' | 'high';
    }[];
    costOptimizations: {
        category: string;
        currentMonthlySpend: number;
        potentialMonthlySavings: number;
        annualImpact: number;
        implementationTime: string;
        recommendation: string;
        savingsPercentage: number;
    }[];
    weeklyPattern: {
        day: string;
        consumption: number;
    }[];
    insights: {
        title: string;
        message: string;
        type: 'peak' | 'efficiency' | 'seasonal' | 'info';
    }[];
    budgetRecommendations: {
        title: string;
        description: string;
        priority: 'high' | 'medium' | 'low';
        investmentRequired?: number;
        potentialSavings?: number;
        confidenceLevel?: number;
        roiTimeline?: string;
        type?: string;
    }[];
    averageConsumption: number;
    predictedNextRefill: string;
    fleetStats?: {
        fleetSize: number;
        avgFuelPrice: number;
        forecastPeriod: number;
    };
}

/**
 * Get fuel forecasts and analytics.
 * GET /client/fuel-forecasts
 */
export const getFuelForecasts = async (): Promise<FuelForecastResponse> => {
    const response = await api.get<FuelForecastResponse>('/client/fuel-forecasts');
    return response.data;
};

/**
 * Generate fresh fuel forecasts and analytics.
 * POST /client/fuel-forecasts/generate
 */
export const generateFuelForecasts = async (): Promise<FuelForecastResponse> => {
    const response = await api.post<FuelForecastResponse>('/client/fuel-forecasts/generate');
    return response.data;
};
