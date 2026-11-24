import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { UsersService } from '../src/users/users.service';
import { Role } from '../src/common/enums/role.enum';
import { DataSource } from 'typeorm';
import { CompaniesService } from '../src/users/companies.service';

async function bootstrap() {
    const app = await NestFactory.createApplicationContext(AppModule);
    const usersService = app.get(UsersService);
    const companiesService = app.get(CompaniesService); // Added service
    const dataSource = app.get(DataSource);

    console.log('Seeding data...');

    const adminEmail = 'admin@energysmart.ng';

    // 1. Seed Admin Company (or find if exists)
    const adminCompanyLegalName = 'System Administration';
    let adminCompany = await companiesService.findByLegalName(adminCompanyLegalName);

    if (!adminCompany) {
        adminCompany = await companiesService.create({
            legalName: adminCompanyLegalName,
            contactEmail: adminEmail,
            password: 'admin-password-123',
        });
        console.log(`✅ Admin company "${adminCompanyLegalName}" created.`);
    } else {
        console.log(`Admin company "${adminCompanyLegalName}" already exists.`);
    }

    // 2. Seed Admin User
    const existingAdmin = await usersService.findByEmail(adminEmail);

    if (!existingAdmin) {
        await usersService.create({
            email: adminEmail,
            password: 'admin-password-123', // In a real app, use a secure initial password
            firstName: 'System', // Changed from 'ESN'
            lastName: 'Admin',
            role: Role.ADMIN,
            companyId: adminCompany.id, // Added companyId
        });
        console.log('✅ Default Admin user created.'); // Changed log message
    } else {
        console.log(`Admin user ${adminEmail} already exists.`);
    }

    console.log('Seeding complete.');
    await app.close();
}

bootstrap();
