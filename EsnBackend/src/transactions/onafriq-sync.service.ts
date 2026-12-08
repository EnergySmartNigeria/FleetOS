import { Injectable, Logger, Inject, Optional } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Not, IsNull } from 'typeorm';
import { Transaction } from './entities/transaction.entity';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { OnafriqService } from '../onafriq/onafriq.service';
import { TransactionType } from '../common/enums/transaction-type.enum';
import { TransactionStatus } from '../common/enums/transaction-status.enum';
import { User } from '../users/entities/user.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { JimiClient } from '../common/clients/jimi.client';
import { FuelTransaction } from './entities/fuel-transaction.entity';

import { FuelFraudService } from '../fleet/fuel-fraud.service';
import { convertOnafriqToWat } from '../common/utils/onafriq-time.util';

@Injectable()
export class OnafriqSyncService {
    private readonly logger = new Logger(OnafriqSyncService.name);

    constructor(
        @InjectRepository(Transaction)
        private readonly transactionRepository: Repository<Transaction>,
        @InjectRepository(OnafriqCard)
        private readonly cardRepository: Repository<OnafriqCard>,
        @InjectRepository(User)
        private readonly userRepository: Repository<User>,
        @InjectRepository(Vehicle)
        private readonly vehicleRepository: Repository<Vehicle>,
        @InjectRepository(FuelTransaction)
        private readonly fuelTransactionRepository: Repository<FuelTransaction>,
        private readonly onafriqService: OnafriqService,
        private readonly jimiClient: JimiClient,
        private readonly fuelFraudService: FuelFraudService,
        @Optional() @Inject(CACHE_MANAGER) private readonly cacheManager?: Cache,
    ) { }

    private isSyncing = false;

    /**
     * Background task to sync transactions for all active Onafriq cards.
     * Runs every 10 minutes (Staggered at :01).
     */
    @Cron('0 1,11,21,31,41,51 * * * *')
    async handleCron() {
        if (this.isSyncing) {
            this.logger.debug('Previous sync is still running. Skipping this cycle.');
            return;
        }

        this.logger.log('Starting staggered Onafriq transaction sync...');
        this.isSyncing = true;
        
        try {
            await this.syncAllCards();
        } catch (error) {
            this.logger.error(`Scheduled sync failed: ${error.message}`);
        } finally {
            this.isSyncing = false;
        }
    }

    /**
     * Formats a date for Onafriq API (DD-MMM-YYYY)
     */
    private formatDate(date: Date): string {
        const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
        const d = date.getDate().toString().padStart(2, '0');
        const m = months[date.getMonth()];
        const y = date.getFullYear();
        return `${d}-${m}-${y}`;
    }

    private isValidNumericAccountId(accountId?: string | null): boolean {
        return typeof accountId === 'string' && /^\d+$/.test(accountId.trim());
    }

    /**
     * Syncs transactions for all cards sequentially with a delay to respect rate limits (6 req/min).
     */
    async syncAllCards() {
        const allCards = await this.cardRepository
            .createQueryBuilder('card')
            .where('card.onafriqAccountId IS NOT NULL')
            .orderBy('CASE WHEN card.vehicleId IS NOT NULL THEN 0 ELSE 1 END', 'ASC')
            .addOrderBy('card.lastSyncAt', 'ASC', 'NULLS FIRST')
            .getMany();

        if (!allCards || allCards.length === 0) {
            this.logger.log('No cards found for synchronization.');
            return;
        }

        const cards: OnafriqCard[] = [];
        const invalidCards: OnafriqCard[] = [];
        for (const c of allCards) {
            if (this.isValidNumericAccountId(c.onafriqAccountId)) {
                cards.push(c);
            } else {
                invalidCards.push(c);
            }
        }

        if (invalidCards.length > 0) {
            this.logger.warn(
                `Skipping ${invalidCards.length} card(s) with non-numeric onafriqAccountId: ${invalidCards
                    .slice(0, 10)
                    .map((c) => c.onafriqAccountId)
                    .join(', ')}`,
            );
            for (const bad of invalidCards) {
                const skipMsg = 'SKIPPED: Invalid non-numeric AccountId';
                if (bad.lastSyncStatus !== skipMsg) {
                    await this.cardRepository.update(bad.id, { lastSyncStatus: skipMsg }).catch(() => {});
                }
            }
        }

        if (cards.length === 0) {
            this.logger.log('No valid numeric cards found for synchronization.');
            return;
        }

        this.logger.log(`Found ${cards.length} valid cards to sync (stalest vehicle-linked cards first). Processing sequentially...`);

        for (let i = 0; i < cards.length; i++) {
            const card = cards[i];
            
            // Wait 10.5 seconds between requests to stay safely under 6 requests/minute
            if (i > 0) {
                this.logger.debug(`Waiting 10.5s before next card sync (respecting strict 6 req/m limits)...`);
                await new Promise(resolve => setTimeout(resolve, 10500));
            }

            await this.syncCardTransactions(card);
        }

        this.logger.log(`✅ All ${cards.length} cards processed sequentially.`);
    }

