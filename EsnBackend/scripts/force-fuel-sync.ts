import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { OnafriqService } from '../src/onafriq/onafriq.service';

async function bootstrap() {
    const app = await NestFactory.createApplicationContext(AppModule);
    const onafriqService = (app as any).get(OnafriqService);

    const accountId = '12747863'; // From logs
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const formatDate = (d: Date) => `${d.getDate().toString().padStart(2, '0')}-${months[d.getMonth()]}-${d.getFullYear()}`;

    const query = {
        StartDate: formatDate(new Date(Date.now() - 60 * 24 * 60 * 60 * 1000)), // Last 60 days
        EndDate: formatDate(new Date()),
        ExtendedData: true,
        NumberOfTrans: 50
    };

    console.log(`📡 Fetching history for ${accountId} with query:`, query);

    try {
        const history = await onafriqService.getTransactionHistory(accountId, query);
        console.log('📦 Raw Response:', JSON.stringify(history, null, 2));
    } catch (error) {
        console.error('❌ Error:', error instanceof Error ? error.message : String(error));
    } finally {
        await app.close();
    }
}

bootstrap();
