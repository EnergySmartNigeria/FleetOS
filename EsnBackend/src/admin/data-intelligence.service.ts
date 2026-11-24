import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../users/entities/company.entity';

export interface CompanyIntelligenceMetrics {
    companyId: string;
    legalName: string;
    healthScore: number;
    healthTier: 'Healthy' | 'Watch' | 'At Risk' | 'Dormant';
    spendLast14d: number;
    spendPrev14d: number;
    spendLast30d: number;
    txCount30d: number;
    txCountAllTime: number;
    trendPct: number;
    churnRisk: boolean;
    projected30dSpend: number;
    avgDailySpend: number;
    balance: number;
    daysUntilDepletion: number | null;
    lowRunway: boolean;
    totalCards: number;
    activeCards30d: number;
    dormantCards: number;
    cardUtilizationPct: number;
    vehicleCount: number;
    iotCount: number;
    iotCoveragePct: number;
    iotUpsell: boolean;
    primarySignal: 'Churn Risk' | 'Low Runway' | 'IoT Upsell' | 'Dormant' | 'Healthy';
}

const BRAND_MATCHERS: Array<{ canonical: string; regex: RegExp }> = [
    { canonical: 'TotalEnergies', regex: /\btotal\b|totalenergies/i },
    { canonical: 'NNPC', regex: /\bnnpc\b/i },
    { canonical: 'Mobil (11Plc)', regex: /\bmobil\b|11\s*plc/i },
    { canonical: 'Conoil', regex: /\bconoil\b/i },
    { canonical: 'MRS Oil', regex: /\bmrs\b/i },
    { canonical: 'Ardova (AP)', regex: /\bardova\b|\bap\s+station\b/i },
    { canonical: 'Oando', regex: /\boando\b/i },
    { canonical: 'Enyo', regex: /\benyo\b/i },
    { canonical: 'Rainoil', regex: /\brainoil\b/i },
    { canonical: 'Bovas', regex: /\bbovas\b/i },
    { canonical: 'NIPCO', regex: /\bnipco\b/i },
    { canonical: 'Matrix Energy', regex: /\bmatrix\b/i },
    { canonical: 'Pinnacle', regex: /\bpinnacle\b/i },
];

export function normalizeMerchantBrand(rawText?: string | null): string {
    const text = (rawText || '').trim();
    if (!text) return 'Independent / POS';
    for (const m of BRAND_MATCHERS) {
        if (m.regex.test(text)) return m.canonical;
    }
    return 'Independent / Other';
}

@Injectable()
export class DataIntelligenceService {
    constructor(
        @InjectRepository(Company)
        private readonly companyRepository: Repository<Company>,
    ) { }

