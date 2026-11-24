import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { getRepositoryToken } from '@nestjs/typeorm';
import { OnafriqCard } from '../src/onafriq/entities/onafriq-card.entity';

async function bootstrap() {
    const app = await NestFactory.createApplicationContext(AppModule);
    const cardRepo = app.get(getRepositoryToken(OnafriqCard));

    const cards = await cardRepo.find();
    console.log(`🗂 Found ${cards.length} cards in DB:`);

    cards.forEach(c => {
        console.log(`- Card: ${c.maskedCardNumber} | Status: ${c.status} | Acc: ${c.onafriqAccountId}`);
        console.log(`  Metadata: ${JSON.stringify(c.metadata)}`);
    });

    await app.close();
}

bootstrap();
