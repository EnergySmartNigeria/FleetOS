import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DepotCharger } from './entities/depot-charger.entity';
import { DepotChargingSession } from './entities/charging-session.entity';
import { SimulatorAssignment } from './entities/simulator-assignment.entity';
import { FuelQualityObservation } from './entities/fuel-quality-observation.entity';
import { EvBatteryTelemetry } from './entities/ev-battery-telemetry.entity';
import { KalmanFuelFilterService } from './kalman-fuel-filter.service';
import { FleetOptimizationService } from './fleet-optimization.service';
import { InnovationRadarService } from './innovation-radar.service';
import { NationalDatasetsService } from './national-datasets.service';
import { DataLakeArchiverService } from './data-lake-archiver.service';
import { ResearchLabService } from './research-lab.service';
import { ResearchLabController } from './research-lab.controller';
import { AdminResearchLabController } from './admin-research-lab.controller';
import { EmailModule } from '../email/email.module';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { Driver } from '../fleet/entities/driver.entity';
import { VehicleDocument } from '../fleet/entities/vehicle-document.entity';
import { Trip } from '../trips/entities/trip.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { FuelLog } from '../fuel/entities/fuel-log.entity';
import { SafetyIncident } from '../fleet/entities/safety-incident.entity';
import { TelemetryLog } from '../fleet/entities/telemetry-log.entity';
import { TelemetryAlarm } from '../fleet/entities/telemetry-alarm.entity';
import { FuelStation } from '../fuel/entities/fuel-station.entity';
import { RegionalFuelPrice } from '../fuel/entities/regional-fuel-price.entity';
import { Company } from '../users/entities/company.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      DepotCharger,
      DepotChargingSession,
      SimulatorAssignment,
      FuelQualityObservation,
      EvBatteryTelemetry,
      Vehicle,
      Driver,
      VehicleDocument,
      Trip,
      Transaction,
      FuelLog,
      SafetyIncident,
      TelemetryLog,
      TelemetryAlarm,
      FuelStation,
      RegionalFuelPrice,
      Company,
    ]),
    EmailModule,
  ],
  controllers: [ResearchLabController, AdminResearchLabController],
  providers: [KalmanFuelFilterService, FleetOptimizationService, InnovationRadarService, NationalDatasetsService, DataLakeArchiverService, ResearchLabService],
  exports: [KalmanFuelFilterService, FleetOptimizationService, InnovationRadarService, NationalDatasetsService, DataLakeArchiverService, ResearchLabService],
})
export class ResearchLabModule {}
