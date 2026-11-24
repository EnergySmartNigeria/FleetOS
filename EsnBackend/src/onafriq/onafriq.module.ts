import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { BullModule } from '@nestjs/bullmq';
import { BulkImportProcessor } from './processors/bulk-import.processor';
import { OnafriqService } from './onafriq.service';
import { OnafriqCard } from './entities/onafriq-card.entity';
import { FailedBulkImport } from './entities/failed-bulk-import.entity';
import { OnafriqWebhookController } from './controllers/webhook.controller';
import { WebhookBasicAuthGuard } from './guards/webhook-basic-auth.guard';
import { Transaction } from '../transactions/entities/transaction.entity';
import { FuelTransaction } from '../transactions/entities/fuel-transaction.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { User } from '../users/entities/user.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';

import { FuelFraudService } from '../fleet/fuel-fraud.service';
import { TelemetryLog } from '../fleet/entities/telemetry-log.entity';
import { SafetyIncident } from '../fleet/entities/safety-incident.entity';
import { EmailModule } from '../email/email.module';

import { FleetModule } from '../fleet/fleet.module';

@Module({
  imports: [
    forwardRef(() => FleetModule),
    EmailModule,
    BullModule.registerQueue({
      name: 'bulk_import',
    }),
    TypeOrmModule.forFeature([
      OnafriqCard,
      FailedBulkImport,
      Transaction,
      FuelTransaction,
      Wallet,
      User,
      Vehicle,
      TelemetryLog,
      SafetyIncident,
    ]),
    HttpModule,
    ConfigModule,
  ],
  controllers: [OnafriqWebhookController],
  providers: [OnafriqService, WebhookBasicAuthGuard, BulkImportProcessor],
  exports: [OnafriqService],
})
export class OnafriqModule { }
