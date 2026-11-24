import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsNumber, IsUUID, IsOptional } from 'class-validator';

export class CreateFuelLogDto {
    @ApiProperty({ description: 'The ID of the vehicle for which the fuel log is created', example: 'uuid-of-vehicle' })
    @IsNotEmpty()
    @IsUUID()
    vehicleId: string;

    @ApiProperty({ description: 'The amount of fuel filled in liters', example: 45.5 })
    @IsNotEmpty()
    @IsNumber()
    amount: number;

    @ApiProperty({ description: 'The cost of the fuel filling', example: 12000.50 })
    @IsNotEmpty()
    @IsNumber()
    cost: number;

    @ApiProperty({ description: 'The odometer reading at the time of filling', example: 45200.5, required: false })
    @IsOptional()
    @IsNumber()
    odometerAtFilling?: number;
}

export class UpdateFuelLogDto {
    @ApiProperty({ description: 'The amount of fuel filled in liters', example: 45.5, required: false })
    @IsOptional()
    @IsNumber()
    amount?: number;

    @ApiProperty({ description: 'The cost of the fuel filling', example: 12000.50, required: false })
    @IsOptional()
    @IsNumber()
    cost?: number;

    @ApiProperty({ description: 'The odometer reading at the time of filling', example: 45200.5, required: false })
    @IsOptional()
    @IsNumber()
    odometerAtFilling?: number;
}
