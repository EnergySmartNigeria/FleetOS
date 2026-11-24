import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class FuelLogHistoryItemDto {
    @ApiProperty({ example: 'TXN-001' })
    id: string;

    @ApiProperty({ example: '2024-01-15 08:30 AM' })
    dateTime: string;

    @ApiProperty({ example: 'ABC-123-XY' })
    plateNumber: string;

    @ApiProperty({ example: 'CARD-7890' })
    cardMask: string;

    @ApiProperty({ example: 'Chukwuemeka Okafor' })
    driverName: string;

    @ApiProperty({ example: 'PMS', enum: ['PMS', 'AGO'] })
    productType: string;

    @ApiProperty({ example: 45.5 })
    litres: number;

    @ApiProperty({ example: '85,420km' })
    odometer: string;

    @ApiProperty({ example: 32550 })
    cost: number;

    @ApiProperty({ example: 530000 })
    balance: number;

    @ApiProperty({ example: 'Total Filling Station, Victoria Island' })
    location: string;

    @ApiProperty({ example: false })
    isFraud: boolean;

    @ApiPropertyOptional({ example: 'Duplicate transaction within 30 minutes' })
    fraudReason?: string;
}

export class FuelLogHistoryResponseDto {
    @ApiProperty({ type: [FuelLogHistoryItemDto] })
    data: FuelLogHistoryItemDto[];

    @ApiProperty({ example: 5 })
    total: number;

    @ApiProperty({ example: 2 })
    fraudAlertsCount: number;
}
