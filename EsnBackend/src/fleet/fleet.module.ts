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
import { FraudAlert } from './entities/fraud-alert.entity';
import { FraudController } from './fraud.controller';
import { FraudGovernanceService } from './fraud-governance.service';
import { DriverCameraService } from './driver-camera.service';
import { DriverCameraController } from './driver-camera.controller';
import { VehicleDocument } from './entities/vehicle-document.entity';
import { ComplianceService } from './compliance.service';
import { ComplianceController } from './compliance.controller';
import { VendorPortalService } from './vendor-portal.service';
import { VendorPortalController } from './vendor-portal.controller';
import { MaintenanceAlertsService } from './maintenance-alerts.service';
import { VirtualTankCalibrationService } from './virtual-tank-calibration.service';
import { RegionalFuelPrice } from '../fuel/entities/regional-fuel-price.entity';
import { User } from '../users/entities/user.entity';
import { WalletModule } from '../wallet/wallet.module';
import { FuelModule } from '../fuel/fuel.module';
import { AiAgentsModule } from '../ai-agents/ai-agents.module';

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
            FraudAlert,
            VehicleDocument,
            Company,
            User,
            RegionalFuelPrice,
        ]),
        UsersModule,
        EmailModule,
        StorageModule,
        forwardRef(() => OnafriqModule),
        forwardRef(() => WalletModule),
        forwardRef(() => FuelModule),
        HttpModule,
        AiAgentsModule,
    ],
    controllers: [FleetController, GeofenceController, FleetIncidentsController, JimiWebhookController, PublicVendorJobsController, SecurityController, CardLoadController, DriverCameraController, FraudController, ComplianceController, VendorPortalController],
    providers: [FleetService, JimiSyncService, GeofenceService, FuelFraudService, FraudGovernanceService, FuelConsumptionService, TelemetryArchiveService, GeocodingService, MaintenanceVendorsService, SecurityService, CardLoadService, DriverCameraService, ComplianceService, VendorPortalService, MaintenanceAlertsService, VirtualTankCalibrationService],
    exports: [FleetService, JimiSyncService, GeofenceService, FuelFraudService, FraudGovernanceService, FuelConsumptionService, TelemetryArchiveService, GeocodingService, MaintenanceVendorsService, SecurityService, CardLoadService, DriverCameraService, ComplianceService, VendorPortalService, MaintenanceAlertsService, VirtualTankCalibrationService],
})
export class FleetModule { }
