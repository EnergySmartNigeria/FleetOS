import { Module } from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { CacheModule } from '@nestjs/cache-manager';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BullModule } from '@nestjs/bullmq';
import { WinstonModule } from 'nest-winston';
import configuration from './config/configuration';
import { winstonConfig } from './common/logger/winston.config';

// Feature Modules
import { AuthModule } from './auth/auth.module';
import { UsersModule } from './users/users.module';
import { CompaniesModule } from './users/companies.module';
import { WalletModule } from './wallet/wallet.module';
import { TransactionsModule } from './transactions/transactions.module';
import { OnafriqModule } from './onafriq/onafriq.module';
import { ReportsModule } from './reports/reports.module';
import { FleetModule } from './fleet/fleet.module';
import { FuelModule } from './fuel/fuel.module';
import { TripsModule } from './trips/trips.module';
import { JimiModule } from './onafriq/jimi.module';
import { AdminModule } from './admin/admin.module';
import { EmailModule } from './email/email.module';
import { AiAgentsModule } from './ai-agents/ai-agents.module';
import { DriverAppModule } from './driver-app/driver-app.module';
import { ResearchLabModule } from './research-lab/research-lab.module';
import { DepotCharger } from './research-lab/entities/depot-charger.entity';
import { DepotChargingSession } from './research-lab/entities/charging-session.entity';
import { SimulatorAssignment } from './research-lab/entities/simulator-assignment.entity';
import { FuelQualityObservation } from './research-lab/entities/fuel-quality-observation.entity';
import { EvBatteryTelemetry } from './research-lab/entities/ev-battery-telemetry.entity';
import { AiAgentProposal } from './ai-agents/entities/ai-agent-proposal.entity';
import { AiUsageLog } from './ai-agents/entities/ai-usage-log.entity';
import { AiCreditRequest } from './ai-agents/entities/ai-credit-request.entity';

// Entities
import { User } from './users/entities/user.entity';
import { Wallet } from './wallet/entities/wallet.entity';
import { Transaction } from './transactions/entities/transaction.entity';
import { OnafriqCard } from './onafriq/entities/onafriq-card.entity';
import { Report } from './reports/entities/report.entity';
import { ReportSchedule } from './reports/entities/report-schedule.entity';
import { Vehicle } from './fleet/entities/vehicle.entity';
import { FuelLog } from './fuel/entities/fuel-log.entity';
import { Trip } from './trips/entities/trip.entity';
import { OdometerReading } from './trips/entities/odometer-reading.entity';
import { Company } from './users/entities/company.entity';
import { Invoice } from './billing/entities/invoice.entity';
import { Geofence } from './fleet/entities/geofence.entity';
import { Driver } from './fleet/entities/driver.entity';
import { SafetyIncident } from './fleet/entities/safety-incident.entity';
import { TelemetryAlarm } from './fleet/entities/telemetry-alarm.entity';
import { TelemetryLog } from './fleet/entities/telemetry-log.entity';
import { WorkOrder } from './fleet/entities/work-order.entity';
import { MaintenanceVendor } from './fleet/entities/maintenance-vendor.entity';
import { SecurityAuditLog } from './fleet/entities/security-audit-log.entity';
import { RegionalFuelPrice } from './fuel/entities/regional-fuel-price.entity';
import { FuelStation } from './fuel/entities/fuel-station.entity';
import { FuelStationBrand } from './fuel/entities/fuel-station-brand.entity';
import { CompanyIntegration } from './integrations/entities/company-integration.entity';
import { IntegrationSyncLog } from './integrations/entities/integration-sync-log.entity';
import { CompanyApiKey } from './integrations/entities/company-api-key.entity';
import { IntegrationProvider } from './integrations/entities/integration-provider.entity';
import { IntegrationsModule } from './integrations/integrations.module';

