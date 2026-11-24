import { IsString, IsEnum } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class UpdateCardStatusDto {
  @ApiProperty({ enum: ['LOCK', 'UNLOCK'], description: 'The action to perform on the card' })
  @IsString()
  @IsEnum(['LOCK', 'UNLOCK'])
  action: 'LOCK' | 'UNLOCK';
}