    async getCompanyPortfolioIntelligence(): Promise<{
        summary: {
            totalCompanies: number;
            healthyCount: number;
            atRiskCount: number;
            lowRunwayCount: number;
            iotUpsellCount: number;
            dormantCardsTotal: number;
            projected30dPlatformSpend: number;
        };
        companies: CompanyIntelligenceMetrics[];
        byCompanyId: Record<string, CompanyIntelligenceMetrics>;
    }> {
        const m = this.companyRepository.manager;

        const rows: any[] = await m.query(`
            SELECT
              c.id AS "companyId",
              c."legalName",
              COALESCE(card_stats.total_cards, 0)::int AS "totalCards",
              COALESCE(card_stats.card_balance, 0)::float AS "cardBalance",
              COALESCE(wallet_stats.wallet_balance, 0)::float AS "walletBalance",
              COALESCE(veh_stats.vehicle_count, 0)::int AS "vehicleCount",
              COALESCE(veh_stats.iot_count, 0)::int AS "iotCount",
              COALESCE(tx_stats.spend_14d, 0)::float AS "spendLast14d",
              COALESCE(tx_stats.spend_prev_14d, 0)::float AS "spendPrev14d",
              COALESCE(tx_stats.spend_30d, 0)::float AS "spendLast30d",
              COALESCE(tx_stats.tx_count_30d, 0)::int AS "txCount30d",
              COALESCE(tx_all.tx_count_all, 0)::int AS "txCountAllTime",
              COALESCE(tx_stats.active_cards_30d, 0)::int AS "activeCards30d"
            FROM companies c
            LEFT JOIN (
              SELECT
                COALESCE(card."companyId", u."companyId", v."companyId") AS company_id,
                COUNT(DISTINCT card.id) AS total_cards,
                SUM(
                  CASE
                    WHEN card.metadata->>'balance' ~ '^[0-9.]+$' THEN (card.metadata->>'balance')::numeric
                    ELSE 0
                  END
                ) AS card_balance
              FROM onafriq_cards card
              LEFT JOIN users u ON u.id = card."userId"
              LEFT JOIN vehicles v ON v.id = card."vehicleId"
              WHERE card.status != 'cancelled' OR card.status IS NULL
              GROUP BY COALESCE(card."companyId", u."companyId", v."companyId")
            ) card_stats ON card_stats.company_id = c.id
            LEFT JOIN (
              SELECT u."companyId" AS company_id, SUM(COALESCE(w.balance, 0)) AS wallet_balance
              FROM wallets w
              JOIN users u ON u.id = w."userId"
              WHERE u."companyId" IS NOT NULL
              GROUP BY u."companyId"
            ) wallet_stats ON wallet_stats.company_id = c.id
            LEFT JOIN (
              SELECT
                v."companyId" AS company_id,
                COUNT(DISTINCT v.id) AS vehicle_count,
                COUNT(DISTINCT v.id) FILTER (WHERE v.imei IS NOT NULL AND TRIM(v.imei) != '') AS iot_count
              FROM vehicles v
              WHERE v."companyId" IS NOT NULL
              GROUP BY v."companyId"
            ) veh_stats ON veh_stats.company_id = c.id
            LEFT JOIN (
              SELECT
                COALESCE(u."companyId", v."companyId") AS company_id,
                SUM(CASE WHEN t."createdAt" >= NOW() - INTERVAL '14 days' THEN ABS(t.amount) ELSE 0 END) AS spend_14d,
                SUM(CASE WHEN t."createdAt" >= NOW() - INTERVAL '28 days' AND t."createdAt" < NOW() - INTERVAL '14 days' THEN ABS(t.amount) ELSE 0 END) AS spend_prev_14d,
                SUM(CASE WHEN t."createdAt" >= NOW() - INTERVAL '30 days' THEN ABS(t.amount) ELSE 0 END) AS spend_30d,
                COUNT(*) FILTER (WHERE t."createdAt" >= NOW() - INTERVAL '30 days') AS tx_count_30d,
                COUNT(DISTINCT CASE WHEN t."createdAt" >= NOW() - INTERVAL '30 days' THEN COALESCE(t."vehicleId"::text, t."userId"::text, t.reference) END) AS active_cards_30d
              FROM transactions t
              LEFT JOIN users u ON u.id = t."userId"
              LEFT JOIN vehicles v ON v.id = t."vehicleId"
              WHERE t.type = 'card_spend' AND t.status = 'completed'
                AND t."createdAt" >= NOW() - INTERVAL '35 days'
              GROUP BY COALESCE(u."companyId", v."companyId")
            ) tx_stats ON tx_stats.company_id = c.id
            LEFT JOIN (
              SELECT
                COALESCE(u."companyId", v."companyId") AS company_id,
                COUNT(DISTINCT t.id) AS tx_count_all
              FROM transactions t
              LEFT JOIN users u ON u.id = t."userId"
              LEFT JOIN vehicles v ON v.id = t."vehicleId"
              GROUP BY COALESCE(u."companyId", v."companyId")
            ) tx_all ON tx_all.company_id = c.id
            ORDER BY COALESCE(tx_stats.spend_30d, 0) DESC, c."legalName" ASC
        `);

        const companies: CompanyIntelligenceMetrics[] = rows.map((r) => {
            const totalCards = Number(r.totalCards || 0);
            const balance = Number(r.cardBalance || 0) + Number(r.walletBalance || 0);
            const vehicleCount = Number(r.vehicleCount || 0);
            const iotCount = Number(r.iotCount || 0);
            const spendLast14d = Number(r.spendLast14d || 0);
            const spendPrev14d = Number(r.spendPrev14d || 0);
            const spendLast30d = Number(r.spendLast30d || 0);
            const activeCards30d = Math.min(totalCards, Number(r.activeCards30d || 0));
            const dormantCards = Math.max(0, totalCards - activeCards30d);
            const cardUtilizationPct = totalCards > 0 ? Math.round((activeCards30d / totalCards) * 100) : 0;
            const iotCoveragePct = vehicleCount > 0 ? Math.round((iotCount / vehicleCount) * 100) : 0;

            // Exponentially weighted daily burn rate (60% recent 14d, 40% 30d baseline)
            const daily14 = spendLast14d / 14;
            const daily30 = spendLast30d / 30;
            const avgDailySpend = spendLast14d > 0 || spendLast30d > 0 ? daily14 * 0.6 + daily30 * 0.4 : 0;
            const projected30dSpend = Math.round(avgDailySpend * 30);

            // 14d vs prior 14d trend %
            let trendPct = 0;
            if (spendPrev14d > 0) {
                trendPct = Math.round(((spendLast14d - spendPrev14d) / spendPrev14d) * 100);
            } else if (spendLast14d > 0) {
                trendPct = 100;
            }

            const churnRisk = spendPrev14d > 50000 && trendPct <= -30;
            const daysUntilDepletion = avgDailySpend > 0 ? Math.max(0, Math.round(balance / avgDailySpend)) : null;
            const lowRunway = daysUntilDepletion !== null && daysUntilDepletion <= 7 && avgDailySpend > 1000;
            const iotUpsell = vehicleCount >= 5 && iotCoveragePct < 30;

            // Health Score (0-100): Spend activity (40) + Momentum (25) + Utilization (20) + Runway (15)
            let healthScore = 0;
            if (spendLast30d > 0) healthScore += 40;
            else if (totalCards > 0) healthScore += 12;

            if (trendPct >= 0) healthScore += 25;
            else if (trendPct > -20) healthScore += 18;
            else if (trendPct > -40) healthScore += 8;

            healthScore += Math.round((cardUtilizationPct / 100) * 20);

            if (daysUntilDepletion === null || daysUntilDepletion > 14) healthScore += 15;
            else if (daysUntilDepletion > 7) healthScore += 10;
            else healthScore += 3;

            healthScore = Math.max(0, Math.min(100, healthScore));

            let healthTier: CompanyIntelligenceMetrics['healthTier'] = 'Healthy';
            if (spendLast30d === 0 && totalCards === 0) healthTier = 'Dormant';
            else if (spendLast30d === 0) healthTier = 'Dormant';
            else if (churnRisk || healthScore < 45) healthTier = 'At Risk';
            else if (lowRunway || healthScore < 70) healthTier = 'Watch';

            let primarySignal: CompanyIntelligenceMetrics['primarySignal'] = 'Healthy';
            if (churnRisk) primarySignal = 'Churn Risk';
            else if (lowRunway) primarySignal = 'Low Runway';
            else if (healthTier === 'Dormant') primarySignal = 'Dormant';
            else if (iotUpsell) primarySignal = 'IoT Upsell';

            return {
                companyId: r.companyId,
                legalName: r.legalName,
                healthScore,
                healthTier,
                spendLast14d,
                spendPrev14d,
                spendLast30d,
                txCount30d: Number(r.txCount30d || 0),
                txCountAllTime: Number(r.txCountAllTime || 0),
                trendPct,
                churnRisk,
                projected30dSpend,
                avgDailySpend: Math.round(avgDailySpend),
                balance,
                daysUntilDepletion,
                lowRunway,
                totalCards,
                activeCards30d,
                dormantCards,
                cardUtilizationPct,
                vehicleCount,
                iotCount,
                iotCoveragePct,
                iotUpsell,
                primarySignal,
            };
        });

        const byCompanyId: Record<string, CompanyIntelligenceMetrics> = {};
        for (const c of companies) {
            byCompanyId[c.companyId] = c;
        }

        return {
            summary: {
                totalCompanies: companies.length,
                healthyCount: companies.filter((c) => c.healthTier === 'Healthy').length,
                atRiskCount: companies.filter((c) => c.churnRisk || c.healthTier === 'At Risk').length,
                lowRunwayCount: companies.filter((c) => c.lowRunway).length,
                iotUpsellCount: companies.filter((c) => c.iotUpsell).length,
                dormantCardsTotal: companies.reduce((s, c) => s + c.dormantCards, 0),
                projected30dPlatformSpend: companies.reduce((s, c) => s + c.projected30dSpend, 0),
            },
            companies,
            byCompanyId,
        };
    }

