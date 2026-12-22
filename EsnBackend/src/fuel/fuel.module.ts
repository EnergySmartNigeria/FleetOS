import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FuelLog } from './entities/fuel-log.entity';
import { FuelService } from './fuel.service';
import { FuelController } from './fuel.controller';
import { FleetModule } from '../fleet/fleet.module';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { FuelTransaction } from '../transactions/entities/fuel-transaction.entity';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { Wallet } from '../wallet/entities/wallet.entity';

import { TelemetryLog } from '../fleet/entities/telemetry-log.entity';

import { FuelConsumptionService } from './fuel-consumption.service';
import { RegionalFuelPrice } from './entities/regional-fuel-price.entity';
import { FuelStation } from './entities/fuel-station.entity';
import { FuelStationBrand } from './entities/fuel-station-brand.entity';
import { StationPriceObservation } from './entities/station-price-observation.entity';
import { RegionalFuelPriceService } from './regional-fuel-price.service';
import { StationRefuelDetectorService } from './station-refuel-detector.service';
import {
    AdminRegionalFuelPriceController,
    ClientRegionalFuelPriceController,
    DriverStationsController,
} from './regional-fuel-price.controller';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            FuelLog,
            RegionalFuelPrice,
            FuelStation,
            FuelStationBrand,
            StationPriceObservation,
            Vehicle,
            Transaction,
            FuelTransaction,
            OnafriqCard,
            Wallet,
            TelemetryLog,
        ]),
        forwardRef(() => FleetModule),
    ],
    controllers: [
        FuelController,
        AdminRegionalFuelPriceController,
        ClientRegionalFuelPriceController,
        DriverStationsController,
    ],
    providers: [FuelService, FuelConsumptionService, RegionalFuelPriceService, StationRefuelDetectorService],
    exports: [FuelService, FuelConsumptionService, RegionalFuelPriceService, StationRefuelDetectorService],
})
export class FuelModule { }
