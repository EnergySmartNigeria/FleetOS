import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Transaction } from '../src/transactions/entities/transaction.entity';
import { FuelTransaction } from '../src/transactions/entities/fuel-transaction.entity';
import { FuelLog } from '../src/fuel/entities/fuel-log.entity';

async function bootstrap() {
    const app = await NestFactory.createApplicationContext(AppModule);

    const trxRepo = app.get(getRepositoryToken(Transaction));
    const fuelTrxRepo = app.get(getRepositoryToken(FuelTransaction));
    const fuelLogRepo = app.get(getRepositoryToken(FuelLog));

    console.log('📊 Database Record Audit:');

    const [trxs, fuelTrxs, fuelLogs] = await Promise.all([
        trxRepo.count(),
        fuelTrxRepo.count(),
        fuelLogRepo.count()
    ]);

    console.log(`- Transactions: ${trxs}`);
    console.log(`- Fuel Transactions (Audit logs): ${fuelTrxs}`);
    console.log(`- Fuel Logs (Manual entries): ${fuelLogs}`);

    if (trxs > 0) {
        const lastTrx = await trxRepo.findOne({ order: { createdAt: 'DESC' } });
        console.log(`- Last Transaction: ${lastTrx.createdAt} (${lastTrx.type})`);
    }

    await app.close();
}

bootstrap();
