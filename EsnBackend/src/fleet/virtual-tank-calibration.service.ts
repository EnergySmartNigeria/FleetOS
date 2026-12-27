import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThanOrEqual } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { Vehicle } from './entities/vehicle.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { TelemetryLog } from './entities/telemetry-log.entity';
import { Trip } from '../trips/entities/trip.entity';
import { RegionalFuelPrice } from '../fuel/entities/regional-fuel-price.entity';

const WINDOW_DAYS = 60;
const MIN_REFILLS = 3;
const MIN_SPAN_KM = 250;
const MIN_VALID_L100KM = 4.5;
const MAX_VALID_L100KM = 42.0;

@Injectable()
export class VirtualTankCalibrationService implements OnModuleInit {
  private readonly logger = new Logger(VirtualTankCalibrationService.name);

  constructor(
    @InjectRepository(Vehicle)
    private readonly vehicleRepo: Repository<Vehicle>,
    @InjectRepository(Transaction)
    private readonly txRepo: Repository<Transaction>,
    @InjectRepository(TelemetryLog)
    private readonly telemetryRepo: Repository<TelemetryLog>,
    @InjectRepository(Trip)
    private readonly tripRepo: Repository<Trip>,
    @InjectRepository(RegionalFuelPrice)
    private readonly benchmarkRepo: Repository<RegionalFuelPrice>,
  ) {}

  onModuleInit() {
    // Non-blocking initial calibration pass 45s after boot
    setTimeout(() => {
      this.calibrateAllVirtualTanks().catch((err) =>
        this.logger.warn(`Initial virtual-tank calibration skipped: ${err?.message || err}`),
      );
    }, 45_000);
  }

  /**
   * Daily 02:30 AM auto-calibration for virtual-tank (GPS-only) vehicles.
   * Uses multi-refill cumulative fill-to-fill math (sum of refills #2..#N divided by
   * verified odometer/trip km between refill #1 and refill #N) with EMA smoothing.
   */
  @Cron('30 2 * * *')
  async handleScheduledCalibration() {
    await this.calibrateAllVirtualTanks();
  }

  private isStationaryAsset(v: Vehicle): boolean {
    const text = `${v.plateNumber || ''} ${v.make || ''} ${v.model || ''} ${(v as any).vehicleType || ''}`.toUpperCase();
    return /GENERATOR|GENSET|MIKANO|PERKINS|CUMMINS|MARAPCO|STATIONARY/.test(text);
  }

  private isFuelDebit(tx: Transaction): boolean {
    const amt = Math.abs(Number(tx.amount || 0));
    if (amt < 2000) return false;
    const type = String(tx.type || '').toUpperCase();
    return type.includes('DEBIT') || type.includes('PURCHASE') || type.includes('FUEL');
  }

