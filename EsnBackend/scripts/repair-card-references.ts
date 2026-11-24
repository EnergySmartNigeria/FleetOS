import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { OnafriqService } from '../src/onafriq/onafriq.service';

async function bootstrap() {
    console.log('🚀 Starting Card Reference Repair Script...');
    const app = await NestFactory.createApplicationContext(AppModule);
    const onafriqService = app.get(OnafriqService);

    try {
        const result = await onafriqService.repairMissingCardReferences();
        console.log(`✅ Repair completed. Updated ${result.updated} records.`);
    } catch (err) {
        console.error('❌ Error during repair:', err instanceof Error ? err.message : String(err));
    } finally {
        await app.close();
        process.exit(0);
    }
}

bootstrap();
