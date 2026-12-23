import { Injectable, Inject } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual } from 'typeorm';
import { Vehicle } from '../../fleet/entities/vehicle.entity';
import { OnafriqCard } from '../../onafriq/entities/onafriq-card.entity';
import { Transaction } from '../../transactions/entities/transaction.entity';
import { FuelTransaction } from '../../transactions/entities/fuel-transaction.entity';
import { CardStatus } from '../../common/enums/card-status.enum';
import { TransactionType } from '../../common/enums/transaction-type.enum';
import { Report } from '../../reports/entities/report.entity';
import { Wallet } from '../../wallet/entities/wallet.entity';
import { Company } from '../../users/entities/company.entity';

@Injectable()
export class ClientDashboardService {
    constructor(
        @InjectRepository(Vehicle) private vehicleRepo: Repository<Vehicle>,
        @InjectRepository(OnafriqCard) private cardRepo: Repository<OnafriqCard>,
        @InjectRepository(Transaction) private transactionRepo: Repository<Transaction>,
        @InjectRepository(FuelTransaction) private fuelTransactionRepo: Repository<FuelTransaction>,
        @InjectRepository(Report) private reportRepo: Repository<Report>,
        @InjectRepository(Wallet) private walletRepo: Repository<Wallet>,
        @InjectRepository(Company) private companyRepo: Repository<Company>,
        @Inject(CACHE_MANAGER) private readonly cacheManager: Cache,
    ) { }

    async getDashboard(companyId: string, userId: string) {
        const cacheKey = `client_dashboard_${companyId}`;
        const cached = await this.cacheManager.get(cacheKey);
        if (cached) return cached;

        const [
            vehicleCount,
            cards,
            recentTransactions,
            fuelSpendOvertime,
            fuelConsumptionOvertime,
            topVehiclesByUsage,
            topVehiclesByConsumption,
            topUpVsConsumption,
            physicalTopUpVsConsumption,
            runningBalance,
        ] = await Promise.all([
            this.getVehicleCount(companyId),
            this.getCardStats(companyId),
            this.getRecentTransactions(companyId),
            this.getFuelSpendOvertime(companyId),
            this.getFuelConsumptionOvertime(companyId),
            this.getTopVehiclesByFuelUsage(companyId),
            this.getTopVehiclesByConsumption(companyId),
            this.getTopUpVsConsumptionTrend(companyId),
            this.getPhysicalTopUpVsConsumptionTrend(companyId),
            this.getRunningBalance(companyId),
        ]);

        const result = {
            summary: {
                vehicleCount,
                cardsIssued: cards.total,
                lowBalanceCards: cards.lowBalance,
                lowBalanceThreshold: cards.lowBalanceThreshold,
                runningBalance,
            },
            fuelSpendOvertime,
            fuelConsumptionOvertime,
            topVehiclesByFuelUsage: topVehiclesByUsage,
            topVehiclesByConsumption,
            topUpVsConsumptionTrend: topUpVsConsumption,
            physicalTopUpVsConsumptionTrend: physicalTopUpVsConsumption,
            recentTransactions,
        };

        await this.cacheManager.set(cacheKey, result, 30000); // 30s cache
        return result;
    }

    // ── KPI: Total vehicles ──────────────────────────────────────────────────
    private async getVehicleCount(companyId: string): Promise<number> {
        return this.vehicleRepo.count({ where: { companyId } });
    }

    // ── KPI: Card stats (total issued, low balance) ──────────────────────────
    private async getCardStats(companyId: string): Promise<{ total: number; lowBalance: number; lowBalanceThreshold: number }> {
        const [cards, company] = await Promise.all([
            this.cardRepo.find({ where: { companyId } }),
            this.companyRepo.findOne({ where: { id: companyId } }),
        ]);
        const lowBalanceThreshold = Number(company?.lowBalanceThreshold ?? 25000);

        let lowBalance = 0;
        for (const card of cards) {
            if (card.status === CardStatus.CANCELLED) continue;
            const balance = card.metadata?.balance;
            if (balance !== undefined && !isNaN(Number(balance)) && Number(balance) <= lowBalanceThreshold) {
                lowBalance++;
            }
        }

        return { total: cards.length, lowBalance, lowBalanceThreshold };
    }

