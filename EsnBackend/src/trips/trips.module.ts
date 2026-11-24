import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Trip } from './entities/trip.entity';
import { OdometerReading } from './entities/odometer-reading.entity';
import { TripsService } from './trips.service';
import { TripsController } from './trips.controller';
import { FleetModule } from '../fleet/fleet.module';
import { Driver } from '../fleet/entities/driver.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';

@Module({
    imports: [
        TypeOrmModule.forFeature([Trip, OdometerReading, Driver, Vehicle]),
        FleetModule,
    ],
    controllers: [TripsController],
    providers: [TripsService],
    exports: [TripsService],
})
export class TripsModule { }
