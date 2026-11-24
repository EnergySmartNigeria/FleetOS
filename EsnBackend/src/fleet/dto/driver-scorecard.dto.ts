import { ApiProperty } from '@nestjs/swagger';

export class DriverScoreDto {
    @ApiProperty({ example: 'Chukwuemeka Okafor' })
    name: string;

    @ApiProperty({ example: 95 })
    score: number;

    @ApiProperty({ example: 'Top 5%' })
    rankLabel: string;

    @ApiProperty({ example: 4250 })
    totalDistance: number;

    @ApiProperty({ example: 13.2 })
    fuelEfficiency: number;

    @ApiProperty({ example: 41.50 })
    costPerKm: number;

    @ApiProperty({ example: 0 })
    maintenanceIssues: number;

    @ApiProperty({ example: 0 })
    safetyIncidents: number;

    @ApiProperty({ example: 'Recognition: Top 5% of fleet drivers' })
    message: string;

    @ApiProperty({ example: 'Award Bonus' })
    actionLabel: string;
}

export class DriverScorecardResponseDto {
    @ApiProperty({
        type: [DriverScoreDto],
        description: 'A ranked list of drivers with their efficiency and safety performance metrics'
    })
    drivers: DriverScoreDto[];
}