  async calibrateAllVirtualTanks(): Promise<{
    scanned: number;
    calibrated: number;
    skipped: number;
    results: Array<{ plate: string; oldBaseline: number | null; newBaseline: number; spanKm: number; refills: number }>;
  }> {
    const since = new Date(Date.now() - WINDOW_DAYS * 24 * 60 * 60 * 1000);

    const [vehicles, benchmarks] = await Promise.all([
      this.vehicleRepo.find(),
      this.benchmarkRepo.find().catch(() => []),
    ]);

    // Compute national average PMS & AGO prices from state benchmarks as fallback when tx has no litres metadata
    const avgPriceFor = (fuel: 'PMS' | 'AGO', fallback: number): number => {
      const prices = benchmarks
        .filter((b) => String(b.fuelType || '').toUpperCase() === fuel)
        .map((b) => Number(b.pricePerLitre))
        .filter((p) => Number.isFinite(p) && p > 200);
      return prices.length ? prices.reduce((a, b) => a + b, 0) / prices.length : fallback;
    };
    const avgPms = avgPriceFor('PMS', 1050);
    const avgAgo = avgPriceFor('AGO', 1250);

    let scanned = 0;
    let calibrated = 0;
    let skipped = 0;
    const results: Array<{ plate: string; oldBaseline: number | null; newBaseline: number; spanKm: number; refills: number }> = [];

    for (const v of vehicles) {
      // Only calibrate road vehicles with IoT that rely on virtual tank tracking (physical probes auto-learn directly)
      if (!v.imei || v.imei.trim() === '') continue;
      if (this.isStationaryAsset(v)) continue;
      if (v.useVirtualFuelTracking === false && v.fuelBaseline && Number(v.fuelBaseline) > 0) continue;

      scanned++;

      const txs = await this.txRepo.find({
        where: { vehicleId: v.id, createdAt: MoreThanOrEqual(since) },
        order: { createdAt: 'ASC' },
      });

      const refills = txs.filter((t) => this.isFuelDebit(t));
      if (refills.length < MIN_REFILLS) {
        skipped++;
        continue;
      }

      const firstTime = new Date(refills[0].createdAt);
      const lastTime = new Date(refills[refills.length - 1].createdAt);
      if (lastTime.getTime() - firstTime.getTime() < 24 * 60 * 60 * 1000) {
        skipped++;
        continue;
      }

      // Measure verified distance between refill #1 and refill #N using telemetry odometer first, then trips fallback
      let spanKm = 0;
      const startMargin = new Date(firstTime.getTime() - 12 * 60 * 60 * 1000);
      const endMargin = new Date(lastTime.getTime() + 12 * 60 * 60 * 1000);

      const [firstLog, lastLog] = await Promise.all([
        this.telemetryRepo
          .createQueryBuilder('t')
          .where('t.vehicleId = :vid', { vid: v.id })
          .andWhere('t.timestamp >= :start AND t.timestamp <= :end', { start: startMargin, end: endMargin })
          .andWhere('t.mileage IS NOT NULL AND t.mileage > 0')
          .orderBy('t.timestamp', 'ASC')
          .getOne()
          .catch(() => null),
        this.telemetryRepo
          .createQueryBuilder('t')
          .where('t.vehicleId = :vid', { vid: v.id })
          .andWhere('t.timestamp >= :start AND t.timestamp <= :end', { start: startMargin, end: endMargin })
          .andWhere('t.mileage IS NOT NULL AND t.mileage > 0')
          .orderBy('t.timestamp', 'DESC')
          .getOne()
          .catch(() => null),
      ]);

      if (firstLog && lastLog && Number(lastLog.mileage) > Number(firstLog.mileage)) {
        spanKm = Number(lastLog.mileage) - Number(firstLog.mileage);
      } else {
        const trips = await this.tripRepo
          .createQueryBuilder('tr')
          .where('tr.vehicleId = :vid', { vid: v.id })
          .andWhere('tr.startTime >= :start AND tr.startTime <= :end', { start: firstTime, end: lastTime })
          .getMany()
          .catch(() => []);
        spanKm = trips.reduce((sum, tr) => sum + Number((tr as any).distance || 0), 0);
      }

      if (spanKm < MIN_SPAN_KM) {
        skipped++;
        continue;
      }

      // Fill-to-fill engineering rule: sum refills #2..#N (fuel replaced across the spanKm interval)
      const isDiesel = String((v as any).fuelType || (v as any).energyType || '').toUpperCase().includes('DIESEL') ||
        String((v as any).fuelType || '').toUpperCase() === 'AGO';
      const unitPrice = isDiesel ? avgAgo : avgPms;

      let litresReplaced = 0;
      for (let i = 1; i < refills.length; i++) {
        const tx = refills[i];
        const metaLitres = Number(tx.metadata?.liters ?? tx.metadata?.litres ?? 0);
        if (Number.isFinite(metaLitres) && metaLitres > 1 && metaLitres < 400) {
          litresReplaced += metaLitres;
        } else {
          litresReplaced += Math.abs(Number(tx.amount || 0)) / unitPrice;
        }
      }

      const empiricalRate = (litresReplaced / spanKm) * 100;
      if (!Number.isFinite(empiricalRate) || empiricalRate < MIN_VALID_L100KM || empiricalRate > MAX_VALID_L100KM) {
        skipped++;
        continue;
      }

      const oldBaseline = v.fuelBaseline && Number(v.fuelBaseline) > 0 ? Number(v.fuelBaseline) : null;
      const blended =
        oldBaseline && oldBaseline >= MIN_VALID_L100KM && oldBaseline <= MAX_VALID_L100KM
          ? oldBaseline * 0.7 + empiricalRate * 0.3
          : empiricalRate;
      const newBaseline = Math.round(blended * 10) / 10;

      v.fuelBaseline = newBaseline;
      v.metadata = {
        ...(v.metadata || {}),
        autoCalibration: {
          method: 'CARD_TO_ODOMETER_EMA',
          empiricalL100km: Math.round(empiricalRate * 10) / 10,
          blendedL100km: newBaseline,
          sampleRefills: refills.length,
          spanKm: Math.round(spanKm),
          litresReplaced: Math.round(litresReplaced * 10) / 10,
          calibratedAt: new Date().toISOString(),
        },
      };

      await this.vehicleRepo.save(v);
      calibrated++;
      results.push({
        plate: v.plateNumber,
        oldBaseline,
        newBaseline,
        spanKm: Math.round(spanKm),
        refills: refills.length,
      });
    }

    this.logger.log(
      `Virtual-tank Card-to-Odometer calibration complete: scanned=${scanned}, calibrated=${calibrated}, skipped=${skipped}`,
    );
    return { scanned, calibrated, skipped, results };
  }
}
