import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, MoreThanOrEqual, LessThanOrEqual } from 'typeorm';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Report, ReportFormat, ReportStatus } from './entities/report.entity';
import { ReportSchedule, ScheduleFrequency } from './entities/report-schedule.entity';
import { CreateReportScheduleDto } from './dto/report-schedule.dto';
import { GenerateReportDto } from './dto/report.dto';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { Trip } from '../trips/entities/trip.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { FuelLog } from '../fuel/entities/fuel-log.entity';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { CardStatus } from '../common/enums/card-status.enum';
import { EmailService } from '../email/email.service';
import { GeocodingService } from '../fleet/geocoding.service';
import { parseWatTimestamp } from '../common/utils/onafriq-time.util';

// Report type metadata
const TEMPLATES = [
    { id: 'fleet-overview',       name: 'Fleet Overview Report',       description: 'Comprehensive dashboard metrics and KPIs',          category: 'Dashboard' },
    { id: 'fuel-consumption',     name: 'Fuel Consumption Report',     description: 'Detailed fuel usage and efficiency metrics',         category: 'Fuel Management' },
    { id: 'vehicle-performance',  name: 'Vehicle Performance Report',  description: 'Individual vehicle metrics and comparisons',         category: 'Fleet Management' },
    { id: 'transaction-history',  name: 'Transaction History Report',  description: 'Complete transaction logs and financial data',       category: 'Financial' },
    { id: 'trip-management',      name: 'Trip Management Report',      description: 'Trip analytics and route optimization data',         category: 'Operations' },
    { id: 'maintenance',          name: 'Maintenance Report',          description: 'Vehicle maintenance schedules and costs',            category: 'Maintenance' },
    { id: 'fuel-forecast',        name: 'Fuel Forecast Report',        description: 'Predictive analytics and budget planning',           category: 'Analytics' },
    { id: 'fuel-cards',           name: 'Fuel Cards Report',           description: 'Card usage, limits, and security metrics',           category: 'Card Management' },
    { id: 'driver-behaviour',     name: 'Driver Behaviour & Alerts Report', description: 'Driver safety scores, overspeeding, harsh braking, idling, device tamper, fuel theft, and telemetry alerts & alarms', category: 'Driver Intelligence' },
];

@Injectable()
export class ReportsService {
    private readonly logger = new Logger(ReportsService.name);

    constructor(
        @InjectRepository(Report)
        private readonly reportRepository: Repository<Report>,
        @InjectRepository(ReportSchedule)
        private readonly scheduleRepository: Repository<ReportSchedule>,
        @InjectRepository(Vehicle)
        private readonly vehicleRepository: Repository<Vehicle>,
        @InjectRepository(Trip)
        private readonly tripRepository: Repository<Trip>,
        @InjectRepository(Transaction)
        private readonly transactionRepository: Repository<Transaction>,
        @InjectRepository(FuelLog)
        private readonly fuelLogRepository: Repository<FuelLog>,
        @InjectRepository(OnafriqCard)
        private readonly cardRepository: Repository<OnafriqCard>,
        private readonly emailService: EmailService,
        private readonly geocodingService: GeocodingService,
    ) {}

    // ── Dashboard Stats ──────────────────────────────────────────────────────

    async getDashboardStats(companyId: string) {
        const thisMonthStart = new Date();
        thisMonthStart.setDate(1);
        thisMonthStart.setHours(0, 0, 0, 0);

        const [total, thisMonth, scheduled] = await Promise.all([
            this.reportRepository.count({ where: { companyId } }),
            this.reportRepository.count({ where: { companyId, createdAt: MoreThanOrEqual(thisMonthStart) } }),
            this.scheduleRepository.count({ where: { companyId } }),
        ]);

        const completed = await this.reportRepository.find({ where: { companyId, status: ReportStatus.COMPLETED } });
        const scheduledActive = await this.scheduleRepository.count({ where: { companyId, isActive: true } });

        const totalDownloads = completed.reduce((sum, r) => sum + (r.downloadCount || 0), 0);
        // Fallback to legacy fileSizeKb if fileSizeBytes is null, otherwise use fileSizeBytes
        const storageBytes = completed.reduce((sum, r) => sum + (r.fileSizeBytes || (r.fileSizeKb ? r.fileSizeKb * 1024 : 0)), 0);
        const storageGb = (storageBytes / (1024 * 1024 * 1024)).toFixed(4);

        return {
            reportsGenerated: total,
            reportsThisMonth: thisMonth,
            totalDownloads,
            scheduledReports: scheduled,
            scheduledActive: scheduledActive,
            storageUsedGb: parseFloat(storageGb),
            storageLimitGb: null, // No storage limit configured — return null, not a fake value
        };
    }

    // ── Templates ────────────────────────────────────────────────────────────

    async findTemplates(companyId?: string) {
        const result = [];
        for (const t of TEMPLATES) {
            const last = await this.reportRepository.findOne({
                where: { companyId, type: t.id },
                order: { createdAt: 'DESC' },
            });
            result.push({
                ...t,
                lastGenerated: last ? last.createdAt.toISOString().split('T')[0] : null,
            });
        }
        return result;
    }

    // ── Report History ───────────────────────────────────────────────────────

    async findAll(userId: string): Promise<Report[]> {
        return this.reportRepository.find({
            where: { userId },
            order: { createdAt: 'DESC' },
        });
    }

    async findAllByCompany(companyId: string, region?: string | null): Promise<Report[]> {
        const where: any = { companyId };
        if (region) where.region = region;
        return this.reportRepository.find({
            where,
            order: { createdAt: 'DESC' },
        });
    }

    // ── Generate ─────────────────────────────────────────────────────────────

    async generateReport(userId: string, companyId: string, dto: GenerateReportDto): Promise<Report> {
        const template = TEMPLATES.find(t => t.id === dto.templateId);
        if (!template) throw new NotFoundException(`Unknown report type: ${dto.templateId}`);

        const dateFrom = dto.dateFrom || new Date(new Date().setDate(1)).toISOString().split('T')[0];
        const dateTo = dto.dateTo || new Date().toISOString().split('T')[0];
        const format = dto.format || ReportFormat.PDF;
        const effectiveRegion = dto.region && dto.region !== 'ALL' ? dto.region.trim() : null;

        // Generate report data directly (scoped to region when set)
        const data = await this.buildReportData(dto.templateId, companyId, dateFrom, dateTo, effectiveRegion);

        // Calculate REAL byte size using the CSV serializer to avoid "demo" dummy size estimations
        let fileSizeBytes = 0;
        if (data && data.rows && data.rows.length > 0) {
            const csvString = this._buildCsvString(data.rows);
            fileSizeBytes = Buffer.byteLength(csvString, 'utf8');
        } else {
            fileSizeBytes = 50; // minimal size for empty report
        }

        const regionTag = effectiveRegion ? ` (${effectiveRegion})` : '';
        const report = this.reportRepository.create({
            userId,
            companyId,
            title: `${template.name}${regionTag} - ${dateFrom} to ${dateTo}`,
            type: dto.templateId,
            category: template.category,
            format,
            status: ReportStatus.COMPLETED,
            dateFrom,
            dateTo,
            region: effectiveRegion,
            fileSizeBytes,
            downloadCount: 0,
            url: `reports/${companyId}/${dto.templateId}-${Date.now()}.${format.toLowerCase()}`,
        });

        return this.reportRepository.save(report);
    }

    // ── Download (increment counter + return data) ────────────────────────────

    async downloadReport(userId: string, id: string, companyId?: string) {
        const where: any = companyId ? [{ id, companyId }, { id, userId }] : { id, userId };
        const report = await this.reportRepository.findOne({ where });
        if (!report) throw new NotFoundException('Report not found');

        report.downloadCount += 1;
        await this.reportRepository.save(report);

        // Return the actual report data (preserving regional scope)
        const data = await this.buildReportData(report.type, report.companyId, report.dateFrom, report.dateTo, report.region || null);
        return { report, data };
    }

