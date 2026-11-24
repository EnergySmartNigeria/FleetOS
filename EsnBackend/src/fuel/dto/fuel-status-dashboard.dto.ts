import { ApiProperty } from '@nestjs/swagger';

export class AlertDto {
    @ApiProperty({ example: 'critical', enum: ['critical', 'warning', 'info'] })
    type: 'critical' | 'warning' | 'info';

    @ApiProperty({ example: '1 critical alert(s) require immediate attention.' })
    title: string;

    @ApiProperty({ example: 'Review and take action now' })
    message: string;
}

export class KpiDto {
    @ApiProperty({ example: 'N285,650' })
    value: string;

    @ApiProperty({ example: '+2% vs yesterday' })
    trend: string;

    @ApiProperty({ example: true })
    isPositive: boolean;
}

export class ActivityFeedItemDto {
    @ApiProperty({ example: 'fueling', enum: ['fueling', 'location', 'alert'] })
    type: 'fueling' | 'location' | 'alert';

    @ApiProperty({ example: 'Vehicle ABC-123 fueled' })
    title: string;

    @ApiProperty({ example: '45.5L • ₦32,500 • Total Station, VI' })
    description: string;

    @ApiProperty({ example: '2 minutes ago' })
    time: string;

    @ApiProperty({ example: 'Live', required: false })
    badge?: string;
}

export class FuelStatusDashboardDto {
    @ApiProperty({ type: [AlertDto], description: 'Active critical alerts' })
    alerts: AlertDto[];

    @ApiProperty({ description: 'Today\'s Spend KPI' })
    todaySpend: KpiDto;

    @ApiProperty({ description: 'Weekly Spend KPI' })
    weeklySpend: KpiDto;

    @ApiProperty({ description: 'Total Balance KPI (Cards + Wallet)' })
    totalBalance: KpiDto;

    @ApiProperty({ description: 'Active Vehicles (with recent transactions) vs Total KPI' })
    activeVehicles: KpiDto;

    @ApiProperty({ description: 'Fleet Utilization percentage KPI' })
    fleetUtilization: KpiDto;

    @ApiProperty({ type: [ActivityFeedItemDto], description: 'Real-time activity feed' })
    activityFeed: ActivityFeedItemDto[];
}
