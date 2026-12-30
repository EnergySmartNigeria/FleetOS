import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import * as crypto from 'crypto';
import { AiMultimodalService } from './ai-multimodal.service';

export type PipelineSource = 'DRIVER_REFUEL_SNAP' | 'JC181_DASHCAM_AUTO' | 'WORKSHOP_OR_DAMAGE_SNAP';
export type PipelineVerdict =
  | 'AUTO_VERIFIED'
  | 'FRAUD_FLAGGED'
  | 'DUPLICATE_BLOCKED'
  | 'TRUE_SAFETY_RISK'
  | 'FALSE_ALARM'
  | 'WORK_ORDER_CREATED'
  | 'PENDING_REVIEW';

@Injectable()
export class MultimodalPipelineService implements OnModuleInit {
  private readonly logger = new Logger(MultimodalPipelineService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly multimodal: AiMultimodalService,
  ) {}

  async onModuleInit() {
    try {
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS multimodal_pipeline_events (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          company_id VARCHAR(64) NOT NULL,
          vehicle_id VARCHAR(64),
          vehicle_plate VARCHAR(40),
          driver_name VARCHAR(120),
          source_type VARCHAR(40) NOT NULL,
          verdict VARCHAR(40) NOT NULL DEFAULT 'PENDING_REVIEW',
          image_sha256 VARCHAR(64),
          extracted_json JSONB,
          linked_transaction_id VARCHAR(64),
          linked_work_order_id VARCHAR(64),
          linked_fraud_alert_id VARCHAR(64),
          linked_price_obs_id VARCHAR(64),
          gps_lat DOUBLE PRECISION,
          gps_lng DOUBLE PRECISION,
          summary TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await this.dataSource.query(`
        CREATE INDEX IF NOT EXISTS idx_mm_pipeline_company_created
        ON multimodal_pipeline_events (company_id, created_at DESC);
      `);
      await this.dataSource.query(`
        CREATE INDEX IF NOT EXISTS idx_mm_pipeline_sha256
        ON multimodal_pipeline_events (image_sha256);
      `);
    } catch (err: any) {
      this.logger.warn(`MultimodalPipeline init warning: ${err?.message}`);
    }
  }

  private hashImage(dataUrlOrBase64: string): string {
    return crypto.createHash('sha256').update(String(dataUrlOrBase64 || '').trim()).digest('hex');
  }

  /**
   * SOURCE 1 (AUTOMATIC): Driver App snaps Pump Meter / Receipt at the filling station.
   * -> Checks SHA-256 duplicate photo reuse
   * -> Runs Claude Vision extraction
   * -> Auto-reconciles against Onafriq card debit within +/- 60 mins
   * -> Auto-feeds verified ₦/L pump prices into station_price_observations (National Datasets 1 & 2!)
   * -> Auto-fires Fraud Center alert if mismatched or duplicate photo reused
   */
  async ingestDriverRefuelSnap(params: {
    companyId: string;
    userId: string;
    vehicleId?: string;
    vehiclePlate?: string;
    driverName?: string;
    pumpOrReceiptImageDataUrl: string;
    gpsLat?: number;
    gpsLng?: number;
    state?: string;
  }) {
    const sha = this.hashImage(params.pumpOrReceiptImageDataUrl);

    // 1. Duplicate Photo Fraud Guard
    const dupRows = await this.dataSource.query(
      `SELECT id, created_at FROM multimodal_pipeline_events WHERE image_sha256 = $1 LIMIT 1`,
      [sha],
    );
    if (dupRows && dupRows.length > 0) {
      const fraudId = await this.createFraudAlertSafe({
        companyId: params.companyId,
        vehicleId: params.vehicleId || null,
        vehiclePlate: params.vehiclePlate || null,
        driverName: params.driverName || null,
        fraudType: 'RECEIPT_FORGERY',
        severity: 'CRITICAL',
        title: `Duplicate Refuel Photo Reused (${params.vehiclePlate || 'Vehicle'})`,
        description: `Driver attempted to submit an identical pump/receipt photo already used on ${new Date(dupRows[0].created_at).toLocaleString()}.`,
        amount: 0,
      });

      const saved = await this.savePipelineEvent({
        companyId: params.companyId,
        vehicleId: params.vehicleId,
        vehiclePlate: params.vehiclePlate,
        driverName: params.driverName,
        sourceType: 'DRIVER_REFUEL_SNAP',
        verdict: 'DUPLICATE_BLOCKED',
        imageSha256: sha,
        extractedJson: { duplicateOfEventId: dupRows[0].id },
        linkedFraudAlertId: fraudId,
        gpsLat: params.gpsLat,
        gpsLng: params.gpsLng,
        summary: 'Blocked duplicate pump/receipt photo reuse and alerted Fraud Center.',
      });
      return { ok: true, verdict: 'DUPLICATE_BLOCKED', event: saved };
    }

    // 2. Find matching recent Onafriq card debit (+/- 60 mins) for 3-way reconciliation
    let matchedTx: any = null;
    if (params.vehicleId) {
      const txRows = await this.dataSource.query(
        `
        SELECT t.id, ABS(t.amount::float) AS amount_ngn, t."merchantName", t."createdAt"
        FROM transactions t
        LEFT JOIN onafriq_cards oc ON oc."onafriqAccountId" = t."onafriqAccountId"
        WHERE (t."vehicleId"::text = $1 OR oc."vehicleId"::text = $1)
          AND t."createdAt" >= NOW() - INTERVAL '90 minutes'
          AND (UPPER(COALESCE(t.type::text, '')) LIKE '%DEBIT%' OR UPPER(COALESCE(t.type::text, '')) LIKE '%SPEND%' OR UPPER(COALESCE(t.type::text, '')) LIKE '%PURCHASE%')
        ORDER BY t."createdAt" DESC
        LIMIT 1
        `,
        [params.vehicleId],
      );
      matchedTx = txRows?.[0] || null;
    }

    // 3. Run Claude Vision OCR on the pump/receipt photo
    const vision = await this.multimodal.analyzeFuelReceipt({
      companyId: params.companyId,
      userId: params.userId,
      imageDataUrl: params.pumpOrReceiptImageDataUrl,
      vehiclePlate: params.vehiclePlate,
      cardDebitAmountNgn: matchedTx ? Number(matchedTx.amount_ngn) : undefined,
    });

    const a: any = vision.analysis || {};
    const receiptTotal = Number(a.totalAmountNgn || 0);
    const litres = Number(a.litresDispensed || 0);
    const pricePerLitre = Number(a.pricePerLitreNgn || (litres > 0 && receiptTotal > 0 ? receiptTotal / litres : 0));
    const cardTotal = matchedTx ? Number(matchedTx.amount_ngn) : 0;

    let verdict: PipelineVerdict = 'AUTO_VERIFIED';
    let linkedFraudId: string | null = null;
    let linkedPriceObsId: string | null = null;

    const variancePct = cardTotal > 0 && receiptTotal > 0
      ? Math.abs(cardTotal - receiptTotal) / cardTotal * 100
      : 0;

    if (
      a.cardMatchVerdict === 'AMOUNT_MISMATCH' ||
      a.cardMatchVerdict === 'SUSPICIOUS_RECEIPT' ||
      variancePct > 5
    ) {
      verdict = 'FRAUD_FLAGGED';
      linkedFraudId = await this.createFraudAlertSafe({
        companyId: params.companyId,
        vehicleId: params.vehicleId || null,
        vehiclePlate: params.vehiclePlate || null,
        driverName: params.driverName || null,
        transactionId: matchedTx?.id || null,
        merchantName: a.stationName || matchedTx?.merchantName || null,
        fraudType: 'OVER_BILLING',
        severity: variancePct > 15 ? 'CRITICAL' : 'HIGH',
        title: `Pump Receipt Mismatch (${params.vehiclePlate || 'Vehicle'}): Card ₦${Math.round(cardTotal).toLocaleString()} vs Pump ₦${Math.round(receiptTotal).toLocaleString()}`,
        description: a.summary || `Variance of ${variancePct.toFixed(1)}% detected between Onafriq card debit and snapped pump/receipt photo.`,
        amount: Math.abs(cardTotal - receiptTotal),
      });
    } else if (litres > 0 && pricePerLitre > 200 && pricePerLitre < 3000) {
      // 4. AUTO-FEED NATIONAL DATASETS (station_price_observations)!
      try {
        const obsRows = await this.dataSource.query(
          `
          INSERT INTO station_price_observations
            ("vehicleId", "vehiclePlate", "stationName", "stationState", "fuelType", "amountPaid", "litresAdded", "calculatedPricePerLitre", "transactionId", status, notes, "detectedAt", "createdAt", "updatedAt")
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'APPROVED', 'Auto-verified via Driver Pump/Receipt Vision Pipeline', NOW(), NOW(), NOW())
          RETURNING id
          `,
          [
            params.vehicleId || 'UNLINKED',
            params.vehiclePlate || 'UNKNOWN',
            a.stationName || matchedTx?.merchantName || 'Verified Filling Station',
            params.state || 'Lagos',
            ['PMS', 'AGO', 'DPK'].includes(String(a.fuelType || '').toUpperCase()) ? String(a.fuelType).toUpperCase() : 'PMS',
            receiptTotal || cardTotal,
            litres,
            Math.round(pricePerLitre * 100) / 100,
            matchedTx?.id || null,
          ],
        );
        linkedPriceObsId = obsRows?.[0]?.id || null;
      } catch (err: any) {
        this.logger.warn(`Auto-feed station_price_observations skipped: ${err?.message}`);
      }
    }

    const saved = await this.savePipelineEvent({
      companyId: params.companyId,
      vehicleId: params.vehicleId,
      vehiclePlate: params.vehiclePlate,
      driverName: params.driverName,
      sourceType: 'DRIVER_REFUEL_SNAP',
      verdict,
      imageSha256: sha,
      extractedJson: a,
      linkedTransactionId: matchedTx?.id || null,
      linkedFraudAlertId: linkedFraudId,
      linkedPriceObsId,
      gpsLat: params.gpsLat,
      gpsLng: params.gpsLng,
      summary: a.summary || `Pump/Receipt processed (${verdict}).`,
    });

    return {
      ok: true,
      verdict,
      fedToNationalDatasets: Boolean(linkedPriceObsId),
      fraudAlertCreated: Boolean(linkedFraudId),
      event: saved,
    };
  }

  /**
   * SOURCE 2 (AUTOMATIC): JC181 Dashcam Event-Frame Auto-Triage Sweep
   * Scans recent DMS/ADAS/Harsh telemetry_alarms that include a media/snapshot URL,
   * downloads the keyframe automatically, runs Claude Haiku 4.5 Vision, and records
   * True Safety Risk vs. False Alarm without manual upload.
   */
  @Cron('*/30 * * * *')
  async scheduledDashcamSweep() {
    try {
      const companies = await this.dataSource.query(`SELECT DISTINCT "companyId" FROM vehicles WHERE "cameraImei" IS NOT NULL LIMIT 25`);
      for (const c of companies) {
        if (c.companyId) {
          await this.runDashcamAutoSweepForCompany(c.companyId, 'SYSTEM_CRON', 3);
        }
      }
    } catch (err: any) {
      this.logger.warn(`Scheduled dashcam sweep warning: ${err?.message}`);
    }
  }

  async runDashcamAutoSweepForCompany(companyId: string, userId: string, limit = 5) {
    const alarms = await this.dataSource.query(
      `
      SELECT ta.id, ta."vehicleId", v."plateNumber", v."assignedDriver", ta."alarmName", ta.speed, ta."mediaUrl", ta."createdAt"
      FROM telemetry_alarms ta
      INNER JOIN vehicles v ON v.id::text = ta."vehicleId"::text
      WHERE v."companyId"::text = $1
        AND ta."mediaUrl" IS NOT NULL
        AND TRIM(ta."mediaUrl") LIKE 'http%'
        AND ta."createdAt" >= NOW() - INTERVAL '48 hours'
        AND NOT EXISTS (
          SELECT 1 FROM multimodal_pipeline_events e
          WHERE e.source_type = 'JC181_DASHCAM_AUTO'
            AND e.extracted_json->>'alarmId' = ta.id::text
        )
      ORDER BY ta."createdAt" DESC
      LIMIT $2
      `,
      [companyId, limit],
    );

    let processed = 0;
    const events: any[] = [];

    for (const al of alarms) {
      try {
        const resp = await fetch(al.mediaUrl);
        if (!resp.ok) continue;
        const ct = resp.headers.get('content-type') || 'image/jpeg';
        if (!ct.startsWith('image/')) continue;
        const buf = Buffer.from(await resp.arrayBuffer());
        if (buf.length < 500 || buf.length > 5 * 1024 * 1024) continue;
        const dataUrl = `data:${ct.split(';')[0]};base64,${buf.toString('base64')}`;

        const vision = await this.multimodal.analyzeDashcamFrame({
          companyId,
          userId,
          imageDataUrl: dataUrl,
          vehiclePlate: al.plateNumber,
          alarmType: al.alarmName,
          speedKmh: al.speed != null ? Number(al.speed) : undefined,
        });

        const a: any = vision.analysis || {};
        const verdict: PipelineVerdict =
          a.verdict === 'FALSE_ALARM' ? 'FALSE_ALARM' : a.verdict === 'TRUE_SAFETY_RISK' ? 'TRUE_SAFETY_RISK' : 'PENDING_REVIEW';

        const saved = await this.savePipelineEvent({
          companyId,
          vehicleId: al.vehicleId,
          vehiclePlate: al.plateNumber,
          driverName: al.assignedDriver,
          sourceType: 'JC181_DASHCAM_AUTO',
          verdict,
          imageSha256: this.hashImage(dataUrl),
          extractedJson: { ...a, alarmId: al.id, alarmName: al.alarmName, mediaUrl: al.mediaUrl },
          summary: a.coachingRecommendation || a.summary || `JC181 frame triaged as ${verdict}.`,
        });

        processed++;
        events.push(saved);
      } catch (err: any) {
        this.logger.warn(`Dashcam auto-triage skipped for alarm ${al.id}: ${err?.message}`);
      }
    }

    return { ok: true, candidatesFound: alarms.length, processed, events };
  }

  /**
   * SOURCE 3 (AUTOMATIC): Driver Breakdown/Damage Snap OR Workshop Vendor Job Card Invoice
   * -> Runs Claude Vision to extract parts, labour, cost & severity
   * -> Auto-creates a PENDING Work Order in Maintenance (feeding National Dataset 5!)
   */
  async ingestWorkshopOrDamageSnap(params: {
    companyId: string;
    userId: string;
    vehicleId?: string;
    vehiclePlate?: string;
    vehicleModel?: string;
    driverName?: string;
    imageDataUrl: string;
  }) {
    const sha = this.hashImage(params.imageDataUrl);
    const vision = await this.multimodal.analyzeWorkshopScan({
      companyId: params.companyId,
      userId: params.userId,
      imageDataUrl: params.imageDataUrl,
      vehiclePlate: params.vehiclePlate,
      vehicleModel: params.vehicleModel,
    });

    const a: any = vision.analysis || {};
    let workOrderId: string | null = null;

    if (params.vehicleId) {
      try {
        const woType = ['PREVENTIVE', 'CORRECTIVE', 'INSPECTION', 'BREAKDOWN'].includes(String(a.workOrderType || '').toUpperCase())
          ? String(a.workOrderType).toUpperCase()
          : 'CORRECTIVE';
        const woRows = await this.dataSource.query(
          `
          INSERT INTO work_orders
            ("vehicleId", "companyId", type, status, title, description, "serviceCenter", cost, "createdAt", "updatedAt")
          VALUES ($1, $2, $3, 'PENDING', $4, $5, $6, $7, NOW(), NOW())
          RETURNING id
          `,
          [
            params.vehicleId,
            params.companyId,
            woType,
            String(a.suggestedWorkOrderTitle || 'Auto-Detected Maintenance Issue').slice(0, 180),
            String(a.recommendedAction || a.summary || 'Auto-created from Multimodal Vision Pipeline.'),
            a.vendorName || null,
            a.estimatedTotalNgn ? Number(a.estimatedTotalNgn) : null,
          ],
        );
        workOrderId = woRows?.[0]?.id || null;
      } catch (err: any) {
        this.logger.warn(`Auto work-order creation skipped: ${err?.message}`);
      }
    }

    const saved = await this.savePipelineEvent({
      companyId: params.companyId,
      vehicleId: params.vehicleId,
      vehiclePlate: params.vehiclePlate,
      driverName: params.driverName,
      sourceType: 'WORKSHOP_OR_DAMAGE_SNAP',
      verdict: workOrderId ? 'WORK_ORDER_CREATED' : 'PENDING_REVIEW',
      imageSha256: sha,
      extractedJson: a,
      linkedWorkOrderId: workOrderId,
      summary: a.recommendedAction || a.summary || 'Workshop/damage photo analyzed.',
    });

    return {
      ok: true,
      workOrderCreated: Boolean(workOrderId),
      workOrderId,
      event: saved,
    };
  }

  async listPipelineFeed(companyId: string, limit = 40) {
    const rows = await this.dataSource.query(
      `
      SELECT * FROM multimodal_pipeline_events
      WHERE company_id = $1
      ORDER BY created_at DESC
      LIMIT $2
      `,
      [companyId, limit],
    );

    const statsRows = await this.dataSource.query(
      `
      SELECT
        COUNT(*)::int AS total,
        SUM(CASE WHEN verdict = 'AUTO_VERIFIED' THEN 1 ELSE 0 END)::int AS verified_count,
        SUM(CASE WHEN verdict IN ('FRAUD_FLAGGED', 'DUPLICATE_BLOCKED') THEN 1 ELSE 0 END)::int AS fraud_count,
        SUM(CASE WHEN source_type = 'JC181_DASHCAM_AUTO' THEN 1 ELSE 0 END)::int AS dashcam_count,
        SUM(CASE WHEN linked_work_order_id IS NOT NULL THEN 1 ELSE 0 END)::int AS work_orders_count,
        SUM(CASE WHEN linked_price_obs_id IS NOT NULL THEN 1 ELSE 0 END)::int AS dataset_feeds_count
      FROM multimodal_pipeline_events
      WHERE company_id = $1
      `,
      [companyId],
    );

    return {
      stats: statsRows?.[0] || {
        total: 0,
        verified_count: 0,
        fraud_count: 0,
        dashcam_count: 0,
        work_orders_count: 0,
        dataset_feeds_count: 0,
      },
      events: rows,
    };
  }

  private async savePipelineEvent(data: {
    companyId: string;
    vehicleId?: string | null;
    vehiclePlate?: string | null;
    driverName?: string | null;
    sourceType: PipelineSource;
    verdict: PipelineVerdict;
    imageSha256?: string | null;
    extractedJson: any;
    linkedTransactionId?: string | null;
    linkedWorkOrderId?: string | null;
    linkedFraudAlertId?: string | null;
    linkedPriceObsId?: string | null;
    gpsLat?: number | null;
    gpsLng?: number | null;
    summary: string;
  }) {
    const rows = await this.dataSource.query(
      `
      INSERT INTO multimodal_pipeline_events
        (company_id, vehicle_id, vehicle_plate, driver_name, source_type, verdict, image_sha256, extracted_json, linked_transaction_id, linked_work_order_id, linked_fraud_alert_id, linked_price_obs_id, gps_lat, gps_lng, summary)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10, $11, $12, $13, $14, $15)
      RETURNING *
      `,
      [
        data.companyId,
        data.vehicleId || null,
        data.vehiclePlate || null,
        data.driverName || null,
        data.sourceType,
        data.verdict,
        data.imageSha256 || null,
        JSON.stringify(data.extractedJson || {}),
        data.linkedTransactionId || null,
        data.linkedWorkOrderId || null,
        data.linkedFraudAlertId || null,
        data.linkedPriceObsId || null,
        data.gpsLat ?? null,
        data.gpsLng ?? null,
        data.summary,
      ],
    );
    return rows?.[0] || null;
  }

  private async createFraudAlertSafe(data: {
    companyId: string;
    vehicleId?: string | null;
    vehiclePlate?: string | null;
    driverName?: string | null;
    transactionId?: string | null;
    merchantName?: string | null;
    fraudType: string;
    severity: string;
    title: string;
    description: string;
    amount: number;
  }): Promise<string | null> {
    try {
      const rows = await this.dataSource.query(
        `
        INSERT INTO fraud_alerts
          ("companyId", "vehicleId", "vehiclePlate", "driverName", "transactionId", "merchantName", category, "fraudType", severity, "riskScore", status, title, description, amount, "detectedAt", "createdAt", "updatedAt")
        VALUES ($1, $2, $3, $4, $5, $6, 'INTERNAL_DRIVER', $7, $8, 88, 'OPEN', $9, $10, $11, NOW(), NOW(), NOW())
        RETURNING id
        `,
        [
          data.companyId,
          data.vehicleId || null,
          data.vehiclePlate || null,
          data.driverName || null,
          data.transactionId || null,
          data.merchantName || null,
          data.fraudType,
          data.severity,
          data.title.slice(0, 235),
          data.description,
          Math.round(Number(data.amount || 0) * 100) / 100,
        ],
      );
      return rows?.[0]?.id || null;
    } catch (err: any) {
      this.logger.warn(`Auto fraud alert skipped: ${err?.message}`);
      return null;
    }
  }
}