    async shareReport(userId: string, id: string, recipients: string[]) {
        const report = await this.reportRepository.findOne({ where: { id, userId } });
        if (!report) throw new NotFoundException('Report not found');

        const subject = `Shared Report: ${report.title}`;
        const html = `
            <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #eee; border-radius: 10px; overflow: hidden;">
                <div style="background-color: #f97316; padding: 20px; text-align: center;">
                    <h1 style="color: white; margin: 0;">ESN Client Portal</h1>
                </div>
                <div style="padding: 20px;">
                    <p>Hello,</p>
                    <p>A report has been shared with you from the ESN Client Portal.</p>
                    <div style="background-color: #fff7ed; border-left: 4px solid #f97316; padding: 15px; margin: 20px 0;">
                        <p style="margin: 0; font-weight: bold; color: #9a3412;">Report Details:</p>
                        <p style="margin: 5px 0;"><strong>Title:</strong> ${report.title}</p>
                        <p style="margin: 5px 0;"><strong>Category:</strong> ${report.category}</p>
                        <p style="margin: 5px 0;"><strong>Generated on:</strong> ${report.createdAt.toLocaleString()}</p>
                    </div>
                    <p>You can access this report by logging into your dashboard or using the link below (if available).</p>
                    <div style="text-align: center; margin-top: 30px;">
                        <a href="${process.env.FRONTEND_URL || 'https://esn-portal.netlify.app'}/reports" style="background-color: #f97316; color: white; padding: 12px 25px; text-decoration: none; border-radius: 5px; font-weight: bold;">View in Portal</a>
                    </div>
                </div>
                <div style="background-color: #f8fafc; padding: 15px; text-align: center; font-size: 12px; color: #64748b; border-top: 1px solid #eee;">
                    &copy; ${new Date().getFullYear()} ESN Client Portal. All rights reserved.
                </div>
            </div>
        `;

        for (const recipient of recipients) {
            await this.emailService.sendMail(recipient, subject, html);
        }

        return { success: true, message: `Report shared with ${recipients.length} recipients` };
    }

    // ── Delete ───────────────────────────────────────────────────────────────

    async remove(userId: string, id: string): Promise<void> {
        const report = await this.reportRepository.findOne({ where: { id, userId } });
        if (!report) throw new NotFoundException('Report not found');
        await this.reportRepository.remove(report);
    }

    // ── Scheduled Reports CRUD ───────────────────────────────────────────────

    async findSchedulesByCompany(companyId: string) {
        return this.scheduleRepository.find({
            where: { companyId },
            order: { createdAt: 'DESC' },
        });
    }

    async createSchedule(userId: string, companyId: string, dto: CreateReportScheduleDto) {
        const template = TEMPLATES.find(t => t.id === dto.templateId);
        if (!template) throw new NotFoundException(`Unknown report type: ${dto.templateId}`);

        // Set nextRunAt based on frequency
        const now = new Date();
        const nextRunAt = this._calculateNextRun(dto.frequency, now);

        const schedule = this.scheduleRepository.create({
            templateId: dto.templateId,
            format: dto.format || ReportFormat.PDF,
            frequency: dto.frequency,
            recipients: dto.recipients,
            isActive: dto.isActive !== undefined ? dto.isActive : true,
            userId,
            companyId,
            nextRunAt,
        });

        return this.scheduleRepository.save(schedule);
    }

    async toggleSchedule(userId: string, companyId: string, scheduleId: string) {
        const schedule = await this.scheduleRepository.findOne({ where: { id: scheduleId, companyId } });
        if (!schedule) throw new NotFoundException('Schedule not found');

        schedule.isActive = !schedule.isActive;
        return this.scheduleRepository.save(schedule);
    }

