import { IsString, Length } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ChangePinDto {
    @ApiProperty({ example: '1234', description: 'The new 4-digit PIN for the card' })
    @IsString()
    @Length(4, 4)
    pin: string;
}
