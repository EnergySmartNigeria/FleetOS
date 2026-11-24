import { ApiProperty } from '@nestjs/swagger';

export class DashboardSummaryDto {
    @ApiProperty({ example: 15, description: 'Total number of companies' })
    totalCompanies: number;

    @ApiProperty({ example: 15, description: 'Total number of active companies' })
    activeCompanies: number;

    @ApiProperty({ example: 124, description: 'Total number of issued cards' })
    totalCardsIssued: number;

    @ApiProperty({ example: 110, description: 'Number of active cards' })
    activeCards: number;

    @ApiProperty({ example: 5, description: 'Number of suspended (locked) cards' })
    suspendedCards: number;

    @ApiProperty({ example: 10500.50, description: 'Total revenue for the current month (funding & fees)' })
    monthlyRevenue: number;

    @ApiProperty({ example: 25450.75, description: 'Total system-wide balance across all wallets' })
    totalRunningBalance: number;

    @ApiProperty({ example: 1150, description: 'Total number of transactions processed' })
    totalTransactions: number;

    @ApiProperty({ example: 45, description: 'Number of transactions processed today' })
    todayTransactions: number;
}

export class RealTimeActivityDto {
    @ApiProperty({ example: 'Transaction Processed' })
    title: string;
    @ApiProperty({ example: 'ABC Logistics - NGN 125,000' })
    description: string;
    @ApiProperty({ example: '2 mins ago' })
    time: string;
    @ApiProperty({ example: 'success' })
    type: 'success' | 'warning' | 'info' | 'error';
}

export class TopCompanyDto {
    @ApiProperty({ example: 'ABC Logistics' })
    name: string;
    @ApiProperty({ example: 450000 })
    spending: number;
}

export class FuelTypeDistributionDto {
    @ApiProperty({ example: 'Diesel' })
    fuelType: string;
    @ApiProperty({ example: 65 })
    percentage: number;
}

export class ChartDataPointDto {
    @ApiProperty({ example: 'Mon' })
    label: string;
    @ApiProperty({ example: 85 })
    value: number;
}

export class LocationStatsDto {
    @ApiProperty({ example: 'Lagos' })
    city: string;
    @ApiProperty({ example: 4850 })
    count: number;
}

export class KeyPerformanceIndicatorsDto {
    @ApiProperty({ example: 47 })
    companiesStatistics: number;
    @ApiProperty({ example: 12 })
    userIssuanceRecords: number;
    @ApiProperty({ example: 15 })
    flaggedTransactions: number;
    @ApiProperty({ example: 7 })
    cardRequests: number;
}

export class DashboardAnalyticsDto {
    @ApiProperty({ type: [RealTimeActivityDto] })
    realTimeActivity: RealTimeActivityDto[];

    @ApiProperty({ type: [TopCompanyDto] })
    topCompaniesBySpending: TopCompanyDto[];

    @ApiProperty({ type: [FuelTypeDistributionDto] })
    fuelTypeDistribution: FuelTypeDistributionDto[];

    @ApiProperty({ type: [ChartDataPointDto] })
    transactionSuccessRate: ChartDataPointDto[];

    @ApiProperty({ type: KeyPerformanceIndicatorsDto })
    kpis: KeyPerformanceIndicatorsDto;

    @ApiProperty({ type: [LocationStatsDto] })
    keyLocations: LocationStatsDto[];

    @ApiProperty({ type: [RealTimeActivityDto] })
    recentAlerts: RealTimeActivityDto[];
}

export class SuspiciousTransactionDto {
    @ApiProperty() id: string;
    @ApiProperty() transactionId: string;
    @ApiProperty() card: string;
    @ApiProperty() holder: string;
    @ApiProperty() amount: string;
    @ApiProperty() location: string;
    @ApiProperty() time: string;
    @ApiProperty() riskScore: string;
    @ApiProperty() reason: string;
}

export class FraudAlertDto {
    @ApiProperty() id: string;
    @ApiProperty() type: string;
    @ApiProperty({ enum: ['Critical', 'High', 'Medium'] }) severity: 'Critical' | 'High' | 'Medium';
    @ApiProperty() description: string;
    @ApiProperty() cardNumber: string;
    @ApiProperty() time: string;
}

export class RiskLocationDto {
    @ApiProperty() location: string;
    @ApiProperty({ enum: ['High Risk', 'Medium Risk', 'Low Risk'] }) riskLevel: 'High Risk' | 'Medium Risk' | 'Low Risk';
}

export class TimeRiskAnalysisDto {
    @ApiProperty() timeRange: string;
    @ApiProperty() fraudRate: string;
}

export class FraudStatsDto {
    @ApiProperty() highRiskTransactions: string;
    @ApiProperty() highRiskTransactionsChange: string;
    @ApiProperty({ enum: ['increase', 'decrease'] }) highRiskTransactionsChangeType: 'increase' | 'decrease';

    @ApiProperty() blockedCards: string;
    @ApiProperty() blockedCardsChange: string;
    @ApiProperty({ enum: ['increase', 'decrease'] }) blockedCardsChangeType: 'increase' | 'decrease';

    @ApiProperty() falsePositives: string;
    @ApiProperty() falsePositivesChange: string;
    @ApiProperty({ enum: ['increase', 'decrease'] }) falsePositivesChangeType: 'increase' | 'decrease';

    @ApiProperty() responseTime: string;
    @ApiProperty() responseTimeChange: string;
    @ApiProperty({ enum: ['increase', 'decrease'] }) responseTimeChangeType: 'increase' | 'decrease';
}

export class FraudAnalyticsDto {
    @ApiProperty({ type: FraudStatsDto })
    fraudStats: FraudStatsDto;

    @ApiProperty({ type: [SuspiciousTransactionDto] })
    suspiciousTransactions: SuspiciousTransactionDto[];

    @ApiProperty({ type: [FraudAlertDto] })
    fraudAlerts: FraudAlertDto[];

    @ApiProperty({ type: [RiskLocationDto] })
    riskLocations: RiskLocationDto[];

    @ApiProperty({ type: [TimeRiskAnalysisDto] })
    timeRiskAnalysis: TimeRiskAnalysisDto[];
}