    // ── CRON Worker ──────────────────────────────────────────────────────────
    @Cron('0 7 * * * *')
    async processScheduledReports() {
        this.logger.log('Checking for due scheduled reports...');
        const now = new Date();
        
        const dueSchedules = await this.scheduleRepository.find({
            where: { isActive: true, nextRunAt: LessThanOrEqual(now) }
        });

        for (const schedule of dueSchedules) {
            try {
                this.logger.log(`Executing scheduled report: ${schedule.id} (${schedule.templateId})`);
                
                // Get month to date or week context
                const dateTo = now.toISOString().split('T')[0];
                const dateFrom = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0]; // Simplify range for demo

                const data = await this.buildReportData(schedule.templateId, schedule.companyId, dateFrom, dateTo);

                let fileSizeBytes = 50;
                if (data && data.rows && data.rows.length > 0) {
                    fileSizeBytes = Buffer.byteLength(this._buildCsvString(data.rows), 'utf8');
                }

                const template = TEMPLATES.find(t => t.id === schedule.templateId);
                const title = `${template?.name || schedule.templateId} - Scheduled Run`;

                // Create history record
                const report = this.reportRepository.create({
                    userId: schedule.userId,
                    companyId: schedule.companyId,
                    title,
                    type: schedule.templateId,
                    category: template?.category || 'Analytics',
                    format: schedule.format,
                    status: ReportStatus.COMPLETED,
                    fileSizeBytes,
                    dateFrom,
                    dateTo,
                    scheduleId: schedule.id,
                    url: `reports/${schedule.companyId}/${schedule.templateId}-${Date.now()}.csv`,
                });
                await this.reportRepository.save(report);

                // Update schedule next run
                schedule.lastRunAt = now;
                schedule.nextRunAt = this._calculateNextRun(schedule.frequency, now);
                await this.scheduleRepository.save(schedule);

                // Assuming email dispatcher logic to schedule.recipients here 
                this.logger.log(`✅ Report configured for [${schedule.recipients.join(', ')}] was generated (Size: ${fileSizeBytes} bytes).`);
            } catch (err) {
                this.logger.error(`❌ Failed to execute schedule ${schedule.id}: ${err.message}`);
            }
        }
    }

    // ── Helper Metrics Builders ──────────────────────────────────────────────

    private _buildCsvString(rows: any[]): string {
        if (!rows || rows.length === 0) return '';
        const headers = Object.keys(rows[0]);
        const csvRows = rows.map(row => 
            headers.map(h => JSON.stringify(row[h] || '')).join(',')
        );
        return [headers.join(','), ...csvRows].join('\n');
    }

    private _calculateNextRun(freq: ScheduleFrequency, fromDate: Date): Date {
        const next = new Date(fromDate);
        if (freq === ScheduleFrequency.DAILY) next.setDate(next.getDate() + 1);
        else if (freq === ScheduleFrequency.WEEKLY) next.setDate(next.getDate() + 7);
        else if (freq === ScheduleFrequency.MONTHLY) next.setMonth(next.getMonth() + 1);
        return next;
    }

    // ── Data Builders ─────────────────────────────────────────────────────────

    private async buildReportData(type: string, companyId: string, dateFrom: string, dateTo: string, region?: string | null) {
        const start = new Date(dateFrom);
        const end = new Date(dateTo);
        end.setHours(23, 59, 59, 999);

        let result: any;
        switch (type) {
            case 'fleet-overview':      result = await this.buildFleetOverview(companyId); break;
            case 'fuel-consumption':    result = await this.buildFuelConsumption(companyId, start, end); break;
            case 'vehicle-performance': result = await this.buildVehiclePerformance(companyId, start, end); break;
            case 'transaction-history': result = await this.buildTransactionHistory(companyId, start, end); break;
            case 'trip-management':     result = await this.buildTripManagement(companyId, start, end); break;
            case 'maintenance':         result = await this.buildMaintenance(companyId); break;
            case 'fuel-forecast':       result = await this.buildFuelForecast(companyId); break;
            case 'fuel-cards':          result = await this.buildFuelCards(companyId, start, end); break;
            case 'driver-behaviour':    result = await this.buildDriverBehaviour(companyId, start, end); break;
            default:                    result = { rows: [] };
        }

        // If scoped to a specific operating region, filter rows to vehicles in that region
        if (region && Array.isArray(result?.rows)) {
            const regionVehicles = await this.vehicleRepository.find({ where: { companyId, region } });
            const allowedPlates = new Set(regionVehicles.map((v) => String(v.plateNumber || '').toUpperCase().trim()).filter(Boolean));
            const allowedIds = new Set(regionVehicles.map((v) => v.id));
            const allowedDrivers = new Set(regionVehicles.map((v) => String(v.assignedDriver || '').toLowerCase().trim()).filter(Boolean));

            const filteredRows = result.rows.filter((row: any) => {
                const plate = String(row.plateNumber || row.vehiclePlate || row.plate || row.vehicle || '').toUpperCase().trim();
                const vid = row.vehicleId || row.id;
                const drv = String(row.driverName || row.assignedDriver || row.driver || '').toLowerCase().trim();
                if (plate && allowedPlates.has(plate)) return true;
                if (vid && allowedIds.has(vid)) return true;
                if (!plate && drv && allowedDrivers.has(drv)) return true;
                return false;
            });

            return {
                ...result,
                summary: {
                    ...(result.summary || {}),
                    region,
                    regionalVehicleCount: regionVehicles.length,
                    totalRows: filteredRows.length,
                },
                rows: filteredRows,
            };
        }

        return result;
    }

    private async buildFleetOverview(companyId: string) {
        const vehicles = await this.vehicleRepository.find({ where: { companyId } });
        const rows = vehicles.map(v => ({
            plateNumber: v.plateNumber,
            make: v.make,
            model: v.model,
            assignedDriver: v.assignedDriver || 'Unassigned',
            currentMileage: v.currentMileage || 0,
            fuelLevel: v.fuelLevel || 0,
            coolantTemp: v.coolantTemp || 'N/A',
            batteryVoltage: v.batteryVoltage || 'N/A',
            lastSeen: v.lastLocationUpdate || 'N/A',
        }));
        return {
            summary: { totalVehicles: vehicles.length },
            rows,
        };
    }

    private async buildFuelConsumption(companyId: string, start: Date, end: Date) {
        const trips = await this.tripRepository.query(`
            SELECT v."plateNumber", v."assignedDriver",
                   SUM(t."fuelConsumption") as "totalLitres",
                   AVG(t."fuelEfficiency") as "avgEfficiency",
                   SUM(t."distance") as "totalDistance",
                   COUNT(*) as "tripCount"
            FROM trips t
            INNER JOIN vehicles v ON v.id = t."vehicleId"
            WHERE v."companyId" = $1
              AND t."startTime" BETWEEN $2 AND $3
              AND t.status = 'completed'
            GROUP BY v."plateNumber", v."assignedDriver"
            ORDER BY "totalLitres" DESC
        `, [companyId, start, end]);

        return {
            summary: {
                totalLitres: trips.reduce((s: number, r: any) => s + parseFloat(r.totalLitres || 0), 0).toFixed(1),
                avgEfficiency: trips.length > 0
                    ? (trips.reduce((s: number, r: any) => s + parseFloat(r.avgEfficiency || 0), 0) / trips.length).toFixed(2)
                    : 0,
            },
            rows: trips.map((r: any) => ({
                plateNumber: r.plateNumber,
                driver: r.assignedDriver || 'Unassigned',
                totalLitres: parseFloat(r.totalLitres || 0).toFixed(1),
                avgEfficiencyL100km: parseFloat(r.avgEfficiency || 0).toFixed(2),
                totalDistanceKm: parseFloat(r.totalDistance || 0).toFixed(1),
                trips: parseInt(r.tripCount),
            })),
        };
    }

    private async buildVehiclePerformance(companyId: string, start: Date, end: Date) {
        const vehicles = await this.vehicleRepository.find({ where: { companyId } });
        const rows = [];

        for (const v of vehicles) {
            const trips = await this.tripRepository.find({
                where: { vehicleId: v.id, status: 'completed' },
            });
            const totalDist = trips.reduce((s, t) => s + Number(t.distance || 0), 0);
            const avgSpeed = trips.filter(t => t.avgSpeed > 0).reduce((s, t) => s + Number(t.avgSpeed), 0) / (trips.filter(t => t.avgSpeed > 0).length || 1);
            const maxSpeed = Math.max(...trips.map(t => Number(t.maxSpeed || 0)));
            const currentOdo = (v.baseOdometer || 0) + (v.deviceAccumulatedMileage || 0);

            rows.push({
                plateNumber: v.plateNumber,
                make: `${v.make} ${v.model}`,
                driver: v.assignedDriver || 'Unassigned',
                totalTrips: trips.length,
                totalDistanceKm: totalDist.toFixed(1),
                avgSpeedKmh: avgSpeed.toFixed(1),
                maxSpeedKmh: maxSpeed,
                currentOdometerKm: currentOdo.toFixed(0),
                fuelEfficiencyL100km: v.fuelBaseline || 'N/A',
            });
        }

        return { summary: { totalVehicles: vehicles.length }, rows };
    }

    private async buildTransactionHistory(companyId: string, start: Date, end: Date) {
        // Fetch transactions for the report (excluding card_load)
        const txns = await this.transactionRepository.query(`
            SELECT t.id, t."createdAt", t.amount, t.type, t.status,
                   t.description, t."merchantName", t.reference, t."onafriqAccountId", 
                   t.metadata as "tMetadata", t.fee, t."runningBalance", 
                   t."onafriqTransactionId", t."transactionDate", t."transactionTime",
                   COALESCE(v.id, cv.id) as "resolvedVehicleId",
                   COALESCE(NULLIF(TRIM(v.imei), ''), NULLIF(TRIM(cv.imei), ''), NULLIF(TRIM(v."cameraImei"), ''), NULLIF(TRIM(cv."cameraImei"), '')) as "vehicleImei",
                   COALESCE(v."plateNumber", cv."plateNumber") as "plateNumber",
                   COALESCE(v.make, cv.make) as "vehicleMake",
                   COALESCE(v.model, cv.model) as "vehicleModel",
                   COALESCE(v."assignedDriver", cv."assignedDriver") as "assignedDriver",
                   COALESCE(v."contractId", cv."contractId") as "vehicleContractId",
                   c."maskedCardNumber", c."cardReference", c."printDetails", c.metadata as "cMetadata"
            FROM transactions t
            INNER JOIN users u ON u.id = t."userId"::uuid
            LEFT JOIN vehicles v ON v.id = t."vehicleId"::uuid
            LEFT JOIN onafriq_cards c ON c."onafriqAccountId" = t."onafriqAccountId"
            LEFT JOIN vehicles cv ON cv.id = c."vehicleId"::uuid
            WHERE u."companyId" = $1
              AND COALESCE(t."transactionDate", t."createdAt"::date) BETWEEN $2::date AND $3::date
              AND t.type != 'card_load'
            ORDER BY COALESCE(t."transactionDate"::text, t."createdAt"::date::text) DESC, t."transactionTime" DESC NULLS LAST, t."createdAt" DESC
            LIMIT 50000
        `, [companyId, start, end]);

        // ── Calculate accurate running balance across ALL company cards ──────────
        // Authoritative source: card.metadata?.balance on ACTIVE cards (matches Overview/Dashboard exactly)
        const companyCards = await this.cardRepository.find({
            where: { companyId },
            relations: ['vehicle'],
        });

        // Query the latest running balance for each distinct card account
        // up to the report's end date (including card_loads) as fallback
        const cardLatestTxns: Array<{ onafriqAccountId: string; runningBalance: string }> = await this.transactionRepository.query(`
            SELECT DISTINCT ON (t."onafriqAccountId")
                   t."onafriqAccountId",
                   t."runningBalance"
            FROM transactions t
            INNER JOIN users u ON u.id = t."userId"::uuid
            WHERE u."companyId" = $1
              AND t."onafriqAccountId" IS NOT NULL
              AND COALESCE(t."transactionDate", t."createdAt"::date) <= $2::date
            ORDER BY t."onafriqAccountId",
                     COALESCE(t."transactionDate"::text, t."createdAt"::date::text) DESC,
                     t."transactionTime" DESC NULLS LAST,
                     t."createdAt" DESC
        `, [companyId, end]);

        const cardBalanceByAccount = new Map<string, number>();
        for (const tx of cardLatestTxns) {
            if (tx.onafriqAccountId) {
                cardBalanceByAccount.set(String(tx.onafriqAccountId), parseFloat(tx.runningBalance || '0'));
            }
        }

        // Sum across ACTIVE cards of the company to match DashboardService.getRunningBalance
        let totalCompanyRunningBalance = 0;
        const cardBalancesMap: Record<string, number> = {};

        if (companyCards.length > 0) {
            for (const card of companyCards) {
                let cardBal = 0;
                // Prioritize live card.metadata?.balance (identical to dashboard.service.ts & fleet.service.ts)
                const metaBal = card.metadata?.balance;
                if (metaBal !== undefined && !isNaN(Number(metaBal))) {
                    cardBal = Number(metaBal);
                } else if (card.onafriqAccountId && cardBalanceByAccount.has(String(card.onafriqAccountId))) {
                    cardBal = cardBalanceByAccount.get(String(card.onafriqAccountId))!;
                }

                // Match Dashboard overview: only CardStatus.ACTIVE contributes to the company running balance
                if (card.status === CardStatus.ACTIVE) {
                    totalCompanyRunningBalance += cardBal;
                }

                if (card.onafriqAccountId) {
                    cardBalancesMap[card.onafriqAccountId] = cardBal;
                }
                if (card.maskedCardNumber) {
                    const l4 = card.maskedCardNumber.slice(-4);
                    cardBalancesMap[l4] = cardBal;
                }
                if (card.vehicle?.plateNumber) {
                    cardBalancesMap[card.vehicle.plateNumber] = cardBal;
                }
            }

            // Fallback if no cards have status ACTIVE (e.g. pending/imported cards)
            const activeCardsCount = companyCards.filter(c => c.status === CardStatus.ACTIVE).length;
            if (activeCardsCount === 0) {
                totalCompanyRunningBalance = companyCards.reduce((sum, c) => {
                    const b = c.metadata?.balance;
                    return sum + (b !== undefined && !isNaN(Number(b)) ? Number(b) : 0);
                }, 0);
            }
        } else {
            // Fallback: If no card entities, sum all distinct transacting card accounts
            cardBalanceByAccount.forEach((bal) => {
                totalCompanyRunningBalance += bal;
            });
        }

        const totalAmount = txns.reduce((s: number, r: any) => s + Math.abs(parseFloat(r.amount || 0)), 0);

        // Batch-resolve exact filling stations for IoT-equipped vehicles from station_price_observations + GPS->fuel_stations
        const obsByTxId = new Map<string, { stationName: string; location: string | null; state: string | null }>();
        const gpsStationByTxId = new Map<string, { stationName: string; location: string | null; state: string | null }>();
        const txIds = txns.map((r: any) => r.id).filter(Boolean);
        if (txIds.length > 0) {
            try {
                const obsRows = await this.transactionRepository.query(
                    `SELECT o."transactionId", o."stationName", o."stationState", fs.location AS "stationLocation"
                     FROM station_price_observations o
                     LEFT JOIN fuel_stations fs ON fs.id::text = o."stationId"
                     WHERE o."transactionId" = ANY($1::text[])`,
                    [txIds],
                );
                for (const o of obsRows) {
                    if (o.transactionId && o.stationName) {
                        obsByTxId.set(o.transactionId, {
                            stationName: o.stationName,
                            location: o.stationLocation || null,
                            state: o.stationState || null,
                        });
                    }
                }
            } catch {
                // non-fatal if table absent
            }
        }

        const isPlaceholderStation = (name?: string | null) => {
            const s = String(name || '').trim().toLowerCase();
            return !s || s === 'unknown station' || s === 'no device installed' || s.startsWith('fuel station (');
        };

        const iotTxnsNeedingGps = txns
            .filter((r: any) => {
                const hasDevice = Boolean(r.vehicleImei && String(r.vehicleImei).trim());
                if (!hasDevice || !r.resolvedVehicleId) return false;
                const obsHit = obsByTxId.get(r.id);
                if (obsHit && !isPlaceholderStation(obsHit.stationName)) return false;
                const existing = (r.tMetadata?.station || r.merchantName || '').trim();
                return isPlaceholderStation(existing);
            })
            .slice(0, 200);

        if (iotTxnsNeedingGps.length > 0) {
            try {
                const allStations = await this.transactionRepository.query(
                    `SELECT name, location, state, latitude, longitude
                     FROM fuel_stations
                     WHERE latitude IS NOT NULL AND longitude IS NOT NULL`,
                );
                for (const r of iotTxnsNeedingGps) {
                    const dateIso = r.transactionDate
                        ? `${typeof r.transactionDate === 'string' ? r.transactionDate : r.transactionDate.toISOString().slice(0, 10)}T${r.transactionTime || '12:00:00'}Z`
                        : r.createdAt?.toISOString?.() || null;
                    if (!dateIso) continue;
                    const swipeTime = new Date(dateIso);
                    if (isNaN(swipeTime.getTime())) continue;

                    const pingRows = await this.transactionRepository.query(
                        `SELECT latitude, longitude
                         FROM telemetry_logs
                         WHERE "vehicleId" = $1
                           AND latitude IS NOT NULL AND longitude IS NOT NULL
                           AND "timestamp" BETWEEN $2::timestamp - INTERVAL '45 minutes' AND $2::timestamp + INTERVAL '45 minutes'
                         ORDER BY ABS(EXTRACT(EPOCH FROM ("timestamp" - $2::timestamp))) ASC
                         LIMIT 1`,
                        [r.resolvedVehicleId, swipeTime.toISOString()],
                    );
                    const ping = pingRows[0];
                    if (!ping) continue;
                    const pLat = Number(ping.latitude);
                    const pLng = Number(ping.longitude);
                    if (!pLat && !pLng) continue;

                    let bestStation: any = null;
                    let bestDistM = 350;
                    for (const st of allStations) {
                        const sLat = Number(st.latitude);
                        const sLng = Number(st.longitude);
                        const dLat = ((sLat - pLat) * Math.PI) / 180;
                        const dLng = ((sLng - pLng) * Math.PI) / 180;
                        const a =
                            Math.sin(dLat / 2) ** 2 +
                            Math.cos((pLat * Math.PI) / 180) * Math.cos((sLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
                        const distM = 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
                        if (distM < bestDistM) {
                            bestDistM = distM;
                            bestStation = st;
                        }
                    }
                    if (bestStation) {
                        gpsStationByTxId.set(r.id, {
                            stationName: bestStation.name,
                            location: bestStation.location || null,
                            state: bestStation.state || null,
                        });
                    } else {
                        const arcStation = await this.geocodingService.findNearestGasStationArcGIS(pLat, pLng, 450);
                        if (arcStation) {
                            gpsStationByTxId.set(r.id, {
                                stationName: arcStation.name,
                                location: arcStation.address || null,
                                state: arcStation.state || null,
                            });
                        }
                    }
                }
            } catch {
                // non-fatal
            }
        }

        return {
            summary: {
                totalTransactions: txns.length,
                totalAmount: `₦${totalAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                totalRunningBalance: `₦${totalCompanyRunningBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
                rawRunningBalance: totalCompanyRunningBalance,
                companyCardsCount: companyCards.filter(c => c.status === CardStatus.ACTIVE).length || companyCards.length,
                cardBalances: cardBalancesMap,
            },
            rows: txns.map((r: any) => {
                const tMeta = r.tMetadata || {};
                const cMeta = r.cMetadata || {};
                const print = r.printDetails || {};

                let dateStr = '';
                if (r.transactionDate) {
                    let tDateStr = r.transactionDate;
                    if (typeof r.transactionDate !== 'string') {
                        if (r.transactionDate instanceof Date) {
                            tDateStr = `${r.transactionDate.getFullYear()}-${(r.transactionDate.getMonth() + 1).toString().padStart(2, '0')}-${r.transactionDate.getDate().toString().padStart(2, '0')}`;
                        } else {
                            tDateStr = String(r.transactionDate);
                        }
                    }
                    const parts = tDateStr.split('-');
                    const formattedDate = parts.length === 3 ? `${parseInt(parts[1], 10)}/${parseInt(parts[2], 10)}/${parts[0]}` : tDateStr;
                    
                    let timeStr = r.transactionTime;
                    if (timeStr) {
                        timeStr = String(timeStr).trim();
                        if (!timeStr.includes(':') && timeStr.length >= 4) {
                            // If time comes as HHmmss or HHmm without colons
                            const hh = timeStr.slice(0, 2);
                            const mm = timeStr.slice(2, 4);
                            const ss = timeStr.length >= 6 ? `:${timeStr.slice(4, 6)}` : '';
                            timeStr = `${hh}:${mm}${ss}`;
                        }
                        const timeParts = timeStr.split(':');
                        if (timeParts.length >= 2) {
                            let hours = parseInt(timeParts[0], 10);
                            const minutes = timeParts[1];
                            const ampm = hours >= 12 ? 'PM' : 'AM';
                            hours = hours % 12;
                            hours = hours ? hours : 12;
                            const seconds = timeParts.length === 3 ? `:${timeParts[2]}` : '';
                            timeStr = `${hours}:${minutes}${seconds} ${ampm}`;
                        }
                    }
                    dateStr = timeStr ? `${formattedDate} ${timeStr}` : formattedDate;
                } else {
                    const d = new Date(r.createdAt);
                    let hours = d.getHours();
                    const ampm = hours >= 12 ? 'PM' : 'AM';
                    hours = hours % 12;
                    hours = hours ? hours : 12;
                    dateStr = `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${hours}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')} ${ampm}`;
                }

                let lastFo = '-';
                if (r.maskedCardNumber && r.maskedCardNumber.length >= 4) {
                    lastFo = r.maskedCardNumber.slice(-4);
                }

                const holderProfile = cMeta.holderProfile || cMeta.holder_profile || {};
                
                let country = holderProfile.country || tMeta.country || '-';
                if (country === 'NG' || country === 'NG ') country = 'Nigeria';

                const contractVal =
                    cMeta.contract ||
                    tMeta.contract ||
                    '-';
                const cardVal =
                    r.maskedCardNumber ||
                    r.cardReference ||
                    (lastFo !== '-' ? `**** **** **** ${lastFo}` : '-');

                const hasIotDevice = Boolean(r.vehicleImei && String(r.vehicleImei).trim());
                let fillingStationVal = 'No device installed';
                if (hasIotDevice) {
                    const obsMatch = obsByTxId.get(r.id);
                    const gpsMatch = gpsStationByTxId.get(r.id);
                    const obsClean =
                        obsMatch?.stationName && !isPlaceholderStation(obsMatch.stationName)
                            ? obsMatch.stationName
                            : null;
                    const rawStation =
                        obsClean ||
                        gpsMatch?.stationName ||
                        (obsMatch?.stationName ? obsMatch.stationName.replace(/\s*—\s*Confirm Name$/i, '').trim() : null) ||
                        (tMeta.station && !isPlaceholderStation(tMeta.station) ? tMeta.station : null) ||
                        (r.merchantName && !isPlaceholderStation(r.merchantName) ? r.merchantName : null) ||
                        tMeta.onafriqData?.merchantName ||
                        tMeta.onafriqData?.referenceInformation ||
                        null;
                    const rawAddr = obsMatch?.location || gpsMatch?.location || tMeta.stationAddress || null;
                    if (rawStation && rawAddr && !String(rawStation).toLowerCase().includes(String(rawAddr).toLowerCase())) {
                        fillingStationVal = `${rawStation} (${rawAddr})`;
                    } else {
                        fillingStationVal = rawStation || rawAddr || 'Station unavailable';
                    }
                }

                return {
                    'DATE': dateStr,
                    'CID': r.onafriqAccountId || '-',
                    'CARD': cardVal,
                    'LAST_FO': lastFo,
                    'CONTRACT': contractVal,
                    'FILLING_STATION': fillingStationVal,
                    'FIRST_': print.firstName || print.first_name || '-',
                    'LAST_': print.lastName || print.last_name || '-',
                    'CARD_TYPE': cMeta.cardType || 'Physical Card',
                    'TELLER': cMeta.teller || 'VISA',
                    'SUB_NUM': holderProfile.subCompany || holderProfile.sub_company || cMeta.sub_num || cMeta.subNum || print.sub_num || '-',
                    'SUB_NAME': print.sub_name || print.subName || cMeta.sub_name || 'ESN',
                    'TRAN_ID': r.onafriqTransactionId || r.id.substring(0, 8).toUpperCase(),
                    'REF_NUM': r.reference || '-',
                    'TRAN_': tMeta.tranCode || '1105',
                    'TRAN_TYPE_': r.description || '-',
                    'AMOUNT': parseFloat(r.amount || 0).toFixed(2),
                    'FEES': parseFloat(r.fee || 0).toFixed(2),
                    'RUN': parseFloat(r.runningBalance || 0).toFixed(2),
                    'COUNTRY': country,
                    'REFERENCE': tMeta.onafriqData?.referenceInformation || '-',
                    'PLATE_NUMBER': r.plateNumber || print.plateNumber || print.vehiclePlate || '-',
                    'VEHICLE_MAKE': r.vehicleMake || '',
                    'VEHICLE_MODEL': r.vehicleModel || '',
                    'ASSIGNED_DRIVER': r.assignedDriver || print.assignedDriver || '-',
                };
            }),
        };
    }

    private async buildTripManagement(companyId: string, start: Date, end: Date) {
        const trips = await this.tripRepository.query(`
            SELECT t.id, t."vehicleId", t."startTime", t."endTime", t."startLocation", t."endLocation",
                   t.distance, t."startMileage", t."endMileage",
                   t."fuelConsumption", t."fuelEfficiency",
                   t."avgSpeed", t."maxSpeed", t."idlingDuration", t.status,
                   v."plateNumber", v."assignedDriver",
                   v."baseOdometer", v."initialDeviceMileage", v."currentMileage",
                   v."fuelBaseline", v."currentFuelConsumption", v."currentConsumptionMethod",
                   v."trackerOil", v."deviceAccumulatedMileage"
            FROM trips t
            INNER JOIN vehicles v ON v.id = t."vehicleId"
            WHERE v."companyId" = $1
              AND t."startTime" BETWEEN $2 AND $3
            ORDER BY t."startTime" DESC
            LIMIT 1000
        `, [companyId, start, end]);

        // Fetch fuel purchase transactions (card_spend) for the company's vehicles
        const fuelPurchases = await this.transactionRepository.query(`
            SELECT COALESCE(t."vehicleId"::uuid, c."vehicleId"::uuid) as "vehicleId",
                   t."transactionDate", t."transactionTime", t."createdAt", t.amount,
                   t."merchantName", t.description,
                   ft."mileageAtTransaction",
                   v."plateNumber", v."assignedDriver", v."currentMileage"
            FROM transactions t
            INNER JOIN users u ON u.id = t."userId"::uuid
            LEFT JOIN onafriq_cards c ON c."onafriqAccountId" = t."onafriqAccountId"
            LEFT JOIN fuel_transactions ft ON ft."onafriqTransactionId"::text = t."onafriqTransactionId"::text
            LEFT JOIN vehicles v ON v.id = COALESCE(t."vehicleId"::uuid, c."vehicleId"::uuid)
            WHERE u."companyId" = $1
              AND t.type != 'card_load'
              AND COALESCE(t."vehicleId"::uuid, c."vehicleId"::uuid) IS NOT NULL
            ORDER BY COALESCE(t."transactionDate"::text, t."createdAt"::date::text) ASC,
                     t."transactionTime" ASC NULLS FIRST,
                     t."createdAt" ASC
        `, [companyId]);

        // Reconstruct fallback odometer backwards from vehicle.currentMileage for trips with null startMileage/endMileage (e.g. VL863 mileage-fallback trips)
        const reconstructedOdoByTripId = new Map<string, { beforeNum: number; afterNum: number }>();
        const tripsByVehicleDesc = new Map<string, any[]>();
        for (const t of trips) {
            if (!tripsByVehicleDesc.has(t.vehicleId)) tripsByVehicleDesc.set(t.vehicleId, []);
            tripsByVehicleDesc.get(t.vehicleId)!.push(t);
        }
        for (const [, vTripsDesc] of tripsByVehicleDesc.entries()) {
            let runningEndOdo = parseFloat(vTripsDesc[0]?.currentMileage || 0);
            if (!runningEndOdo || runningEndOdo <= 0) continue;
            for (const t of vTripsDesc) {
                const dist = Math.max(0, parseFloat(t.distance || 0));
                if (t.startMileage == null && t.endMileage == null) {
                    const after = runningEndOdo;
                    const before = Math.max(0, after - dist);
                    reconstructedOdoByTripId.set(t.id, { beforeNum: before, afterNum: after });
                    runningEndOdo = before;
                } else {
                    const baseOdo = parseFloat(t.baseOdometer || 0);
                    const initDev = parseFloat(t.initialDeviceMileage || 0);
                    const rawStart = t.startMileage != null ? parseFloat(t.startMileage) : null;
                    const rawEnd = t.endMileage != null ? parseFloat(t.endMileage) : null;
                    const refM = rawStart ?? rawEnd;
                    const off = refM != null && refM >= initDev ? initDev : 0;
                    const calcBefore = rawStart != null ? baseOdo + (rawStart - off) : Math.max(0, (rawEnd != null ? baseOdo + (rawEnd - off) : runningEndOdo) - dist);
                    runningEndOdo = calcBefore;
                }
            }
        }

        const computeTripOdo = (t: any) => {
            const dist = parseFloat(t.distance || 0);
            const baseOdo = parseFloat(t.baseOdometer || 0);
            const initDev = parseFloat(t.initialDeviceMileage || 0);
            const rawStart = t.startMileage != null ? parseFloat(t.startMileage) : null;
            const rawEnd = t.endMileage != null ? parseFloat(t.endMileage) : null;
            const refMileage = rawStart ?? rawEnd;
            const offset = refMileage != null && refMileage >= initDev ? initDev : 0;

            let beforeNum: number | null = null;
            let afterNum: number | null = null;

            if (rawStart != null && rawEnd != null) {
                beforeNum = baseOdo + (rawStart - offset);
                afterNum = baseOdo + (rawEnd - offset);
            } else if (rawStart != null) {
                beforeNum = baseOdo + (rawStart - offset);
                afterNum = beforeNum + dist;
            } else if (rawEnd != null) {
                afterNum = baseOdo + (rawEnd - offset);
                beforeNum = Math.max(0, afterNum - dist);
            } else if (reconstructedOdoByTripId.has(t.id)) {
                const rec = reconstructedOdoByTripId.get(t.id)!;
                beforeNum = rec.beforeNum;
                afterNum = rec.afterNum;
            }
            return { beforeNum, afterNum, dist };
        };

        // Group trips chronologically per vehicle to resolve fuel purchase odometer cycles
        const vehicleTripsChrono = new Map<string, Array<{ startTimeMs: number; endTimeMs: number; beforeNum: number; afterNum: number; currentOdo: number }>>();
        for (const t of [...trips].reverse()) {
            const { beforeNum, afterNum } = computeTripOdo(t);
            if (beforeNum == null || afterNum == null) continue;
            const vId = t.vehicleId;
            if (!vehicleTripsChrono.has(vId)) vehicleTripsChrono.set(vId, []);
            const startMs = new Date(t.startTime).getTime();
            const endMs = t.endTime ? new Date(t.endTime).getTime() : startMs;
            const baseOdo = parseFloat(t.baseOdometer || 0);
            const initDev = parseFloat(t.initialDeviceMileage || 0);
            const devAcc = parseFloat(t.deviceAccumulatedMileage || 0);
            const currOdo = devAcc >= initDev && devAcc > 0
                ? baseOdo + (devAcc - initDev)
                : (parseFloat(t.currentMileage || 0) || afterNum);

            vehicleTripsChrono.get(vId)!.push({
                startTimeMs: startMs,
                endTimeMs: endMs,
                beforeNum,
                afterNum,
                currentOdo: Math.max(afterNum, currOdo),
            });
        }

        // Build distinct refueling stops (odometer readings at each fuel purchase) per vehicle
        const vehicleRefuelStops = new Map<string, Array<{ txTimeMs: number; odo: number; amount: number; plateNumber: string; driver: string; station: string }>>();
        for (const fp of fuelPurchases) {
            const vId = fp.vehicleId;
            const txTimeMs = parseWatTimestamp(
                fp.transactionDate,
                fp.transactionTime,
                fp.createdAt,
            ).getTime();

            const vTrips = vehicleTripsChrono.get(vId) || [];
            let resolvedOdo: number | null = null;

            if (fp.mileageAtTransaction != null) {
                const mVal = parseFloat(fp.mileageAtTransaction);
                if (!isNaN(mVal) && mVal > 0) resolvedOdo = mVal;
            }

            if (resolvedOdo == null && vTrips.length > 0) {
                // Find the last trip before or at txTimeMs and the first trip after txTimeMs
                let prevTrip: (typeof vTrips)[0] | null = null;
                let nextTrip: (typeof vTrips)[0] | null = null;
                for (const vt of vTrips) {
                    if (vt.startTimeMs <= txTimeMs) {
                        prevTrip = vt;
                    } else if (!nextTrip) {
                        nextTrip = vt;
                    }
                }
                if (nextTrip && prevTrip) {
                    resolvedOdo = nextTrip.beforeNum;
                } else if (nextTrip) {
                    resolvedOdo = nextTrip.beforeNum;
                } else if (prevTrip) {
                    resolvedOdo = prevTrip.afterNum;
                }
            }

            if (resolvedOdo == null && fp.currentMileage != null) {
                const cm = parseFloat(fp.currentMileage);
                if (!isNaN(cm) && cm > 0) resolvedOdo = cm;
            }

            if (resolvedOdo != null) {
                const txAmt = Math.abs(parseFloat(fp.amount || 0));
                if (!vehicleRefuelStops.has(vId)) vehicleRefuelStops.set(vId, []);
                const stops = vehicleRefuelStops.get(vId)!;
                const lastStop = stops[stops.length - 1];
                // Merge multiple POS swipes at the same refueling stop (within 20 mins and <0.5 km)
                if (!lastStop || Math.abs(resolvedOdo - lastStop.odo) >= 0.5 || Math.abs(txTimeMs - lastStop.txTimeMs) > 20 * 60 * 1000) {
                    stops.push({
                        txTimeMs,
                        odo: resolvedOdo,
                        amount: txAmt,
                        plateNumber: fp.plateNumber || 'Vehicle',
                        driver: fp.assignedDriver || 'Unassigned',
                        station: fp.merchantName || fp.description || 'Filling Station',
                    });
                } else {
                    lastStop.amount += txAmt;
                }
            }
        }

        let totalDist = 0;
        let totalFuel = 0;
        let completedCount = 0;

        // Identify the first trip after each refueling stop (matching by timestamp first, then odometer)
        // AND keep track of in-range fuel stops that had no subsequent trip yet (e.g. fuel bought this morning)
        const fuelMarkedTripIds = new Map<string, { amount: number; odo: number }>();
        const unmatchedInRangeStops: Array<{ txTimeMs: number; odo: number; amount: number; plateNumber: string; driver: string; station: string }> = [];
        const startMsWindow = start.getTime();
        const endMsWindow = end.getTime();

        for (const [vId, stops] of vehicleRefuelStops.entries()) {
            const vTripsAsc = trips
                .filter((tr: any) => tr.vehicleId === vId)
                .slice()
                .reverse();
            for (const stop of stops) {
                if (stop.txTimeMs < startMsWindow - 24 * 3600 * 1000 || stop.txTimeMs > endMsWindow) {
                    continue;
                }
                const matchByTime = vTripsAsc.find(
                    (tr: any) => new Date(tr.startTime).getTime() >= stop.txTimeMs - 10 * 60 * 1000,
                );
                const matchByOdo = !matchByTime
                    ? vTripsAsc.find((tr: any) => {
                          const { beforeNum } = computeTripOdo(tr);
                          return beforeNum != null && beforeNum >= stop.odo - 0.5;
                      })
                    : null;
                const match = matchByTime || matchByOdo;
                if (match && !fuelMarkedTripIds.has(match.id)) {
                    fuelMarkedTripIds.set(match.id, { amount: stop.amount, odo: stop.odo });
                } else if (!match && stop.txTimeMs >= startMsWindow && stop.txTimeMs <= endMsWindow) {
                    unmatchedInRangeStops.push(stop);
                }
            }
        }

        const rows = trips.map((t: any) => {
            const { beforeNum, afterNum, dist } = computeTripOdo(t);
            const odoBefore = beforeNum != null ? beforeNum.toFixed(1) : 'N/A';
            const odoAfter = afterNum != null ? afterNum.toFixed(1) : 'N/A';

            // Resolve Refuel-to-Refuel cycle for this trip
            let odoBeforeFuelPurchase = 'N/A';
            let distanceCoveredAfterFuelPurchase = 'N/A';
            let odoAfterFuelPurchase = 'N/A';
            const fuelMark = fuelMarkedTripIds.get(t.id);
            const fuelPurchaseAmount = fuelMark?.amount;
            const fuelPurchased = fuelMark !== undefined;

            const stops = vehicleRefuelStops.get(t.vehicleId) || [];
            const vTrips = vehicleTripsChrono.get(t.vehicleId) || [];
            const latestVehicleOdo = vTrips.length > 0 ? vTrips[vTrips.length - 1].afterNum : afterNum;

            if (beforeNum != null && afterNum != null) {
                const tripCovered = Math.max(0, afterNum - beforeNum);
                odoBeforeFuelPurchase = beforeNum.toFixed(1);
                distanceCoveredAfterFuelPurchase = tripCovered.toFixed(1);
                odoAfterFuelPurchase = afterNum.toFixed(1);
            }

            // Resolve Efficiency (L/100km) & Fuel Consumed (Litres)
            let effL100km = parseFloat(t.fuelEfficiency || 0);
            let fuelUsed = parseFloat(t.fuelConsumption || 0);

            if (effL100km <= 0) {
                if (fuelUsed > 0 && dist > 0) {
                    effL100km = (fuelUsed / dist) * 100;
                } else if (t.currentConsumptionMethod === 'L/100KM' && parseFloat(t.currentFuelConsumption || 0) > 0) {
                    effL100km = parseFloat(t.currentFuelConsumption);
                } else if (parseFloat(t.fuelBaseline || 0) > 0) {
                    effL100km = parseFloat(t.fuelBaseline);
                } else if (parseFloat(t.trackerOil || 0) > 0 && parseFloat(t.deviceAccumulatedMileage || 0) > 0) {
                    const derived = (parseFloat(t.trackerOil) / parseFloat(t.deviceAccumulatedMileage)) * 100;
                    if (derived >= 4 && derived <= 50) {
                        effL100km = derived;
                    }
                }
                if (effL100km <= 0 && t.status === 'completed' && dist > 0) {
                    effL100km = 12.0;
                }
            }

            if (fuelUsed <= 0 && dist > 0 && effL100km > 0) {
                fuelUsed = (dist * effL100km) / 100;
            }

            if (t.status === 'completed') {
                completedCount++;
                totalDist += dist;
                totalFuel += fuelUsed;
            }

            const fuelLitresStr = fuelUsed > 0 && fuelUsed < 0.1
                ? fuelUsed.toFixed(2)
                : fuelUsed.toFixed(1);

            return {
                date: new Date(t.startTime).toLocaleString('en-US', {
                    timeZone: 'Africa/Lagos',
                    month: 'numeric',
                    day: 'numeric',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                }),
                plateNumber: t.plateNumber,
                driver: t.assignedDriver || 'Unassigned',
                odometerBeforeFuelPurchase: fuelMark ? fuelMark.odo.toFixed(1) : odoBeforeFuelPurchase,
                distanceCoveredAfterFuelPurchase: distanceCoveredAfterFuelPurchase,
                odometerAfterFuelPurchase: odoAfterFuelPurchase,
                from: t.startLocation || 'N/A',
                to: t.endLocation || 'N/A',
                odometerBefore: odoBefore,
                distanceKm: dist.toFixed(1),
                odometerAfter: odoAfter,
                fuelLitres: fuelLitresStr,
                efficiencyL100km: effL100km.toFixed(2),
                avgSpeedKmh: parseFloat(t.avgSpeed || 0).toFixed(1),
                idlingMins: t.idlingDuration || 0,
                status: t.status,
                ...(fuelPurchased ? { fuelPurchased: true, fuelPurchaseAmount: Math.round(fuelPurchaseAmount!) } : {}),
            };
        });

        // Prepend standalone fuel-purchase marker rows for fuel bought in-window with no subsequent trip yet
        const standaloneFuelRows = unmatchedInRangeStops
            .sort((a, b) => b.txTimeMs - a.txTimeMs)
            .map((stop) => ({
                date: new Date(stop.txTimeMs).toLocaleString('en-US', {
                    timeZone: 'Africa/Lagos',
                    month: 'numeric',
                    day: 'numeric',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true,
                }),
                plateNumber: stop.plateNumber,
                driver: stop.driver,
                odometerBeforeFuelPurchase: stop.odo.toFixed(1),
                distanceCoveredAfterFuelPurchase: '0.0',
                odometerAfterFuelPurchase: stop.odo.toFixed(1),
                from: `Fuel Purchase — ${stop.station}`,
                to: 'Refueling Stop',
                odometerBefore: stop.odo.toFixed(1),
                distanceKm: '0.0',
                odometerAfter: stop.odo.toFixed(1),
                fuelLitres: '0.0',
                efficiencyL100km: '0.00',
                avgSpeedKmh: '0.0',
                idlingMins: 0,
                status: 'fuel_purchase',
                fuelPurchased: true,
                fuelPurchaseAmount: Math.round(stop.amount),
            }));

        const allRows = [...standaloneFuelRows, ...rows];

        return {
            summary: {
                totalTrips: trips.length,
                completedTrips: completedCount,
                totalDistanceKm: totalDist.toFixed(1),
                totalFuelLitres: totalFuel.toFixed(1),
            },
            rows: allRows,
        };
    }

    private async buildMaintenance(companyId: string) {
        const vehicles = await this.vehicleRepository.find({ where: { companyId } });
        const rows = vehicles.map(v => {
            const currentOdo = (v.baseOdometer || 0) + (v.deviceAccumulatedMileage || 0);
            const lastService = v.lastServiceOdometer || v.baseOdometer || 0;
            const interval = v.serviceInterval || 15000;
            const distanceSince = Math.max(0, currentOdo - lastService);
            const kmUntilService = Math.max(0, interval - distanceSince);
            const status = kmUntilService === 0 ? 'Overdue' : kmUntilService < 2000 ? 'Due Soon' : 'OK';

            return {
                plateNumber: v.plateNumber,
                make: `${v.make} ${v.model}`,
                driver: v.assignedDriver || 'Unassigned',
                currentOdometerKm: currentOdo.toFixed(0),
                lastServiceKm: lastService,
                distanceSinceServiceKm: distanceSince.toFixed(0),
                kmUntilService: kmUntilService.toFixed(0),
                serviceInterval: interval,
                status,
            };
        });

        return {
            summary: {
                totalVehicles: vehicles.length,
                overdue: rows.filter(r => r.status === 'Overdue').length,
                dueSoon: rows.filter(r => r.status === 'Due Soon').length,
            },
            rows,
        };
    }

    private async buildFuelForecast(companyId: string) {
        const historical = await this.transactionRepository.query(`
            SELECT
                DATE_TRUNC('month', t."createdAt") as month,
                SUM(t.amount) as totalCost,
                COUNT(*) as transactions
            FROM transactions t
            INNER JOIN users u ON u.id = t."userId"::uuid
            WHERE u."companyId" = $1
              AND t.type = 'card_spend'
            GROUP BY 1
            ORDER BY 1 ASC
        `, [companyId]);

        const avgMonthly = historical.length > 0
            ? historical.reduce((s: number, r: any) => s + parseFloat(r.totalCost || 0), 0) / historical.length
            : 0;

        // Linear regression projection — slope from last 3 months
        const last3 = historical.slice(-3);
        const n = last3.length;
        const slope = n > 1
            ? (parseFloat(last3[n - 1].totalCost) - parseFloat(last3[0].totalCost)) / (n - 1)
            : 0;
        const lastCost = n > 0 ? parseFloat(last3[n - 1].totalCost) : avgMonthly;

        const projections = [];
        const lastDate = historical.length > 0 ? new Date(historical[historical.length - 1].month) : new Date();
        for (let i = 1; i <= 3; i++) {
            const next = new Date(lastDate);
            next.setMonth(next.getMonth() + i);
            projections.push({
                month: next.toLocaleString('en-US', { month: 'short', year: 'numeric' }),
                projectedCost: Math.max(0, Math.round(lastCost + slope * i)),
                type: 'projected',
            });
        }

        return {
            summary: {
                avgMonthlyCost: `₦${Math.round(avgMonthly).toLocaleString()}`,
                monthsAnalyzed: historical.length,
            },
            rows: [
                ...historical.map((r: any) => ({
                    month: new Date(r.month).toLocaleString('en-US', { month: 'short', year: 'numeric' }),
                    totalCost: `₦${parseFloat(r.totalCost || 0).toLocaleString()}`,
                    transactions: parseInt(r.transactions),
                    type: 'historical',
                })),
                ...projections,
            ],
        };
    }

    private async buildFuelCards(companyId: string, start: Date, end: Date) {
        const cards = await this.cardRepository.find({ where: { companyId } });

        const rows = await Promise.all(cards.map(async card => {
            const spends = await this.transactionRepository.query(`
                SELECT COUNT(*) as txCount, SUM(amount) as totalSpend
                FROM transactions
                WHERE "vehicleId" = $1
                  AND type = 'card_spend'
                  AND "createdAt" BETWEEN $2 AND $3
            `, [card.vehicleId, start, end]);

            return {
                cardReference: card.cardReference || 'N/A',
                status: card.status,
                vehicleId: card.vehicleId || 'Unassigned',
                balance: `₦${parseFloat(card.metadata?.balance || 0).toLocaleString()}`,
                totalSpend: `₦${parseFloat(spends[0]?.totalSpend || 0).toLocaleString()}`,
                transactions: parseInt(spends[0]?.txCount || 0),
            };
        }));

        return {
            summary: {
                totalCards: cards.length,
                activeCards: cards.filter(c => c.status === CardStatus.ACTIVE).length,
            },
            rows,
        };
    }

    private async buildDriverBehaviour(companyId: string, start: Date, end: Date) {
        // 1. Fetch drivers, vehicles, safety incidents, telemetry alarms (excluding ignition noise), and trips
        const [drivers, vehicles, incidents, alarms, trips] = await Promise.all([
            this.vehicleRepository.query(
                `SELECT id, "firstName", "lastName", "isEnrolledInTraining" FROM drivers WHERE "companyId" = $1 ORDER BY "firstName" ASC`,
                [companyId],
            ),
            this.vehicleRepository.find({ where: { companyId } }),
            this.vehicleRepository.query(
                `SELECT si.id, si."driverId", si."vehicleId", si.type, si.severity, si.description, si.timestamp,
                        v."plateNumber", v."assignedDriver"
                 FROM safety_incidents si
                 INNER JOIN vehicles v ON v.id = si."vehicleId"
                 WHERE v."companyId" = $1
                   AND si.timestamp BETWEEN $2 AND $3
                 ORDER BY si.timestamp DESC`,
                [companyId, start, end],
            ),
            this.vehicleRepository.query(
                `SELECT ta.id, ta."vehicleId", ta."alertTypeId", ta."alertTypeName", ta."alarmType",
                        ta."alarmTime", ta.speed, ta.status, v."plateNumber", v."assignedDriver"
                 FROM telemetry_alarms ta
                 INNER JOIN vehicles v ON v.id = ta."vehicleId"
                 WHERE v."companyId" = $1
                   AND ta."alarmTime" BETWEEN $2 AND $3
                   AND COALESCE(ta."alertTypeId", '') NOT IN ('197', '198', '1001', '1002')
                   AND UPPER(COALESCE(ta."alarmType", '')) NOT IN ('ACC_ON', 'ACC_OFF')
                 ORDER BY ta."alarmTime" DESC
                 LIMIT 300`,
                [companyId, start, end],
            ),
            this.tripRepository.query(
                `SELECT t."vehicleId", t."driverName", t.distance, t."fuelConsumption", t."fuelEfficiency", t."idlingDuration", t."maxSpeed"
                 FROM trips t
                 INNER JOIN vehicles v ON v.id = t."vehicleId"
                 WHERE v."companyId" = $1
                   AND t."startTime" BETWEEN $2 AND $3
                   AND t.status = 'completed'`,
                [companyId, start, end],
            ),
        ]);

        // Map driver entities + any vehicle assignedDriver names
        const driverMap = new Map<string, {
            id: string;
            name: string;
            vehiclePlate: string;
            vehicleId: string | null;
            isEnrolled: boolean;
        }>();

        for (const d of drivers) {
            const fullName = `${d.firstName || ''} ${d.lastName === '-' ? '' : (d.lastName || '')}`.trim() || 'Driver';
            const assignedVeh = vehicles.find(v => v.driverId === d.id || (v.assignedDriver && v.assignedDriver.toLowerCase() === fullName.toLowerCase()));
            driverMap.set(fullName.toLowerCase(), {
                id: d.id,
                name: fullName,
                vehiclePlate: assignedVeh?.plateNumber || 'Unassigned',
                vehicleId: assignedVeh?.id || null,
                isEnrolled: Boolean(d.isEnrolledInTraining),
            });
        }

        for (const v of vehicles) {
            const vDriver = (v.assignedDriver || '').trim();
            if (vDriver && vDriver.toLowerCase() !== 'unassigned' && !driverMap.has(vDriver.toLowerCase())) {
                driverMap.set(vDriver.toLowerCase(), {
                    id: v.driverId || v.id,
                    name: vDriver,
                    vehiclePlate: v.plateNumber,
                    vehicleId: v.id,
                    isEnrolled: false,
                });
            }
        }

        const rows = [];
        let totalViolations = 0;
        let totalScoreSum = 0;
        let flaggedCount = 0;

        for (const entry of driverMap.values()) {
            const dIncidents = incidents.filter((inc: any) =>
                inc.driverId === entry.id || (entry.vehicleId && inc.vehicleId === entry.vehicleId)
            );
            const dAlarms = alarms.filter((al: any) =>
                entry.vehicleId && al.vehicleId === entry.vehicleId
            );
            const dTrips = trips.filter((tr: any) =>
                (tr.driverName && tr.driverName.toLowerCase() === entry.name.toLowerCase()) ||
                (entry.vehicleId && tr.vehicleId === entry.vehicleId)
            );

            const overspeeding = dIncidents.filter((i: any) => String(i.type) === 'Speeding').length;
            const harshBraking = dIncidents.filter((i: any) => String(i.type) === 'Harsh Braking').length;
            const harshAcceleration = dIncidents.filter((i: any) => String(i.type) === 'Harsh Acceleration').length;
            const idleViolations = dIncidents.filter((i: any) => String(i.type) === 'Idle Violation').length;
            const deviceTamper = dIncidents.filter((i: any) => String(i.type) === 'Device Tamper').length;
            const fuelTheft = dIncidents.filter((i: any) => String(i.type) === 'Fuel Theft').length;

            const tripDist = dTrips.reduce((s: number, t: any) => s + (parseFloat(t.distance) || 0), 0);
            const tripFuel = dTrips.reduce((s: number, t: any) => s + (parseFloat(t.fuelConsumption) || 0), 0);
            const tripIdleMins = dTrips.reduce((s: number, t: any) => s + (parseInt(t.idlingDuration) || 0), 0) + (idleViolations * 15);
            const peakSpeed = dTrips.reduce((maxS: number, t: any) => Math.max(maxS, parseFloat(t.maxSpeed) || 0), 0);

            const kmPerL = tripFuel > 0 ? (tripDist / tripFuel) : 0;
            const safetyDeductions =
                (overspeeding * 5) +
                (harshBraking * 5) +
                (harshAcceleration * 4) +
                (idleViolations * 3) +
                (deviceTamper * 12) +
                (fuelTheft * 15);
            const safetyScore = Math.max(0, 100 - safetyDeductions);
            const effScore = kmPerL > 0 ? Math.min(100, Math.round((kmPerL / 10) * 100)) : 80;
            const overallScore = Math.round((safetyScore * 0.65) + (effScore * 0.35));

            const rating = overallScore >= 75 ? 'Good' : overallScore >= 50 ? 'Fair' : 'Poor';
            const trainingStatus = entry.isEnrolled ? 'Enrolled' : (overallScore < 75 || safetyDeductions >= 10 ? 'Recommended' : 'Clear');

            const driverViolationCount = overspeeding + harshBraking + harshAcceleration + idleViolations + deviceTamper + fuelTheft;
            totalViolations += driverViolationCount;
            totalScoreSum += overallScore;
            if (overallScore < 75 || driverViolationCount > 0) flaggedCount++;

            rows.push({
                driverName: entry.name,
                assignedVehicle: entry.vehiclePlate,
                tripsCompleted: dTrips.length,
                distanceDrivenKm: tripDist.toFixed(1),
                overspeedingCount: overspeeding,
                harshBrakingCount: harshBraking,
                harshAccelerationCount: harshAcceleration,
                deviceTamperAlarms: deviceTamper,
                fuelTheftAlerts: fuelTheft,
                telemetryAlarms: dAlarms.length,
                idlingMinutes: tripIdleMins,
                peakSpeedKmh: Math.round(peakSpeed),
                fuelConsumedL: tripFuel.toFixed(1),
                fuelEfficiencyKmL: kmPerL > 0 ? `${kmPerL.toFixed(1)} km/L` : 'N/A',
                safetyScore: `${overallScore}/100`,
                rating,
                trainingStatus,
            });
        }

        // Sort lowest score / highest violations first so managers immediately see high-risk drivers
        rows.sort((a, b) => parseInt(a.safetyScore) - parseInt(b.safetyScore));

        // Build unified chronological Alerts & Alarms log (Safety Incidents + Telemetry Alarms)
        const tamperCodes = new Set(['2', '3', '25', '44', '48', '191', '224']);
        const incidentLogs = incidents.map((inc: any) => ({
            timestamp: inc.timestamp ? new Date(inc.timestamp).toISOString() : '',
            vehiclePlate: inc.plateNumber || 'Unknown',
            driver: inc.assignedDriver || 'Unassigned',
            alertType: inc.type || 'Safety Incident',
            severity: inc.severity || 'Medium',
            description: inc.description || inc.type || 'Safety incident recorded',
            source: 'Safety Incident',
        }));

        const alarmLogs = alarms.map((al: any) => {
            const isTamper = tamperCodes.has(String(al.alertTypeId || ''));
            const label = al.alertTypeName || al.alarmType || `Alarm #${al.alertTypeId}`;
            return {
                timestamp: al.alarmTime ? new Date(al.alarmTime).toISOString() : '',
                vehiclePlate: al.plateNumber || 'Unknown',
                driver: al.assignedDriver || 'Unassigned',
                alertType: isTamper ? `Device Tamper (${label})` : label,
                severity: isTamper ? 'Critical' : 'Medium',
                description: `${label}${al.speed ? ` at ${Math.round(Number(al.speed))} km/h` : ''}`,
                source: 'Telemetry Alarm',
            };
        });

        const alertsAndAlarms = [...incidentLogs, ...alarmLogs]
            .sort((a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime())
            .slice(0, 200);

        const totalDeviceTamper = incidents.filter((i: any) => String(i.type) === 'Device Tamper').length;
        const avgScore = rows.length > 0 ? Math.round(totalScoreSum / rows.length) : 0;

        return {
            summary: {
                totalDriversAnalyzed: rows.length,
                averageDriverScore: `${avgScore}/100`,
                totalAlertsAndAlarms: alertsAndAlarms.length,
                deviceTamperAlarms: totalDeviceTamper,
                flaggedForTraining: flaggedCount,
            },
            rows,
            alertsAndAlarms,
        };
    }
}
