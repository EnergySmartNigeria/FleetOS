import { IsNumber, IsString, IsNotEmpty } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class ReverseTransactionDto {
    @ApiProperty({ description: 'The account ID associated with the transaction' })
    @IsNumber()
    @IsNotEmpty()
    accountId: number;

    @ApiProperty({ description: 'The unique transaction ID to reverse' })
    @IsNumber()
    @IsNotEmpty()
    transactionId: number;

    @ApiProperty({ example: 'Refund for cancelled order', description: 'Reference memo for the reversal' })
    @IsString()
    @IsNotEmpty()
    referenceMemo: string;
}
