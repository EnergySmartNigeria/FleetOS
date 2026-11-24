import { ApiProperty } from '@nestjs/swagger';

export class DashboardSummaryDto {
    @ApiProperty({ example: 12 })
    vehicleCount: number;

    @ApiProperty({ example: 8 })
    cardsIssued: number;

    @ApiProperty({ example: 2 })
    lowBalanceCards: number;

    @ApiProperty({ example: 3 })
    runningBalance: number;
}

export class FuelSpendTrendDto {
    @ApiProperty({ example: 'Jan 26' })
    month: string;

    @ApiProperty({ example: 85000 })
    amount: number;
}

export class FuelConsumptionTrendDto {
    @ApiProperty({ example: 'Jan 26' })
    month: string;

    @ApiProperty({ example: 450.5 })
    liters: number;
}

export class TopVehicleSpendDto {
    @ApiProperty()
    vehicleId: string;

    @ApiProperty({ example: 'LND-123-AB' })
    plateNumber: string;

    @ApiProperty({ example: 34000 })
    totalSpend: number;
}

export class TopVehicleConsumptionDto {
    @ApiProperty()
    vehicleId: string;

    @ApiProperty({ example: 'LND-123-AB' })
    plateNumber: string;

    @ApiProperty({ example: 120.5 })
    totalLiters: number;
}

export class TopUpVsConsumptionTrendDto {
    @ApiProperty({ example: '01 Mar' })
    week: string;

    @ApiProperty({ example: 50000 })
    topUp: number;

    @ApiProperty({ example: 42000 })
    consumption: number;
}

export class PhysicalAuditTrendDto {
    @ApiProperty({ example: '01 Mar' })
    week: string;

    @ApiProperty({ example: 80.5 })
    pumpedLiters: number;

    @ApiProperty({ example: 75.2 })
    consumedLiters: number;
}

export class ClientDashboardResponseDto {
    @ApiProperty({ type: DashboardSummaryDto })
    summary: DashboardSummaryDto;

    @ApiProperty({ type: [FuelSpendTrendDto] })
    fuelSpendOvertime: FuelSpendTrendDto[];

    @ApiProperty({ type: [FuelConsumptionTrendDto] })
    fuelConsumptionOvertime: FuelConsumptionTrendDto[];

    @ApiProperty({ type: [TopVehicleSpendDto] })
    topVehiclesByFuelUsage: TopVehicleSpendDto[];

    @ApiProperty({ type: [TopVehicleConsumptionDto] })
    topVehiclesByConsumption: TopVehicleConsumptionDto[];

    @ApiProperty({ type: [TopUpVsConsumptionTrendDto] })
    topUpVsConsumptionTrend: TopUpVsConsumptionTrendDto[];

    @ApiProperty({ type: [PhysicalAuditTrendDto] })
    physicalTopUpVsConsumptionTrend: PhysicalAuditTrendDto[];

    @ApiProperty({ type: 'array', items: { type: 'object' } })
    recentTransactions: any[];
}
