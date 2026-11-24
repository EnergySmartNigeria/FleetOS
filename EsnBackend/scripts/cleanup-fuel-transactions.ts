import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository, In, Like } from 'typeorm';
import { Transaction } from '../src/transactions/entities/transaction.entity';
import { FuelTransaction } from '../src/transactions/entities/fuel-transaction.entity';
import { TransactionType } from '../src/common/enums/transaction-type.enum';

async function bootstrap() {
    const app = await NestFactory.createApplicationContext(AppModule);
    const transactionRepo = app.get<Repository<Transaction>>(getRepositoryToken(Transaction));
    const fuelTransactionRepo = app.get<Repository<FuelTransaction>>(getRepositoryToken(FuelTransaction));

    try {
        console.log('🔍 Searching for miscategorized card loads...');

        // 1. Find all transactions that LOOK like loads but are marked differently
        const miscategorizedTxs = await transactionRepo.find({
            where: [
                { description: Like('%Funds Transfer%') },
                { description: Like('%Card Load%') }
            ],
            select: ['id', 'onafriqTransactionId', 'type', 'description']
        });

        if (miscategorizedTxs.length === 0) {
            console.log('✅ No miscategorized transactions found based on description.');
        } else {
            console.log(`Found ${miscategorizedTxs.length} potential card load transactions.`);

            // Update types to CARD_LOAD if they aren't already
            const toUpdate = miscategorizedTxs.filter(tx => tx.type !== TransactionType.CARD_LOAD);
            if (toUpdate.length > 0) {
                console.log(`Updating ${toUpdate.length} transactions to type CARD_LOAD.`);
                for (const tx of toUpdate) {
                    tx.type = TransactionType.CARD_LOAD;
                    await transactionRepo.save(tx);
                }
            }
        }

        // 2. Identify all Onafriq IDs for these loads
        const loadTxIds = miscategorizedTxs
            .map(tx => tx.onafriqTransactionId)
            .filter(id => !!id);

        if (loadTxIds.length === 0) {
            console.log('✅ No onafriq IDs found for loads. Nothing to clean up in audit logs.');
            return;
        }

        // 3. Find and delete incorrect fuel transaction audit logs
        const fuelTxsToCleanup = await fuelTransactionRepo.find({
            where: { onafriqTransactionId: In(loadTxIds) }
        });

        if (fuelTxsToCleanup.length === 0) {
            console.log('✅ No incorrect fuel transaction audit logs found.');
            return;
        }

        console.log(`⚠️ Found ${fuelTxsToCleanup.length} incorrect fuel transaction audit logs to remove.`);

        // Delete them
        const deleteResult = await fuelTransactionRepo.delete({
            onafriqTransactionId: In(fuelTxsToCleanup.map(ft => ft.onafriqTransactionId))
        });

        console.log(`Successfully deleted ${deleteResult.affected} incorrect audit records.`);

    } catch (err) {
        const errorMsg = err instanceof Error ? err.message : String(err);
        console.error('❌ Cleanup failed:', errorMsg);
    } finally {
        await app.close();
    }
}

bootstrap();
