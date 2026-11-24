import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Vehicle } from './entities/vehicle.entity';
import { TelemetryLog } from './entities/telemetry-log.entity';
import { OdometerReading } from '../trips/entities/odometer-reading.entity';
import { Trip } from '../trips/entities/trip.entity';
import { TelemetryAlarm } from './entities/telemetry-alarm.entity';
import { FleetService } from './fleet.service';
import { JimiSyncService } from './jimi-sync.service';
import { FleetController } from './fleet.controller';
import { FleetIncidentsController } from './fleet-incidents.controller';
import { JimiWebhookController } from './jimi-webhook.controller';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { UsersModule } from '../users/users.module';
import { OnafriqModule } from '../onafriq/onafriq.module';
import { JimiClient } from '../common/clients/jimi.client';
import { HttpModule } from '@nestjs/axios';
import { Geofence } from './entities/geofence.entity';
import { GeofenceService } from './geofence.service';
import { GeofenceController } from './geofence.controller';
import { Driver } from './entities/driver.entity';
import { SafetyIncident } from './entities/safety-incident.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { FuelTransaction } from '../transactions/entities/fuel-transaction.entity';
import { WorkOrder } from './entities/work-order.entity';
import { MaintenanceVendor } from './entities/maintenance-vendor.entity';
import { SecurityAuditLog } from './entities/security-audit-log.entity';
import { Company } from '../users/entities/company.entity';
import { EmailModule } from '../email/email.module';
import { StorageModule } from '../common/services/storage.module';

import { FuelFraudService } from './fuel-fraud.service';
import { FuelConsumptionService } from '../fuel/fuel-consumption.service';
import { TelemetryArchiveService } from './telemetry-archive.service';
import { GeocodingService } from './geocoding.service';
import { MaintenanceVendorsService } from './maintenance-vendors.service';
import { PublicVendorJobsController } from './public-vendor-jobs.controller';
import { SecurityService } from './security.service';
import { SecurityController } from './security.controller';
import { CardLoadBatch } from './entities/card-load-batch.entity';
import { CardLoadService } from './card-load.service';
import { CardLoadController } from './card-load.controller';
import { DriverMessage } from './entities/driver-message.entity';
import { DriverCameraService } from './driver-camera.service';
import { DriverCameraController } from './driver-camera.controller';
import { WalletModule } from '../wallet/wallet.module';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            Vehicle,
            OnafriqCard,
            TelemetryLog,
            OdometerReading,
            Trip,
            TelemetryAlarm,
            Geofence,
            Driver,
            SafetyIncident,
            Transaction,
            FuelTransaction,
            WorkOrder,
            MaintenanceVendor,
            SecurityAuditLog,
            CardLoadBatch,
            DriverMessage,
            Company,
        ]),
        UsersModule,
        EmailModule,
        StorageModule,
        forwardRef(() => OnafriqModule),
        forwardRef(() => WalletModule),
        HttpModule,
    ],
    controllers: [FleetController, GeofenceController, FleetIncidentsController, JimiWebhookController, PublicVendorJobsController, SecurityController, CardLoadController, DriverCameraController],
    providers: [FleetService, JimiSyncService, GeofenceService, FuelFraudService, FuelConsumptionService, TelemetryArchiveService, GeocodingService, MaintenanceVendorsService, SecurityService, CardLoadService, DriverCameraService],
    exports: [FleetService, JimiSyncService, GeofenceService, FuelFraudService, FuelConsumptionService, TelemetryArchiveService, GeocodingService, MaintenanceVendorsService, SecurityService, CardLoadService, DriverCameraService],
})
export class FleetModule { }
