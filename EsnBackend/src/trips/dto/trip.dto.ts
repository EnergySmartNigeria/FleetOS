import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsNumber, IsUUID, IsDateString, IsOptional, IsEnum, IsBoolean, IsArray } from 'class-validator';

export class TripStopInputDto {
    @IsOptional()
    @IsString()
    id?: string;

    @IsNotEmpty()
    @IsString()
    location: string;

    @IsOptional()
    @IsEnum(['dropoff', 'pickup', 'fuel', 'checkpoint'])
    type?: 'dropoff' | 'pickup' | 'fuel' | 'checkpoint';

    @IsOptional()
    @IsString()
    notes?: string;

    @IsOptional()
    @IsNumber()
    plannedDwellMins?: number;
}

export class ScheduleTripDto {
    @ApiProperty({ description: 'The ID of the vehicle for the trip', example: 'uuid-of-vehicle' })
    @IsNotEmpty()
    @IsUUID()
    vehicleId: string;

    @ApiProperty({ description: 'The scheduled start time of the trip', example: '2026-03-06T10:00:00Z' })
    @IsNotEmpty()
    @IsDateString()
    startTime: string;

    @ApiProperty({ description: 'The starting location name or address', example: 'Lagos Office', required: false })
    @IsOptional()
    @IsString()
    startLocation?: string;

    @ApiProperty({ description: 'The destination location name or address', example: 'Abuja Branch', required: false })
    @IsOptional()
    @IsString()
    endLocation?: string;

    @ApiProperty({ description: 'A descriptive name for the trip', example: 'Lagos to Ibadan Delivery', required: false })
    @IsOptional()
    @IsString()
    tripName?: string;

    @ApiProperty({ description: 'Name of the driver assigned to this trip', example: 'John Doe', required: false })
    @IsOptional()
    @IsString()
    driverName?: string;

    @ApiProperty({ description: 'Optional UUID of the driver assigned to this trip', required: false })
    @IsOptional()
    @IsUUID()
    driverId?: string;

    @ApiProperty({ description: 'Maximum speed limit for this trip in km/h', example: 80, required: false })
    @IsOptional()
    @IsNumber()
    maxSpeed?: number;

    @ApiProperty({ description: 'Optional ordered intermediate stops for multi-stop trips', required: false, type: [TripStopInputDto] })
    @IsOptional()
    @IsArray()
    stops?: TripStopInputDto[];
}

export class UpdateTripDto {
    @ApiProperty({ description: 'The scheduled start time of the trip', example: '2026-03-06T10:00:00Z', required: false })
    @IsOptional()
    @IsDateString()
    startTime?: string;

    @ApiProperty({ description: 'The actual end time of the trip', example: '2026-03-06T18:00:00Z', required: false })
    @IsOptional()
    @IsDateString()
    endTime?: string;

    @ApiProperty({ description: 'The starting location name or address', example: 'Lagos Office', required: false })
    @IsOptional()
    @IsString()
    startLocation?: string;

    @ApiProperty({ description: 'The destination location name or address', example: 'Abuja Branch', required: false })
    @IsOptional()
    @IsString()
    endLocation?: string;

    @ApiProperty({ description: 'The total distance covered in km', example: 520.5, required: false })
    @IsOptional()
    @IsNumber()
    distance?: number;

    @ApiProperty({ description: 'The current status of the trip', enum: ['scheduled', 'in-progress', 'completed', 'cancelled'], required: false })
    @IsOptional()
    @IsEnum(['scheduled', 'in-progress', 'completed', 'cancelled'])
    status?: string;

    @ApiProperty({ description: 'Name of the driver assigned to this trip', required: false })
    @IsOptional()
    @IsString()
    driverName?: string;
}

export class CompleteTripDto {
    @ApiProperty({ description: 'The total distance covered in km', example: 520.5 })
    @IsNotEmpty()
    @IsNumber()
    distance: number;

    @ApiProperty({ description: 'The final odometer reading after the trip', example: 45721.0, required: false })
    @IsOptional()
    @IsNumber()
    endOdometer?: number;
}

export class RecordOdometerDto {
    @ApiProperty({ description: 'The ID of the vehicle', example: 'uuid-of-vehicle' })
    @IsNotEmpty()
    @IsUUID()
    vehicleId: string;

    @ApiProperty({ description: 'The current odometer reading in km', example: 45721.0 })
    @IsNotEmpty()
    @IsNumber()
    reading: number;
}

export class PlanTripFuelDto {
    @ApiProperty({ description: 'Start location of the trip', example: 'Ikoyi' })
    @IsNotEmpty()
    @IsString()
    fromLocation: string;

    @ApiProperty({ description: 'End location of the trip', example: 'Ikeja' })
    @IsNotEmpty()
    @IsString()
    toLocation: string;

    @ApiProperty({ description: 'Vehicle ID (or plate number) to use for historical efficiency', example: 'uuid' })
    @IsNotEmpty()
    @IsString()
    vehicle: string;

    @ApiProperty({ description: 'Scheduled departure time', example: '2026-08-26T16:44:00Z', required: false })
    @IsOptional()
    @IsString()
    departureTime?: string;

    @ApiProperty({ description: 'Cargo weight in kg', example: 20 })
    @IsOptional()
    @IsNumber()
    cargoWeight?: number;

    @ApiProperty({ description: 'Current tank level in Liters', example: 50 })
    @IsOptional()
    @IsNumber()
    currentTankLevel?: number;

    @ApiProperty({ description: 'Whether it is a round trip', example: true })
    @IsOptional()
    @IsBoolean()
    includeReturn?: boolean;

    @ApiProperty({ description: 'Safety buffer percentage', example: 15 })
    @IsOptional()
    @IsNumber()
    safetyBuffer?: number;
}

export class TripFuelPlanResponseDto {
    @ApiProperty({ description: 'Estimated distance in km', example: 45.2 })
    estimatedDistance: number;

    @ApiProperty({ description: 'Estimated fuel consumption in liters', example: 5.5 })
    estimatedFuel: number;

    @ApiProperty({ description: 'Estimated cost based on fuel consumption', example: 6875 })
    estimatedCost: number;

    @ApiProperty({ description: 'Recommended speed for max efficiency', example: '65 km/h' })
    optimalSpeed: string;

    @ApiProperty({ description: 'Suggested stops on the route' })
    suggestedStops: { location: string; reason: string }[];

    @ApiProperty({ required: false })
    baseFuel?: number;

    @ApiProperty({ required: false })
    efficiencyL100km?: number;

    @ApiProperty({ required: false })
    trafficAdjustmentFuel?: number;

    @ApiProperty({ required: false })
    trafficAdjustmentPercent?: number;

    @ApiProperty({ required: false })
    trafficCondition?: string;

    @ApiProperty({ required: false })
    trafficFactor?: number;

    @ApiProperty({ required: false })
    cargoImpactFuel?: number;

    @ApiProperty({ required: false })
    safetyBufferFuel?: number;

    @ApiProperty({ required: false })
    safetyBufferPercent?: number;

    @ApiProperty({ required: false })
    currentTankLevel?: number;

    @ApiProperty({ required: false })
    sufficientFuel?: boolean;

    @ApiProperty({ required: false })
    estimatedDurationMins?: number;

    @ApiProperty({ required: false })
    includeReturn?: boolean;

    @ApiProperty({ required: false })
    recommendedStations?: {
        name: string;
        brand: string;
        detourKm: number;
        detourMins: number;
        rating: number;
        hours: string;
    }[];
}
