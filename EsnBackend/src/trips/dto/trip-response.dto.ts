import { ApiProperty } from '@nestjs/swagger';

export class VehicleEfficiencyResponseDto {
    @ApiProperty()
    vehicleId: string;

    @ApiProperty({ example: 'LND-123-AB' })
    plateNumber: string;

    @ApiProperty({ example: 85, description: 'Efficiency score out of 100' })
    efficiencyScore: number;

    @ApiProperty({ example: '8.5L/100km' })
    fuelEconomy: string;

    @ApiProperty({ example: 8.5, description: 'Raw fuel efficiency in L/100km' })
    avgFuelEfficiency: number;

    @ApiProperty({ example: 1250.5, description: 'Total distance covered in the last 30 days (KM)' })
    totalDistance30Days: number;

    @ApiProperty({ example: 12500.5, description: 'Current odometer reading (KM)' })
    currentOdometer: number;
}

export class TripAnalyticsStatisticsDto {
    @ApiProperty({ example: 324 })
    totalTrips: number;

    @ApiProperty({ example: 45980 })
    totalDistance: number;

    @ApiProperty({ example: 91.5 })
    avgFuelEfficiency: number;

    @ApiProperty({ example: 89.2 })
    onTimeRate: number;
}

export class TripAnalyticsCostAnalysisDto {
    @ApiProperty({ example: 2340 })
    fuelSavedLiters: number;

    @ApiProperty({ example: 1850000 })
    costSavingsNgn: number;

    @ApiProperty({ example: 78 })
    routeOptimizationPercent: number;
}

export class TripAnalyticsTrendsDto {
    @ApiProperty({ example: 12 })
    thisWeek: number;

    @ApiProperty({ example: 8 })
    thisMonth: number;

    @ApiProperty({ example: 5 })
    efficiency: number;
}

export class TripAnalyticsResponseDto {
    @ApiProperty({ type: TripAnalyticsStatisticsDto })
    statistics: TripAnalyticsStatisticsDto;

    @ApiProperty({ type: TripAnalyticsCostAnalysisDto })
    costAnalysis: TripAnalyticsCostAnalysisDto;

    @ApiProperty({ type: TripAnalyticsTrendsDto })
    performanceTrends: TripAnalyticsTrendsDto;
}
