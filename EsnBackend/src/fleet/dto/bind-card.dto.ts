import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class BindCardDto {
    @ApiProperty({
        example: '1A2B3C4D5E6F7G8H9',
        description: 'The VIN (Vehicle Identification Number) of the vehicle to bind the card to',
    })
    @IsNotEmpty()
    @IsString()
    vin: string;

    @ApiProperty({
        example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890',
        description: 'The local ID of the fuel card to bind',
    })
    @IsNotEmpty()
    @IsString()
    cardId: string;
}
