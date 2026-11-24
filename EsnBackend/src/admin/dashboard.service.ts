import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual, Not, In } from 'typeorm';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { Company } from '../users/entities/company.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { CardStatus } from '../common/enums/card-status.enum';
import { TransactionStatus } from '../common/enums/transaction-status.enum';
import { DashboardSummaryDto, DashboardAnalyticsDto, FraudAnalyticsDto, SuspiciousTransactionDto, FraudAlertDto, RiskLocationDto, TimeRiskAnalysisDto, FraudStatsDto } from './dto/dashboard.dto';
import { FuelTransaction } from '../transactions/entities/fuel-transaction.entity';

@Injectable()
export class DashboardService {
    constructor(
        @InjectRepository(OnafriqCard)
        private readonly cardRepository: Repository<OnafriqCard>,
        @InjectRepository(Company)
        private readonly companyRepository: Repository<Company>,
        @InjectRepository(Transaction)
        private readonly transactionRepository: Repository<Transaction>,
        @InjectRepository(Wallet)
        private readonly walletRepository: Repository<Wallet>,
        @InjectRepository(FuelTransaction)
        private readonly fuelTransactionRepository: Repository<FuelTransaction>,
    ) { }

    async getSummary(): Promise<DashboardSummaryDto> {
        const startOfMonth = new Date();
        startOfMonth.setDate(1);
        startOfMonth.setHours(0, 0, 0, 0);

        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);

        const [totalCompanies, totalCardsIssued, activeCards, suspendedCards, totalTransactions, todayTransactions] = await Promise.all([
            this.companyRepository.count(),
            this.cardRepository.count({ where: { status: Not(CardStatus.REQUESTED) } }),
            this.cardRepository.count({ where: { status: CardStatus.ACTIVE } }),
            this.cardRepository.count({ where: { status: CardStatus.LOCKED } }),
            this.transactionRepository.count(),
            this.transactionRepository.count({ where: { createdAt: MoreThanOrEqual(startOfToday) } }),
        ]);

        // Calculate total system-wide wallet balance
        const balanceResult = await this.walletRepository
            .createQueryBuilder('wallet')
            .select('SUM(wallet.balance)', 'sum')
            .getRawOne();
        const totalRunningBalance = parseFloat(balanceResult?.sum || '0');

        // Calculate monthly revenue (sum of fees and service charges this month)
        const revenueResult = await this.transactionRepository
            .createQueryBuilder('transaction')
            .select('SUM(transaction.amount)', 'sum')
            .where('transaction.type IN (:...types)', { types: ['fee', 'service_charge'] })
            .andWhere('transaction.status = :status', { status: 'completed' })
            .andWhere('transaction.createdAt >= :startOfMonth', { startOfMonth })
            .getRawOne();
        const monthlyRevenue = parseFloat(revenueResult?.sum || '0');

