import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { OnafriqService } from '../src/onafriq/onafriq.service';

async function bootstrap() {
    const app = await NestFactory.createApplicationContext(AppModule);
    const onafriqService = app.get(OnafriqService);

    const accounts = ['12747863', '12747864', '12747866', '12747867', '12747868'];

    for (const acc of accounts) {
        try {
            const balance = await onafriqService.getCardBalance(acc);
            console.log(`💰 Account ${acc} Balance: ${balance.balance} ${balance.currencyCode}`);

            if (acc === '12747864') {
                try {
                    console.log(`👤 Attempting profile lookup for known working account ${acc} with contractId '1768'...`);
                    const details = await onafriqService.getAccountDetails(acc, undefined, '1768');
                    console.log(`✅ Profile retrieved for ${acc}: ${JSON.stringify(details)}`);
                } catch (profileErr) {
                    console.error(`❌ Profile lookup FAILED for working account ${acc}:`, profileErr.message);
                }
            }

            const history = await onafriqService.getTransactionHistory(acc, {
                StartDate: '01-JAN-2024',
                EndDate: '30-DEC-2026',
                NumberOfTrans: 5
            });
            if (history.transactionActivities?.length > 0) {
                console.log(`📜 Last Tx for ${acc}: ${history.transactionActivities[0].transactionDesc}`);
                console.log(`🔍 Extended Info: ${JSON.stringify(history.transactionActivities[0].extendedInformation)}`);
            } else {
                console.log(`📜 No transaction history for ${acc}`);
            }
        } catch (err) {
            console.error(`❌ Error fetching details for ${acc}:`, err instanceof Error ? err.message : String(err));
        }
    }

    await app.close();
}

bootstrap();
