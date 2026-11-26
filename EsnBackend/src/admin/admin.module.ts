import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DashboardService } from './dashboard.service';
import { DataIntelligenceService } from './data-intelligence.service';
import { AdminDashboardController } from '../controllers/admin/dashboard.controller';
import { AdminAuthController } from '../controllers/admin/auth.controller';
import { AdminUsersController } from '../controllers/admin/users.controller';
import { AdminCompaniesController } from '../controllers/admin/companies.controller';
import { AdminCardController } from '../controllers/admin/card.controller';
import { AdminVehiclesController } from '../controllers/admin/vehicles.controller';
import { AdminTransactionsController } from '../controllers/admin/transactions.controller';
import { AdminBillingController } from '../controllers/admin/billing.controller';
import { AdminMaintenanceVendorsController } from '../controllers/admin/maintenance-vendors.controller';
import { AdminFraudController } from '../controllers/admin/fraud.controller';
import { AdminOnboardingController, PublicOnboardingController } from '../controllers/admin/onboarding.controller';
import { ClientOnboardingService } from './client-onboarding.service';
import { OnafriqCard } from '../onafriq/entities/onafriq-card.entity';
import { Company } from '../users/entities/company.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { Wallet } from '../wallet/entities/wallet.entity';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { User } from '../users/entities/user.entity';
import { Report } from '../reports/entities/report.entity';
import { OdometerReading } from '../trips/entities/odometer-reading.entity';
import { FuelLog } from '../fuel/entities/fuel-log.entity';
import { Trip } from '../trips/entities/trip.entity';
import { FuelTransaction } from '../transactions/entities/fuel-transaction.entity';

// Feature Modules
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { WalletModule } from '../wallet/wallet.module';
import { TransactionsModule } from '../transactions/transactions.module';
import { OnafriqModule } from '../onafriq/onafriq.module';
import { FleetModule } from '../fleet/fleet.module';
import { ReportsModule } from '../reports/reports.module';
import { CompaniesModule } from '../users/companies.module';
import { BillingModule } from '../billing/billing.module';

@Module({
    imports: [
        TypeOrmModule.forFeature([
            OnafriqCard,
            Company,
            Transaction,
            Wallet,
            Vehicle,
            User,
            Report,
            OdometerReading,
            FuelLog,
            Trip,
            FuelTransaction
        ]),
        AuthModule,
        UsersModule,
        WalletModule,
        TransactionsModule,
        OnafriqModule,
        FleetModule,
        ReportsModule,
        CompaniesModule,
        BillingModule,
    ],
    controllers: [
        AdminDashboardController,
        AdminAuthController,
        AdminUsersController,
        AdminCompaniesController,
        AdminCardController,
        AdminVehiclesController,
        AdminTransactionsController,
        AdminBillingController,
        AdminMaintenanceVendorsController,
        AdminFraudController,
        AdminOnboardingController,
        PublicOnboardingController,
    ],
    providers: [
        DashboardService,
        DataIntelligenceService,
        ClientOnboardingService,
    ],
    exports: [DashboardService, DataIntelligenceService, ClientOnboardingService],
})
export class AdminModule { }

