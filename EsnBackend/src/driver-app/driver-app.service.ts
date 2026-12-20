import {
  BadRequestException,
  Injectable,
  Logger,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';

export interface DriverAuthPayload {
  sub: string;
  type: 'driver';
  driverId: string;
  companyId: string;
  email: string;
  fullName: string;
  productTier: 'FLEETOS' | 'FLEETOS_LITE';
}

export const LOYALTY_RULES = {
  RECEIPT_VERIFIED: 20,
  STATION_PRICE_REPORT: 15,
  PRETRIP_INSPECTION: 10,
} as const;

export const computeLoyaltyTier = (points: number) => {
  if (points >= 3000) {
    return { tier: 'Platinum', nextTier: null, nextThreshold: 3000, progressPct: 100 };
  }
  if (points >= 1500) {
    return {
      tier: 'Gold',
      nextTier: 'Platinum',
      nextThreshold: 3000,
      progressPct: Math.min(100, Math.round(((points - 1500) / 1500) * 100)),
    };
  }
  if (points >= 500) {
    return {
      tier: 'Silver',
      nextTier: 'Gold',
      nextThreshold: 1500,
      progressPct: Math.min(100, Math.round(((points - 500) / 1000) * 100)),
    };
  }
  return {
    tier: 'Bronze',
    nextTier: 'Silver',
    nextThreshold: 500,
    progressPct: Math.min(100, Math.round((points / 500) * 100)),
  };
};

@Injectable()
export class DriverAppService implements OnModuleInit {
  private readonly logger = new Logger(DriverAppService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly jwtService: JwtService,
  ) {}

  async onModuleInit() {
    try {
      await this.dataSource.query(`
        ALTER TABLE drivers ADD COLUMN IF NOT EXISTS "pinHash" varchar(255);

        CREATE TABLE IF NOT EXISTS driver_receipt_verifications (
          id uuid PRIMARY KEY,
          "driverId" varchar(64) NOT NULL,
          "companyId" varchar(64) NOT NULL,
          "vehicleId" varchar(64),
          "plateNumber" varchar(40),
          "stationName" varchar(160),
          "fuelType" varchar(20) DEFAULT 'PMS',
          "amountNgn" double precision NOT NULL DEFAULT 0,
          liters double precision,
          "pricePerLiter" double precision,
          "odometerKm" double precision,
          "receiptPhoto" text,
          "odometerPhoto" text,
          latitude double precision,
          longitude double precision,
          status varchar(24) NOT NULL DEFAULT 'VERIFIED',
          "pointsAwarded" integer NOT NULL DEFAULT 0,
          notes text,
          "createdAt" timestamp NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS driver_station_price_reports (
          id uuid PRIMARY KEY,
          "driverId" varchar(64) NOT NULL,
          "companyId" varchar(64) NOT NULL,
          "stationName" varchar(160) NOT NULL,
          brand varchar(80),
          region varchar(80),
          "fuelType" varchar(20) NOT NULL DEFAULT 'PMS',
          "pricePerLiter" double precision NOT NULL,
          "pumpPhoto" text,
          latitude double precision,
          longitude double precision,
          "pointsAwarded" integer NOT NULL DEFAULT 0,
          "createdAt" timestamp NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS driver_loyalty_ledger (
          id uuid PRIMARY KEY,
          "driverId" varchar(64) NOT NULL,
          "companyId" varchar(64) NOT NULL,
          "driverName" varchar(140),
          action varchar(48) NOT NULL,
          points integer NOT NULL,
          description text NOT NULL,
          "referenceId" varchar(64),
          year integer NOT NULL DEFAULT EXTRACT(YEAR FROM NOW())::int,
          "createdAt" timestamp NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS driver_pretrip_inspections (
          id uuid PRIMARY KEY,
          "driverId" varchar(64) NOT NULL,
          "companyId" varchar(64) NOT NULL,
          "vehicleId" varchar(64),
          "plateNumber" varchar(40),
          "odometerKm" double precision,
          checklist jsonb NOT NULL DEFAULT '{}'::jsonb,
          "hasDefect" boolean NOT NULL DEFAULT false,
          "defectNotes" text,
          "photoData" text,
          "pointsAwarded" integer NOT NULL DEFAULT 0,
          "createdAt" timestamp NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS driver_sos_incidents (
          id uuid PRIMARY KEY,
          "driverId" varchar(64) NOT NULL,
          "companyId" varchar(64) NOT NULL,
          "vehicleId" varchar(64),
          "plateNumber" varchar(40),
          "faultType" varchar(60) NOT NULL,
          severity varchar(24) NOT NULL DEFAULT 'HIGH',
          description text,
          "photoData" text,
          latitude double precision,
          longitude double precision,
          status varchar(24) NOT NULL DEFAULT 'REPORTED',
          "createdAt" timestamp NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS idx_driver_loyalty_driver_year ON driver_loyalty_ledger ("driverId", year);
        CREATE INDEX IF NOT EXISTS idx_driver_loyalty_company_year ON driver_loyalty_ledger ("companyId", year);
        CREATE INDEX IF NOT EXISTS idx_driver_prices_created ON driver_station_price_reports ("createdAt" DESC);
      `);
      this.logger.log('Driver App & Loyalty tables verified.');
    } catch (err: any) {
      this.logger.warn(`Driver App schema ensure warning: ${err?.message || err}`);
    }
  }

  /**
   * Authenticates either:
   *  1) A Driver record in `drivers` (by email or phoneNumber + pinHash / last 6 digits of phone / staffId), OR
   *  2) An existing FleetOS client `users` account (for in-house testing & fleet manager preview).
   */
  async login(identifier: string, secret: string) {
    const cleanId = String(identifier || '').trim();
    const cleanSecret = String(secret || '').trim();
    if (!cleanId || !cleanSecret) {
      throw new UnauthorizedException('Email/Phone and PIN/Password are required');
    }

    const normPhone = cleanId.replace(/\s+/g, '');

    // 1. Try `drivers` table first
    const driverRows = await this.dataSource.query(
      `SELECT d.*, c."legalName" AS "companyName", c.preferences AS "companyPrefs", c."logoUrl" AS "companyLogoUrl"
       FROM drivers d
       LEFT JOIN companies c ON c.id = d."companyId"
       WHERE lower(d.email) = lower($1) OR replace(d."phoneNumber", ' ', '') = $2
       LIMIT 1`,
      [cleanId, normPhone],
    );

    if (driverRows.length > 0) {
      const drv = driverRows[0];
      let valid = false;
      if (drv.pinHash) {
        valid = await bcrypt.compare(cleanSecret, drv.pinHash);
      } else {
        const phoneDigits = String(drv.phoneNumber || '').replace(/\D/g, '');
        const defaultPin = phoneDigits.slice(-6);
        valid =
          (Boolean(defaultPin) && cleanSecret === defaultPin) ||
          (Boolean(drv.staffId) && cleanSecret.toLowerCase() === String(drv.staffId).trim().toLowerCase());
      }

      if (!valid) {
        throw new UnauthorizedException('Invalid driver credentials. Use your PIN or the last 6 digits of your registered phone.');
      }

      const productTier: 'FLEETOS' | 'FLEETOS_LITE' =
        drv.companyPrefs?.productTier === 'FLEETOS_LITE' ? 'FLEETOS_LITE' : 'FLEETOS';
      const fullName = `${drv.firstName || ''} ${drv.lastName || ''}`.trim() || drv.email;

      const payload: DriverAuthPayload = {
        sub: drv.id,
        type: 'driver',
        driverId: drv.id,
        companyId: drv.companyId,
        email: drv.email,
        fullName,
        productTier,
      };
      const accessToken = this.jwtService.sign(payload);
      return {
        accessToken,
        driver: {
          id: drv.id,
          fullName,
          firstName: drv.firstName,
          lastName: drv.lastName,
          email: drv.email,
          phoneNumber: drv.phoneNumber,
          licenseNumber: drv.licenseNumber,
          licenseExpiry: drv.licenseExpiry || null,
          staffId: drv.staffId || null,
          region: drv.region || null,
          companyId: drv.companyId,
          companyName: drv.companyName || 'Energy Smart Fleet',
          companyLogoUrl: drv.companyLogoUrl || null,
          productTier,
        },
      };
    }

    // 2. Fallback: allow existing active FleetOS client users (e.g. contact@energysmartng.com) to test the Driver App
    const userRows = await this.dataSource.query(
      `SELECT u.*, c."legalName" AS "companyName", c.preferences AS "companyPrefs", c."logoUrl" AS "companyLogoUrl"
       FROM users u
       LEFT JOIN companies c ON c.id = u."companyId"
       WHERE lower(u.email) = lower($1)
       LIMIT 1`,
      [cleanId],
    );

    if (userRows.length > 0) {
      const usr = userRows[0];
      const ok = usr.password ? await bcrypt.compare(cleanSecret, usr.password) : false;
      if (!ok) {
        throw new UnauthorizedException('Invalid credentials');
      }
      const productTier: 'FLEETOS' | 'FLEETOS_LITE' =
        usr.companyPrefs?.productTier === 'FLEETOS_LITE' ? 'FLEETOS_LITE' : 'FLEETOS';
      const fullName = `${usr.firstName || ''} ${usr.lastName || ''}`.trim() || usr.email;

      const payload: DriverAuthPayload = {
        sub: usr.id,
        type: 'driver',
        driverId: usr.id,
        companyId: usr.companyId,
        email: usr.email,
        fullName,
        productTier,
      };
      const accessToken = this.jwtService.sign(payload);
      return {
        accessToken,
        driver: {
          id: usr.id,
          fullName,
          firstName: usr.firstName,
          lastName: usr.lastName,
          email: usr.email,
          phoneNumber: usr.phoneNumber || '',
          licenseNumber: 'TEST-DRIVER',
          licenseExpiry: null,
          staffId: null,
          region: usr.region || 'Lagos',
          companyId: usr.companyId,
          companyName: usr.companyName || 'Energy Smart Fleet',
          companyLogoUrl: usr.companyLogoUrl || null,
          productTier,
        },
      };
    }

    throw new UnauthorizedException('Driver account not found. Ask your Fleet Manager to onboard you.');
  }

  private async getAssignedVehicle(driverId: string, companyId: string) {
    // Match by driverId first, then fallback to first company vehicle for demo/pool testing
    const assigned = await this.dataSource.query(
      `SELECT v.*, c."cardReference", c."maskedCardNumber", c.balance AS "cardBalance", c.status AS "cardStatus", c."dailyLimit"
       FROM vehicles v
       LEFT JOIN onafriq_cards c ON c."vehicleId" = v.id
       WHERE v."companyId" = $1 AND v."driverId" = $2
       LIMIT 1`,
      [companyId, driverId],
    );
    if (assigned.length > 0) return assigned[0];

    const fallback = await this.dataSource.query(
      `SELECT v.*, c."cardReference", c."maskedCardNumber", c.balance AS "cardBalance", c.status AS "cardStatus", c."dailyLimit"
       FROM vehicles v
       LEFT JOIN onafriq_cards c ON c."vehicleId" = v.id
       WHERE v."companyId" = $1
       ORDER BY v."updatedAt" DESC
       LIMIT 1`,
      [companyId],
    );
    return fallback[0] || null;
  }

  async getHome(auth: DriverAuthPayload) {
    const year = new Date().getFullYear();
    const [vehicle, ptsRows, recentReceipts, recentPrices, todayPretrip] = await Promise.all([
      this.getAssignedVehicle(auth.driverId, auth.companyId),
      this.dataSource.query(
        `SELECT COALESCE(SUM(points), 0)::int AS total
         FROM driver_loyalty_ledger
         WHERE "driverId" = $1 AND year = $2`,
        [auth.driverId, year],
      ),
      this.dataSource.query(
        `SELECT id, "plateNumber", "stationName", "fuelType", "amountNgn", liters, "pricePerLiter", "odometerKm", status, "pointsAwarded", "createdAt"
         FROM driver_receipt_verifications
         WHERE "driverId" = $1
         ORDER BY "createdAt" DESC
         LIMIT 5`,
        [auth.driverId],
      ),
      this.dataSource.query(
        `SELECT id, "stationName", brand, "fuelType", "pricePerLiter", region, "pointsAwarded", "createdAt"
         FROM driver_station_price_reports
         WHERE "driverId" = $1
         ORDER BY "createdAt" DESC
         LIMIT 5`,
        [auth.driverId],
      ),
      this.dataSource.query(
        `SELECT id, "hasDefect", "createdAt"
         FROM driver_pretrip_inspections
         WHERE "driverId" = $1 AND "createdAt"::date = CURRENT_DATE
         LIMIT 1`,
        [auth.driverId],
      ),
    ]);

    const annualPoints = Number(ptsRows?.[0]?.total || 0);
    const tierInfo = computeLoyaltyTier(annualPoints);

    return {
      year,
      productTier: auth.productTier,
      loyalty: {
        annualPoints,
        ...tierInfo,
        rules: LOYALTY_RULES,
      },
      vehicle: vehicle
        ? {
            id: vehicle.id,
            plateNumber: vehicle.plateNumber,
            make: vehicle.make,
            model: vehicle.model,
            year: vehicle.year,
            tankCapacity: vehicle.tankCapacity || 65,
            fuelLevelPct:
              vehicle.remainingFuelPercentage ?? vehicle.fuelLevel ?? null,
            remainingLiters: vehicle.remainingFuel ?? null,
            currentMileage: vehicle.currentMileage ?? vehicle.baseOdometer ?? 0,
            speedLimit: vehicle.speedLimit ?? 100,
            lastServiceOdometer: vehicle.lastServiceOdometer ?? null,
            serviceInterval: vehicle.serviceInterval ?? 5000,
            card:
              auth.productTier === 'FLEETOS' && vehicle.cardReference
                ? {
                    cardReference: vehicle.cardReference,
                    maskedCardNumber: vehicle.maskedCardNumber,
                    balance: Number(vehicle.cardBalance || 0),
                    status: vehicle.cardStatus || 'active',
                    dailyLimit: vehicle.dailyLimit ? Number(vehicle.dailyLimit) : null,
                  }
                : null,
          }
        : null,
      preTripDoneToday: todayPretrip.length > 0,
      recentReceipts,
      recentPrices,
    };
  }

  private async creditPoints(params: {
    driverId: string;
    companyId: string;
    driverName: string;
    action: string;
    points: number;
    description: string;
    referenceId?: string;
  }) {
    const id = crypto.randomUUID();
    const year = new Date().getFullYear();
    await this.dataSource.query(
      `INSERT INTO driver_loyalty_ledger (id, "driverId", "companyId", "driverName", action, points, description, "referenceId", year)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        id,
        params.driverId,
        params.companyId,
        params.driverName,
        params.action,
        params.points,
        params.description,
        params.referenceId || null,
        year,
      ],
    );
    return id;
  }

  async submitReceipt(
    auth: DriverAuthPayload,
    body: {
      vehicleId?: string;
      plateNumber?: string;
      stationName?: string;
      fuelType?: string;
      amountNgn: number;
      liters?: number;
      pricePerLiter?: number;
      odometerKm?: number;
      receiptPhoto?: string;
      odometerPhoto?: string;
      latitude?: number;
      longitude?: number;
      notes?: string;
    },
  ) {
    const amountNgn = Number(body.amountNgn || 0);
    if (!Number.isFinite(amountNgn) || amountNgn < 500) {
      throw new BadRequestException('Please enter a valid refuel amount (at least ₦500).');
    }
    if (!body.receiptPhoto && !body.odometerPhoto) {
      throw new BadRequestException('Please snap at least the pump receipt or odometer photo.');
    }

    const vehicle = await this.getAssignedVehicle(auth.driverId, auth.companyId);
    const vehicleId = body.vehicleId || vehicle?.id || null;
    const plateNumber = body.plateNumber || vehicle?.plateNumber || 'Assigned Vehicle';

    // Anti-gaming cooldown: max 1 receipt reward per 30 minutes per driver
    const recent = await this.dataSource.query(
      `SELECT id FROM driver_receipt_verifications
       WHERE "driverId" = $1 AND "createdAt" >= NOW() - INTERVAL '30 minutes'
       LIMIT 1`,
      [auth.driverId],
    );
    const pointsAwarded = recent.length === 0 ? LOYALTY_RULES.RECEIPT_VERIFIED : 0;

    const id = crypto.randomUUID();
    const liters = body.liters ? Number(body.liters) : null;
    const pricePerLiter =
      body.pricePerLiter
        ? Number(body.pricePerLiter)
        : liters && liters > 0
          ? Math.round((amountNgn / liters) * 100) / 100
          : null;

    await this.dataSource.query(
      `INSERT INTO driver_receipt_verifications
        (id, "driverId", "companyId", "vehicleId", "plateNumber", "stationName", "fuelType", "amountNgn", liters, "pricePerLiter", "odometerKm", "receiptPhoto", "odometerPhoto", latitude, longitude, status, "pointsAwarded", notes)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'VERIFIED',$16,$17)`,
      [
        id,
        auth.driverId,
        auth.companyId,
        vehicleId,
        plateNumber,
        body.stationName?.trim() || 'Partner Filling Station',
        (body.fuelType || 'PMS').toUpperCase(),
        amountNgn,
        liters,
        pricePerLiter,
        body.odometerKm ? Number(body.odometerKm) : null,
        body.receiptPhoto || null,
        body.odometerPhoto || null,
        body.latitude != null ? Number(body.latitude) : null,
        body.longitude != null ? Number(body.longitude) : null,
        pointsAwarded,
        body.notes?.trim() || null,
      ],
    );

    if (pointsAwarded > 0) {
      await this.creditPoints({
        driverId: auth.driverId,
        companyId: auth.companyId,
        driverName: auth.fullName,
        action: 'RECEIPT_VERIFIED',
        points: pointsAwarded,
        description: `Verified refuel receipt (₦${amountNgn.toLocaleString()}) at ${body.stationName?.trim() || 'Station'}`,
        referenceId: id,
      });
    }

    return {
      id,
      status: 'VERIFIED',
      pointsAwarded,
      message:
        pointsAwarded > 0
          ? `Receipt verified! You earned +${pointsAwarded} loyalty points.`
          : 'Receipt saved! (Points cooldown active — 1 reward per 30 mins.)',
    };
  }

  async submitStationPrice(
    auth: DriverAuthPayload,
    body: {
      stationName: string;
      brand?: string;
      region?: string;
      fuelType?: string;
      pricePerLiter: number;
      pumpPhoto?: string;
      latitude?: number;
      longitude?: number;
    },
  ) {
    const stationName = String(body.stationName || '').trim();
    const pricePerLiter = Number(body.pricePerLiter || 0);
    const fuelType = String(body.fuelType || 'PMS').toUpperCase();

    if (!stationName) {
      throw new BadRequestException('Station name is required.');
    }
    if (!Number.isFinite(pricePerLiter) || pricePerLiter < 200 || pricePerLiter > 5000) {
      throw new BadRequestException('Enter a valid pump price per litre (₦200 – ₦5,000).');
    }

    // Anti-gaming cooldown: 1 reward per station + fuelType per driver per day
    const duplicate = await this.dataSource.query(
      `SELECT id FROM driver_station_price_reports
       WHERE "driverId" = $1
         AND lower("stationName") = lower($2)
         AND "fuelType" = $3
         AND "createdAt"::date = CURRENT_DATE
       LIMIT 1`,
      [auth.driverId, stationName, fuelType],
    );
    const pointsAwarded = duplicate.length === 0 ? LOYALTY_RULES.STATION_PRICE_REPORT : 0;

    const id = crypto.randomUUID();
    await this.dataSource.query(
      `INSERT INTO driver_station_price_reports
        (id, "driverId", "companyId", "stationName", brand, region, "fuelType", "pricePerLiter", "pumpPhoto", latitude, longitude, "pointsAwarded")
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
      [
        id,
        auth.driverId,
        auth.companyId,
        stationName,
        body.brand?.trim() || null,
        body.region?.trim() || 'Lagos',
        fuelType,
        pricePerLiter,
        body.pumpPhoto || null,
        body.latitude != null ? Number(body.latitude) : null,
        body.longitude != null ? Number(body.longitude) : null,
        pointsAwarded,
      ],
    );

    if (pointsAwarded > 0) {
      await this.creditPoints({
        driverId: auth.driverId,
        companyId: auth.companyId,
        driverName: auth.fullName,
        action: 'STATION_PRICE_REPORT',
        points: pointsAwarded,
        description: `Reported ${fuelType} price (₦${pricePerLiter}/L) at ${stationName}`,
        referenceId: id,
      });
    }

    return {
      id,
      pointsAwarded,
      message:
        pointsAwarded > 0
          ? `Station price logged! You earned +${pointsAwarded} loyalty points.`
          : 'Station price updated! (Daily reward for this station already claimed today.)',
    };
  }

  async getRewards(auth: DriverAuthPayload) {
    const year = new Date().getFullYear();
    const [totals, ledger, leaderboard] = await Promise.all([
      this.dataSource.query(
        `SELECT COALESCE(SUM(points), 0)::int AS total, COUNT(*)::int AS entries
         FROM driver_loyalty_ledger
         WHERE "driverId" = $1 AND year = $2`,
        [auth.driverId, year],
      ),
      this.dataSource.query(
        `SELECT id, action, points, description, "createdAt"
         FROM driver_loyalty_ledger
         WHERE "driverId" = $1 AND year = $2
         ORDER BY "createdAt" DESC
         LIMIT 40`,
        [auth.driverId, year],
      ),
      this.dataSource.query(
        `SELECT "driverId", MAX("driverName") AS "driverName", SUM(points)::int AS points
         FROM driver_loyalty_ledger
         WHERE "companyId" = $1 AND year = $2
         GROUP BY "driverId"
         ORDER BY points DESC
         LIMIT 10`,
        [auth.companyId, year],
      ),
    ]);

    const annualPoints = Number(totals?.[0]?.total || 0);
    return {
      year,
      annualPoints,
      totalEntries: Number(totals?.[0]?.entries || 0),
      ...computeLoyaltyTier(annualPoints),
      rules: LOYALTY_RULES,
      ledger,
      leaderboard: leaderboard.map((row: any, idx: number) => ({
        rank: idx + 1,
        driverId: row.driverId,
        driverName: row.driverName || 'Fleet Driver',
        points: Number(row.points || 0),
        isMe: row.driverId === auth.driverId,
      })),
    };
  }

  async submitPreTrip(
    auth: DriverAuthPayload,
    body: {
      odometerKm?: number;
      checklist: Record<string, boolean>;
      hasDefect?: boolean;
      defectNotes?: string;
      photoData?: string;
    },
  ) {
    const vehicle = await this.getAssignedVehicle(auth.driverId, auth.companyId);
    const existingToday = await this.dataSource.query(
      `SELECT id FROM driver_pretrip_inspections
       WHERE "driverId" = $1 AND "createdAt"::date = CURRENT_DATE
       LIMIT 1`,
      [auth.driverId],
    );
    const pointsAwarded = existingToday.length === 0 ? LOYALTY_RULES.PRETRIP_INSPECTION : 0;

    const id = crypto.randomUUID();
    await this.dataSource.query(
      `INSERT INTO driver_pretrip_inspections
        (id, "driverId", "companyId", "vehicleId", "plateNumber", "odometerKm", checklist, "hasDefect", "defectNotes", "photoData", "pointsAwarded")
       VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11)`,
      [
        id,
        auth.driverId,
        auth.companyId,
        vehicle?.id || null,
        vehicle?.plateNumber || 'Assigned Vehicle',
        body.odometerKm ? Number(body.odometerKm) : null,
        JSON.stringify(body.checklist || {}),
        Boolean(body.hasDefect),
        body.defectNotes?.trim() || null,
        body.photoData || null,
        pointsAwarded,
      ],
    );

    if (pointsAwarded > 0) {
      await this.creditPoints({
        driverId: auth.driverId,
        companyId: auth.companyId,
        driverName: auth.fullName,
        action: 'PRETRIP_INSPECTION',
        points: pointsAwarded,
        description: `Completed daily pre-trip check for ${vehicle?.plateNumber || 'vehicle'}`,
        referenceId: id,
      });
    }

    return {
      id,
      pointsAwarded,
      message:
        pointsAwarded > 0
          ? `Pre-trip inspection logged! +${pointsAwarded} points added.`
          : 'Pre-trip inspection logged!',
    };
  }

  async submitSos(
    auth: DriverAuthPayload,
    body: {
      faultType: string;
      severity?: string;
      description?: string;
      photoData?: string;
      latitude?: number;
      longitude?: number;
    },
  ) {
    const faultType = String(body.faultType || '').trim();
    if (!faultType) {
      throw new BadRequestException('Please select a breakdown/incident type.');
    }
    const vehicle = await this.getAssignedVehicle(auth.driverId, auth.companyId);
    const id = crypto.randomUUID();
    await this.dataSource.query(
      `INSERT INTO driver_sos_incidents
        (id, "driverId", "companyId", "vehicleId", "plateNumber", "faultType", severity, description, "photoData", latitude, longitude, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'REPORTED')`,
      [
        id,
        auth.driverId,
        auth.companyId,
        vehicle?.id || null,
        vehicle?.plateNumber || 'Assigned Vehicle',
        faultType,
        (body.severity || 'HIGH').toUpperCase(),
        body.description?.trim() || null,
        body.photoData || null,
        body.latitude != null ? Number(body.latitude) : null,
        body.longitude != null ? Number(body.longitude) : null,
      ],
    );

    return {
      id,
      status: 'REPORTED',
      plateNumber: vehicle?.plateNumber || 'Assigned Vehicle',
      message: 'SOS alert dispatched to your Fleet Manager and ESN Roadside Support.',
    };
  }

  async getDispatchMessages(auth: DriverAuthPayload) {
    const vehicle = await this.getAssignedVehicle(auth.driverId, auth.companyId);
    if (!vehicle) {
      return { vehicleId: null, plateNumber: null, messages: [] };
    }
    const rows = await this.dataSource.query(
      `SELECT id, "companyId", "vehicleId", "plateNumber", "driverName", sender, "senderEmail", "messageType", content, "createdAt"
       FROM driver_messages
       WHERE "companyId" = $1 AND "vehicleId" = $2
       ORDER BY "createdAt" ASC
       LIMIT 100`,
      [auth.companyId, vehicle.id],
    );
    return {
      vehicleId: vehicle.id,
      plateNumber: vehicle.plateNumber,
      messages: rows,
    };
  }

  async replyDispatchMessage(auth: DriverAuthPayload, rawContent: string) {
    const content = String(rawContent || '').trim();
    if (!content) {
      throw new BadRequestException('Message content cannot be empty.');
    }
    const vehicle = await this.getAssignedVehicle(auth.driverId, auth.companyId);
    if (!vehicle) {
      throw new BadRequestException('No assigned vehicle found for your driver profile.');
    }
    const id = crypto.randomUUID();
    const [saved] = await this.dataSource.query(
      `INSERT INTO driver_messages
        (id, "companyId", "vehicleId", "plateNumber", "driverName", sender, "senderEmail", "messageType", content)
       VALUES ($1,$2,$3,$4,$5,'DRIVER',$6,'TEXT',$7)
       RETURNING id, "companyId", "vehicleId", "plateNumber", "driverName", sender, "senderEmail", "messageType", content, "createdAt"`,
      [
        id,
        auth.companyId,
        vehicle.id,
        vehicle.plateNumber,
        auth.fullName || 'Driver',
        auth.email || null,
        content.slice(0, 1000),
      ],
    );
    return { success: true, message: saved };
  }
}