    // ── KPI: Running Balance ─────────────────────────────────────────
    private async getRunningBalance(companyId: string): Promise<number> {
        const cards = await this.cardRepo.find({ where: { companyId, status: CardStatus.ACTIVE } });
        let totalBalance = 0;
        for (const card of cards) {
            const balance = card.metadata?.balance;
            if (balance !== undefined && !isNaN(Number(balance))) {
                totalBalance += Number(balance);
            }
        }
        return totalBalance;
    }

    // ── Chart: Fuel Spend Overtime (last 6 months, monthly) ──────────────────
    private async getFuelSpendOvertime(companyId: string): Promise<{ month: string; amount: number }[]> {
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

        const rows = await this.transactionRepo.query(`
            SELECT
                TO_CHAR(DATE_TRUNC('month', COALESCE(t."transactionDate"::timestamp, t."createdAt")), 'Mon YY') AS "month",
                SUM(ABS(t.amount)) AS "amount"
            FROM transactions t
            INNER JOIN users u ON u.id = t."userId"
            WHERE u."companyId" = $1
              AND t.type = 'card_spend'
              AND COALESCE(t."transactionDate"::timestamp, t."createdAt") >= $2
            GROUP BY DATE_TRUNC('month', COALESCE(t."transactionDate"::timestamp, t."createdAt"))
            ORDER BY DATE_TRUNC('month', COALESCE(t."transactionDate"::timestamp, t."createdAt")) ASC
        `, [companyId, sixMonthsAgo]);

        return rows.map((r) => ({ month: r.month, amount: Math.abs(parseFloat(r.amount) || 0) }));
    }

    // ── Chart: Fuel Consumption Overtime (last 6 months, liters) ─────────────
    private async getFuelConsumptionOvertime(companyId: string): Promise<{ month: string; liters: number }[]> {
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

        const rows = await this.vehicleRepo.query(`
            SELECT
                TO_CHAR(DATE_TRUNC('month', t."startTime"), 'Mon YY') AS "month",
                SUM(t."fuelConsumption") AS "liters"
            FROM trips t
            INNER JOIN vehicles v ON v.id = t."vehicleId"
            WHERE v."companyId" = $1
              AND t.status = 'completed'
              AND t."startTime" >= $2
            GROUP BY DATE_TRUNC('month', t."startTime")
            ORDER BY DATE_TRUNC('month', t."startTime") ASC
        `, [companyId, sixMonthsAgo]);

        return rows.map((r) => ({ month: r.month, liters: parseFloat(r.liters) || 0 }));
    }

    // ── Chart: Top Vehicles by Consumption (top 5 by liters) ────────────────
    private async getTopVehiclesByConsumption(companyId: string): Promise<{ plateNumber: string; vehicleId: string; totalLiters: number }[]> {
        const rows = await this.vehicleRepo.query(`
            SELECT t."vehicleId" AS "vehicleId", v."plateNumber" AS "plateNumber", SUM(t."fuelConsumption") AS "totalLiters"
            FROM trips t
            INNER JOIN vehicles v ON v.id = t."vehicleId"
            WHERE v."companyId" = $1
              AND t.status = 'completed'
            GROUP BY t."vehicleId", v."plateNumber"
            ORDER BY SUM(t."fuelConsumption") DESC
            LIMIT 5
        `, [companyId]);

        return rows.map((r) => ({
            vehicleId: r.vehicleId,
            plateNumber: r.plateNumber,
            totalLiters: parseFloat(r.totalLiters) || 0,
        }));
    }

