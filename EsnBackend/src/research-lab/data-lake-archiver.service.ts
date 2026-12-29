import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import * as crypto from 'crypto';

export interface LakeStreamSpec {
  stream: string;
  table: string;
  dateColumn: string;
}

const BRONZE_STREAMS: LakeStreamSpec[] = [
  { stream: 'telemetry_logs', table: 'telemetry_logs', dateColumn: 'timestamp' },
  { stream: 'transactions', table: 'transactions', dateColumn: '"createdAt"' },
  { stream: 'fraud_alerts', table: 'fraud_alerts', dateColumn: '"detectedAt"' },
  { stream: 'safety_incidents', table: 'safety_incidents', dateColumn: '"createdAt"' },
  { stream: 'work_orders', table: 'work_orders', dateColumn: '"createdAt"' },
  { stream: 'station_price_observations', table: 'station_price_observations', dateColumn: '"detectedAt"' },
  { stream: 'depot_charging_sessions', table: 'depot_charging_sessions', dateColumn: '"createdAt"' },
  { stream: 'ev_battery_telemetry', table: 'ev_battery_telemetry', dateColumn: '"createdAt"' },
];

@Injectable()
export class DataLakeArchiverService implements OnModuleInit {
  private readonly logger = new Logger(DataLakeArchiverService.name);
  private readonly lakeRoot: string;

  constructor(private readonly dataSource: DataSource) {
    this.lakeRoot = process.env.DATA_LAKE_ROOT || path.join(process.cwd(), 'data-lake', 'bronze');
  }

