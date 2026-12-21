import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Between, LessThanOrEqual, MoreThanOrEqual, EntityManager, In } from 'typeorm';
import { Transaction } from './entities/transaction.entity';
import { TransactionQueryDto } from './dto/transaction-query.dto';
import { TransactionType } from '../common/enums/transaction-type.enum';
import { TransactionStatus } from '../common/enums/transaction-status.enum';
import { OnafriqService } from '../onafriq/onafriq.service';
import { FleetService } from '../fleet/fleet.service';
import { UsersService } from '../users/users.service'; // Assuming UsersService is needed for user.companyId

import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { FuelTransaction } from './entities/fuel-transaction.entity';
import { GeocodingService } from '../fleet/geocoding.service';

@Injectable()
export class TransactionsService {
  constructor(
    @InjectRepository(Transaction)
    private readonly transactionRepository: Repository<Transaction>,
    @InjectRepository(OnafriqCard)
    private readonly onafriqCardRepository: Repository<OnafriqCard>,
    @InjectRepository(Vehicle)
    private readonly vehicleRepository: Repository<Vehicle>,
    @InjectRepository(FuelTransaction)
    private readonly fuelTransactionRepository: Repository<FuelTransaction>,
    private readonly onafriqService: OnafriqService,
    private readonly fleetService: FleetService,
    private readonly usersService: UsersService, // Inject UsersService
    private readonly geocodingService: GeocodingService,
  ) { }

  /**
   * Processes a CSV upload of previous transactions.
   * Format: CID, Transaction ID, Vehicle Number, Contract ID, Date & Time, Transaction Des, Amount, Running Balanc, Reference
   */
  async uploadTransactionsCsv(csvBuffer: Buffer): Promise<{ success: number; skipped: number; errors: string[] }> {
    console.log(`[CSV Upload] Received buffer of size: ${csvBuffer.length}`);
    const csvContent = csvBuffer.toString('utf8');
    const lines = csvContent.split(/\r?\n/).filter(line => line.trim().length > 0);

    if (lines.length < 2) return { success: 0, skipped: 0, errors: ['CSV file is empty or missing headers'] };

    // Skip header line
    const rows = lines.slice(1);

    let successCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      // Robust CSV parse (handles commas inside quotes)
      const parseCsvLine = (line: string) => {
        const result = [];
        let cur = '';
        let inQuotes = false;
        for (let j = 0; j < line.length; j++) {
          const char = line[j];
          if (char === '"') inQuotes = !inQuotes;
          else if (char === ',' && !inQuotes) {
            result.push(cur.trim());
            cur = '';
          } else {
            cur += char;
          }
        }
        result.push(cur.trim());
        return result.map(c => c.replace(/^"|"$/g, ''));
      };

      const columns = parseCsvLine(row);

      if (columns.length < 9) {
        errors.push(`Row ${i + 2}: Invalid column count (expected 9, got ${columns.length})`);
        continue;
      }

      const [cid, onafriqTxId, plateNumber, contractId, dateTimeStr, txDesc, amountStr, runningBalStr, reference] = columns;

      try {
        // 1. Identify User/Company via CID (onafriqAccountId)
        const card = await this.onafriqCardRepository.findOne({ where: { onafriqAccountId: cid } });
        if (!card) {
          errors.push(`Row ${i + 2}: No card/user found for CID ${cid}`);
          continue;
        }

        // 2. Identify Vehicle via Plate Number
        const vehicle = await this.vehicleRepository.findOne({ where: { plateNumber } });
        // vehicleId is optional but preferred
        const vehicleId = vehicle?.id || null;

        // 3. Parse Amount and Type
        const amountRaw = parseFloat(amountStr);
        const amount = Math.abs(amountRaw);

        let type = TransactionType.CARD_SPEND;
        let status = TransactionStatus.COMPLETED;

        const descLower = txDesc.toLowerCase();
        if (descLower.includes('pos purchase')) {
          type = TransactionType.CARD_SPEND;
        } else if (descLower.includes('atm balance inc') || descLower.includes('load')) {
          type = TransactionType.CARD_LOAD;
        } else if (descLower.includes('denial') || descLower.includes('nsf')) {
          type = TransactionType.CARD_SPEND;
          status = TransactionStatus.FAILED;
        }

        // 4. Parse Date and Time
        // Expected: "2024-02-28 0:02" -> Pad time to 00:02:00
        const [datePart, timePart] = dateTimeStr.split(' ');
        const transactionDate = datePart; // YYYY-MM-DD
        const transactionTimeRaw = timePart || '00:00:00';

        // Ensure time is in HH:mm:ss format
        const timeSegments = transactionTimeRaw.split(':');
        const h = timeSegments[0].padStart(2, '0');
        const m = (timeSegments[1] || '0').padStart(2, '0');
        const s = (timeSegments[2] || '0').padStart(2, '0');
        const transactionTime = `${h}:${m}:${s}`;

        // Create a proper Date object for createdAt to ensure sorting works in UI
        const createdAt = new Date(`${transactionDate}T${transactionTime}`);

        // 5. Create/Upsert Transaction
        const txData = {
          userId: card.userId,
          onafriqAccountId: cid,
          onafriqTransactionId: onafriqTxId,
          vehicleId,
          amount,
          type,
          status,
          transactionDate,
          transactionTime,
          description: txDesc,
          runningBalance: parseFloat(runningBalStr),
          reference: reference || `csv-import-${onafriqTxId}`,
          metadata: { contractId, source: 'csv_import' },
          currency: 'NGN',
          createdAt: isNaN(createdAt.getTime()) ? new Date() : createdAt,
        };

        // Use upsert with array to satisfy TypeORM typing and handle idempotency
        await this.transactionRepository.upsert([txData as any], ['onafriqTransactionId']);

        // 6. If it's a successful spend, also create FuelTransaction audit log
        if (type === TransactionType.CARD_SPEND && status === TransactionStatus.COMPLETED) {
          const fuelTxData = {
            onafriqTransactionId: onafriqTxId,
            vehicleId,
            cardId: card.id,
            createdAt: isNaN(createdAt.getTime()) ? new Date() : createdAt,
            isLegitimate: true,
            verificationNotes: 'Manually imported via Admin CSV',
          };
          await this.fuelTransactionRepository.upsert([fuelTxData as any], ['onafriqTransactionId']);
        }

        successCount++;
      } catch (err) {
        errors.push(`Row ${i + 2}: ${err.message}`);
      }
    }

