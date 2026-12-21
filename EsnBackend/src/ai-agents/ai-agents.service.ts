import {
    BadRequestException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Cron } from '@nestjs/schedule';
import { Between, In, IsNull, LessThan, MoreThanOrEqual, Not, Repository } from 'typeorm';
import Anthropic from '@anthropic-ai/sdk';
import { AiAgentProposal, ProposalSeverity } from './entities/ai-agent-proposal.entity';
import { AiUsageLog } from './entities/ai-usage-log.entity';
import { AiClaudeService } from './ai-claude.service';
import { Company } from '../users/entities/company.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { WorkOrder, WorkOrderStatus, WorkOrderType } from '../fleet/entities/work-order.entity';
import { TelemetryAlarm } from '../fleet/entities/telemetry-alarm.entity';
import { SafetyIncident } from '../fleet/entities/safety-incident.entity';
import { Driver } from '../fleet/entities/driver.entity';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { CardStatus } from '../common/enums/card-status.enum';
import { Trip } from '../trips/entities/trip.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { FuelTransaction } from '../transactions/entities/fuel-transaction.entity';

@Injectable()
export class AiAgentsService {
    private readonly logger = new Logger(AiAgentsService.name);

    constructor(
        @InjectRepository(AiAgentProposal)
        private readonly proposalRepository: Repository<AiAgentProposal>,
        @InjectRepository(AiUsageLog)
        private readonly usageLogRepository: Repository<AiUsageLog>,
        @InjectRepository(Company)
        private readonly companyRepository: Repository<Company>,
        @InjectRepository(Vehicle)
        private readonly vehicleRepository: Repository<Vehicle>,
        @InjectRepository(WorkOrder)
        private readonly workOrderRepository: Repository<WorkOrder>,
        @InjectRepository(TelemetryAlarm)
        private readonly alarmRepository: Repository<TelemetryAlarm>,
        @InjectRepository(SafetyIncident)
        private readonly incidentRepository: Repository<SafetyIncident>,
        @InjectRepository(Driver)
        private readonly driverRepository: Repository<Driver>,
        @InjectRepository(OnafriqCard)
        private readonly cardRepository: Repository<OnafriqCard>,
        @InjectRepository(Trip)
        private readonly tripRepository: Repository<Trip>,
        @InjectRepository(Transaction)
        private readonly transactionRepository: Repository<Transaction>,
        @InjectRepository(FuelTransaction)
        private readonly fuelTransactionRepository: Repository<FuelTransaction>,
        private readonly claudeService: AiClaudeService,
    ) {}

    // =========================================================================
    // APPROVAL QUEUE & ACTIVITY API
    // =========================================================================

    async listProposals(companyId: string, status?: string) {
        const where: any = { companyId };
        if (status && status !== 'ALL') {
            where.status = status;
        }
        return this.proposalRepository.find({
            where,
            order: { createdAt: 'DESC' },
            take: 100,
        });
    }

    async getLatestBriefing(companyId: string) {
        const briefing = await this.proposalRepository.findOne({
            where: { companyId, agentName: 'Daily Ops Briefing' },
            order: { createdAt: 'DESC' },
        });
        return briefing || null;
    }

    async getActivityLog(companyId: string) {
        const [decisions, usageLogs] = await Promise.all([
            this.proposalRepository.find({
                where: { companyId, status: In(['APPROVED', 'DISMISSED', 'EXECUTED']) },
                order: { decidedAt: 'DESC', createdAt: 'DESC' },
                take: 40,
            }),
            this.usageLogRepository.find({
                where: { companyId },
                order: { createdAt: 'DESC' },
                take: 40,
            }),
        ]);
        return { decisions, usageLogs };
    }

    async approveProposal(companyId: string, proposalId: string, userId: string) {
        const proposal = await this.proposalRepository.findOne({
            where: { id: proposalId, companyId },
        });
        if (!proposal) throw new NotFoundException('Proposal not found');
        if (proposal.status !== 'PENDING') {
            throw new BadRequestException(`Proposal is already ${proposal.status}`);
        }

        proposal.status = 'APPROVED';
        proposal.decidedByUserId = userId;
        proposal.decidedAt = new Date();

        let executionResult: any = null;
        const action = proposal.proposedAction;

        if (action && action.type) {
            try {
                executionResult = await this.executeApprovedAction(companyId, action);
                proposal.status = 'EXECUTED';
                proposal.evidence = {
                    ...(proposal.evidence || {}),
                    executionResult,
                };
            } catch (err: any) {
                this.logger.warn(`Action execution note for proposal ${proposalId}: ${err?.message}`);
                proposal.evidence = {
                    ...(proposal.evidence || {}),
                    executionNote: err?.message,
                };
            }
        }

        await this.proposalRepository.save(proposal);
        return { proposal, executionResult };
    }

    async dismissProposal(companyId: string, proposalId: string, userId: string) {
        const proposal = await this.proposalRepository.findOne({
            where: { id: proposalId, companyId },
        });
        if (!proposal) throw new NotFoundException('Proposal not found');
        if (proposal.status !== 'PENDING') {
            throw new BadRequestException(`Proposal is already ${proposal.status}`);
        }

        proposal.status = 'DISMISSED';
        proposal.decidedByUserId = userId;
        proposal.decidedAt = new Date();
        return this.proposalRepository.save(proposal);
    }

