import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, LessThan } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { TelemetryLog } from './entities/telemetry-log.entity';
import { ConfigService } from '@nestjs/config';
import { HttpService } from '@nestjs/axios';
import * as fs from 'fs';
import * as path from 'path';
import * as zlib from 'zlib';
import * as crypto from 'crypto';
import { firstValueFrom } from 'rxjs';

@Injectable()
export class TelemetryArchiveService {
    private readonly logger = new Logger(TelemetryArchiveService.name);
    private readonly archiveDir = path.join(process.cwd(), 'archives', 'telemetry');

    constructor(
        @InjectRepository(TelemetryLog)
        private readonly telemetryRepository: Repository<TelemetryLog>,
        private readonly configService: ConfigService,
        private readonly httpService: HttpService,
    ) {
        // Ensure archive directory exists
        if (!fs.existsSync(this.archiveDir)) {
            fs.mkdirSync(this.archiveDir, { recursive: true });
        }
    }

    /**
     * Runs every day at 2:00 AM.
     */
    @Cron('0 0 2 * * *')
    async handleArchivingAndPruning() {
        this.logger.log('🚀 Starting daily telemetry archiving and pruning job...');
        
        const retentionDays = Number(this.configService.get('TELEMETRY_RETENTION_DAYS') || 60);
        const cutoffDate = new Date();
        cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

        this.logger.log(`Pruning threshold date: ${cutoffDate.toISOString()} (${retentionDays} days retention)`);

        try {
            // 1. Check if there is telemetry to archive
            const totalToPrune = await this.telemetryRepository.count({
                where: { createdAt: LessThan(cutoffDate) }
            });

            if (totalToPrune === 0) {
                this.logger.log('ℹ️ No telemetry records older than retention threshold found. Skipping archive.');
                return;
            }

            this.logger.log(`📦 Found ${totalToPrune} records to archive and prune.`);

            // 2. Export to CSV in chunks to avoid memory overflow
            const dateStr = new Date().toISOString().split('T')[0];
            const csvFilename = `telemetry-archive-${dateStr}.csv`;
            const csvFilePath = path.join(this.archiveDir, csvFilename);
            const gzipFilePath = `${csvFilePath}.gz`;

            const writeStream = fs.createWriteStream(csvFilePath);
            
            // CSV Headers
            const headers = [
                'id', 'imei', 'vehicleId', 'timestamp', 'latitude', 'longitude', 
                'speed', 'mileage', 'rpm', 'fuelLevel', 'remainingFuelPercentage', 
                'coolantTemp', 'timeSinceEngineStart', 'airFlow', 'intakeAirTemp', 
                'acceleratorPedalPosition', 'relativeThrottleOpening', 
                'absoluteThrottleOpening', 'remainingFuel', 'fuelConsumption', 
                'consumptionMethod', 'isRefuelEvent', 'isAnomaly'
            ].join(',');
            writeStream.write(headers + '\n');

            // Paginated fetching
            const batchSize = 5000;
            let offset = 0;
            let hasMore = true;

            while (hasMore) {
                const batch = await this.telemetryRepository.find({
                    where: { createdAt: LessThan(cutoffDate) },
                    order: { createdAt: 'ASC' },
                    take: batchSize,
                    skip: offset,
                });

                if (batch.length === 0) {
                    hasMore = false;
                    break;
                }

                for (const log of batch) {
                    const row = [
                        log.id,
                        log.imei,
                        log.vehicleId || '',
                        log.timestamp ? log.timestamp.toISOString() : '',
                        log.latitude ?? '',
                        log.longitude ?? '',
                        log.speed ?? '',
                        log.mileage ?? '',
                        log.rpm ?? '',
                        log.fuelLevel ?? '',
                        log.remainingFuelPercentage ?? '',
                        log.coolantTemp ?? '',
                        log.timeSinceEngineStart ?? '',
                        log.airFlow ?? '',
                        log.intakeAirTemp ?? '',
                        log.acceleratorPedalPosition ?? '',
                        log.relativeThrottleOpening ?? '',
                        log.absoluteThrottleOpening ?? '',
                        log.remainingFuel ?? '',
                        log.fuelConsumption ?? '',
                        log.consumptionMethod ?? '',
                        log.isRefuelEvent ? 1 : 0,
                        log.isAnomaly ? 1 : 0
                    ].map(val => {
                        const str = String(val);
                        return str.includes(',') ? `"${str}"` : str;
                    }).join(',');

                    writeStream.write(row + '\n');
                }

                offset += batch.length;
                this.logger.log(`Serialized ${offset} of ${totalToPrune} records...`);
            }

            // Wait for writes to flush to disk
            await new Promise<void>((resolve, reject) => {
                writeStream.on('finish', () => resolve());
                writeStream.on('error', (err) => reject(err));
                writeStream.end();
            });

            this.logger.log(`✅ CSV generated successfully at ${csvFilePath}. Starting Gzip compression...`);

            // 3. Compress to Gzip
            const fileBuffer = fs.readFileSync(csvFilePath);
            const compressed = zlib.gzipSync(fileBuffer);
            fs.writeFileSync(gzipFilePath, compressed);
            this.logger.log(`✅ Gzip compressed successfully to ${gzipFilePath}`);

            // Remove raw CSV file
            fs.unlinkSync(csvFilePath);

            // 4. Try Uploading to Google Drive
            let uploadSuccess = false;
            try {
                uploadSuccess = await this.uploadToGoogleDrive(gzipFilePath);
            } catch (uploadError) {
                this.logger.error(`⚠️ Google Drive upload failed: ${uploadError.message}`);
            }

            if (uploadSuccess) {
                this.logger.log('🎉 Telemetry archive successfully uploaded to Google Drive.');
            } else {
                this.logger.warn(`⚠️ Keeping local compressed archive at: ${gzipFilePath}`);
            }

            // 5. Delete pruned logs from database
            this.logger.log('🧹 Purging archived telemetry records from database...');
            await this.telemetryRepository.delete({
                createdAt: LessThan(cutoffDate)
            });
            this.logger.log('✅ Telemetry pruning completed successfully.');

        } catch (error) {
            this.logger.error(`❌ Critical error during telemetry archiving and pruning: ${error.message}`);
        }
    }