    return { success: successCount, skipped: skippedCount, errors };
  }

  async createTransaction(data: {
    userId: string;
    vehicleId?: string;
    amount: number;
    currency?: string;
    type: TransactionType;
    status?: TransactionStatus;
    reference: string;
    onafriqTransactionId?: string;
    onafriqAccountId?: string;
    description?: string;
    manager?: EntityManager;
  }): Promise<Transaction> {
    const repo = data.manager ? data.manager.getRepository(Transaction) : this.transactionRepository;

    const transaction = repo.create({
      ...data,
      currency: data.currency || 'NGN',
      status: data.status || TransactionStatus.PENDING,
    });

    return repo.save(transaction);
  }

  async findAllByUser(
    userId: string,
    query: TransactionQueryDto,
    companyId?: string,
  ): Promise<{ data: Transaction[]; total: number; page: number; limit: number; summary?: { totalAmount: number; remainingBalance: number } }> {
    const { page = 1, limit = 10, startDate, endDate, type, status, cid, plateNumber } = query;

    // When companyId is available we scope transactions to the whole company:
    // a transaction belongs to the company if its userId is any user in the company
    // OR its vehicleId belongs to a vehicle registered for the company.
    let baseWhere: string;
    const params: any[] = [];
    let paramIndex = 1;

    if (companyId) {
      // Company-scoped: transactions linked to any user or vehicle of this company
      params.push(companyId);
      baseWhere = `(
        "userId" IN (SELECT id FROM users WHERE "companyId" = $${paramIndex})
        OR
        "vehicleId" IN (SELECT id FROM vehicles WHERE "companyId" = $${paramIndex})
      )`;
      paramIndex++;
    } else {
      // Fallback: scope to the individual user
      params.push(userId);
      baseWhere = `"userId" = $${paramIndex}`;
      paramIndex++;
    }

    let whereClause = baseWhere;

    if (startDate && endDate) {
      whereClause += ` AND "transactionDate" >= $${paramIndex} AND "transactionDate" < $${paramIndex + 1}`;
      params.push(startDate, endDate);
      paramIndex += 2;
    } else if (startDate) {
      whereClause += ` AND "transactionDate" >= $${paramIndex}`;
      params.push(startDate);
      paramIndex++;
    } else if (endDate) {
      whereClause += ` AND "transactionDate" < $${paramIndex}`;
      params.push(endDate);
      paramIndex++;
    }

    if (type) {
      whereClause += ` AND "type" = $${paramIndex}`;
      params.push(type);
      paramIndex++;
    }
    if (status) {
      whereClause += ` AND "status" = $${paramIndex}`;
      params.push(status);
      paramIndex++;
    }
    if (cid) {
      whereClause += ` AND "onafriqAccountId" = $${paramIndex}`;
      params.push(cid);
      paramIndex++;
    }
    if (plateNumber) {
      whereClause += ` AND "vehicleId" IN (SELECT id FROM vehicles WHERE LOWER("plateNumber") LIKE LOWER($${paramIndex}))`;
      params.push(`%${plateNumber}%`);
      paramIndex++;
    }

    const offset = (page - 1) * limit;

    const [rows, countResult] = await Promise.all([
      this.transactionRepository.query(
        `SELECT * FROM transactions WHERE ${whereClause}
         ORDER BY "transactionDate" DESC NULLS LAST, "transactionTime" DESC NULLS LAST
         LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
        [...params, limit, offset],
      ),
      this.transactionRepository.query(
        `SELECT COUNT(*)::int AS count FROM transactions WHERE ${whereClause}`,
        params,
      ),
    ]);

    const total: number = countResult[0]?.count ?? 0;

    // Map raw rows to Transaction entity instances so downstream code works
    // Also normalize transactionDate: the pg driver parses `date` columns into
    // JS Date objects, which shift by one day when serialized to JSON in UTC.
    const data: Transaction[] = rows.map(r => {
      if (r.transactionDate instanceof Date) {
        const y = r.transactionDate.getFullYear();
        const m = String(r.transactionDate.getMonth() + 1).padStart(2, '0');
        const d = String(r.transactionDate.getDate()).padStart(2, '0');
        r.transactionDate = `${y}-${m}-${d}`;
      }
      return this.transactionRepository.create(r);
    });

    // Enrich with card and vehicle info (including imei & cameraImei so IoT devices are detected accurately)
    const accountIds = [...new Set(data.map(tx => tx.onafriqAccountId).filter(id => id))];
    let cards: any[] = [];
    if (accountIds.length > 0) {
      cards = await this.onafriqCardRepository.find({
        where: { onafriqAccountId: In(accountIds) },
        select: ['onafriqAccountId', 'vehicleId', 'maskedCardNumber', 'printDetails', 'metadata'],
      });
    }

    const vehicleIdSet = new Set<string>();
    for (const tx of data) {
      if (tx.vehicleId) vehicleIdSet.add(tx.vehicleId);
    }
    for (const c of cards) {
      if (c.vehicleId) vehicleIdSet.add(c.vehicleId);
    }
    const vehicleIds = [...vehicleIdSet];
    let vehicles: any[] = [];
    if (vehicleIds.length > 0) {
      vehicles = await this.transactionRepository.query(
        `SELECT id, "plateNumber", imei, "cameraImei" FROM vehicles WHERE id = ANY($1)`,
        [vehicleIds],
      );
    }

    // 1. Batch-resolve exact filling stations from station_price_observations (GPS + ArcGIS/OSM/directory matched)
    const txIds = data.map(tx => tx.id).filter(Boolean);
    const obsByTxId = new Map<string, { stationName: string; stationState: string | null; location: string | null }>();
    if (txIds.length > 0) {
      try {
        const obsRows = await this.transactionRepository.query(
          `SELECT o."transactionId", o."stationName", o."stationState", fs.location AS "stationLocation"
           FROM station_price_observations o
           LEFT JOIN fuel_stations fs ON fs.id::text = o."stationId"
           WHERE o."transactionId" = ANY($1::text[])`,
          [txIds],
        );
        for (const r of obsRows) {
          if (r.transactionId && r.stationName) {
            obsByTxId.set(r.transactionId, {
              stationName: r.stationName,
              stationState: r.stationState || null,
              location: r.stationLocation || null,
            });
          }
        }
      } catch {
        // station_price_observations may not exist in fresh DBs
      }
    }

    // 2. For card_spend rows without a named station (or with a "Fuel Station (...)" placeholder), match nearest fuel_station or ArcGIS Gas Station POI from vehicle GPS
    const isPlaceholderStation = (name?: string | null) => {
      const s = String(name || '').trim().toLowerCase();
      return !s || s === 'unknown station' || s === 'no device installed' || s.startsWith('fuel station (');
    };
    const gpsStationByTxId = new Map<string, { stationName: string; location: string | null; state: string | null }>();
    const needGpsLookup = data.filter((tx) => {
      if (tx.type !== TransactionType.CARD_SPEND) return false;
      const obsHit = obsByTxId.get(tx.id);
      if (obsHit && !isPlaceholderStation(obsHit.stationName)) return false;
      const existing = (tx.metadata?.station || tx.merchantName || '').trim();
      if (!isPlaceholderStation(existing)) return false;
      const cardForTx = cards.find(c => c.onafriqAccountId === tx.onafriqAccountId);
      const resolvedVid = tx.vehicleId || cardForTx?.vehicleId;
      return Boolean(resolvedVid);
    });

    if (needGpsLookup.length > 0) {
      try {
        const allStations = await this.transactionRepository.query(
          `SELECT name, location, state, latitude, longitude
           FROM fuel_stations
           WHERE latitude IS NOT NULL AND longitude IS NOT NULL`,
        );
        for (const tx of needGpsLookup) {
          const cardForTx = cards.find(c => c.onafriqAccountId === tx.onafriqAccountId);
          const resolvedVid = tx.vehicleId || cardForTx?.vehicleId;
          if (!resolvedVid) continue;
          const swipeDateStr = tx.transactionDate
            ? `${tx.transactionDate}T${tx.transactionTime || '12:00:00'}Z`
            : tx.createdAt?.toISOString?.() || null;
          if (!swipeDateStr) continue;
          const swipeTime = new Date(swipeDateStr);
          if (isNaN(swipeTime.getTime())) continue;

          const pingRows = await this.transactionRepository.query(
            `SELECT latitude, longitude
             FROM telemetry_logs
             WHERE "vehicleId" = $1
               AND latitude IS NOT NULL AND longitude IS NOT NULL
               AND "timestamp" BETWEEN $2::timestamp - INTERVAL '45 minutes' AND $2::timestamp + INTERVAL '45 minutes'
             ORDER BY ABS(EXTRACT(EPOCH FROM ("timestamp" - $2::timestamp))) ASC
             LIMIT 1`,
            [resolvedVid, swipeTime.toISOString()],
          );
          const ping = pingRows[0];
          if (!ping) continue;
          const pLat = Number(ping.latitude);
          const pLng = Number(ping.longitude);
          if (!pLat && !pLng) continue;

          let bestStation: any = null;
          let bestDistM = 350; // within 350m of an approved filling station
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
            gpsStationByTxId.set(tx.id, {
              stationName: bestStation.name,
              location: bestStation.location || null,
              state: bestStation.state || null,
            });
          } else {
            // Fallback to Esri ArcGIS World Geocoder Gas Station POI (cached 24h)
            const arcStation = await this.geocodingService.findNearestGasStationArcGIS(pLat, pLng, 450);
            if (arcStation) {
              gpsStationByTxId.set(tx.id, {
                stationName: arcStation.name,
                location: arcStation.address || null,
                state: arcStation.state || null,
              });
            }
          }
        }
      } catch {
        // non-fatal GPS station enrichment fallback
      }
    }

    const enrichedData = data.map(tx => {
      tx.metadata = tx.metadata || {};

      // Attach card & vehicle (resolving via tx.vehicleId OR card.vehicleId)
      const card = cards.find(c => c.onafriqAccountId === tx.onafriqAccountId);
      if (card) {
        tx.metadata.cardInfo = {
          maskedCardNumber: card.maskedCardNumber,
          printDetails: card.printDetails,
          cMetadata: card.metadata,
        };
      }

      const resolvedVehicleId = tx.vehicleId || card?.vehicleId || null;
      const vehicle = resolvedVehicleId ? vehicles.find(v => v.id === resolvedVehicleId) : null;
      if (vehicle) tx.vehicle = vehicle as any;

      if (tx.type === TransactionType.CARD_SPEND) {
        tx.metadata.vehiclePlate = tx.metadata.vehiclePlate || tx.vehicle?.plateNumber || 'Unknown Vehicle';
        const hasIotDevice = Boolean(((tx.vehicle as any)?.imei || (tx.vehicle as any)?.cameraImei || '').trim());
        tx.metadata.hasIotDevice = hasIotDevice;

        if (!hasIotDevice) {
          tx.metadata.station = 'No device installed';
        } else {
          const obsMatch = obsByTxId.get(tx.id);
          const gpsMatch = gpsStationByTxId.get(tx.id);

          const obsNameClean =
            obsMatch?.stationName && !isPlaceholderStation(obsMatch.stationName)
              ? obsMatch.stationName
              : null;
          let stationName =
            obsNameClean ||
            gpsMatch?.stationName ||
            (obsMatch?.stationName ? obsMatch.stationName.replace(/\s*—\s*Confirm Name$/i, '').trim() : null) ||
            tx.merchantName;
          if (stationName && stationName.toLowerCase() === 'unknown station') {
            stationName = null;
          }
          if (!stationName && tx.description && tx.description.includes('/')) {
            const parts = tx.description.split('/');
            if (parts.length > 1) {
              stationName = parts[1].trim();
            }
          }
          if (!stationName && tx.metadata?.onafriqData?.referenceInformation) {
            stationName = tx.metadata.onafriqData.referenceInformation;
          }

          const resolvedAddress =
            obsMatch?.location ||
            gpsMatch?.location ||
            tx.metadata.stationAddress ||
            (obsMatch?.stationState ? `${obsMatch.stationState}, Nigeria` : null) ||
            (gpsMatch?.state ? `${gpsMatch.state}, Nigeria` : null);

          tx.merchantName = stationName || tx.merchantName || null;
          tx.metadata.station = stationName || tx.metadata.station || null;
          if (resolvedAddress) {
            tx.metadata.stationAddress = resolvedAddress;
          }
        }
        // Clear legacy hardcoded 731.71 fallback so modal computes live State Benchmark price & Est. Litres
        if (Number(tx.metadata.price) === 731.71) {
          delete tx.metadata.price;
          delete tx.metadata.litres;
        }
      }
      return tx;
    });

    // Summary totals via two simple raw queries.
    // NOTE: totalAmount is scoped to the active filters (date range, type, status, etc).
    // remainingBalance is ALWAYS taken from the company's absolute latest transaction,
    // ignoring any date/type/status filters — it represents the current wallet balance.
    const latestBalanceWhere = companyId
      ? `("userId" IN (SELECT id FROM users WHERE "companyId" = $1) OR "vehicleId" IN (SELECT id FROM vehicles WHERE "companyId" = $1))`
      : `"userId" = $1`;
    const latestBalanceParam = companyId ? companyId : userId;

    const [sumResult, latestResult] = await Promise.all([
      this.transactionRepository.query(
        `SELECT SUM(ABS("amount")) AS sum FROM transactions WHERE ${whereClause}`,
        params,
      ),
      this.transactionRepository.query(
        `SELECT "runningBalance" FROM transactions WHERE ${latestBalanceWhere}
         ORDER BY "transactionDate" DESC NULLS LAST, "transactionTime" DESC NULLS LAST
         LIMIT 1`,
        [latestBalanceParam],
      ),
    ]);

    return {
      data: enrichedData,
      total,
      page,
      limit,
      summary: {
        totalAmount: sumResult[0]?.sum != null ? parseFloat(sumResult[0].sum) : 0,
        remainingBalance: latestResult[0]?.runningBalance != null ? parseFloat(latestResult[0].runningBalance) : 0,
      },
    };
  }

  async getAggregatedTransactions(
    userId: string,
    query: TransactionQueryDto,
    companyId?: string,
  ): Promise<{ data: Transaction[]; total: number; page: number; limit: number; summary?: { totalAmount: number; remainingBalance: number } }> {
    // Note: Transactions are now synced in the background via OnafriqSyncService.
    // We just return the local database results which are kept up to date by the worker.
    // When companyId is provided, all users in the company share the same transaction view.
    return this.findAllByUser(userId, query, companyId);
  }

  async updateTransactionStatus(
    reference: string,
    status: TransactionStatus,
  ): Promise<Transaction> {
    const transaction = await this.transactionRepository.findOne({
      where: { reference },
    });

    if (!transaction) {
      throw new NotFoundException(`Transaction with reference '${reference}' not found`);
    }

    transaction.status = status;
    return this.transactionRepository.save(transaction);
  }

  async findAllTransactions(
    query: TransactionQueryDto,
  ): Promise<{ data: Transaction[]; total: number; page: number; limit: number }> {
    const { page = 1, limit = 10, startDate, endDate, type, status, cid, search } = query;

    const qb = this.transactionRepository.createQueryBuilder('tx')
      .leftJoinAndSelect('tx.user', 'user')
      .leftJoinAndSelect('user.company', 'company')
      .leftJoinAndSelect('tx.vehicle', 'vehicle');

    // Filter by transactionDate (actual date) not createdAt (import date)
    if (startDate && endDate) {
      qb.andWhere(
        `tx."transactionDate" >= :startDate AND tx."transactionDate" < :endDate`,
        { startDate, endDate },
      );
    } else if (startDate) {
      qb.andWhere(
        `tx."transactionDate" >= :startDate`,
        { startDate },
      );
    } else if (endDate) {
      qb.andWhere(
        `tx."transactionDate" < :endDate`,
        { endDate },
      );
    }

    if (type) qb.andWhere('tx.type = :type', { type });
    if (status) qb.andWhere('tx.status = :status', { status });
    if (cid) qb.andWhere('tx.onafriqAccountId = :cid', { cid });

    const total = await qb.getCount();
    const data = await qb
      .orderBy('tx.transactionDate', 'DESC', 'NULLS LAST')
      .addOrderBy('tx.transactionTime', 'DESC', 'NULLS LAST')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    const enrichedData = data.map(tx => {
      if (tx.type === TransactionType.CARD_SPEND) {
        tx.metadata = tx.metadata || {};
        tx.metadata.vehiclePlate = tx.metadata.vehiclePlate || tx.vehicle?.plateNumber || 'Unknown Vehicle';

        let stationName = tx.merchantName;
        if (!stationName && tx.description && tx.description.includes('/')) {
          const parts = tx.description.split('/');
          if (parts.length > 1) {
            stationName = parts[1].trim();
          }
        }

        tx.merchantName = tx.merchantName || stationName || 'Unknown Station';
        tx.metadata.station = tx.metadata.station || stationName || 'Unknown Station';
        tx.metadata.litres = tx.metadata.litres || parseFloat((Math.abs(tx.amount) / 731.71).toFixed(1));
        tx.metadata.price = tx.metadata.price || 731.71;
      }
      return tx;
    });

    return { data: enrichedData, total, page, limit };
  }

  async findAllCardActivity(
    query: TransactionQueryDto,
  ): Promise<{ data: Transaction[]; total: number; page: number; limit: number }> {
    const { page = 1, limit = 10, startDate, endDate, cid, search } = query;

    const qb = this.transactionRepository.createQueryBuilder('tx')
      .leftJoinAndSelect('tx.user', 'user')
      .leftJoinAndSelect('user.company', 'company')
      .leftJoinAndSelect('tx.vehicle', 'vehicle')
      .where('tx.type IN (:...types)', {
        types: [TransactionType.CARD_LOAD, TransactionType.CARD_SPEND, TransactionType.SERVICE_CHARGE],
      });

    // Filter by transactionDate (actual date) not createdAt (import date)
    if (startDate && endDate) {
      qb.andWhere(
        `tx."transactionDate" >= :startDate AND tx."transactionDate" < :endDate`,
        { startDate, endDate },
      );
    } else if (startDate) {
      qb.andWhere(
        `tx."transactionDate" >= :startDate`,
        { startDate },
      );
    } else if (endDate) {
      qb.andWhere(
        `tx."transactionDate" < :endDate`,
        { endDate },
      );
    }

    if (cid) qb.andWhere('tx.onafriqAccountId = :cid', { cid });

    const total = await qb.getCount();
    const data = await qb
      .orderBy('tx.transactionDate', 'DESC', 'NULLS LAST')
      .addOrderBy('tx.transactionTime', 'DESC', 'NULLS LAST')
      .skip((page - 1) * limit)
      .take(limit)
      .getMany();

    const enrichedData = data.map(tx => {
      if (tx.type === TransactionType.CARD_SPEND) {
        tx.metadata = tx.metadata || {};
        tx.metadata.vehiclePlate = tx.metadata.vehiclePlate || tx.vehicle?.plateNumber || 'Unknown Vehicle';

        let stationName = tx.merchantName;
        if (!stationName && tx.description && tx.description.includes('/')) {
          const parts = tx.description.split('/');
          if (parts.length > 1) {
            stationName = parts[1].trim();
          }
        }

        tx.merchantName = tx.merchantName || stationName || 'Unknown Station';
        tx.metadata.station = tx.metadata.station || stationName || 'Unknown Station';
        tx.metadata.litres = tx.metadata.litres || parseFloat((Math.abs(tx.amount) / 731.71).toFixed(1));
        tx.metadata.price = tx.metadata.price || 731.71;
      }
      return tx;
    });

    return { data: enrichedData, total, page, limit };
  }
}
