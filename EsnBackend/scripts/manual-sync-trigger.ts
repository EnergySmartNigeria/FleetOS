import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { OnafriqSyncService } from '../src/transactions/onafriq-sync.service';

async function bootstrap() {
    console.log('🚀 Manually triggering Onafriq transaction sync for verification...');
    const app = await NestFactory.createApplicationContext(AppModule);
    const syncService = app.get(OnafriqSyncService);

    try {
        await syncService.handleCron();
        console.log('✅ Sync execution finished.');
    } catch (err: any) {
        console.error(`❌ Sync failed: ${err?.message || err}`);
    }

    await app.close();
}

bootstrap();
