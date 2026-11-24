import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CompanyIntegration } from './entities/company-integration.entity';
import { IntegrationSyncLog } from './entities/integration-sync-log.entity';
import { CompanyApiKey } from './entities/company-api-key.entity';
import { IntegrationProvider } from './entities/integration-provider.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { IntegrationsService } from './integrations.service';
import {
  ClientIntegrationsController,
  ExternalIntegrationFeedController,
  AdminIntegrationsController,
} from './integrations.controller';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      CompanyIntegration,
      IntegrationSyncLog,
      CompanyApiKey,
      IntegrationProvider,
      Transaction,
      Vehicle,
    ]),
  ],
  controllers: [
    ClientIntegrationsController,
    ExternalIntegrationFeedController,
    AdminIntegrationsController,
  ],
  providers: [IntegrationsService],
  exports: [IntegrationsService],
})
export class IntegrationsModule {}