// Controllers
import { ClientAuthController } from './controllers/client/auth.controller';
import { ClientWalletController } from './controllers/client/wallet.controller';
import { ClientTransactionsController } from './controllers/client/transactions.controller';
import { ClientCardController } from './controllers/client/card.controller';
import { ClientDashboardController } from './controllers/client/dashboard.controller';
import { ClientDashboardService } from './controllers/client/dashboard.service';
import { ClientReportsController } from './controllers/client/reports.controller';
import { ClientVehiclesController } from './controllers/client/vehicles.controller';
import { ClientSettingsController, PublicLogosController } from './controllers/client/settings.controller';
import { BillingModule } from './billing/billing.module';
import { FuelTransaction } from './transactions/entities/fuel-transaction.entity';
import { HealthModule } from './health/health.module';
import { StorageModule } from './common/services/storage.module';
import { ApiRequestLog } from './common/entities/api-request-log.entity';
import { ApiMonitorService } from './common/services/api-monitor.service';
import { ApiMonitorInterceptor } from './common/interceptors/api-monitor.interceptor';
import { ApiMonitorController } from './controllers/admin/api-monitor.controller';

@Module({
  imports: [
    // Configuration
    ConfigModule.forRoot({
      isGlobal: true,
      load: [configuration],
    }),
    WinstonModule.forRoot(winstonConfig),
    ScheduleModule.forRoot(),
    CacheModule.register({
      isGlobal: true,
      ttl: 30000, // 30 seconds default
    }),

    // Queue
    BullModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        connection: {
          host: configService.get('redis.host'),
          port: configService.get('redis.port'),
        },
      }),
      inject: [ConfigService],
    }),

    // Database
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      useFactory: (configService: ConfigService) => ({
        type: 'postgres',
        host: configService.get('database.host'),
        port: configService.get('database.port'),
        username: configService.get('database.username'),
        password: configService.get('database.password'),
        database: configService.get('database.database'),
        extra: {
          max: 10,                       // Supabase free tier max concurrent connections
          idleTimeoutMillis: 30000,
          connectionTimeoutMillis: 15000, // 15s — Supabase pooler can be slow under load
          keepAlive: true,
          keepAliveInitialDelayMillis: 10000,
        },
        entities: [
          User,
          Wallet,
          Transaction,
          OnafriqCard,
          Report,
          Vehicle,
          FuelLog,
          Trip,
          OdometerReading,
          Company,
          Invoice,
          Geofence,
          FuelTransaction,
          Driver,
          SafetyIncident,
          TelemetryAlarm,
          TelemetryLog,
          ReportSchedule,
          WorkOrder,
          MaintenanceVendor,
          SecurityAuditLog,
          RegionalFuelPrice,
          FuelStation,
          FuelStationBrand,
          CompanyIntegration,
          IntegrationSyncLog,
          CompanyApiKey,
          IntegrationProvider,
          ApiRequestLog,
          AiAgentProposal,
          AiUsageLog,
          AiCreditRequest,
          DepotCharger,
          DepotChargingSession,
          SimulatorAssignment,
          FuelQualityObservation,
          EvBatteryTelemetry,
        ],
        autoLoadEntities: true,
        synchronize: configService.get('database.synchronize'),
        logging: configService.get('database.logging'),
      }),
      inject: [ConfigService],
    }),

    // Feature Modules
    AuthModule,
    UsersModule,
    CompaniesModule,
    WalletModule,
    TransactionsModule,
    OnafriqModule,
    ReportsModule,
    JimiModule,
    FleetModule,
    FuelModule,
    TripsModule,
    AdminModule,
    EmailModule,
    BillingModule,
    HealthModule,
    StorageModule,
    IntegrationsModule,
    AiAgentsModule,
    DriverAppModule,
    ResearchLabModule,
    // Repositories for Client Dashboard & API Monitor
    TypeOrmModule.forFeature([Vehicle, OnafriqCard, Transaction, FuelTransaction, Report, Wallet, Company, ApiRequestLog]),
  ],
  controllers: [
    // Client Portal Controllers
    ClientAuthController,
    ClientWalletController,
    ClientTransactionsController,
    ClientCardController,
    ClientDashboardController,
    ClientReportsController,
    ClientVehiclesController,
    ClientSettingsController,
    PublicLogosController,
    ApiMonitorController,
  ],
  providers: [
    ClientDashboardService,
    ApiMonitorService,
    {
      provide: APP_INTERCEPTOR,
      useClass: ApiMonitorInterceptor,
    },
  ],
})
export class AppModule { }
