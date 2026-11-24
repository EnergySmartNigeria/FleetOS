import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsBoolean, IsDateString, IsInt, Min } from 'class-validator';
import { Type, Transform } from 'class-transformer';

export class FuelLogQueryDto {
    @ApiPropertyOptional({ description: 'Page number', default: 1 })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Type(() => Number)
    page?: number = 1;

    @ApiPropertyOptional({ description: 'Items per page', default: 10 })
    @IsOptional()
    @IsInt()
    @Min(1)
    @Type(() => Number)
    limit?: number = 10;

    @ApiPropertyOptional({ description: 'Search by plate, driver or station' })
    @IsOptional()
    @Transform(({ value }) => (value === '' ? undefined : value))
    @IsString()
    search?: string;

    @ApiPropertyOptional({ description: 'Filter by vehicle ID' })
    @IsOptional()
    @Transform(({ value }) => (value === '' ? undefined : value))
    @IsString()
    vehicleId?: string;

    @ApiPropertyOptional({ description: 'Filter by product (PMS/AGO)' })
    @IsOptional()
    @Transform(({ value }) => (value === '' ? undefined : value))
    @IsString()
    product?: string;

    @ApiPropertyOptional({ description: 'Show only fraud alerts' })
    @IsOptional()
    @Transform(({ value }) => value === 'true' || value === true)
    @IsBoolean()
    fraudOnly?: boolean;

    @ApiPropertyOptional({ example: '2024-01-01' })
    @IsOptional()
    @Transform(({ value }) => (value === '' ? undefined : value))
    @IsDateString()
    startDate?: string;

    @ApiPropertyOptional({ example: '2024-01-31' })
    @IsOptional()
    @Transform(({ value }) => (value === '' ? undefined : value))
    @IsDateString()
    endDate?: string;
}
