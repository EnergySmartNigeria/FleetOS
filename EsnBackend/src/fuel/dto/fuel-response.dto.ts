import { ApiProperty } from '@nestjs/swagger';

export class FuelStatusResponseDto {
    @ApiProperty({ example: '861234567890123' })
    imei: string;

    @ApiProperty({ example: 'ABC-123-XY' })
    plateNumber: string;

    @ApiProperty({ example: 'Critical Fuel', enum: ['Normal', 'Low Fuel', 'Critical Fuel'] })
    fuelStatusLabel: string;

    @ApiProperty({ example: 75, description: 'Current fuel level percentage' })
    fuelLevel: number;

    @ApiProperty({ example: 45.5, description: 'Current fuel in liters' })
    fuelLiters: number;

    @ApiProperty({ example: 125, description: 'Estimated remaining driving range in km' })
    estRange: number;

    @ApiProperty({ example: '2024-01-13T16:10:00Z', description: 'Timestamp of the last successful fuel card transaction' })
    lastFueledAt?: string;

    @ApiProperty({ example: 28815, description: 'The amount of the last fuel purchase in Naira' })
    lastFueledAmount?: number;

    @ApiProperty({ example: 38950, description: 'Total amount spent on fuel cards today for this vehicle' })
    todaysUsage: number;

    @ApiProperty({ example: 'Surulere, Lagos', description: 'Last known human-readable location' })
    location: string;

    @ApiProperty({ example: '2026-03-06T12:00:00Z' })
    lastUpdate: string;
}

export class ForecastDataPointDto {
    @ApiProperty({ example: 'Jan 2025' })
    label: string;

    @ApiProperty({ example: 32000, description: 'Total fuel volume in liters. Historical: actuals. Predicted: moving average projections.' })
    value: number;

    @ApiProperty({ example: 85.5, description: 'Fleet efficiency percentage (KM/L performance relative to baseline).' })
    efficiencyTrend: number;

    @ApiProperty({ example: 'predicted', enum: ['historical', 'predicted'] })
    type: 'historical' | 'predicted';
}

export class ModelPerformanceDto {
    @ApiProperty({ example: 94.2, description: 'Prediction accuracy based on previous backtesting.' })
    accuracy: number;

    @ApiProperty({ example: 91.8, description: 'Model precision score.' })
    precision: number;

    @ApiProperty({ example: 89.6, description: 'Model recall score.' })
    recall: number;

    @ApiProperty({ example: 15840, description: 'Number of historical data points used for training.' })
    trainingPoints: number;

    @ApiProperty({ example: '2024-01-15T08:30:00Z', description: 'Last time the model was trained/updated.' })
    lastUpdate: string;
}

export class VehiclePredictionDto {
    @ApiProperty({ example: 'ABC-123-XY' })
    vehiclePlate: string;

    @ApiProperty({ example: 550, description: 'Last 30-day average consumption in liters.' })
    currentConsumption: number;

    @ApiProperty({ example: 580, description: 'Predicted consumption for the next 30 days.' })
    predictedConsumption: number;

    @ApiProperty({ example: 'Normal', enum: ['Normal', 'Near Limit', 'High Risk'], description: 'Risk level based on consumption variance.' })
    riskLevel: 'Normal' | 'Near Limit' | 'High Risk';

    @ApiProperty({ example: '+3%', description: 'Consumption growth/reduction trend.' })
    trend: string;
}

export class ScenarioResultDto {
    @ApiProperty({ example: 'Current Operations' })
    name: string;

    @ApiProperty({ example: 158500, description: 'Total projected fuel need in liters for the selected scenario.' })
    fuelNeed: number;

    @ApiProperty({ example: 47040000, description: 'Total projected cost in Naira.' })
    cost: number;

    @ApiProperty({ example: 89.2, description: 'Projected fleet efficiency score.' })
    efficiency: number;

    @ApiProperty({ example: 'low', enum: ['low', 'medium', 'high'], description: 'Business impact level of the scenario.' })
    impact: 'low' | 'medium' | 'high';
}

export class CostOptimizationDto {
    @ApiProperty({ example: 'Station Selection' })
    category: string;

