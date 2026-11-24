import { ApiProperty } from '@nestjs/swagger';

export class FleetAnalyticsSummaryDto {
    @ApiProperty({ example: 3450, description: 'Total distance covered by all vehicles today' })
    todaysDistance: number;

    @ApiProperty({ example: '28 / 35', description: 'Fraction of active vehicles vs total fleet' })
    vehiclesActive: string;

    @ApiProperty({ example: 12.8, description: 'Average KM/L across entire fleet this month' })
    averageEfficiency: number;

    @ApiProperty({ example: 3, description: 'Number of vehicles currently exceeding service intervals' })
    highMileageAlertCount: number;

    @ApiProperty({ example: 42500, description: 'Total distance covered by all vehicles this month' })
    monthlyTotalDistance: number;

    @ApiProperty({ example: 38200, description: 'Total distance covered by all vehicles last month (for comparison)' })
    lastMonthTotalDistance: number;

    @ApiProperty({ example: 2100000, description: 'Total fuel card spend for current month' })
    monthlyFuelCost: number;

    @ApiProperty({ example: 1900000, description: 'Total fuel card spend for last month (for comparison)' })
    lastMonthFuelCost: number;

    @ApiProperty({ example: 6.3, description: 'Percentage improvement in efficiency compared to last month' })
    efficiencyImprovement: number;
}
