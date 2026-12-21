import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Report } from './entities/report.entity';
import { ReportSchedule } from './entities/report-schedule.entity';
import { ReportsService } from './reports.service';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { Trip } from '../trips/entities/trip.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { FuelLog } from '../fuel/entities/fuel-log.entity';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { FleetModule } from '../fleet/fleet.module';

@Module({
    imports: [
        TypeOrmModule.forFeature([Report, ReportSchedule, Vehicle, Trip, Transaction, FuelLog, OnafriqCard]),
        FleetModule,
    ],
    controllers: [],
    providers: [ReportsService],
    exports: [ReportsService],
})
export class ReportsModule {}