    private async executeApprovedAction(companyId: string, action: Record<string, any>) {
        switch (action.type) {
            case 'CREATE_WORK_ORDER': {
                if (!action.vehicleId) return { skipped: 'Missing vehicleId' };
                const wo = this.workOrderRepository.create({
                    companyId,
                    vehicleId: action.vehicleId,
                    type: WorkOrderType.PREVENTIVE,
                    status: WorkOrderStatus.PENDING,
                    title: action.title || 'Scheduled Preventive Maintenance',
                    description: action.description || 'Created via FleetOS AI Maintenance Planner approval.',
                    scheduledDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
                    odometer: action.odometer || undefined,
                });
                const saved = await this.workOrderRepository.save(wo);
                return { workOrderId: saved.id, status: saved.status };
            }
            case 'FREEZE_CARD': {
                if (!action.cardId) return { skipped: 'Missing cardId' };
                await this.cardRepository.update(
                    { id: action.cardId, companyId },
                    { status: CardStatus.LOCKED },
                );
                return { cardId: action.cardId, newStatus: CardStatus.LOCKED };
            }
            case 'DRIVER_COACHING': {
                if (action.driverId) {
                    await this.driverRepository.update(
                        { id: action.driverId, companyId },
                        { isEnrolledInTraining: true },
                    );
                    return { driverId: action.driverId, enrolledInTraining: true };
                }
                return { acknowledged: true };
            }
            default:
                return { acknowledged: true, actionType: action.type };
        }
    }

    private async createUniquePendingProposal(params: {
        companyId: string;
        agentName: string;
        severity: ProposalSeverity;
        title: string;
        summary: string;
        evidence?: Record<string, any>;
        proposedAction?: Record<string, any>;
        dedupeKey?: string;
    }): Promise<AiAgentProposal | null> {
        const recentCutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const existing = await this.proposalRepository.findOne({
            where: {
                companyId: params.companyId,
                agentName: params.agentName,
                title: params.title,
                status: 'PENDING',
                createdAt: MoreThanOrEqual(recentCutoff),
            },
        });
        if (existing) return null;

        const proposal = this.proposalRepository.create({
            companyId: params.companyId,
            agentName: params.agentName,
            severity: params.severity,
            title: params.title,
            summary: params.summary,
            evidence: params.evidence || null,
            proposedAction: params.proposedAction || null,
            status: 'PENDING',
        });
        return this.proposalRepository.save(proposal);
    }

    // =========================================================================
    // A. 6 RULE-BASED AGENTS ($0 AI COST)
    // =========================================================================

    /**
     * Manual trigger for all 6 rule-based agents scoped to a company.
     */
    async runRuleAgentsForCompany(companyId: string) {
        const created = await Promise.all([
            this.runMaintenancePlanner(companyId),
            this.runCameraTriage(companyId),
            this.runCardBalanceWatch(companyId),
            this.runTripComplianceCheck(companyId),
            this.runTrackerHealthCheck(companyId),
            this.runFuelEstimateCheck(companyId),
        ]);
        return {
            proposalsCreated: created.reduce((s, n) => s + n, 0),
        };
    }

    // 1. Maintenance Planner — Daily 05:30 WAT
    @Cron('0 30 5 * * *', { timeZone: 'Africa/Lagos' })
    async runMaintenancePlanner(targetCompanyId?: string): Promise<number> {
        const where: any = targetCompanyId ? { companyId: targetCompanyId } : {};
        const vehicles = await this.vehicleRepository.find({ where });
        let created = 0;

        for (const v of vehicles) {
            if (!v.companyId) continue;
            const interval = v.serviceInterval || 15000;
            const lastOdo = v.lastServiceOdometer || 0;
            const currentOdo = v.currentMileage || 0;
            const nextDue = lastOdo + interval;
            const remainingKm = nextDue - currentOdo;

            if (currentOdo > 0 && remainingKm <= 1000) {
                const overdue = remainingKm <= 0;
                const p = await this.createUniquePendingProposal({
                    companyId: v.companyId,
                    agentName: 'Maintenance Planner',
                    severity: overdue ? 'HIGH' : 'MEDIUM',
                    title: overdue
                        ? `Overdue Service: ${v.plateNumber}`
                        : `Upcoming Service Due: ${v.plateNumber}`,
                    summary: overdue
                        ? `${v.plateNumber} has exceeded its ${interval.toLocaleString()} km service interval by ${Math.abs(Math.round(remainingKm)).toLocaleString()} km (current odometer: ${Math.round(currentOdo).toLocaleString()} km).`
                        : `${v.plateNumber} is ${Math.round(remainingKm).toLocaleString()} km away from its next scheduled service at ${Math.round(nextDue).toLocaleString()} km.`,
                    evidence: {
                        vehicleId: v.id,
                        plateNumber: v.plateNumber,
                        currentOdometer: currentOdo,
                        nextServiceOdometer: nextDue,
                        remainingKm: Math.round(remainingKm),
                    },
                    proposedAction: {
                        type: 'CREATE_WORK_ORDER',
                        vehicleId: v.id,
                        title: overdue
                            ? `Overdue Preventive Service (${v.plateNumber})`
                            : `Scheduled Preventive Service (${v.plateNumber})`,
                        odometer: currentOdo,
                    },
                });
                if (p) created++;
            }
        }
        return created;
    }

