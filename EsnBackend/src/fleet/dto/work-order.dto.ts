import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString, IsNumber, IsDateString } from 'class-validator';
import { WorkOrderType, WorkOrderStatus } from '../entities/work-order.entity';

export class CreateWorkOrderDto {
    @ApiProperty({ description: 'Vehicle ID this work order is for' })
    @IsNotEmpty()
    @IsString()
    vehicleId: string;

    @ApiProperty({ enum: WorkOrderType, default: WorkOrderType.PREVENTIVE })
    @IsEnum(WorkOrderType)
    type: WorkOrderType;

    @ApiProperty({ example: 'Engine Oil Change & Filter Replacement' })
    @IsNotEmpty()
    @IsString()
    title: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    description?: string;

    @ApiProperty({ required: false, example: 'AutoCare Service Center' })
    @IsOptional()
    @IsString()
    serviceCenter?: string;

    @ApiProperty({ required: false, example: '2026-04-01' })
    @IsOptional()
    @IsDateString()
    scheduledDate?: string;

    @ApiProperty({ required: false, example: 28500 })
    @IsOptional()
    @IsNumber()
    cost?: number;

    @ApiProperty({ required: false, description: 'Odometer reading at time of service' })
    @IsOptional()
    @IsNumber()
    odometer?: number;
}

export class UpdateWorkOrderDto {
    @ApiProperty({ enum: WorkOrderStatus, required: false })
    @IsOptional()
    @IsEnum(WorkOrderStatus)
    status?: WorkOrderStatus;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsString()
    serviceCenter?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsNumber()
    cost?: number;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsDateString()
    completedDate?: string;

    @ApiProperty({ required: false })
    @IsOptional()
    @IsNumber()
    odometer?: number;
}
