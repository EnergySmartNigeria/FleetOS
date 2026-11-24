import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, IsOptional, IsNotEmpty } from 'class-validator';

export class CardCreationWebhookDto {
    @ApiProperty({ example: 2727261162, description: 'Unique request ID from Onafriq' })
    @IsInt()
    requestId: number;

    @ApiProperty({ example: 1790455, description: 'Onafriq customer ID' })
    @IsInt()
    customerId: number;

    @ApiProperty({ example: '6503', description: 'Last four digits of the new card' })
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

    @ApiProperty({ example: 'FIRSTNAME LASTNAME congratulations on GTP Bank prepaid card order.' })
    @IsOptional()
    @IsString()
    notificationReference?: string;

    @ApiProperty({ example: 'cardcreation', description: 'Type of notification' })
    @IsString()
    notificationType: string;
}