    // 2. Camera Triage — Continuous / Hourly scan of DMS & ADAS alarms
    @Cron('0 15 * * * *')
    async runCameraTriage(targetCompanyId?: string): Promise<number> {
        const since = new Date(Date.now() - 2 * 60 * 60 * 1000);
        const dmsTypes = ['140', '143', '148', '151', '154', '160', '204', '205', '207', '208'];

        let scopedVehicleIds: string[] | null = null;
        if (targetCompanyId) {
            const companyVehicles = await this.vehicleRepository.find({
                where: { companyId: targetCompanyId },
                select: ['id'],
            });
            scopedVehicleIds = companyVehicles.map((v) => v.id);
            if (scopedVehicleIds.length === 0) return 0;
        }

        const alarms = await this.alarmRepository.find({
            where: scopedVehicleIds
                ? { alarmTime: MoreThanOrEqual(since), vehicleId: In(scopedVehicleIds) }
                : { alarmTime: MoreThanOrEqual(since) },
            order: { alarmTime: 'DESC' },
            take: 100,
        });

        let created = 0;
        for (const alarm of alarms) {
            if (!alarm.vehicleId) continue;
            const vehicle = await this.vehicleRepository.findOne({ where: { id: alarm.vehicleId } });
            if (!vehicle || !vehicle.companyId) continue;
            if (targetCompanyId && vehicle.companyId !== targetCompanyId) continue;

            const typeStr = String(alarm.alertTypeId || alarm.alarmType || '');
            const nameLower = String(alarm.alertTypeName || '').toLowerCase();
            const isDmsOrAdas =
                dmsTypes.includes(typeStr) ||
                nameLower.includes('distraction') ||
                nameLower.includes('fatigue') ||
                nameLower.includes('phone') ||
                nameLower.includes('smoking') ||
                nameLower.includes('collision');

            if (!isDmsOrAdas) continue;

            const p = await this.createUniquePendingProposal({
                companyId: vehicle.companyId,
                agentName: 'Camera Triage',
                severity: 'HIGH',
                title: `Dashcam Alert (${alarm.alertTypeName || typeStr}): ${vehicle.plateNumber}`,
                summary: `High-priority DMS/ADAS alarm "${alarm.alertTypeName || typeStr}" detected on ${vehicle.plateNumber}. Review dashcam clip before taking driver action.`,
                evidence: {
                    vehicleId: vehicle.id,
                    plateNumber: vehicle.plateNumber,
                    alarmType: alarm.alarmType,
                    alarmName: alarm.alertTypeName,
                    alarmTime: alarm.alarmTime,
                },
                proposedAction: {
                    type: 'REVIEW_CAMERA_CLIP',
                    vehicleId: vehicle.id,
                },
            });
            if (p) created++;
        }
        return created;
    }

    // 3. Card Balance Watch — Daily 07:00 WAT
    @Cron('0 0 7 * * *', { timeZone: 'Africa/Lagos' })
    async runCardBalanceWatch(targetCompanyId?: string): Promise<number> {
        const where: any = targetCompanyId ? { companyId: targetCompanyId } : {};
        const cards = await this.cardRepository.find({ where });
        if (cards.length === 0) return 0;

        const companyIds = [...new Set(cards.map((c) => c.companyId).filter(Boolean))];
        const companies = companyIds.length
            ? await this.companyRepository.find({ where: { id: In(companyIds) } })
            : [];
        const thresholdByCompany = new Map<string, number>(
            companies.map((c) => [c.id, Number(c.lowBalanceThreshold ?? 25000)]),
        );

        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        let created = 0;

        for (const card of cards) {
            if (!card.companyId || card.status !== CardStatus.ACTIVE) continue;
            const bal = card.metadata?.balance != null ? Number(card.metadata.balance) : null;
            if (bal == null || isNaN(bal)) continue;

            const lowThreshold = thresholdByCompany.get(card.companyId) ?? 25000;

            // Estimate daily burn from last 7 days of Onafriq card_spend transactions
            let totalWeekSpend = 0;
            if (card.onafriqAccountId || card.vehicleId) {
                const spendRows = await this.transactionRepository.query(
                    `
                    SELECT COALESCE(SUM(ABS(t.amount)), 0) AS "weekSpend"
                    FROM transactions t
                    WHERE t.type = 'card_spend'
                      AND COALESCE(t."transactionDate"::timestamp, t."createdAt") >= $1
                      AND (
                        ($2::text IS NOT NULL AND t."onafriqAccountId" = $2)
                        OR ($3::text IS NOT NULL AND t."vehicleId" = $3)
                      )
                    `,
                    [sevenDaysAgo, card.onafriqAccountId || null, card.vehicleId || null],
                ).catch(() => []);
                totalWeekSpend = parseFloat(spendRows?.[0]?.weekSpend) || 0;
            }
            const dailyBurn = totalWeekSpend > 0 ? totalWeekSpend / 7 : lowThreshold / 3;
            const daysLeft = dailyBurn > 0 ? bal / dailyBurn : 99;

            if (bal <= lowThreshold || daysLeft <= 3) {
                const recommendedLoad = Math.max(lowThreshold, Math.round((dailyBurn * 7) / 1000) * 1000);
                const p = await this.createUniquePendingProposal({
                    companyId: card.companyId,
                    agentName: 'Card Balance Watch',
                    severity: bal < lowThreshold * 0.4 ? 'HIGH' : 'MEDIUM',
                    title: `Low Card Balance: ${card.cardReference || card.maskedCardNumber || 'Fuel Card'}`,
                    summary: `Card balance is ₦${bal.toLocaleString()} (threshold: ₦${lowThreshold.toLocaleString()}, ~${daysLeft.toFixed(1)} days of fuel runway at ₦${Math.round(dailyBurn).toLocaleString()}/day). Recommend loading ₦${recommendedLoad.toLocaleString()} for the next 7 days.`,
                    evidence: {
                        cardId: card.id,
                        cardReference: card.cardReference,
                        balanceNgn: bal,
                        lowBalanceThresholdNgn: lowThreshold,
                        estimatedDailyBurnNgn: Math.round(dailyBurn),
                        daysRemaining: Number(daysLeft.toFixed(1)),
                    },
                    proposedAction: {
                        type: 'CARD_LOAD',
                        cardId: card.id,
                        recommendedAmountNgn: recommendedLoad,
                    },
                });
                if (p) created++;
            }
        }
        return created;
    }

