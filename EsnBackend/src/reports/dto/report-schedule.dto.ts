import { ApiProperty, PartialType } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsEnum, IsArray, IsBoolean, IsOptional, ValidateNested, IsEmail } from 'class-validator';
import { ScheduleFrequency } from '../entities/report-schedule.entity';
import { ReportFormat } from '../entities/report.entity';

export class CreateReportScheduleDto {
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

    @ApiProperty({ enum: ScheduleFrequency, example: ScheduleFrequency.WEEKLY })
    @IsNotEmpty()
    @IsEnum(ScheduleFrequency)
    frequency: ScheduleFrequency;

    @ApiProperty({ example: ['admin@example.com', 'manager@example.com'] })
    @IsArray()
    @IsEmail({}, { each: true })
    recipients: string[];

    @ApiProperty({ required: false, example: true })
    @IsOptional()
    @IsBoolean()
    isActive?: boolean;
}

export class UpdateReportScheduleDto extends PartialType(CreateReportScheduleDto) {}