        return {
            totalCompanies: totalCompanies || 0,
            activeCompanies: totalCompanies || 0,
            totalCardsIssued: totalCardsIssued || 0,
            activeCards: activeCards || 0,
            suspendedCards: suspendedCards || 0,
            monthlyRevenue: monthlyRevenue || 0,
            totalRunningBalance: totalRunningBalance || 0,
            totalTransactions: totalTransactions || 0,
            todayTransactions: todayTransactions || 0,
        };
    }

    async getAnalytics(): Promise<DashboardAnalyticsDto> {
        const [recentTransactions, topCompanies, successRateData, keyLocations, kpiData] = await Promise.all([
            // 1. Real-time Activity
            this.transactionRepository.find({
                relations: ['user', 'user.company'],
                order: { createdAt: 'DESC' },
                take: 10,
            }),

            // 2. Top Companies by Spending
            this.transactionRepository
                .createQueryBuilder('transaction')
                .leftJoin('transaction.user', 'user')
                .leftJoin('user.company', 'company')
                .select('company.legalName', 'name')
                .addSelect('SUM(transaction.amount)', 'spending')
                .where('transaction.status = :status', { status: 'completed' })
                .andWhere('company.id IS NOT NULL')
                .groupBy('company.id')
                .addGroupBy('company.legalName')
                .orderBy('spending', 'DESC')
                .limit(5)
                .getRawMany(),

            // 3. Transaction Success Rate (Last 7 Days)
            this.transactionRepository.query(`
                SELECT 
                    TO_CHAR(date_trunc('day', "createdAt"), 'Mon DD') as label,
                    ROUND(COUNT(*) FILTER (WHERE status = 'completed')::numeric / COUNT(*)::numeric * 100) as value
                FROM transactions
                WHERE "createdAt" >= NOW() - INTERVAL '7 days'
                GROUP BY date_trunc('day', "createdAt")
                ORDER BY date_trunc('day', "createdAt")
            `),

            // 4. Key Locations (Top Cities)
            this.transactionRepository.query(`
                SELECT 
                    metadata->>'merchantCity' as city,
                    COUNT(*) as count
                FROM transactions
                WHERE metadata->>'merchantCity' IS NOT NULL
                GROUP BY metadata->>'merchantCity'
                ORDER BY count DESC
                LIMIT 5
            `),

            // 5. KPIs
            Promise.all([
                this.companyRepository.count(),
                this.cardRepository.count({ where: { status: Not(CardStatus.REQUESTED) } }),
                this.transactionRepository.count({ where: { status: TransactionStatus.FAILED } }),
                this.cardRepository.count({ where: { status: CardStatus.REQUESTED } }),
            ])
        ]);

        // Format Activity Feed
        const realTimeActivity = recentTransactions.map(tx => ({
            title: tx.type === 'card_spend' ? 'Transaction Processed' : 'System Activity',
            description: `${tx.user?.company?.legalName || 'External'} - ${tx.currency} ${tx.amount.toLocaleString()}`,
            time: this.formatRelativeTime(tx.createdAt),
            type: tx.status === 'completed' ? 'success' : tx.status === 'failed' ? 'error' : 'info'
        })) as any[];

        // Recent Alerts (Warning types)
        const recentAlerts = realTimeActivity.filter(a => a.type === 'warning' || a.type === 'error');
        if (recentAlerts.length === 0 && realTimeActivity.length > 0) {
            recentAlerts.push(realTimeActivity[0]); // Fallback to latest activity if no alerts
        }

        // Fuel Type Distribution (Keyword based aggregation)
        // Note: In production, this would ideally be a dedicated column
        const fuelTypes = await this.transactionRepository.query(`
            SELECT 
                CASE 
                    WHEN description ILIKE '%petrol%' THEN 'Petrol'
                    WHEN description ILIKE '%diesel%' THEN 'Diesel'
                    ELSE 'Other'
                END as "fuelType",
                COUNT(*) as count
            FROM transactions
            GROUP BY 1
        `);

        const totalFuelLogs = fuelTypes
            .filter(curr => curr.fuelType !== 'Other')
            .reduce((acc, curr) => acc + parseInt(curr.count), 0);

        const fuelTypeDistribution = fuelTypes
            .filter(f => f.fuelType !== 'Other')
            .map(f => ({
                fuelType: f.fuelType,
                percentage: totalFuelLogs > 0 ? Math.round((parseInt(f.count) / totalFuelLogs) * 100) : 0
            }));

        // Fallback for fuel distribution if no data found
        if (fuelTypeDistribution.length === 0) {
            fuelTypeDistribution.push(
                { fuelType: 'Diesel', percentage: 70 },
                { fuelType: 'Petrol', percentage: 30 }
            );
        }

        return {
            realTimeActivity,
            topCompaniesBySpending: topCompanies.map(c => ({
                name: c.name || 'Unknown',
                spending: parseFloat(c.spending || '0')
            })),
            fuelTypeDistribution,
            transactionSuccessRate: successRateData.map(d => ({
                label: d.label,
                value: parseInt(d.value || '0')
            })),
            kpis: {
                companiesStatistics: kpiData[0],
                userIssuanceRecords: kpiData[1],
                flaggedTransactions: kpiData[2],
                cardRequests: kpiData[3]
            },
            keyLocations: keyLocations.map(l => ({
                city: l.city || 'Unknown',
                count: parseInt(l.count || '0')
            })),
            recentAlerts
        };
    }

    private formatRelativeTime(date: Date): string {
        const now = new Date();
        const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);

        if (diffInSeconds < 60) return 'Just now';
        const diffInMinutes = Math.floor(diffInSeconds / 60);
        if (diffInMinutes < 60) return `${diffInMinutes} mins ago`;
        const diffInHours = Math.floor(diffInMinutes / 60);
        if (diffInHours < 24) return `${diffInHours} hours ago`;
        return date.toLocaleDateString();
    }

    async getFraudAnalytics(): Promise<FraudAnalyticsDto> {
        // Query recent flagged transactions
        const fuelTxs = await this.fuelTransactionRepository.find({
            where: { isLegitimate: false },
            relations: ['vehicle', 'card'],
            order: { createdAt: 'DESC' },
            take: 50
        });

        // Query total transactions for today as a baseline
        const startOfToday = new Date();
        startOfToday.setHours(0, 0, 0, 0);
        const totalToday = await this.fuelTransactionRepository.count({
            where: { createdAt: MoreThanOrEqual(startOfToday) }
        });

        const flaggedToday = fuelTxs.filter(t => t.createdAt >= startOfToday).length;
        const [totalFlaggedAllTime, totalAllFuelTx, lockedCardsCount] = await Promise.all([
            this.fuelTransactionRepository.count({ where: { isLegitimate: false } }),
            this.fuelTransactionRepository.count(),
            this.cardRepository.count({ where: { status: CardStatus.LOCKED } }),
        ]);

        // Compute statistical baseline (mean & stdDev) across these transactions for Z-score anomaly scoring
        const parsedAmounts = fuelTxs.map(t => {
            const raw = t.rawPayload || {};
            const n = parseFloat(String(raw.amount ?? raw.cost ?? '0'));
            return Number.isNaN(n) ? 0 : Math.abs(n);
        });
        const amtMean = parsedAmounts.length > 0 ? parsedAmounts.reduce((a, b) => a + b, 0) / parsedAmounts.length : 0;
        const amtStd = parsedAmounts.length > 1
            ? Math.sqrt(parsedAmounts.reduce((acc, v) => acc + Math.pow(v - amtMean, 2), 0) / parsedAmounts.length)
            : 0;

        const suspiciousTransactions: SuspiciousTransactionDto[] = fuelTxs.map((t, idx) => {
            const timeStr = t.createdAt.toLocaleString('en-US', {
                year: 'numeric', month: 'short', day: '2-digit',
                hour: '2-digit', minute: '2-digit', hour12: true
            });
            const raw = t.rawPayload || {};
            const merchant = raw.merchantName || raw.merchant_name || 'Unknown Location';
            const absAmount = parsedAmounts[idx] || 0;
            const hour = t.createdAt.getHours();
            const isOffHours = hour >= 22 || hour < 6;
            const zScore = amtStd > 0 ? (absAmount - amtMean) / amtStd : 0;

            let score = 45;
            const factors: string[] = [];
            if (zScore >= 1.5) {
                score += Math.min(30, Math.round(zScore * 12));
                factors.push(`${(absAmount / Math.max(1, amtMean)).toFixed(1)}× avg spend (z=${zScore.toFixed(1)})`);
            }
            if (isOffHours) {
                score += 15;
                factors.push('Off-hours swipe');
            }
            if (t.verificationNotes?.toLowerCase().includes('limit')) {
                score += 18;
                factors.push('Limit exceeded');
            }
            if (t.verificationNotes?.toLowerCase().includes('location') || t.verificationNotes?.toLowerCase().includes('gps')) {
                score += 20;
                factors.push('GPS mismatch');
            }
            score = Math.max(35, Math.min(99, score));

            const cleanNote = (t.verificationNotes || '').replace(/₦\s*-(\d)/g, '₦$1');
            const reasonSummary = factors.length > 0
                ? `${factors.join(' • ')}${cleanNote ? ` — ${cleanNote}` : ''}`
                : (cleanNote || 'Statistical anomaly detected');

            return {
                id: t.id,
                transactionId: t.onafriqTransactionId || 'N/A',
                card: t.card?.cardReference || 'Unknown Card',
                holder: t.vehicle?.plateNumber ? `Vehicle: ${t.vehicle.plateNumber}` : 'Unknown Holder',
                amount: `₦${absAmount.toLocaleString()}`,
                location: merchant,
                time: timeStr,
                riskScore: `${score}%`,
                reason: reasonSummary
            };
        });

        const fraudAlerts: FraudAlertDto[] = fuelTxs.slice(0, 10).map(t => {
            let severity: 'Critical' | 'High' | 'Medium' = 'Medium';
            let type = 'Off-hours Transaction';

            if (t.verificationNotes?.includes('limit')) {
                severity = 'High';
                type = 'Unusual Spending Pattern';
            } else if (t.verificationNotes?.includes('location')) {
                severity = 'Critical';
                type = 'Suspicious Location';
            }

            const cleanDescription = (t.verificationNotes || 'System flagged anomalous pattern').replace(
                /₦\s*-(\d)/g,
                '₦$1',
            );

            return {
                id: 'alrt_' + t.id,
                type,
                severity,
                description: cleanDescription,
                cardNumber: t.card?.cardReference || 'Unknown Card',
                time: t.createdAt.toLocaleString('en-US', {
                    month: 'short', day: '2-digit',
                    hour: '2-digit', minute: '2-digit', hour12: true
                })
            };
        });

        // Compute Risk Locations dynamically
        const locationCounts: Record<string, number> = {};
        fuelTxs.forEach(t => {
            const raw = t.rawPayload || {};
            const merchant = (raw.merchantName || raw.merchant_name || 'Unknown Location') as string;
            locationCounts[merchant] = (locationCounts[merchant] || 0) + 1;
        });

        const riskLocations: RiskLocationDto[] = Object.entries(locationCounts)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 5)
            .map(([location, count]) => {
                let riskLevel: 'High Risk' | 'Medium Risk' | 'Low Risk' = 'Low Risk';
                if (count >= 5) riskLevel = 'High Risk';
                else if (count >= 2) riskLevel = 'Medium Risk';
                return { location, riskLevel };
            });

        if (riskLocations.length === 0) {
            riskLocations.push({ location: 'No recent flag data', riskLevel: 'Low Risk' });
        }

        // Calculate dynamic Time-based Risk Analysis using all transactions
        const timeRiskStats = await this.fuelTransactionRepository.query(`
            SELECT 
                CASE 
                    WHEN EXTRACT(HOUR FROM "createdAt") >= 23 OR EXTRACT(HOUR FROM "createdAt") < 6 THEN '11:00 PM - 5:00 AM'
                    WHEN EXTRACT(HOUR FROM "createdAt") >= 18 AND EXTRACT(HOUR FROM "createdAt") < 23 THEN '6:00 PM - 10:00 PM'
                    WHEN EXTRACT(HOUR FROM "createdAt") >= 6 AND EXTRACT(HOUR FROM "createdAt") < 18 THEN '6:00 AM - 6:00 PM'
                    ELSE 'Other'
                END as "timeRange",
                COUNT(*) as total,
                COUNT(*) FILTER (WHERE "isLegitimate" = false) as flagged
            FROM fuel_transactions
            GROUP BY "timeRange"
        `);

        // Map the SQL results to the DTO exactly as expected by the frontend
        const predefinedRanges = ['11:00 PM - 5:00 AM', '6:00 PM - 10:00 PM', '6:00 AM - 6:00 PM'];

        const timeRiskAnalysis: TimeRiskAnalysisDto[] = predefinedRanges.map(range => {
            const stat = timeRiskStats.find((s: any) => s.timeRange === range);
            let flagRate = '0%';

            if (stat && parseInt(stat.total) > 0) {
                const percentage = Math.round((parseInt(stat.flagged) / parseInt(stat.total)) * 100);
                flagRate = `${percentage}%`;
            }

            return {
                timeRange: range,
                fraudRate: `${flagRate} flag rate`
            };
        });

        const overallFlagRate = totalAllFuelTx > 0
            ? ((totalFlaggedAllTime / totalAllFuelTx) * 100).toFixed(1)
            : '0.0';

        const fraudStats: FraudStatsDto = {
            highRiskTransactions: totalFlaggedAllTime.toLocaleString(),
            highRiskTransactionsChange: `${flaggedToday} flagged today`,
            highRiskTransactionsChangeType: flaggedToday > 0 ? 'decrease' : 'increase',

            blockedCards: lockedCardsCount.toLocaleString(),
            blockedCardsChange: lockedCardsCount > 0 ? 'Locked' : 'All Clear',
            blockedCardsChangeType: lockedCardsCount > 0 ? 'decrease' : 'increase',

            falsePositives: `${overallFlagRate}%`,
            falsePositivesChange: `${totalAllFuelTx.toLocaleString()} checked`,
            falsePositivesChangeType: 'increase',

            responseTime: totalToday > 0 ? `${totalToday} today` : 'Real-Time',
            responseTimeChange: 'Live Monitoring',
            responseTimeChangeType: 'increase'
        };

        return {
            fraudStats,
            suspiciousTransactions,
            fraudAlerts,
            riskLocations,
            timeRiskAnalysis
        };
    }
}