    // 4. Trip Compliance — Every 30 minutes
    @Cron('0 */30 * * * *')
    async runTripComplianceCheck(targetCompanyId?: string): Promise<number> {
        const where: any = targetCompanyId
            ? { companyId: targetCompanyId, imei: Not(IsNull()) }
            : { imei: Not(IsNull()) };
        const vehicles = await this.vehicleRepository.find({ where });
        let created = 0;

        // Check WAT hour for curfew (22:00 - 05:00 WAT)
        const watHour = Number(
            new Intl.DateTimeFormat('en-GB', {
                timeZone: 'Africa/Lagos',
                hour: '2-digit',
                hour12: false,
            }).format(new Date()),
        );
        const isCurfewHour = watHour >= 22 || watHour < 5;

        for (const v of vehicles) {
            if (!v.companyId) continue;
            const isMoving = (v.currentSpeed || 0) > 10 && v.isOnline;
            if (!isMoving) continue;

            const activeTrip = await this.tripRepository.findOne({
                where: { vehicleId: v.id, endTime: IsNull() },
            });

            if (!activeTrip) {
                const p = await this.createUniquePendingProposal({
                    companyId: v.companyId,
                    agentName: 'Trip Compliance',
                    severity: isCurfewHour ? 'HIGH' : 'MEDIUM',
                    title: isCurfewHour
                        ? `Curfew Movement Alert: ${v.plateNumber}`
                        : `Unscheduled Movement (No Open Trip): ${v.plateNumber}`,
                    summary: `${v.plateNumber} is moving at ${Math.round(v.currentSpeed || 0)} km/h without an active authorized trip${isCurfewHour ? ' during curfew hours' : ''}.`,
                    evidence: {
                        vehicleId: v.id,
                        plateNumber: v.plateNumber,
                        speedKmh: v.currentSpeed,
                        lat: v.lastLatitude,
                        lng: v.lastLongitude,
                        isCurfewHour,
                    },
                    proposedAction: {
                        type: 'TRIP_COMPLIANCE_REVIEW',
                        vehicleId: v.id,
                    },
                });
                if (p) created++;
            }
        }
        return created;
    }

    // 5. Tracker Health — Hourly
    @Cron('0 5 * * * *')
    async runTrackerHealthCheck(targetCompanyId?: string): Promise<number> {
        const where: any = targetCompanyId
            ? { companyId: targetCompanyId, imei: Not(IsNull()) }
            : { imei: Not(IsNull()) };
        const vehicles = await this.vehicleRepository.find({ where });
        const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
        let created = 0;

        for (const v of vehicles) {
            if (!v.companyId) continue;
            const lastSeen = v.lastHeartbeat || v.lastLocationUpdate;
            if (!lastSeen || new Date(lastSeen) < cutoff) {
                const hoursOffline = lastSeen
                    ? Math.round((Date.now() - new Date(lastSeen).getTime()) / (1000 * 60 * 60))
                    : null;
                const p = await this.createUniquePendingProposal({
                    companyId: v.companyId,
                    agentName: 'Tracker Health',
                    severity: hoursOffline && hoursOffline > 72 ? 'HIGH' : 'MEDIUM',
                    title: `Tracker Offline >24h: ${v.plateNumber}`,
                    summary: hoursOffline
                        ? `GPS tracker (${v.imei}) on ${v.plateNumber} has not reported for ${hoursOffline} hours. Recommend field inspection for power/SIM/tamper.`
                        : `GPS tracker (${v.imei}) on ${v.plateNumber} has never reported a heartbeat. Recommend field check.`,
                    evidence: {
                        vehicleId: v.id,
                        plateNumber: v.plateNumber,
                        imei: v.imei,
                        lastSeen,
                        hoursOffline,
                    },
                    proposedAction: {
                        type: 'FIELD_CHECK',
                        vehicleId: v.id,
                    },
                });
                if (p) created++;
            }
        }
        return created;
    }

    // 6. Fuel Estimate Check — Daily 08:00 WAT
    @Cron('0 0 8 * * *', { timeZone: 'Africa/Lagos' })
    async runFuelEstimateCheck(targetCompanyId?: string): Promise<number> {
        const where: any = targetCompanyId
            ? { companyId: targetCompanyId, useVirtualFuelTracking: true }
            : { useVirtualFuelTracking: true };
        const vehicles = await this.vehicleRepository.find({ where });
        let created = 0;

        for (const v of vehicles) {
            if (!v.companyId) continue;
            const pct = v.fuelLevel ?? v.remainingFuelPercentage;
            if (pct != null && pct <= 15) {
                const p = await this.createUniquePendingProposal({
                    companyId: v.companyId,
                    agentName: 'Fuel Estimate Check',
                    severity: 'LOW',
                    title: `Virtual Fuel Low / Calibration Check: ${v.plateNumber}`,
                    summary: `${v.plateNumber} virtual fuel estimate is at ${Number(pct).toFixed(1)}% (${Number(v.remainingFuel || 0).toFixed(1)} L). Confirm whether a cash refuel occurred or calibrate from dashboard.`,
                    evidence: {
                        vehicleId: v.id,
                        plateNumber: v.plateNumber,
                        fuelLevelPct: pct,
                        remainingFuelL: v.remainingFuel,
                        fuelBaseline: v.fuelBaseline,
                    },
                    proposedAction: {
                        type: 'FUEL_CALIBRATION',
                        vehicleId: v.id,
                    },
                });
                if (p) created++;
            }
        }
        return created;
    }

