import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Job } from 'bullmq';
import { Logger, Injectable } from '@nestjs/common';
import { OnafriqService } from '../onafriq.service';
import { EmailService } from '../../email/email.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { FailedBulkImport } from '../entities/failed-bulk-import.entity';

@Processor('bulk_import')
@Injectable()
export class BulkImportProcessor extends WorkerHost {
  private readonly logger = new Logger(BulkImportProcessor.name);

  constructor(
    private readonly onafriqService: OnafriqService,
    private readonly emailService: EmailService,
    @InjectRepository(FailedBulkImport)
    private readonly failedBulkImportRepository: Repository<FailedBulkImport>,
  ) {
    super();
  }

  async process(job: Job<any, any, string>): Promise<any> {
    const { rows, companyId, adminEmail } = job.data;
    
    this.logger.log(`[Bulk Import Job ${job.id}] Starting import of ${rows.length} cards for company ${companyId}`);
    
    let success = 0;
    let failed = 0;
    const failedRows: { row: number; accountId: string; error: string }[] = [];

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const accountId = row.accountId;
      const contractId = row.contractId;

      if (!accountId) continue;

      try {
        await this.onafriqService.importRegisteredCard(accountId, companyId, contractId);
        success++;
      } catch (err) {
        failed++;
        const errorMessage = err.message || 'Unknown error';
        this.logger.error(`[Bulk Import Job ${job.id}] ❌ Row ${i + 2}: Failed to import account "${accountId}" for company ${companyId}. Error: ${errorMessage}`);
        failedRows.push({ row: i + 2, accountId, error: errorMessage });
        
        await this.failedBulkImportRepository.save({
          companyId,
          accountId,
          contractId,
          errorMessage
        }).catch(dbErr => this.logger.error(`Failed to save ledger record for ${accountId}: ${dbErr.message}`));
      }

      // Wait 30 seconds to avoid Onafriq rate limits
      await new Promise(resolve => setTimeout(resolve, 30000));
      
      // Update progress
      const progress = Math.round(((i + 1) / rows.length) * 100);
      await job.updateProgress(progress);
    }

    this.logger.log(`[Bulk Import Job ${job.id}] Completed bulk import. Success: ${success}, Failed: ${failed}`);
    
    if (adminEmail) {
      try {
        await this.emailService.sendBulkImportReport(adminEmail, rows.length, success, failed, failedRows);
        this.logger.log(`[Bulk Import Job ${job.id}] Email report sent to ${adminEmail}`);
      } catch (emailErr) {
        this.logger.error(`[Bulk Import Job ${job.id}] Failed to send email report to ${adminEmail}: ${emailErr.message}`);
      }
    }
    
    return { success, failed, total: rows.length };
  }
}
