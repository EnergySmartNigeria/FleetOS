import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsNotEmpty, IsString, IsOptional, IsEnum, IsNumber, Min } from 'class-validator';
import { Type } from 'class-transformer';
import { InvoiceStatus } from '../entities/invoice.entity';

export class BillingDashboardDto {
    @ApiProperty({ example: 15800000, description: 'Total monthly revenue' })
    monthlyRevenue: number;

    @ApiProperty({ example: 2400000, description: 'Outstanding unpaid invoices' })
    outstanding: number;

    @ApiProperty({ example: 13400000, description: 'Total invoices paid this month' })
    paidThisMonth: number;

    @ApiProperty({ example: 12, description: 'Average payment time in days' })
    avgPaymentTimeDays: number;
}

export class GenerateInvoiceDto {
    @ApiProperty({ description: 'The period for the invoice', example: 'July 2024' })
    @IsString()
    @IsNotEmpty()
    period: string;

    @ApiProperty({ description: 'Start date of the billing period' })
    @IsString()
    @IsNotEmpty()
    startDate: string;

    @ApiProperty({ description: 'End date of the billing period' })
    @IsString()
    @IsNotEmpty()
    endDate: string;
}

export class InvoiceQueryDto {
    @ApiPropertyOptional({ description: 'Page number for pagination', default: 1 })
    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(1)
    page?: number;

    @ApiPropertyOptional({ description: 'Number of items per page', default: 10 })
    @IsOptional()
    @Type(() => Number)
    @IsNumber()
    @Min(1)
    limit?: number;

    @ApiPropertyOptional({ description: 'Filter by invoice status', enum: InvoiceStatus })
    @IsOptional()
    @IsEnum(InvoiceStatus)
    status?: InvoiceStatus;

    @ApiPropertyOptional({ description: 'Filter by company ID' })
    @IsOptional()
    @IsString()
    companyId?: string;

    @ApiPropertyOptional({ description: 'Filter by period', example: 'July 2024' })
    @IsOptional()
    @IsString()
    period?: string;
}
