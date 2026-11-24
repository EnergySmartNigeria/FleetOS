import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { OnafriqService } from '../src/onafriq/onafriq.service';

async function bootstrap() {
    const app = await NestFactory.createApplicationContext(AppModule);
    const onafriqService = app.get(OnafriqService);

    const accountId = '12747866'; // This account already exists in DB
    const companyId = 'dae139ef-3566-4469-95d5-75eaa96f8378';

    console.log(`🚀 Testing importRegisteredCard for existing account: ${accountId}`);
    try {
        const result = await onafriqService.importRegisteredCard(accountId, companyId);
        console.log(`✅ Success: Result ID is ${result.id}`);
        console.log(`📝 Result matches existing record? ${result.onafriqAccountId === accountId}`);
    } catch (err) {
        console.error(`❌ Error in importRegisteredCard: ${err.message}`);
    }

    await app.close();
}

bootstrap();