    // ── Chart: Top Vehicles by Fuel Usage (top 5 by spend) ──────────────────
    private async getTopVehiclesByFuelUsage(companyId: string): Promise<{ 
        plateNumber: string; 
        vehicleId: string; 
        totalSpend: number; 
        consumptionRate: number | null; 
        totalLiters: number;
        hasIot: boolean;
    }[]> {
        const rows = await this.transactionRepo.query(`
            SELECT 
                t."vehicleId" AS "vehicleId", 
                v."plateNumber" AS "plateNumber", 
                v.imei AS "imei",
                v.id AS "vid",
                SUM(ABS(t.amount)) AS "totalSpend",
                CASE 
                    WHEN v.imei IS NOT NULL AND TRIM(v.imei) != '' THEN
                        COALESCE(
                            NULLIF(v."currentFuelConsumption", 0),
                            NULLIF(v."fuelBaseline", 0),
                            (
                                SELECT ROUND(AVG(NULLIF(tr."fuelConsumption", 0))::numeric, 1)
                                FROM trips tr
                                WHERE tr."vehicleId" = v.id
                                  AND tr."fuelConsumption" > 0
                                  AND tr."fuelConsumption" <= 50
                            )
                        )
                    ELSE NULL
                END AS "consumptionRate",
                SUM(COALESCE(
                    (t.metadata->'onafriqData'->>'litres')::float,
                    (t.metadata->'fuelDetails'->>'litres')::float,
                    ABS(t.amount) / 1300.0
                )) AS "totalLiters"
            FROM transactions t
            INNER JOIN users u ON u.id = t."userId"
            LEFT JOIN vehicles v ON v.id = t."vehicleId"::uuid
            WHERE u."companyId" = $1
              AND t."vehicleId" IS NOT NULL
              AND t.type = 'card_spend'
            GROUP BY t."vehicleId", v.id, v."plateNumber", v.imei, v."currentFuelConsumption", v."fuelBaseline"
            ORDER BY SUM(ABS(t.amount)) DESC
            LIMIT 5
        `, [companyId]);

        return rows.map((r) => {
            const hasIot = Boolean(r.imei && r.imei.trim() !== '');
            return {
                vehicleId: r.vehicleId,
                plateNumber: r.plateNumber || 'Vehicle',
                totalSpend: parseFloat(r.totalSpend) || 0,
                hasIot,
                consumptionRate: hasIot && r.consumptionRate ? parseFloat(r.consumptionRate) : null,
                totalLiters: Math.round(parseFloat(r.totalLiters) || 0),
            };
        });
    }

    // ── Chart: Top-Up vs Consumption Trend (last 4 complete Mon-Sun weeks) ───
    private async getTopUpVsConsumptionTrend(companyId: string): Promise<{ week: string; topUp: number; consumption: number }[]> {
        const rows = await this.transactionRepo.query(`
            WITH bounds AS (
                SELECT
                    DATE_TRUNC('week', NOW()) - INTERVAL '4 weeks' AS start_week,
                    DATE_TRUNC('week', NOW()) AS current_week
            ),
            weeks AS (
                SELECT generate_series(
                    (SELECT start_week FROM bounds),
                    (SELECT current_week FROM bounds) - INTERVAL '1 week',
                    INTERVAL '1 week'
                ) AS week_date
            ),
            tx_weekly AS (
                SELECT
                    DATE_TRUNC('week', COALESCE(t."transactionDate"::timestamp, t."createdAt")) AS week_date,
                    SUM(CASE WHEN t.type IN ('wallet_funding', 'card_load') THEN ABS(t.amount) ELSE 0 END) AS "topUp",
                    SUM(CASE WHEN t.type = 'card_spend' THEN ABS(t.amount) ELSE 0 END) AS "consumption"
                FROM transactions t
                INNER JOIN users u ON u.id = t."userId"
                WHERE u."companyId" = $1
                  AND COALESCE(t."transactionDate"::timestamp, t."createdAt") >= (SELECT start_week FROM bounds)
                  AND COALESCE(t."transactionDate"::timestamp, t."createdAt") < (SELECT current_week FROM bounds)
                GROUP BY 1
            )
            SELECT
                TO_CHAR(w.week_date, 'DD Mon') AS "week",
                COALESCE(tx."topUp", 0) AS "topUp",
                COALESCE(tx."consumption", 0) AS "consumption"
            FROM weeks w
            LEFT JOIN tx_weekly tx ON tx.week_date = w.week_date
            ORDER BY w.week_date ASC
        `, [companyId]);

        const mapped = rows.map((r) => ({
            week: r.week,
            topUp: parseFloat(r.topUp) || 0,
            consumption: parseFloat(r.consumption) || 0,
        }));

        // Fallback for brand-new accounts that only have activity in the current in-progress week
        if (mapped.every((m) => m.topUp === 0 && m.consumption === 0)) {
            const currRows = await this.transactionRepo.query(`
                SELECT
                    'This Week' AS "week",
                    SUM(CASE WHEN t.type IN ('wallet_funding', 'card_load') THEN ABS(t.amount) ELSE 0 END) AS "topUp",
                    SUM(CASE WHEN t.type = 'card_spend' THEN ABS(t.amount) ELSE 0 END) AS "consumption"
                FROM transactions t
                INNER JOIN users u ON u.id = t."userId"
                WHERE u."companyId" = $1
                  AND COALESCE(t."transactionDate"::timestamp, t."createdAt") >= DATE_TRUNC('week', NOW())
            `, [companyId]);
            const topUp = parseFloat(currRows?.[0]?.topUp) || 0;
            const consumption = parseFloat(currRows?.[0]?.consumption) || 0;
            if (topUp > 0 || consumption > 0) {
                return [{ week: 'This Week', topUp, consumption }];
            }
        }

        return mapped;
    }

