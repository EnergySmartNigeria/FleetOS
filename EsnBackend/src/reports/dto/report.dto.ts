import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsDateString, IsOptional, IsEnum, IsISO8601 } from 'class-validator';
import { ReportFormat } from '../entities/report.entity';

export class GenerateReportDto {
    @ApiProperty({
        description: 'Report type',
        example: 'fleet-overview',
        enum: ['fleet-overview', 'fuel-consumption', 'vehicle-performance', 'transaction-history', 'trip-management', 'maintenance', 'fuel-forecast', 'fuel-cards'],
    })
    @IsNotEmpty()
    @IsString()
    templateId: string;

    @ApiProperty({ enum: ReportFormat, example: ReportFormat.PDF, required: false })
    @IsOptional()
    @IsEnum(ReportFormat)
    format?: ReportFormat;

    @ApiProperty({ example: '2026-01-01', required: false })
    @IsOptional()
    @IsDateString()
    dateFrom?: string;

    @ApiProperty({ example: '2026-01-31', required: false })
    @IsOptional()
    @IsDateString()
    dateTo?: string;

    @ApiProperty({ description: 'ISO datetime to schedule the report', required: false })
    @IsOptional()
    @IsISO8601()
    scheduledAt?: string;

    @ApiProperty({ description: 'Optional operating region to scope this report to (e.g. Abuja / FCT)', required: false })
    @IsOptional()
    @IsString()
    region?: string;
}
