import { IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class SensitiveCardInfoDto {
    @ApiProperty({ example: '1111', description: 'The last 4 digits of the card number' })
    @IsString()
    last4Digits: string;

    @ApiProperty({ description: 'The unique hash of the card' })
    @IsString()
    cardHash: string;
}
