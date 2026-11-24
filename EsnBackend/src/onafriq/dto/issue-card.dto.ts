import { IsOptional, IsString } from 'class-validator';
import { ApiPropertyOptional } from '@nestjs/swagger';

export class IssueCardDto {
  @ApiPropertyOptional({
    description: 'The Onafriq customer/account ID to associate with the card issuance',
    example: '2147483647',
  })
  @IsOptional()
  @IsString()
  accountId?: string;

  @ApiPropertyOptional({
    description: 'The Onafriq contract ID to associate with the card issuance',
    example: 'CONTRACT-001',
  })
  @IsOptional()
  @IsString()
  contractId?: string;
}
