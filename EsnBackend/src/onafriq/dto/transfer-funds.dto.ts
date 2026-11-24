import { IsString, IsNumber, IsEnum, Length, IsOptional } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export enum TransferType {
    WALLET_TO_CARD = 'WalletToCard',
    CARD_TO_WALLET = 'CardToWallet',
}

export class TransferFundsDto {
    @ApiProperty({ enum: TransferType, description: 'The type of fund transfer' })
    @IsEnum(TransferType)
    transferType: TransferType | string;

    @ApiProperty({ example: 100.50, description: 'The amount to transfer' })
    @IsNumber()
    transferAmount: number;

    @ApiProperty({ example: 'NGN', description: 'The 3-letter currency code' })
    @IsString()
    @Length(3, 3)
    currencyCode: string;

    @ApiProperty({ example: 'Card reload', description: 'Reference memo for the transaction' })
    @IsString()
    referenceMemo: string;

    @ApiProperty({ example: '+1234567890', description: 'The mobile phone number associated with the account' })
    @IsString()
    mobilePhoneNumber: string;

    @ApiProperty({ example: '1234', description: 'The last 4 digits of the card number' })
    @IsString()
    @Length(4, 4)
    last4Digits: string;

    @ApiProperty({ description: 'The transaction ID or account reference' })
    @IsString()
    transactionIdAccount: string;
}