    // =========================================================================
    // B. 5 CLAUDE-POWERED AGENTS (METERED AGAINST AI CREDITS / BYOK)
    // =========================================================================

    // 7. Fuel Monitor (Haiku FAST) — called when fraud rule fires
    async generateFuelMonitorExplanation(params: {
        companyId: string;
        plateNumber: string;
        amountNgn: number;
        reason: string;
        vehicleId: string;
        cardId?: string;
    }) {
        let summary = params.reason;
        try {
            const res = await this.claudeService.generateText({
                companyId: params.companyId,
                agentName: 'Fuel Monitor',
                tier: 'FAST',
                systemPrompt:
                    'You are FleetOS Fuel Monitor. Write a concise 2-sentence plain-English explanation of a suspect fuel card transaction for a fleet manager. Include only facts provided.',
                userPrompt: `Vehicle: ${params.plateNumber}\nAmount: NGN ${params.amountNgn}\nDetection Reason: ${params.reason}`,
            });
            summary = res.text || summary;
        } catch (err: any) {
            // Rule-based continuity ($0): still queue the proposal even if AI credits are 0
            this.logger.warn(`Fuel Monitor Claude fallback for ${params.plateNumber}: ${err?.message}`);
        }

        return this.createUniquePendingProposal({
            companyId: params.companyId,
            agentName: 'Fuel Monitor',
            severity: 'HIGH',
            title: `Suspect Refuel Alert: ${params.plateNumber}`,
            summary,
            evidence: {
                vehicleId: params.vehicleId,
                plateNumber: params.plateNumber,
                amountNgn: params.amountNgn,
                ruleReason: params.reason,
            },
            proposedAction: params.cardId
                ? { type: 'FREEZE_CARD', cardId: params.cardId, vehicleId: params.vehicleId }
                : { type: 'FLAG_DRIVER', vehicleId: params.vehicleId },
        });
    }

    // 8. Reconciliation Assistant (Haiku FAST) — Daily 01:15 WAT
    @Cron('0 15 1 * * *', { timeZone: 'Africa/Lagos' })
    async runReconciliationAssistant(targetCompanyId?: string): Promise<number> {
        const companies = targetCompanyId
            ? await this.companyRepository.find({ where: { id: targetCompanyId } })
            : await this.companyRepository.find();
        let created = 0;

        const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
        for (const company of companies) {
            const companyVehicles = await this.vehicleRepository.find({
                where: { companyId: company.id },
                select: ['id', 'plateNumber'],
            });
            const vIds = companyVehicles.map((v) => v.id);
            if (vIds.length === 0) continue;

            const companyFlagged = await this.fuelTransactionRepository.find({
                where: {
                    vehicleId: In(vIds),
                    createdAt: MoreThanOrEqual(yesterday),
                    isLegitimate: false,
                },
                take: 25,
            });

            if (companyFlagged.length === 0) continue;

            const totalVarianceNgn = companyFlagged.reduce(
                (s, t) => s + Math.abs(Number(t.rawPayload?.amount || t.rawPayload?.baseAmount || t.rawPayload?.totalAmount || 0)),
                0,
            );
            let summary = `${companyFlagged.length} flagged fuel transaction(s) totaling ₦${totalVarianceNgn.toLocaleString()} require reconciliation.`;

            try {
                const res = await this.claudeService.generateText({
                    companyId: company.id,
                    agentName: 'Reconciliation Assistant',
                    tier: 'FAST',
                    systemPrompt:
                        'You are FleetOS Reconciliation Assistant. Summarize the transaction variance in 2-3 crisp sentences and suggest the reconciliation step.',
                    userPrompt: `Company: ${company.legalName}\nFlagged Count: ${companyFlagged.length}\nTotal Amount NGN: ${totalVarianceNgn}`,
                });
                summary = res.text || summary;
            } catch (err: any) {
                this.logger.warn(`Reconciliation Claude skipped for ${company.legalName}: ${err?.message}`);
            }

            const p = await this.createUniquePendingProposal({
                companyId: company.id,
                agentName: 'Reconciliation Assistant',
                severity: 'MEDIUM',
                title: `Daily Card Reconciliation Variance (${companyFlagged.length} item${companyFlagged.length > 1 ? 's' : ''})`,
                summary,
                evidence: {
                    flaggedCount: companyFlagged.length,
                    totalVarianceNgn,
                },
                proposedAction: { type: 'RECONCILE_TRANSACTIONS' },
            });
            if (p) created++;
        }
        return created;
    }

