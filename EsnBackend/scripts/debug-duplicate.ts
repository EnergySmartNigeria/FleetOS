import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { getRepositoryToken } from '@nestjs/typeorm';
import { OnafriqCard } from '../src/onafriq/entities/onafriq-card.entity';
import { Repository } from 'typeorm';

async function bootstrap() {
    const app = await NestFactory.createApplicationContext(AppModule);
    const cardRepo = app.get<Repository<OnafriqCard>>(getRepositoryToken(OnafriqCard));

    const accountId = '12747866';

    const cards = await cardRepo.find({
        where: [
            { onafriqAccountId: accountId },
            { cardReference: accountId }
        ]
    });

    console.log(`Found ${cards.length} cards matching "${accountId}":`);
    cards.forEach(c => {
        console.log(`- ID: ${c.id}, onafriqAccountId: [${c.onafriqAccountId}], cardReference: [${c.cardReference}]`);
    });

    await app.close();
}

bootstrap();
