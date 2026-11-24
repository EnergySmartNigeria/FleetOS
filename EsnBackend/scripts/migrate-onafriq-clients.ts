import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { OnafriqService } from '../src/onafriq/onafriq.service';
import { CompaniesService } from '../src/users/companies.service';
import { UsersService } from '../src/users/users.service';
import { OnafriqCard } from '../src/onafriq/entities/onafriq-card.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DataSource } from 'typeorm';
import { CardStatus } from '../src/common/enums/card-status.enum';

/**
 * MIGRATION SCRIPT: Pull existing Onafriq Merchantlite Clients into ESN
 * 
 * Usage:
 * 1. Add your existing Onafriq Account IDs to the `EXISTING_ACCOUNT_IDS` array.
 * 2. Run: npx ts-node scripts/migrate-onafriq-clients.ts
 */

const EXISTING_ACCOUNT_IDS: string[] = [
    // '12345', // Example Account ID from Onafriq Merchantlite
];

async function migrate() {
    const app = await NestFactory.createApplicationContext(AppModule);
    const onafriqService = app.get(OnafriqService);
    const companiesService = app.get(CompaniesService);
    const dataSource = app.get(DataSource);
    const cardRepository = dataSource.getRepository(OnafriqCard);

    console.log(`Starting migration for ${EXISTING_ACCOUNT_IDS.length} accounts...`);

    for (const accountId of EXISTING_ACCOUNT_IDS) {
        try {
            // 1. Check if already exists
            const existing = await cardRepository.findOne({ where: { onafriqAccountId: accountId } });
            if (existing) {
                console.log(`skipping ${accountId}: Already indexed.`);
                continue;
            }

            // 2. Fetch basic info from Onafriq (simulated discovery via balance/info)
            console.log(`Fetching data for Account ID: ${accountId}...`);
            const balanceData = await onafriqService.getCardBalance(accountId);

            const companyName = `Migrated Client ${accountId}`;
            const contactEmail = `client_${accountId}@example.com`;

            // 3. Create Company and User (or find if exists for idempotency)
            console.log(`Ensuring local records for ${companyName}...`);
            let company = await companiesService.findByLegalName(companyName);
            if (!company) {
                company = await companiesService.create({
                    legalName: companyName,
                    contactEmail: contactEmail,
                    password: 'InitialPassword123!',
                });
            }

            // 4. Index the card using the service helper
            await onafriqService.indexExistingCard(company.id, accountId);

            console.log(`✅ successfully migrated Account ID: ${accountId}`);

        } catch (error: any) {
            console.error(`❌ Failed to migrate Account ID ${accountId}: ${error.message}`);
        }
    }

    console.log('Migration process finished.');
    await app.close();
}

migrate();