    async getCompanyDeepIntelligence(companyId: string) {
        const portfolio = await this.getCompanyPortfolioIntelligence();
        const metrics = portfolio.byCompanyId[companyId] || null;
        const m = this.companyRepository.manager;

        const [monthlyRows, rawTxDescriptions, vehicleSpendRows] = await Promise.all([
            m.query(
                `
                SELECT
                  TO_CHAR(DATE_TRUNC('month', t."createdAt"), 'Mon YYYY') AS label,
                  DATE_TRUNC('month', t."createdAt") AS month_start,
                  SUM(ABS(t.amount))::float AS spend,
                  COUNT(*)::int AS tx_count
                FROM transactions t
                LEFT JOIN users u ON u.id = t."userId"
                LEFT JOIN vehicles v ON v.id = t."vehicleId"
                WHERE COALESCE(u."companyId", v."companyId") = $1
                  AND t.type = 'card_spend' AND t.status = 'completed'
                  AND t."createdAt" >= NOW() - INTERVAL '6 months'
                GROUP BY DATE_TRUNC('month', t."createdAt")
                ORDER BY month_start ASC
                `,
                [companyId],
            ),
            m.query(
                `
                SELECT t.description, ABS(t.amount)::float AS amount
                FROM transactions t
                LEFT JOIN users u ON u.id = t."userId"
                LEFT JOIN vehicles v ON v.id = t."vehicleId"
                WHERE COALESCE(u."companyId", v."companyId") = $1
                  AND t.type = 'card_spend' AND t.status = 'completed'
                  AND t."createdAt" >= NOW() - INTERVAL '90 days'
                LIMIT 2000
                `,
                [companyId],
            ),
            m.query(
                `
                SELECT
                  v.id,
                  v."plateNumber",
                  v.make,
                  v.model,
                  COUNT(t.id)::int AS "txCount",
                  SUM(ABS(t.amount))::float AS "totalSpend",
                  AVG(ABS(t.amount))::float AS "avgFill"
                FROM vehicles v
                JOIN transactions t ON t."vehicleId" = v.id
                WHERE v."companyId" = $1
                  AND t.type = 'card_spend' AND t.status = 'completed'
                  AND t."createdAt" >= NOW() - INTERVAL '60 days'
                GROUP BY v.id, v."plateNumber", v.make, v.model
                ORDER BY "totalSpend" DESC
                `,
                [companyId],
            ),
        ]);

        // Monthly trend + next 30d forecast point
        const monthlyTrend = monthlyRows.map((r: any) => ({
            label: r.label,
            spend: Math.round(Number(r.spend || 0)),
            txCount: Number(r.tx_count || 0),
            isForecast: false,
        }));
        if (metrics && metrics.projected30dSpend > 0) {
            monthlyTrend.push({
                label: 'Next 30d (Est.)',
                spend: metrics.projected30dSpend,
                txCount: 0,
                isForecast: true,
            });
        }

        // Entity-resolved top station brands
        const brandAgg: Record<string, { brand: string; spend: number; txCount: number }> = {};
        let totalDescSpend = 0;
        for (const row of rawTxDescriptions) {
            const brand = normalizeMerchantBrand(row.description);
            const amt = Number(row.amount || 0);
            totalDescSpend += amt;
            if (!brandAgg[brand]) brandAgg[brand] = { brand, spend: 0, txCount: 0 };
            brandAgg[brand].spend += amt;
            brandAgg[brand].txCount += 1;
        }
        const topStations = Object.values(brandAgg)
            .sort((a, b) => b.spend - a.spend)
            .slice(0, 6)
            .map((b) => ({
                ...b,
                spend: Math.round(b.spend),
                sharePct: totalDescSpend > 0 ? Math.round((b.spend / totalDescSpend) * 100) : 0,
            }));

        // Z-Score vehicle outlier detection
        const spends = vehicleSpendRows.map((v: any) => Number(v.totalSpend || 0));
        const mean = spends.length > 0 ? spends.reduce((a: number, b: number) => a + b, 0) / spends.length : 0;
        const variance =
            spends.length > 1
                ? spends.reduce((acc: number, val: number) => acc + Math.pow(val - mean, 2), 0) / spends.length
                : 0;
        const stdDev = Math.sqrt(variance);

        const vehicleOutliers = vehicleSpendRows
            .map((v: any) => {
                const totalSpend = Number(v.totalSpend || 0);
                const zScore = stdDev > 0 ? Number(((totalSpend - mean) / stdDev).toFixed(2)) : 0;
                return {
                    id: v.id,
                    plateNumber: v.plateNumber || 'Unknown',
                    vehicle: [v.make, v.model].filter(Boolean).join(' ') || 'Fleet Vehicle',
                    txCount: Number(v.txCount || 0),
                    totalSpend: Math.round(totalSpend),
                    avgFill: Math.round(Number(v.avgFill || 0)),
                    zScore,
                    severity: zScore >= 2.2 ? 'High' : zScore >= 1.4 ? 'Medium' : 'Normal',
                };
            })
            .filter((v: any) => v.zScore >= 1.2)
            .slice(0, 8);

        return {
            metrics,
            monthlyTrend,
            topStations,
            vehicleOutliers,
            fleetMean60dSpend: Math.round(mean),
        };
    }

