import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional, IsNumber, Min, Max } from 'class-validator';

export class CreateVehicleDto {
    @ApiProperty({ description: 'The unique IMEI number of the vehicle tracking device', example: '861234567890123', required: false })
    @IsOptional()
    @IsString()
    imei?: string;

    @ApiProperty({ description: 'Optional separate Jimi JC181 dashcam IMEI (when pairing a camera alongside a VL863 GPS tracker)', example: '861234567890999', required: false })
    @IsOptional()
    @IsString()
    cameraImei?: string;

    @ApiProperty({ description: 'The unique ID of the fuel card to assign to this vehicle' })
    @IsNotEmpty()
    @IsString()
    cardId: string;

    @ApiProperty({ description: 'The ID of the company this vehicle belongs to' })
    @IsNotEmpty()
    @IsString()
    companyId: string;

    @ApiProperty({ description: 'The license plate number', example: 'LND-123-AB', required: false })
    @IsOptional()
    @IsString()
    plateNumber?: string;

    @ApiProperty({ description: 'The make of the vehicle', example: 'Toyota', required: false })
    @IsOptional()
    @IsString()
    make?: string;

    @ApiProperty({ description: 'The model of the vehicle', example: 'Hilux', required: false })
    @IsOptional()
    @IsString()
    model?: string;

    @ApiProperty({ description: 'The manufacturing year', example: 2022, required: false })
    @IsOptional()
    year?: number;

    @ApiProperty({ description: 'Vehicle Identification Number', example: '1A2B3C4D5E6F7G8H9', required: false })
    @IsOptional()
    @IsString()
    vin?: string;

    @ApiProperty({ description: 'SIM card identifier (ICCID) of the tracker', required: false })
    @IsOptional()
    @IsString()
    iccid?: string;

    @ApiProperty({ description: 'Hardware model of the tracking device', required: false })
    @IsOptional()
    @IsString()
    trackerModel?: string;

    @ApiProperty({ description: 'The contract identifier', example: 'CONTRACT-123', required: false })
    @IsOptional()
    @IsString()
    contractId?: string;

    @ApiProperty({ description: 'The department assigned', example: 'Logistics', required: false })
    @IsOptional()
    @IsString()
    department?: string;

    @ApiProperty({ description: 'The operating region/hub assigned', example: 'Abuja / FCT', required: false })
    @IsOptional()
    @IsString()
    region?: string;

    @ApiProperty({ description: 'The name of the assigned driver', example: 'John Doe', required: false })
    @IsOptional()
    @IsString()
    assignedDriver?: string;

    @ApiProperty({ description: 'Tank capacity in liters', example: 70, required: false })
    @IsOptional()
    tankCapacity?: number;

    @ApiProperty({ description: 'Fuel baseline (L/100km) for efficiency calculations', example: 10.5, required: false })
    @IsOptional()
    fuelBaseline?: number;

    @ApiProperty({ description: 'The actual car odometer reading at the time of device installation', example: 100000.0, required: false })
    @IsOptional()
    baseOdometer?: number;

    @ApiProperty({ description: 'Initial fuel level percentage (0-100) read from the vehicle dashboard at installation', example: 50, required: false })
    @IsOptional()
    @IsNumber()
    @Min(0)
    @Max(100)
    baseFuelLevel?: number;

    @ApiProperty({ description: 'The actual car odometer reading when it was last serviced', example: 98000, required: false })
    @IsOptional()
    lastServiceOdometer?: number;

    @ApiProperty({ description: 'Date when the vehicle was last maintained/serviced (ISO date)', example: '2026-09-15', required: false })
    @IsOptional()
    lastServiceDate?: string | Date;

    @ApiProperty({ description: 'The interval in kilometers between services (default 5000 km)', example: 5000, required: false })
    @IsOptional()
    serviceInterval?: number;

    @ApiProperty({ description: 'Enable virtual fuel tracking based on GPS distance instead of hardware fuel sensors', required: false, default: false })
    @IsOptional()
    useVirtualFuelTracking?: boolean;
}