    /**
     * Syncs transactions for a specific card
     */
    async syncCardTransactions(card: OnafriqCard) {
        if (!this.isValidNumericAccountId(card.onafriqAccountId)) {
            this.logger.warn(`Skipping sync for card ${card.cardReference}: invalid non-numeric onafriqAccountId "${card.onafriqAccountId}"`);
            return;
        }

        try {
            // Onafriq requires StartDate and EndDate in DD-MMM-YYYY format
            const today = new Date();
            const lastMonth = new Date();
            lastMonth.setMonth(today.getMonth() - 1);

            const query = {
                StartDate: this.formatDate(lastMonth),
                EndDate: this.formatDate(today),
                ExtendedData: true,
                NumberOfTrans: 100,
            };

            // 1. Fetch from Onafriq
            const history = await this.onafriqService.getTransactionHistory(card.onafriqAccountId, query);
            const activities = history.transactionActivities || [];

            // RECONCILE: If no transactions, or once an hour, fetch official card balance to catch external portal adjustments
            const isTopOfHour = today.getMinutes() < 11; // Approx check during the first sync of the hour
            if (activities.length === 0 || isTopOfHour) {
                this.logger.debug(`Reconciling balance for card ${card.cardReference} (Reason: ${activities.length === 0 ? 'No activities' : 'Periodic check'})`);
                await this.onafriqService.getCardBalance(card.onafriqAccountId).catch(e => 
                    this.logger.warn(`Failed to reconcile balance for card ${card.cardReference}: ${e.message}`)
                );
            }

            if (activities.length > 0) {
                // 2. Find a user to associate with the transaction
                let userId: string | null = card.userId || null;

                // Fallback: company's primary user (for cards requested before the auto-link update)
                if (!userId && card.companyId) {
                    const companyUser = await this.userRepository.findOne({
                        where: { companyId: card.companyId },
                        order: { createdAt: 'ASC' },
                    });
                    userId = companyUser?.id || null;
                }

                if (!userId) {
                    this.logger.warn(`Skipping sync for card ${card.cardReference}: No user associated.`);
                    // ⚠️  Use targeted update — never save() the full entity here as it could
                    // overwrite vehicleId with a stale null value loaded at the start of the loop.
                    await this.cardRepository.update(card.id, { lastSyncStatus: 'SKIPPED: Missing User' });
                    return;
                }

                // 3. Map and Update Linked Vehicles
                const transactions = [];
                for (const activity of activities) {
                    const onafriqTxId = activity.transactionId.toString();

                    // 3.1 Determine Transaction Type
                    let transactionType = TransactionType.CARD_SPEND;
                    const isMerchantPayment = !!(activity.extendedInformation?.mccCode && activity.extendedInformation.mccCode > 0);
                    const isLoadDescription = activity.transactionDesc?.toLowerCase().includes('load') ||
                        activity.transactionDesc?.toLowerCase().includes('transfer');

                    if (!isMerchantPayment && isLoadDescription) {
                        transactionType = TransactionType.CARD_LOAD;
                    }

                    // 3.2 Convert Onafriq UTC-5 / 24h timestamp to Nigeria WAT (UTC+1)
                    const watDateTime = convertOnafriqToWat(
                        activity.transactionDate,
                        activity.transactionTimeHH24,
                        activity.transactionTime,
                    );

                    // 3.3 Initialize the Transaction Entity
                    const transactionEntity = this.transactionRepository.create({
                        reference: onafriqTxId,
                        onafriqTransactionId: onafriqTxId,
                        onafriqAccountId: card.onafriqAccountId,
                        userId,
                        vehicleId: card.vehicleId,
                        amount: activity.baseAmount,
                        fee: activity.fee || 0,
                        totalAmount: activity.totalAmount || activity.baseAmount,
                        runningBalance: activity.runningBalance || 0,
                        transactionDate: watDateTime?.transactionDate || activity.transactionDate,
                        transactionTime: watDateTime?.transactionTime || activity.transactionTimeHH24 || activity.transactionTime,
                        merchantName: activity.extendedInformation?.merchantName || 'N/A',
                        description: activity.transactionDesc,
                        type: transactionType,
                        status: TransactionStatus.COMPLETED,
                        currency: 'NGN',
                        metadata: { onafriqData: activity },
                    });

                    // --- REAL-TIME VEHICLE UPDATE & FRAUD DETECTION DURING SYNC ---
                    let verificationResult = { isLegitimate: true, reason: 'N/A (Card Load)' };

                    if (transactionType === TransactionType.CARD_SPEND && card.vehicleId) {
                        try {
                            const existingTx = await this.transactionRepository.findOne({
                                where: { onafriqTransactionId: onafriqTxId },
                                select: ['id'],
                            });
                            if (!existingTx) {
                                const vehicle = await this.vehicleRepository.findOne({ where: { id: card.vehicleId } });
                                if (vehicle) {
                                    let obdData: any[] = [];
                                    if (vehicle.imei) {
                                        const [locationData, obdRes] = await Promise.all([
                                            this.jimiClient.getLocation(vehicle.imei).catch(() => []),
                                            this.jimiClient.getObdData(vehicle.imei).catch(() => []),
                                        ]);
                                        obdData = Array.isArray(obdRes) ? obdRes : [];

                                        if (locationData && Array.isArray(locationData) && locationData.length > 0) {
                                            vehicle.lastLatitude = parseFloat(locationData[0].lat);
                                            vehicle.lastLongitude = parseFloat(locationData[0].lng);
                                            vehicle.lastLocationUpdate = new Date();
                                        }
                                        if (obdData.length > 0) {
                                            const data = obdData[0];
                                            const rawDeviceMileage = data.odometerReading != null
                                                ? parseFloat(data.odometerReading)
                                                : (data.totalMileage != null ? parseFloat(data.totalMileage) / 1000 : null);

                                            if (rawDeviceMileage != null && !isNaN(rawDeviceMileage)) {
                                                if (vehicle.initialDeviceMileage === null || vehicle.initialDeviceMileage === undefined) {
                                                    vehicle.initialDeviceMileage = rawDeviceMileage;
                                                }
                                                const mileageOffset = rawDeviceMileage - (vehicle.initialDeviceMileage || 0);
                                                vehicle.currentMileage = (vehicle.baseOdometer || 0) + mileageOffset;
                                            }
                                            if (data.batteryVoltage !== undefined) vehicle.batteryVoltage = parseFloat(data.batteryVoltage);
                                        }
                                    }

                                    await this.onafriqService.applyFuelUpdateOnSpend(
                                        vehicle,
                                        obdData[0],
                                        Math.abs(Number(activity.baseAmount || activity.totalAmount || 0)),
                                        true,
                                        'Card Sync Top-Up',
                                        watDateTime?.utcDate,
                                    );

                                    await this.vehicleRepository.save(vehicle);
                                    if (vehicle.companyId && this.cacheManager) {
                                        await this.cacheManager.del(`fleet_summary_${vehicle.companyId}`).catch(() => {});
                                    }

                                    // Perform Fraud Verification
                                    verificationResult = await this.fuelFraudService.verifyTransaction(transactionEntity, vehicle);

                                    await this.fuelTransactionRepository.upsert({
                                        onafriqTransactionId: onafriqTxId,
                                        vehicleId: card.vehicleId,
                                        mileageAtTransaction: vehicle.currentMileage,
                                        latitudeAtTransaction: vehicle.lastLatitude,
                                        longitudeAtTransaction: vehicle.lastLongitude,
                                        isLegitimate: verificationResult.isLegitimate,
                                        verificationNotes: verificationResult.reason
                                    }, ['onafriqTransactionId']);
                                }
                            }
                        } catch (err) {
                            this.logger.error(`❌ Failed to process fraud detection during sync: ${err.message}`);
                        }
                    }

                    transactions.push(transactionEntity);
                }

                await this.transactionRepository.upsert(transactions, ['onafriqTransactionId']);

                // 4. Update Card balance from synced transactions
                const sortedActivities = [...activities].sort((a, b) => {
                    const timeA = convertOnafriqToWat(a.transactionDate, a.transactionTimeHH24, a.transactionTime)?.utcDate.getTime() ?? 0;
                    const timeB = convertOnafriqToWat(b.transactionDate, b.transactionTimeHH24, b.transactionTime)?.utcDate.getTime() ?? 0;
                    return timeB - timeA;
                });
                const latestActivity = sortedActivities[0];
                if (latestActivity) {
                    // Re-fetch a fresh snapshot of metadata to avoid overwriting other concurrent updates,
                    // then merge the new balance fields into it.
                    const freshCard = await this.cardRepository.findOne({ where: { id: card.id }, select: ['id', 'metadata'] });
                    const mergedMetadata = {
                        ...(freshCard?.metadata || card.metadata || {}),
                        balance: latestActivity.runningBalance?.toString(),
                        lastBalanceSync: new Date().toISOString(),
                    };
                    // ⚠️  Use targeted update — NEVER touch vehicleId here.
                    await this.cardRepository.update(card.id, { metadata: mergedMetadata as any });
                }
                this.logger.log(`Synced ${transactions.length} transactions for card ${card.cardReference}`);
            }

            // --- OBSERVABILITY UPDATE ---
            // ⚠️  Use targeted update — only writing sync observability fields, never vehicleId.
            this.logger.debug(`[LIFECYCLE] syncCardTransactions: Updating sync status for card ${card.id} (Ref: ${card.cardReference}) on SUCCESS. vehicleId is NOT touched.`);
            await this.cardRepository.update(card.id, {
                lastSyncAt: new Date(),
                lastSyncStatus: 'SUCCESS',
            });

        } catch (error) {
            this.logger.error(`Failed to sync transactions for card ${card.cardReference}: ${error.message}`);
            const errorStatus = `ERROR: ${error.message}`.slice(0, 255); // prevent DB column overflow
            // ⚠️  Use targeted update — never overwrite vehicleId on error.
            this.logger.debug(`[LIFECYCLE] syncCardTransactions: Updating sync status for card ${card.id} (Ref: ${card.cardReference}) on ERROR. vehicleId is NOT touched.`);
            await this.cardRepository.update(card.id, { lastSyncStatus: errorStatus });
        }
    }
}