    async getExecutiveIntelligence() {
        const portfolio = await this.getCompanyPortfolioIntelligence();
        const m = this.companyRepository.manager;

        const [monthlyRows, heatmapRows, recentDescriptions, offHoursRow] = await Promise.all([
            m.query(`
                SELECT
                  TO_CHAR(DATE_TRUNC('month', "createdAt"), 'Mon YYYY') AS label,
                  DATE_TRUNC('month', "createdAt") AS month_start,
                  SUM(ABS(amount))::float AS spend,
                  COUNT(*)::int AS tx_count
                FROM transactions
                WHERE type = 'card_spend' AND status = 'completed'
                  AND "createdAt" >= NOW() - INTERVAL '6 months'
                GROUP BY DATE_TRUNC('month', "createdAt")
                ORDER BY month_start ASC
            `),
            m.query(`
                SELECT
                  EXTRACT(DOW FROM "createdAt")::int AS dow,
                  EXTRACT(HOUR FROM "createdAt")::int AS hour,
                  COUNT(*)::int AS tx_count,
                  SUM(ABS(amount))::float AS spend
                FROM transactions
                WHERE type = 'card_spend' AND status = 'completed'
                  AND "createdAt" >= NOW() - INTERVAL '60 days'
                GROUP BY dow, hour
            `),
            m.query(`
                SELECT description, ABS(amount)::float AS amount
                FROM transactions
                WHERE type = 'card_spend' AND status = 'completed'
                  AND "createdAt" >= NOW() - INTERVAL '60 days'
                LIMIT 5000
            `),
            m.query(`
                SELECT
                  SUM(ABS(amount))::float AS total_spend,
                  SUM(CASE WHEN EXTRACT(HOUR FROM "createdAt") >= 22 OR EXTRACT(HOUR FROM "createdAt") < 6 THEN ABS(amount) ELSE 0 END)::float AS off_hours_spend,
                  SUM(CASE WHEN EXTRACT(DOW FROM "createdAt") IN (0, 6) THEN ABS(amount) ELSE 0 END)::float AS weekend_spend
                FROM transactions
                WHERE type = 'card_spend' AND status = 'completed'
                  AND "createdAt" >= NOW() - INTERVAL '60 days'
            `),
        ]);

        const total60d = Number(offHoursRow?.[0]?.total_spend || 0);
        const offHoursSpendPct = total60d > 0 ? Number(((Number(offHoursRow?.[0]?.off_hours_spend || 0) / total60d) * 100).toFixed(1)) : 0;
        const weekendSpendPct = total60d > 0 ? Number(((Number(offHoursRow?.[0]?.weekend_spend || 0) / total60d) * 100).toFixed(1)) : 0;

        const monthlyForecast = monthlyRows.map((r: any) => ({
            label: r.label,
            spend: Math.round(Number(r.spend || 0)),
            txCount: Number(r.tx_count || 0),
            isForecast: false,
        }));
        if (portfolio.summary.projected30dPlatformSpend > 0) {
            monthlyForecast.push({
                label: 'Next 30d (Est.)',
                spend: portfolio.summary.projected30dPlatformSpend,
                txCount: 0,
                isForecast: true,
            });
        }

        // Canonical brand share
        const brandMap: Record<string, { brand: string; spend: number; txCount: number }> = {};
        let brandTotal = 0;
        for (const r of recentDescriptions) {
            const brand = normalizeMerchantBrand(r.description);
            const amt = Number(r.amount || 0);
            brandTotal += amt;
            if (!brandMap[brand]) brandMap[brand] = { brand, spend: 0, txCount: 0 };
            brandMap[brand].spend += amt;
            brandMap[brand].txCount += 1;
        }
        const normalizedBrands = Object.values(brandMap)
            .sort((a, b) => b.spend - a.spend)
            .slice(0, 8)
            .map((b) => ({
                ...b,
                spend: Math.round(b.spend),
                sharePct: brandTotal > 0 ? Number(((b.spend / brandTotal) * 100).toFixed(1)) : 0,
            }));

        return {
            portfolioSummary: {
                ...portfolio.summary,
                offHoursSpendPct,
                weekendSpendPct,
            },
            monthlyForecast,
            heatmap: heatmapRows.map((h: any) => ({
                dow: Number(h.dow),
                hour: Number(h.hour),
                txCount: Number(h.tx_count || 0),
                spend: Math.round(Number(h.spend || 0)),
            })),
            normalizedBrands,
            companyRadar: portfolio.companies,
        };
    }
}
