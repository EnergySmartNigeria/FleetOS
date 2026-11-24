import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsNumber, IsString, IsIn, IsOptional } from 'class-validator';

export class TransactionWebhookDto {
    @ApiProperty({ example: 2727261162, description: 'Unique request ID from Onafriq' })
    @IsInt()
    requestId: number;

    @ApiProperty({ example: 1790455, description: 'Onafriq customer ID' })
    @IsInt()
    customerId: number;

    @ApiProperty({ example: 655659985, description: 'Onafriq transaction ID' })
    @IsInt()
    transactionId: number;

    @ApiProperty({ example: '6503', description: 'Last four digits of the card' })
    @IsOptional()
    @IsString()
    lastFourDigits?: string;

    @ApiProperty({ example: '04-MAY-2021' })
    @IsOptional()
    @IsString()
    transactionDate?: string;

    @ApiProperty({ example: '02:34' })
    @IsOptional()
    @IsString()
    transactionTime?: string;

    @ApiProperty({ example: '14:34' })
    @IsOptional()
    @IsString()
    transactionTimeHH24?: string;

    @ApiProperty({ example: 'POS', description: 'Transaction name/type label' })
    @IsString()
    transactionName: string;

    @ApiProperty({ example: 'C', description: '"C" = Credit (funds added), "D" = Debit (funds deducted)' })
    @IsIn(['C', 'D'])
    creditOrDebit: 'C' | 'D';

    @ApiProperty({ example: 'XOF', description: 'Settlement currency code' })
    @IsString()
    currencyCode: string;

    @ApiProperty({ example: 132.34 })
    @IsNumber()
    baseAmount: number;

    @ApiProperty({ example: 1.11 })
    @IsOptional()
    @IsNumber()
    fees?: number;

    @ApiProperty({ example: 133.35 })
    @IsOptional()
    @IsNumber()
    totalAmount?: number;

    @ApiProperty({ example: 12345.67 })
    @IsOptional()
    @IsNumber()
    runningBalance?: number;

    @ApiProperty({ example: 'CLASSIC BURGER JOINT LIMASSOL CY' })
    @IsOptional()
    @IsString()
    reference?: string;

    @ApiProperty({ example: 'CASHCARD' })
    @IsOptional()
    @IsString()
    issuingBankIdAlias?: string;

    @ApiProperty({ example: 'George' })
    @IsOptional()
    @IsString()
    firstName?: string;

    @ApiProperty({ example: 'Robertson' })
    @IsOptional()
    @IsString()
    lastName?: string;

    @ApiProperty({ example: 'Super Wallet Program' })
    @IsOptional()
    @IsString()
    subCompanyName?: string;

    @ApiProperty({ example: 'New York City' })
    @IsOptional()
    @IsString()
    merchantCity?: string;

    @ApiProperty({ example: 'DFVC97PR' })
    @IsOptional()
    @IsString()
    merchantTerminal?: string;

    @ApiProperty({ example: 'US' })
    @IsOptional()
    @IsString()
    merchantCountry?: string;

    @ApiProperty({ example: 'Velocity Limit Exceeded' })
    @IsOptional()
    @IsString()
    denialReason?: string;

    @ApiProperty({ example: 'NGN', description: 'Transaction currency code' })
    @IsOptional()
    @IsString()
    transactionCurrencyCode?: string;

    @ApiProperty({ example: 100.15, description: 'Amount in transaction currency' })
    @IsOptional()
    @IsNumber()
    transactionAmount?: number;

    @ApiProperty({ example: '1105' })
    @IsOptional()
    @IsString()
    transactionType?: string;
}
