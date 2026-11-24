import { ApiProperty } from '@nestjs/swagger';

export class MaintenanceForecastDto {
    @ApiProperty({ example: '2025-10-12', description: 'Predicted next service date' })
    nextServiceDate: string;

    @ApiProperty({ example: 'Based on average 180 km/day usage pattern' })
    basis: string;

    @ApiProperty({ example: 'Schedule within 8 days' })
    recommendedAction: string;

    @ApiProperty({ example: 'Proactive scheduling reduces breakdown risk by 45%' })
    valueProp: string;
}

export class FuelBudgetForecastDto {
    @ApiProperty({ example: 2247000, description: 'Projected monthly fuel cost' })
    projectedMonthlyCost: number;

    @ApiProperty({ example: 'Based on 2200 km avg monthly distance' })
    basis: string;

    @ApiProperty({ example: 2400000, description: 'Recommended budget including buffer' })
    recommendedBudget: number;

    @ApiProperty({ example: 'Includes 7% buffer for price volatility' })
    bufferBasis: string;
}

export class VehicleLifecycleDto {
    @ApiProperty({ example: 'March 2027', description: 'Optimal replacement date' })
    optimalReplacementDate: string;

    @ApiProperty({ example: 16, description: 'Time remaining in months' })
    monthsRemaining: number;

    @ApiProperty({ example: 'At projected 250,000 km odometer reading' })
    basis: string;
}

export class RouteEfficiencyDto {
    @ApiProperty({ example: 3200 })
    plannedDistance: number;

    @ApiProperty({ example: 3520 })
    actualDistance: number;

    @ApiProperty({ example: 320 })
    reductionPotentialKm: number;

    @ApiProperty({ example: 6800 })
    potentialMonthlySavings: number;
}

export class PredictiveAnalyticsResponseDto {
    @ApiProperty({ type: MaintenanceForecastDto, description: 'Schedules and predictions for upcoming vehicle maintenance' })
    maintenance: MaintenanceForecastDto;

    @ApiProperty({ type: FuelBudgetForecastDto, description: 'Projected fuel costs and recommended budget allocations' })
    fuelBudget: FuelBudgetForecastDto;

    @ApiProperty({ type: VehicleLifecycleDto, description: 'Predictions for optimal vehicle replacement and retirement' })
    lifecycle: VehicleLifecycleDto;

    @ApiProperty({ type: RouteEfficiencyDto, description: 'Analysis of route planning vs actual execution' })
    routeEfficiency: RouteEfficiencyDto;
}
