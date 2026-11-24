import { IsString, IsBoolean, IsNumber, IsOptional, Matches, Min, Max } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class TransactionHistoryQueryDto {
    @ApiProperty({ example: '01-JAN-2024', description: 'Start date for transaction history in DD-MMM-YYYY format' })
    @IsString()
    @Matches(/^([012]\d|3[01])-(JAN|FEB|MA[RY]|APR|JU[NL]|AUG|SEP|OCT|NOV|DEC)(?:-(\d{4}))?$/, {
        message: 'StartDate must be in DD-MMM-YYYY format (e.g., 01-JAN-2024)',
    })
    StartDate: string;

    @ApiProperty({ example: '31-JAN-2024', description: 'End date for transaction history in DD-MMM-YYYY format' })
    @IsString()
    @Matches(/^([012]\d|3[01])-(JAN|FEB|MA[RY]|APR|JU[NL]|AUG|SEP|OCT|NOV|DEC)(?:-(\d{4}))?$/, {
        message: 'EndDate must be in DD-MMM-YYYY format (e.g., 31-JAN-2024)',
    })
    EndDate: string;

    @ApiPropertyOptional({ example: true, description: 'Whether to include extended transaction data', default: true })
    @IsOptional()
    @Transform(({ value }) => value === 'true' || value === true)
    @IsBoolean()
    ExtendedData?: boolean = true;

    @ApiPropertyOptional({ example: 100, description: 'Number of transactions to return', default: 100 })
    @IsOptional()
    @Transform(({ value }) => parseInt(value, 10))
    @IsNumber()
    @Min(1)
    @Max(1000)
    NumberOfTrans?: number = 100;
}
