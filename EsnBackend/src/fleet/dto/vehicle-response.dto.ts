import { ApiProperty } from '@nestjs/swagger';

export class VehicleLocationResponseDto {
    @ApiProperty({ example: '861234567890123' })
    imei: string;

    @ApiProperty({ example: 6.54321, description: 'Latitude' })
    lat: number;

    @ApiProperty({ example: 3.12345, description: 'Longitude' })
    lng: number;

    @ApiProperty({ example: 60, description: 'Speed in km/h' })
    speed: number;

    @ApiProperty({ example: '2026-03-06T12:00:00Z', description: 'Last update time' })
    lastUpdate: string;

    @ApiProperty({ example: 'Moving', description: 'Current status' })
    status: string;

    @ApiProperty({ example: true, description: 'Real-time ignition status (ACC)' })
    ignitionStatus: boolean;

    @ApiProperty({ example: true, description: 'Real-time device connectivity status' })
    isOnline: boolean;
}

export class VehicleMaintenanceResponseDto {
    @ApiProperty({ example: 40000, description: 'Odometer reading when vehicle was last serviced' })
    lastServiceOdometer: number;

    @ApiProperty({ example: 45893, description: 'Latest odometer reading recorded' })
    currentOdometer: number;

    @ApiProperty({ example: 5893, description: 'Kilometers traveled since last service' })
    distanceSinceService: number;

    @ApiProperty({ example: 15000, description: 'Standard interval in KM between services' })
    serviceInterval: number;

    @ApiProperty({ example: 9107, description: 'Kilometers remaining until next service is due' })
    kilometersUntilService: number;

    @ApiProperty({ example: 61, description: 'Estimated number of days until service (based on avg usage)' })
    estimatedDaysUntilService: number;

    @ApiProperty({ example: 150, description: 'Average kilometers driven per day' })
    averageDailyMileage: number;
}

export class VehiclePerformanceResponseDto {
    @ApiProperty({ example: 11.62, description: 'Fuel efficiency in KM per Litre' })
    fuelEfficiency: number;

    @ApiProperty({ example: 57.85, description: 'Operating cost per kilometer in Naira' })
    costPerKm: number;

    @ApiProperty({ example: 35, description: 'Average kilometers driven per day' })
    averageDailyMileage: number;

    @ApiProperty({ example: 17.56, description: 'Fuel consumption rate in Litres per 100 KM' })
    fuelConsumptionRate: number;

    @ApiProperty({ example: 28.6, description: 'Vehicle utilization percentage' })
    utilizationRate: number;

    @ApiProperty({ example: 78450, description: 'Total fuel spend for current period' })
    totalFuelCost: number;

    @ApiProperty({ example: 156.8, description: 'Total fuel consumed in Litres for current period' })
    totalFuelConsumed: number;

    @ApiProperty({ example: 500.32, description: 'Weighted average price per litre' })
    averageFuelPrice: number;

    @ApiProperty({ example: 12.5, description: 'Average fuel efficiency across the entire fleet' })
    fleetAverageEfficiency: number;

    @ApiProperty({ example: 'Below Average - Investigate!', description: 'Efficiency status evaluation' })
    efficiencyStatus: string;

    @ApiProperty({ example: 'This vehicle is performing 7.0% below the fleet average.', description: 'Actionable insight message' })
    efficiencyMessage: string;

    @ApiProperty({ example: 42707, description: 'Potential monetary savings if vehicle operated at fleet average' })
    potentialSavings: number;
}
