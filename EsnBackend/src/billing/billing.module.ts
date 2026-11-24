import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BillingService } from './billing.service';
import { BillingController } from './billing.controller';
import { Invoice } from './entities/invoice.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { FuelLog } from '../fuel/entities/fuel-log.entity';
import { Company } from '../users/entities/company.entity';

@Module({
  imports: [TypeOrmModule.forFeature([Invoice, Transaction, FuelLog, Company])],
  providers: [BillingService],
  controllers: [BillingController],
  exports: [BillingService],
})
export class BillingModule { }