    /**
     * Upload compressed file to Google Drive using HTTP request with Service Account OAuth2 token.
     */
    private async uploadToGoogleDrive(filePath: string): Promise<boolean> {
        const folderId = this.configService.get<string>('GOOGLE_DRIVE_FOLDER_ID');
        const credsRaw = this.configService.get<string>('GOOGLE_DRIVE_CREDENTIALS');

        if (!folderId || !credsRaw) {
            this.logger.warn('Google Drive folder ID or credentials not configured. Skipping Drive upload.');
            return false;
        }

        this.logger.log('Authenticating with Google APIs for Drive upload...');
        const credentials = JSON.parse(credsRaw);
        const accessToken = await this.getGoogleAccessToken(credentials);

        this.logger.log('Uploading file to Google Drive...');
        const fileName = path.basename(filePath);
        const fileMetadata = {
            name: fileName,
            parents: [folderId],
        };

        const fileContent = fs.readFileSync(filePath);
        const boundary = 'foo_bar_baz';
        
        // Construct multipart/related body
        const metadataHeader = 
            `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(fileMetadata)}\r\n`;
        const fileHeader = 
            `\r\n--${boundary}\r\nContent-Type: application/x-gzip\r\n\r\n`;
        const footer = 
            `\r\n--${boundary}--`;

        const body = Buffer.concat([
            Buffer.from(metadataHeader, 'utf8'),
            Buffer.from(fileHeader, 'utf8'),
            fileContent,
            Buffer.from(footer, 'utf8')
        ]);

        const response = await firstValueFrom(
            this.httpService.post(
                'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart',
                body,
                {
                    headers: {
                        Authorization: `Bearer ${accessToken}`,
                        'Content-Type': `multipart/related; boundary=${boundary}`,
                        'Content-Length': body.length,
                    }
                }
            )
        );

        if (response.status === 200 || response.status === 201) {
            this.logger.log(`✅ Upload successful. File ID: ${response.data.id}`);
            return true;
        }

        return false;
    }

    /**
     * Generate OAuth2 Access Token using signed JSON Web Token (JWT).
     */
    private async getGoogleAccessToken(creds: any): Promise<string> {
        const jwtHeader = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
        
        const now = Math.floor(Date.now() / 1000);
        const jwtClaim = Buffer.from(JSON.stringify({
            iss: creds.client_email,
            scope: 'https://www.googleapis.com/auth/drive.file',
            aud: 'https://oauth2.googleapis.com/token',
            exp: now + 3600,
            iat: now,
        })).toString('base64url');

        const signatureInput = `${jwtHeader}.${jwtClaim}`;
        const signer = crypto.createSign('RSA-SHA256');
        signer.update(signatureInput);
        const signature = signer.sign(creds.private_key).toString('base64url');

        const assertion = `${signatureInput}.${signature}`;

        const tokenUrl = 'https://oauth2.googleapis.com/token';
        const params = new URLSearchParams({
            grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
            assertion,
        });

        const response = await firstValueFrom(
            this.httpService.post(tokenUrl, params.toString(), {
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
            })
        );

        return response.data.access_token;
    }
}