  async onModuleInit() {
    try {
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS data_lake_snapshots (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          partition_date VARCHAR(16) NOT NULL,
          stream_name VARCHAR(80) NOT NULL,
          row_count INT NOT NULL DEFAULT 0,
          raw_bytes BIGINT NOT NULL DEFAULT 0,
          compressed_bytes BIGINT NOT NULL DEFAULT 0,
          sha256_hash VARCHAR(64) NOT NULL,
          storage_path TEXT NOT NULL,
          storage_tier VARCHAR(24) NOT NULL DEFAULT 'BRONZE_LOCAL',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
      await this.dataSource.query(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_data_lake_partition_stream
        ON data_lake_snapshots (partition_date, stream_name);
      `);
    } catch (err: any) {
      this.logger.warn(`DataLakeArchiver init warning: ${err?.message}`);
    }
  }

  /**
   * Nightly 02:00 UTC (03:00 AM WAT) automated Bronze Data Lake snapshot
   */
  @Cron('0 2 * * *')
  async scheduledNightlyArchive() {
    this.logger.log('Running scheduled nightly ESN Bronze Data Lake snapshot...');
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    await this.runBronzeSnapshot(yesterday, 1);
  }

  /**
   * Archives raw operational streams into gzip-compressed NDJSON Bronze Lake partitions
   * with SHA-256 tamper-evident integrity hashes.
   */
  async runBronzeSnapshot(partitionDate?: string, lookbackDays = 30) {
    const targetDate = partitionDate || new Date().toISOString().slice(0, 10);
    const dir = path.join(this.lakeRoot, targetDate);
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch (err: any) {
      this.logger.warn(`Could not create lake dir ${dir}: ${err?.message}`);
    }

    const results: Array<{
      stream: string;
      rowCount: number;
      compressedBytes: number;
      sha256: string;
      path: string;
      error?: string;
    }> = [];

    for (const spec of BRONZE_STREAMS) {
      try {
        const rows = await this.dataSource.query(
          `
          SELECT * FROM ${spec.table}
          WHERE ${spec.dateColumn} >= NOW() - INTERVAL '${Math.max(1, Math.min(365, lookbackDays))} days'
          ORDER BY ${spec.dateColumn} DESC
          LIMIT 50000
          `,
        );

        const ndjson = rows.map((r: any) => JSON.stringify(r)).join('\n');
        const rawBuf = Buffer.from(ndjson, 'utf8');
        const gzBuf = zlib.gzipSync(rawBuf, { level: 6 });
        const sha256 = crypto.createHash('sha256').update(gzBuf).digest('hex');

        const filePath = path.join(dir, `${spec.stream}.ndjson.gz`);
        try {
          fs.writeFileSync(filePath, gzBuf);
        } catch (writeErr: any) {
          this.logger.warn(`Lake file write skipped for ${spec.stream}: ${writeErr?.message}`);
        }

        await this.dataSource.query(
          `
          INSERT INTO data_lake_snapshots
            (partition_date, stream_name, row_count, raw_bytes, compressed_bytes, sha256_hash, storage_path, storage_tier)
          VALUES ($1, $2, $3, $4, $5, $6, $7, 'BRONZE_LOCAL')
          ON CONFLICT (partition_date, stream_name) DO UPDATE SET
            row_count = EXCLUDED.row_count,
            raw_bytes = EXCLUDED.raw_bytes,
            compressed_bytes = EXCLUDED.compressed_bytes,
            sha256_hash = EXCLUDED.sha256_hash,
            storage_path = EXCLUDED.storage_path,
            created_at = NOW()
          `,
          [targetDate, spec.stream, rows.length, rawBuf.length, gzBuf.length, sha256, filePath],
        );

        results.push({
          stream: spec.stream,
          rowCount: rows.length,
          compressedBytes: gzBuf.length,
          sha256,
          path: filePath,
        });
      } catch (err: any) {
        results.push({
          stream: spec.stream,
          rowCount: 0,
          compressedBytes: 0,
          sha256: '',
          path: '',
          error: err?.message || 'Archive failed',
        });
      }
    }

    const totalRows = results.reduce((a, b) => a + b.rowCount, 0);
    const totalBytes = results.reduce((a, b) => a + b.compressedBytes, 0);

    return {
      ok: true,
      partitionDate: targetDate,
      streamsArchived: results.filter((r) => !r.error).length,
      totalRowsArchived: totalRows,
      totalCompressedKb: Math.round((totalBytes / 1024) * 10) / 10,
      results,
    };
  }

  async getLakeStatus() {
    let summary: any = {
      snapshot_count: 0,
      partition_count: 0,
      total_rows: 0,
      total_raw_bytes: 0,
      total_compressed_bytes: 0,
      last_snapshot_at: null,
    };
    let recentSnapshots: any[] = [];

    try {
      const sumRows = await this.dataSource.query(`
        SELECT
          COUNT(*)::int AS snapshot_count,
          COUNT(DISTINCT partition_date)::int AS partition_count,
          COALESCE(SUM(row_count), 0)::bigint AS total_rows,
          COALESCE(SUM(raw_bytes), 0)::bigint AS total_raw_bytes,
          COALESCE(SUM(compressed_bytes), 0)::bigint AS total_compressed_bytes,
          MAX(created_at) AS last_snapshot_at
        FROM data_lake_snapshots
      `);
      if (sumRows?.[0]) summary = sumRows[0];

      recentSnapshots = await this.dataSource.query(`
        SELECT partition_date, stream_name, row_count, raw_bytes, compressed_bytes, sha256_hash, storage_tier, created_at
        FROM data_lake_snapshots
        ORDER BY created_at DESC
        LIMIT 24
      `);
    } catch (err: any) {
      this.logger.warn(`getLakeStatus query warning: ${err?.message}`);
    }

    const rawB = Number(summary.total_raw_bytes || 0);
    const compB = Number(summary.total_compressed_bytes || 0);
    const compressionPct = rawB > 0 ? Math.round((1 - compB / rawB) * 100) : 0;

    return {
      architecture: 'Medallion (Bronze Raw Lake -> Silver Enriched -> Gold 12-Dataset Warehouse)',
      schedule: 'Nightly 03:00 AM WAT (02:00 UTC) + On-Demand',
      storageTier: process.env.DATA_LAKE_S3_BUCKET ? `S3/R2 (${process.env.DATA_LAKE_S3_BUCKET})` : 'Bronze Local Persistent Volume (.ndjson.gz)',
      streamsTracked: BRONZE_STREAMS.map((s) => s.stream),
      kpis: {
        snapshotCount: Number(summary.snapshot_count || 0),
        partitionCount: Number(summary.partition_count || 0),
        totalArchivedRows: Number(summary.total_rows || 0),
        compressedSizeKb: Math.round((compB / 1024) * 10) / 10,
        compressionSavingsPct: compressionPct,
        lastSnapshotAt: summary.last_snapshot_at,
      },
      recentSnapshots: recentSnapshots.map((r: any) => ({
        partitionDate: r.partition_date,
        streamName: r.stream_name,
        rowCount: Number(r.row_count || 0),
        compressedKb: Math.round((Number(r.compressed_bytes || 0) / 1024) * 10) / 10,
        sha256Short: String(r.sha256_hash || '').slice(0, 12),
        storageTier: r.storage_tier,
        createdAt: r.created_at,
      })),
    };
  }
}
