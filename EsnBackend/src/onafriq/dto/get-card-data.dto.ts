import { IsString, IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class GetCardDataDto {
    @ApiProperty({ description: 'The Primary Account Number (PAN) of the card' })
    @IsString()
    pan: string;

    @ApiProperty({ example: 'accountid', description: 'The field to return' })
    @IsString()
    return: string; // e.g., "accountid"
}
