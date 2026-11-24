import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, IsOptional, ValidateNested, IsNotEmpty } from 'class-validator';
import { Type } from 'class-transformer';

class PhoneNumberDto {
    @ApiProperty({ example: '1' })
    @IsString()
    countryCode: string;

    @ApiProperty({ example: '9995550123' })
    @IsString()
    number: string;
}

export class PinChangeWebhookDto {
    @ApiProperty({ example: 2727261162, description: 'Unique request ID from Onafriq' })
    @IsInt()
    requestId: number;

    @ApiProperty({ type: PhoneNumberDto })
    @ValidateNested()
    @Type(() => PhoneNumberDto)
    @IsOptional()
    PhoneNumber?: PhoneNumberDto;

    @ApiProperty({ example: '6503', description: 'Last four digits of the card' })
    @IsString()
    @IsNotEmpty()
    lastFourDigits: string;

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

    @ApiProperty({ example: 'CASHCARD' })
    @IsOptional()
    @IsString()
    issuingBankIdAlias?: string;

    @ApiProperty({ example: 'Card Pin has been changed on BANK prepaid card.' })
    @IsOptional()
    @IsString()
    notificationReference?: string;

    @ApiProperty({ example: 'pinchange', description: 'Type of notification' })
    @IsString()
    notificationType: string;

    @ApiProperty({ example: '1234', description: 'The new PIN' })
    @IsString()
    @IsNotEmpty()
    pin: string;
}
