import { IsBoolean, IsString, IsNumber, Length } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ReplaceCardDto {
    @ApiProperty({ example: false, description: 'Whether the replacement is due to suspected fraud' })
    @IsBoolean()
    replaceDueToFraud: boolean;

    @ApiProperty({ example: true, description: 'Whether to charge a replacement fee' })
    @IsBoolean()
    chargeFee: boolean;

    @ApiProperty({ example: '1234', description: 'The last 4 digits of the current card' })
    @IsString()
    @Length(4, 4)
    last4: string;

    @ApiProperty({ example: 'VIRTUAL', description: 'The type of replacement card' })
    @IsString()
    replacementCardType: string;

    @ApiProperty({ description: 'The new account ID for the card' })
    @IsNumber()
    newAccountId: number;
}