    // ── Chart: Physical Top-Up vs Consumption (Liters, last 4 complete weeks) ─
    private async getPhysicalTopUpVsConsumptionTrend(companyId: string): Promise<{ 
        week: string; 
        pumpedLiters: number; 
        consumedLiters: number; 
        consumptionRate: number | null;
        hasIotData: boolean;
    }[]> {
        // Check if company has any vehicles with Jimi IoT/IMEI or Dashcam IMEI
        const [iotCheck, priceRows] = await Promise.all([
            this.vehicleRepo.query(`
                SELECT count(*) AS "iotCount" 
                FROM vehicles 
                WHERE "companyId" = $1 
                  AND (
                    (imei IS NOT NULL AND TRIM(imei) != '')
                    OR ("cameraImei" IS NOT NULL AND TRIM("cameraImei") != '')
                  )
            `, [companyId]),
            this.transactionRepo.query(`
                SELECT "pricePerLitre"
                FROM regional_fuel_prices
                WHERE "fuelType" = 'PMS'
                  AND (state ILIKE 'Lagos%' OR state ILIKE 'National%')
                ORDER BY CASE WHEN state ILIKE 'Lagos%' THEN 0 ELSE 1 END, "updatedAt" DESC
                LIMIT 1
            `).catch(() => []),
        ]);
        const iotCount = parseInt(iotCheck[0]?.iotCount, 10) || 0;
        const benchmarkPricePerLitre = Number(priceRows?.[0]?.pricePerLitre) > 0
            ? Number(priceRows[0].pricePerLitre)
            : 1350;

        const rows = await this.transactionRepo.query(`
            WITH bounds AS (
                SELECT
                    DATE_TRUNC('week', NOW()) - INTERVAL '4 weeks' AS start_week,
                    DATE_TRUNC('week', NOW()) AS current_week
            ),
            weeks AS (
                SELECT generate_series(
                    (SELECT start_week FROM bounds),
                    (SELECT current_week FROM bounds) - INTERVAL '1 week',
                    INTERVAL '1 week'
                ) AS week_date
            ),
            weekly_pumped AS (
                SELECT
                    DATE_TRUNC('week', COALESCE(t."transactionDate"::timestamp, t."createdAt")) AS "week_date",
                    SUM(COALESCE(
                        NULLIF((t.metadata->'onafriqData'->>'litres')::float, 0),
                        NULLIF((t.metadata->'fuelDetails'->>'litres')::float, 0),
                        ABS(t.amount) / $2::float
                    )) AS "pumped"
                FROM transactions t
                INNER JOIN users u ON u.id = t."userId"
                WHERE u."companyId" = $1
                  AND t.type = 'card_spend'
                  AND COALESCE(t."transactionDate"::timestamp, t."createdAt") >= (SELECT start_week FROM bounds)
                  AND COALESCE(t."transactionDate"::timestamp, t."createdAt") < (SELECT current_week FROM bounds)
                GROUP BY 1
            ),
            weekly_consumed AS (
                SELECT
                    DATE_TRUNC('week', tr."startTime") AS "week_date",
                    SUM(COALESCE(
                        NULLIF(tr."fuelConsumption", 0),
                        CASE 
                            WHEN v."currentFuelConsumption" > 0 THEN (tr.distance * v."currentFuelConsumption" / 100.0)
                            WHEN v."fuelBaseline" > 0 THEN (tr.distance * v."fuelBaseline" / 100.0)
                            WHEN tr.distance > 0 THEN (tr.distance * 12.0 / 100.0)
                            ELSE NULL
                        END
                    )) AS "consumed",
                    SUM(tr.distance) AS "totalDistance"
                FROM trips tr
                INNER JOIN vehicles v ON v.id = tr."vehicleId"
                WHERE v."companyId" = $1
                  AND (
                    (v.imei IS NOT NULL AND TRIM(v.imei) != '')
                    OR (v."cameraImei" IS NOT NULL AND TRIM(v."cameraImei") != '')
                  )
                  AND tr.status IN ('completed', 'active', 'in_progress')
                  AND tr."startTime" >= (SELECT start_week FROM bounds)
                  AND tr."startTime" < (SELECT current_week FROM bounds)
                GROUP BY 1
            )
            SELECT
                TO_CHAR(w.week_date, 'DD Mon') AS "week",
                COALESCE(p.pumped, 0) AS "pumpedLiters",
                COALESCE(c.consumed, 0) AS "consumedLiters",
                COALESCE(c."totalDistance", 0) AS "totalDistance"
            FROM weeks w
            LEFT JOIN weekly_pumped p ON p.week_date = w.week_date
            LEFT JOIN weekly_consumed c ON c.week_date = w.week_date
            ORDER BY w.week_date ASC
        `, [companyId, benchmarkPricePerLitre]);

        return rows.map((r) => {
            const pumped = parseFloat(r.pumpedLiters) || 0;
            const consumed = parseFloat(r.consumedLiters) || 0;
            const dist = parseFloat(r.totalDistance) || 0;
            const hasIotData = iotCount > 0 && dist > 0;
            const rate = hasIotData ? (consumed / (dist / 100)) : null;
            return {
                week: r.week,
                pumpedLiters: Math.round(pumped),
                consumedLiters: Math.round(consumed),
                consumptionRate: rate ? parseFloat(rate.toFixed(1)) : null,
                hasIotData,
            };
        });
    }

    // ── List: Recent Transactions (last 10) ──────────────────────────────────
    private async getRecentTransactions(companyId: string): Promise<any[]> {
        const txs = await this.transactionRepo.query(`
            SELECT
                t.id,
                t.amount,
                t.type,
                t.status,
                t.reference,
                t."merchantName",
                t.description,
                t."createdAt",
                t."vehicleId",
                v."plateNumber"
            FROM transactions t
            INNER JOIN users u ON u.id = t."userId"
            LEFT JOIN vehicles v ON v.id = t."vehicleId"::uuid
            WHERE u."companyId" = $1
            ORDER BY t."createdAt" DESC
            LIMIT 10
        `, [companyId]);

        return txs.map((t) => ({
            id: t.id,
            amount: parseFloat(t.amount),
            type: t.type,
            status: t.status,
            reference: t.reference,
            merchantName: t.merchantName,
            description: t.description,
            vehicleId: t.vehicleId,
            plateNumber: t.plateNumber,
            createdAt: t.createdAt,
        }));
    }
}
