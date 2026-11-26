import { IsNumber, IsPositive, IsObject, IsNotEmpty, IsString, IsOptional, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

export class TopUpDto {
    @ApiProperty({ example: 50000, description: 'The amount to top up the wallet (NGN)' })
    @IsNumber()
    @IsPositive()
    amount: number;

    @ApiProperty({ example: 'BANK_TRANSFER', required: false, description: 'BANK_TRANSFER or PAYSTACK' })
    @IsString()
    @IsOptional()
    method?: string;

    @ApiProperty({ example: 'NIP-20261126-88321', required: false })
    @IsString()
    @IsOptional()
    transferReference?: string;

    @ApiProperty({ example: 'GTBank', required: false })
    @IsString()
    @IsOptional()
    bankName?: string;

    @ApiProperty({ required: false })
    @IsString()
    @IsOptional()
    receiptDataUrl?: string;

    @ApiProperty({ required: false })
    @IsString()
    @IsOptional()
    receiptFileName?: string;

    @ApiProperty({ required: false })
    @IsString()
    @IsOptional()
    notes?: string;
}

export class LoadCardDto {
    @ApiProperty({ example: '861234567890123', description: 'The unique ID of the vehicle whose card should be loaded' })
    @IsString()
    @IsNotEmpty()
    vehicleId: string;

    @ApiProperty({ example: 50.00, description: 'The amount to move from wallet to card' })
    @IsNumber()
    @IsPositive()
    amount: number;
}

export class BankDetailsDto {
    @ApiProperty({ example: '044', description: 'Bank code (e.g., CBN code)' })
    @IsString()
    @IsNotEmpty()
    bankCode: string;

    @ApiProperty({ example: '1234567890', description: 'Bank account number' })
    @IsString()
    @IsNotEmpty()
    accountNumber: string;

    @ApiProperty({ example: 'John Doe', description: 'Name on the bank account' })
    @IsString()
    @IsNotEmpty()
    accountName: string;
}

export class WithdrawDto {
    @ApiProperty({ example: 200.00, description: 'The amount to withdraw from the wallet' })
    @IsNumber()
    @IsPositive()
    amount: number;

    @ApiProperty({
        description: 'The bank details for the withdrawal',
        type: BankDetailsDto
    })
    @IsObject()
    @IsNotEmpty()
    @ValidateNested()
    @Type(() => BankDetailsDto)
    bankDetails: BankDetailsDto;
}
