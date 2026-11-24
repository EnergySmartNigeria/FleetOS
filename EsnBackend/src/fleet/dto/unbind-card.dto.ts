import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class UnbindCardDto {
    @ApiProperty({
        example: '1A2B3C4D5E6F7G8H9',
        description: 'The VIN (Vehicle Identification Number) of the vehicle to unbind cards from',
    })
    @IsNotEmpty()
    @IsString()
    vin: string;
}