    // 9. Driver Coach (Haiku FAST) — Weekly Monday 07:00 WAT
    @Cron('0 0 7 * * 1', { timeZone: 'Africa/Lagos' })
    async runDriverCoach(targetCompanyId?: string): Promise<number> {
        const companies = targetCompanyId
            ? await this.companyRepository.find({ where: { id: targetCompanyId } })
            : await this.companyRepository.find();
        let created = 0;

        const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
        for (const company of companies) {
            const vehicles = await this.vehicleRepository.find({
                where: { companyId: company.id },
                select: ['id', 'plateNumber', 'assignedDriver'],
            });
            if (vehicles.length === 0) continue;
            const vIds = vehicles.map((v) => v.id);

            const incidents = await this.incidentRepository.find({
                where: { vehicleId: In(vIds), timestamp: MoreThanOrEqual(weekAgo) },
                order: { timestamp: 'DESC' },
                take: 30,
            });
            if (incidents.length === 0) continue;

            // Group by vehicleId
            const counts: Record<string, number> = {};
            for (const inc of incidents) {
                counts[inc.vehicleId] = (counts[inc.vehicleId] || 0) + 1;
            }
            const topVehicleId = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0];
            const topVehicle = vehicles.find((v) => v.id === topVehicleId);
            if (!topVehicle) continue;

            const count = counts[topVehicleId];
            let summary = `${topVehicle.assignedDriver || topVehicle.plateNumber} recorded ${count} safety incident(s) over the past 7 days. Recommend enrolling in targeted safety coaching.`;

            try {
                const res = await this.claudeService.generateText({
                    companyId: company.id,
                    agentName: 'Driver Coach',
                    tier: 'FAST',
                    systemPrompt:
                        'You are FleetOS Driver Coach. Convert weekly safety incident counts into a constructive 2-sentence coaching recommendation.',
                    userPrompt: `Vehicle: ${topVehicle.plateNumber}\nDriver: ${topVehicle.assignedDriver || 'Assigned Driver'}\nIncidents (7d): ${count}\nTypes: ${incidents.slice(0, 5).map((i) => i.type).join(', ')}`,
                });
                summary = res.text || summary;
            } catch (err: any) {
                this.logger.warn(`Driver Coach Claude skipped for ${company.legalName}: ${err?.message}`);
            }

            const p = await this.createUniquePendingProposal({
                companyId: company.id,
                agentName: 'Driver Coach',
                severity: count >= 5 ? 'HIGH' : 'MEDIUM',
                title: `Weekly Coaching Note: ${topVehicle.assignedDriver || topVehicle.plateNumber}`,
                summary,
                evidence: {
                    vehicleId: topVehicle.id,
                    plateNumber: topVehicle.plateNumber,
                    incidentCount7d: count,
                },
                proposedAction: {
                    type: 'DRIVER_COACHING',
                    vehicleId: topVehicle.id,
                    driverId: incidents.find((i) => i.vehicleId === topVehicle.id)?.driverId || null,
                },
            });
            if (p) created++;
        }
        return created;
    }

    // 10. Daily Ops Briefing (Sonnet SMART) — Daily 06:00 WAT (also callable on-demand)
    @Cron('0 0 6 * * *', { timeZone: 'Africa/Lagos' })
    async runDailyOpsBriefingCron(): Promise<void> {
        const companies = await this.companyRepository.find();
        for (const c of companies) {
            await this.generateDailyOpsBriefing(c.id).catch((err) =>
                this.logger.warn(`Daily briefing skipped for ${c.legalName}: ${err?.message}`),
            );
        }
    }

    async generateDailyOpsBriefing(companyId: string, userId?: string) {
        const company = await this.companyRepository.findOne({ where: { id: companyId } });
        if (!company) throw new NotFoundException('Company not found');

        const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
        const vehicles = await this.vehicleRepository.find({ where: { companyId } });
        const vIds = vehicles.map((v) => v.id);

        const [trips, incidents, pendingProposals] = await Promise.all([
            vIds.length
                ? this.tripRepository.find({ where: { vehicleId: In(vIds), startTime: MoreThanOrEqual(since) } })
                : Promise.resolve([]),
            vIds.length
                ? this.incidentRepository.find({ where: { vehicleId: In(vIds), timestamp: MoreThanOrEqual(since) } })
                : Promise.resolve([]),
            this.proposalRepository.count({ where: { companyId, status: 'PENDING' } }),
        ]);

        const onlineCount = vehicles.filter((v) => v.isOnline).length;
        const totalDistanceKm = trips.reduce((s, t) => s + (Number(t.distance) || 0), 0);
        const totalFuelL = trips.reduce((s, t) => s + (Number(t.fuelConsumption) || 0), 0);

        const res = await this.claudeService.generateText({
            companyId,
            userId,
            agentName: 'Daily Ops Briefing',
            tier: 'SMART',
            maxTokens: 700,
            systemPrompt:
                'You are FleetOS Executive Ops Advisor. Write a crisp, scannable overnight executive briefing (bullet points: Fleet Readiness, Trips & Fuel, Safety & Alerts, Recommended Focus) using ONLY the metrics provided.',
            userPrompt: [
                `Company: ${company.legalName}`,
                `Total Vehicles: ${vehicles.length} (${onlineCount} online)`,
                `Last 24h Trips: ${trips.length}, Distance: ${totalDistanceKm.toFixed(1)} km, Fuel Used: ${totalFuelL.toFixed(1)} L`,
                `Last 24h Safety Incidents: ${incidents.length}`,
                `Pending AI Approval Queue Items: ${pendingProposals}`,
            ].join('\n'),
        });

        const proposal = this.proposalRepository.create({
            companyId,
            agentName: 'Daily Ops Briefing',
            severity: 'LOW',
            title: `Daily Ops Briefing — ${new Date().toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos' })}`,
            summary: res.text,
            evidence: {
                totalVehicles: vehicles.length,
                onlineVehicles: onlineCount,
                trips24h: trips.length,
                distanceKm24h: Number(totalDistanceKm.toFixed(1)),
                fuelUsedL24h: Number(totalFuelL.toFixed(1)),
                incidents24h: incidents.length,
                creditsDeducted: res.creditsDeducted,
                usedByok: res.usedByok,
            },
            proposedAction: null,
            status: 'EXECUTED',
            decidedAt: new Date(),
        });
        return this.proposalRepository.save(proposal);
    }

    // 11. Monthly Report Writer (Sonnet SMART) — Monthly 1st at 06:30 WAT
    @Cron('0 30 6 1 * *', { timeZone: 'Africa/Lagos' })
    async runMonthlyReportWriter(targetCompanyId?: string): Promise<number> {
        const companies = targetCompanyId
            ? await this.companyRepository.find({ where: { id: targetCompanyId } })
            : await this.companyRepository.find();
        let created = 0;

        const now = new Date();
        const monthAgo = new Date(now.getFullYear(), now.getMonth() - 1, now.getDate());

        for (const company of companies) {
            const vehicles = await this.vehicleRepository.find({ where: { companyId: company.id } });
            const vIds = vehicles.map((v) => v.id);
            const trips = vIds.length
                ? await this.tripRepository.find({
                    where: { vehicleId: In(vIds), startTime: Between(monthAgo, now) },
                })
                : [];

            const totalDistanceKm = trips.reduce((s, t) => s + (Number(t.distance) || 0), 0);
            const totalFuelL = trips.reduce((s, t) => s + (Number(t.fuelConsumption) || 0), 0);

            try {
                const res = await this.claudeService.generateText({
                    companyId: company.id,
                    agentName: 'Monthly Report Writer',
                    tier: 'SMART',
                    maxTokens: 900,
                    systemPrompt:
                        'You are FleetOS Monthly Report Writer. Write a concise executive monthly performance narrative suitable for a PDF fleet report.',
                    userPrompt: `Company: ${company.legalName}\nFleet Size: ${vehicles.length}\nMonthly Trips: ${trips.length}\nTotal Distance: ${totalDistanceKm.toFixed(1)} km\nTotal Fuel Used: ${totalFuelL.toFixed(1)} L`,
                });

                const p = await this.createUniquePendingProposal({
                    companyId: company.id,
                    agentName: 'Monthly Report Writer',
                    severity: 'LOW',
                    title: `Monthly Executive Report Draft (${now.toLocaleString('en-US', { month: 'long', year: 'numeric' })})`,
                    summary: res.text,
                    evidence: {
                        fleetSize: vehicles.length,
                        tripsCount: trips.length,
                        totalDistanceKm: Number(totalDistanceKm.toFixed(1)),
                        totalFuelL: Number(totalFuelL.toFixed(1)),
                    },
                    proposedAction: { type: 'REPORT_EXPORT' },
                });
                if (p) created++;
            } catch (err: any) {
                this.logger.warn(`Monthly Report Writer skipped for ${company.legalName}: ${err?.message}`);
            }
        }
        return created;
    }

    // =========================================================================
    // + ASK YOUR FLEET (ON-DEMAND Q&A WITH READ-ONLY TENANT-SCOPED TOOLS)
    // =========================================================================

    async askYourFleet(params: {
        companyId: string;
        userId: string;
        userRegion?: string | null;
        question: string;
    }) {
        if (!params.question || !params.question.trim()) {
            throw new BadRequestException('Question cannot be empty');
        }

        const tools: Anthropic.Tool[] = [
            {
                name: 'get_fleet_vehicles',
                description:
                    'Returns summary of vehicles in the company fleet (plateNumber, make, model, isOnline, currentOdometerKm, fuelLevel, remainingFuel, tankCapacity, currentFuelConsumption, useVirtualFuelTracking).',
                input_schema: { type: 'object', properties: {}, required: [] },
            },
            {
                name: 'get_fuel_cards',
                description:
                    'Returns fuel cards for the company (cardReference, maskedCardNumber, vehiclePlate, status, balanceNgn, lowBalanceThresholdNgn, isLowBalance).',
                input_schema: { type: 'object', properties: {}, required: [] },
            },
            {
                name: 'get_recent_transactions',
                description:
                    'Returns recent fuel card transactions (transactionDate, type, amountNgn, merchantName, vehiclePlate, runningBalanceNgn, status).',
                input_schema: {
                    type: 'object',
                    properties: { limit: { type: 'number', description: 'Max rows (default 15, max 30)' } },
                },
            },
            {
                name: 'get_recent_trips',
                description: 'Returns recent trips (plateNumber, startTime, endTime, distanceKm, fuelConsumptionL, status).',
                input_schema: {
                    type: 'object',
                    properties: { limit: { type: 'number', description: 'Max rows (default 15, max 30)' } },
                },
            },
            {
                name: 'get_recent_safety_incidents',
                description: 'Returns recent safety incidents (type, severity, timestamp, description).',
                input_schema: {
                    type: 'object',
                    properties: { limit: { type: 'number', description: 'Max rows (default 15, max 30)' } },
                },
            },
            {
                name: 'get_maintenance_work_orders',
                description: 'Returns maintenance work orders (title, type, status, scheduledDate, cost).',
                input_schema: {
                    type: 'object',
                    properties: { limit: { type: 'number', description: 'Max rows (default 15, max 30)' } },
                },
            },
        ];

        const executeTool = async (name: string, input: Record<string, any>) => {
            const limit = Math.min(30, Math.max(1, Number(input?.limit || 15)));
            const vehicleWhere: any = { companyId: params.companyId };
            if (params.userRegion) {
                vehicleWhere.department = params.userRegion;
            }
            const vehicles = await this.vehicleRepository.find({ where: vehicleWhere });
            const vIds = vehicles.map((v) => v.id);
            const plateMap = new Map(vehicles.map((v) => [v.id, v.plateNumber]));

            if (name === 'get_fleet_vehicles') {
                return vehicles.map((v) => ({
                    plateNumber: v.plateNumber,
                    make: v.make,
                    model: v.model,
                    department: v.department,
                    isOnline: v.isOnline,
                    currentOdometerKm: v.currentMileage,
                    fuelLevelPct: v.imei ? v.fuelLevel : null,
                    remainingFuelL: v.imei ? v.remainingFuel : null,
                    tankCapacityL: v.tankCapacity || 70,
                    currentFuelConsumption: v.currentFuelConsumption,
                    useVirtualFuelTracking: v.useVirtualFuelTracking,
                }));
            }

            if (name === 'get_fuel_cards') {
                const [cards, company] = await Promise.all([
                    this.cardRepository.find({ where: { companyId: params.companyId } }),
                    this.companyRepository.findOne({ where: { id: params.companyId } }),
                ]);
                const lowThreshold = Number(company?.lowBalanceThreshold ?? 25000);
                return cards.map((c) => {
                    const bal = c.metadata?.balance != null ? Number(c.metadata.balance) : null;
                    return {
                        cardReference: c.cardReference,
                        maskedCardNumber: c.maskedCardNumber,
                        vehiclePlate: c.vehicleId ? plateMap.get(c.vehicleId) || 'Unassigned' : 'Unassigned',
                        status: c.status,
                        balanceNgn: bal,
                        lowBalanceThresholdNgn: lowThreshold,
                        isLowBalance: bal != null && bal <= lowThreshold,
                    };
                });
            }

            if (name === 'get_recent_transactions') {
                const rows = await this.transactionRepository.query(
                    `
                    SELECT
                        COALESCE(t."transactionDate"::text, TO_CHAR(t."createdAt", 'YYYY-MM-DD')) AS "txDate",
                        t.type,
                        ABS(t.amount) AS "amount",
                        t."merchantName",
                        t."runningBalance",
                        t.status,
                        v."plateNumber"
                    FROM transactions t
                    INNER JOIN users u ON u.id = t."userId"
                    LEFT JOIN vehicles v ON v.id = t."vehicleId"::uuid
                    WHERE u."companyId" = $1
                    ORDER BY COALESCE(t."transactionDate"::timestamp, t."createdAt") DESC, t."createdAt" DESC
                    LIMIT $2
                    `,
                    [params.companyId, limit],
                );
                return rows.map((r: any) => ({
                    transactionDate: r.txDate,
                    type: r.type,
                    amountNgn: parseFloat(r.amount) || 0,
                    merchantName: r.merchantName || null,
                    vehiclePlate: r.plateNumber || 'Unassigned',
                    runningBalanceNgn: r.runningBalance != null ? parseFloat(r.runningBalance) : null,
                    status: r.status,
                }));
            }

            if (vIds.length === 0) return [];

            if (name === 'get_recent_trips') {
                const trips = await this.tripRepository.find({
                    where: { vehicleId: In(vIds) },
                    order: { startTime: 'DESC' },
                    take: limit,
                });
                return trips.map((t) => ({
                    plateNumber: plateMap.get(t.vehicleId) || 'Unknown',
                    startTime: t.startTime,
                    endTime: t.endTime,
                    distanceKm: t.distance,
                    fuelConsumptionL: t.fuelConsumption,
                    status: t.status,
                }));
            }

            if (name === 'get_recent_safety_incidents') {
                const incidents = await this.incidentRepository.find({
                    where: { vehicleId: In(vIds) },
                    order: { timestamp: 'DESC' },
                    take: limit,
                });
                return incidents.map((i) => ({
                    plateNumber: plateMap.get(i.vehicleId) || 'Unknown',
                    type: i.type,
                    severity: i.severity,
                    timestamp: i.timestamp,
                    description: i.description,
                }));
            }

            if (name === 'get_maintenance_work_orders') {
                const orders = await this.workOrderRepository.find({
                    where: { companyId: params.companyId, vehicleId: In(vIds) },
                    order: { createdAt: 'DESC' },
                    take: limit,
                });
                return orders.map((o) => ({
                    plateNumber: plateMap.get(o.vehicleId) || 'Unknown',
                    title: o.title,
                    type: o.type,
                    status: o.status,
                    scheduledDate: o.scheduledDate,
                    costNgn: o.cost,
                }));
            }

            return { error: `Unknown tool: ${name}` };
        };

        return this.claudeService.runWithTools({
            companyId: params.companyId,
            userId: params.userId,
            question: params.question.trim(),
            systemPrompt:
                'You are FleetOS "Ask Your Fleet" assistant. Answer the fleet manager\'s question concisely and accurately using ONLY the read-only tools provided. Never fabricate numbers or vehicle plates. Respect NDPA data minimization.',
            tools,
            executeTool,
        });
    }
}