    @ApiProperty({ example: 8400000, description: 'Current weighted monthly spend for this category.' })
    currentMonthlySpend: number;

    @ApiProperty({ example: 672000, description: 'Calculated potential savings based on historical distribution.' })
    potentialMonthlySavings: number;

    @ApiProperty({ example: 8064000, description: 'Total projected savings over 12 months.' })
    annualImpact: number;

    @ApiProperty({ example: '2 weeks', description: 'Estimated time to realize these savings.' })
    implementationTime: string;

    @ApiProperty({ example: 'Switch 60% of purchases to lower-cost stations.' })
    recommendation: string;

    @ApiProperty({ example: 8, description: 'Potential savings as a percentage of category spend.' })
    savingsPercentage: number;
}

export class DailyPatternDto {
    @ApiProperty({ example: 'Mon' })
    day: string;

    @ApiProperty({ example: 4200 })
    consumption: number;
}

export class InsightDto {
    @ApiProperty({ example: 'Peak Consumption' })
    title: string;

    @ApiProperty({ example: 'Friday shows highest consumption due to end-of-week deliveries.' })
    message: string;

    @ApiProperty({ example: 'info', enum: ['info', 'success', 'warning'] })
    type: 'info' | 'success' | 'warning';
}

export class FleetStatsDto {
    @ApiProperty()
    fleetSize: number;

    @ApiProperty()
    avgFuelPrice: number;

    @ApiProperty()
    forecastPeriod: number;
}

export class BudgetRecommendationDto {
    @ApiProperty()
    priority: 'high' | 'medium' | 'low';

    @ApiProperty()
    title: string;

    @ApiProperty()
    description: string;
}

export class FuelForecastResponseDto {
    @ApiProperty()
    fleetStats: FleetStatsDto;

    @ApiProperty({ type: [BudgetRecommendationDto] })
    budgetRecommendations: BudgetRecommendationDto[];

    @ApiProperty({ type: [ForecastDataPointDto] })
    monthlyForecast: ForecastDataPointDto[];

    @ApiProperty()
    performance: ModelPerformanceDto;

    @ApiProperty({ type: [VehiclePredictionDto] })
    vehiclePredictions: VehiclePredictionDto[];

    @ApiProperty({ type: [ScenarioResultDto] })
    scenarios: ScenarioResultDto[];

    @ApiProperty({ type: [CostOptimizationDto] })
    costOptimizations: CostOptimizationDto[];

    @ApiProperty({ type: [DailyPatternDto] })
    weeklyPattern: DailyPatternDto[];

    @ApiProperty({ type: [InsightDto] })
    insights: InsightDto[];

    @ApiProperty({ example: 12.5 })
    averageConsumption: number;

    @ApiProperty({ example: '2026-03-11T12:00:00Z' })
    predictedNextRefill: Date;
}

export class VehicleRefuelingHistoryItemDto {
    @ApiProperty({ example: '2025-05-15T14:35:00Z', description: 'When the refueling occurred' })
    timestamp: string;

    @ApiProperty({ example: 'Lagos Station A', description: 'Where the refueling occurred' })
    location: string;

    @ApiProperty({ example: 43678, description: 'Odometer reading before refueling' })
    previousOdometer: number;

    @ApiProperty({ example: 45023, description: 'Odometer reading after refueling' })
    currentOdometer: number;

    @ApiProperty({ example: 216, description: 'Distance traveled since previous refueling' })
    distanceTraveled: number;

    @ApiProperty({ example: 18.5, description: 'Fuel consumed in Litres' })
    fuelConsumed: number;

    @ApiProperty({ example: 6250, description: 'Cost of refueling in Naira' })
    cost: number;

    @ApiProperty({ example: 11.68, description: 'Fuel efficiency for this segment (KM/L)' })
    kmPerLitre: number;

    @ApiProperty({ example: 41.50, description: 'Cost per KM for this segment (₦/KM)' })
    costPerKm: number;

    @ApiProperty({ example: 6.32, description: 'Consumption rate (L/100km)' })
    litresPer100Km: number;
}

export class VehicleRefuelingHistoryResponseDto {
    @ApiProperty({ type: [VehicleRefuelingHistoryItemDto] })
    events: VehicleRefuelingHistoryItemDto[];
}