export class UpdateVehicleDto {
    @ApiProperty({ description: 'The unique IMEI number of the vehicle tracking device', example: '861234567890123', required: false })
    @IsOptional()
    @IsString()
    imei?: string;

    @ApiProperty({ description: 'Optional separate Jimi JC181 dashcam IMEI (when pairing a camera alongside a VL863 GPS tracker)', example: '861234567890999', required: false })
    @IsOptional()
    @IsString()
    cameraImei?: string;

    @ApiProperty({ description: 'The license plate number', example: 'LND-123-AB', required: false })
    @IsOptional()
    @IsString()
    plateNumber?: string;

    @ApiProperty({ description: 'The make of the vehicle', example: 'Toyota', required: false })
    @IsOptional()
    @IsString()
    make?: string;

    @ApiProperty({ description: 'The model of the vehicle', example: 'Hilux', required: false })
    @IsOptional()
    @IsString()
    model?: string;

    @ApiProperty({ description: 'The manufacturing year', example: 2022, required: false })
    @IsOptional()
    year?: number;

    @ApiProperty({ description: 'Vehicle Identification Number', example: '1A2B3C4D5E6F7G8H9', required: false })
    @IsOptional()
    @IsString()
    vin?: string;

    @ApiProperty({ description: 'The contract identifier', example: 'CONTRACT-123', required: false })
    @IsOptional()
    @IsString()
    contractId?: string;

    @ApiProperty({ description: 'The department assigned', example: 'Logistics', required: false })
    @IsOptional()
    @IsString()
    department?: string;

    @ApiProperty({ description: 'The operating region/hub assigned', example: 'Abuja / FCT', required: false })
    @IsOptional()
    @IsString()
    region?: string;

    @ApiProperty({ description: 'The name of the assigned driver', example: 'John Doe', required: false })
    @IsOptional()
    @IsString()
    assignedDriver?: string;

    @ApiProperty({ description: 'Tank capacity in liters', example: 70, required: false })
    @IsOptional()
    tankCapacity?: number;

    @ApiProperty({ description: 'Fuel baseline (L/100km) for efficiency calculations', example: 10.5, required: false })
    @IsOptional()
    fuelBaseline?: number;

    @ApiProperty({ description: 'The actual car odometer reading at the time of device installation', example: 100000.0, required: false })
    @IsOptional()
    baseOdometer?: number;

    @ApiProperty({ description: 'Calibrate fuel level percentage (0-100) from the vehicle dashboard', example: 50, required: false })
    @IsOptional()
    @IsNumber()
    @Min(0)
    @Max(100)
    baseFuelLevel?: number;

    @ApiProperty({ description: 'The actual car odometer reading when it was last serviced', example: 40000, required: false })
    @IsOptional()
    lastServiceOdometer?: number;

    @ApiProperty({ description: 'Date when the vehicle was last maintained/serviced', required: false })
    @IsOptional()
    lastServiceDate?: string | Date;

    @ApiProperty({ description: 'The interval in kilometers between services', example: 5000, required: false })
    @IsOptional()
    serviceInterval?: number;

    @ApiProperty({ description: 'Accumulated fuel consumption reported by the tracker directly (Liters)', example: 1250.5, required: false })
    @IsOptional()
    trackerOil?: number;

    @ApiProperty({ description: 'Date when the device was first activated on Jimi', required: false })
    @IsOptional()
    activationDate?: Date;

    @ApiProperty({ description: 'SIM card identifier (ICCID) of the tracker', required: false })
    @IsOptional()
    @IsString()
    iccid?: string;

    @ApiProperty({ description: 'Hardware model of the tracking device', required: false })
    @IsOptional()
    @IsString()
    trackerModel?: string;

    @ApiProperty({ description: 'Enable virtual fuel tracking based on GPS distance instead of hardware fuel sensors', required: false })
    @IsOptional()
    useVirtualFuelTracking?: boolean;
}

export class AssignCardToVehicleDto {
    @ApiProperty({
        example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
        description: 'The ID of the fuel card to assign to the vehicle',
    })
    @IsNotEmpty()
    @IsString()
    cardId: string;
}
