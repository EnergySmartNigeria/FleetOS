import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TransactionsService } from './transactions.service';
import { OnafriqSyncService } from './onafriq-sync.service';
import { Transaction } from './entities/transaction.entity';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { FuelTransaction } from './entities/fuel-transaction.entity';
import { OnafriqModule } from '../onafriq/onafriq.module';
import { FleetModule } from '../fleet/fleet.module';
import { UsersModule } from '../users/users.module';
import { User } from '../users/entities/user.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { TelemetryLog } from '../fleet/entities/telemetry-log.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Transaction, OnafriqCard, User, FuelTransaction, Vehicle, TelemetryLog]),
    OnafriqModule,
    FleetModule,
    UsersModule,
  ],
  providers: [TransactionsService, OnafriqSyncService],
  exports: [TransactionsService, OnafriqSyncService],
})
export class TransactionsModule { }
