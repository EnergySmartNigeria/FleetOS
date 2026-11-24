"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const core_1 = require("@nestjs/core");
const app_module_1 = require("../src/app.module");
const users_service_1 = require("../src/users/users.service");
const role_enum_1 = require("../src/common/enums/role.enum");
const typeorm_1 = require("typeorm");
const companies_service_1 = require("../src/users/companies.service");
async function bootstrap() {
    const app = await core_1.NestFactory.createApplicationContext(app_module_1.AppModule);
    const usersService = app.get(users_service_1.UsersService);
    const companiesService = app.get(companies_service_1.CompaniesService);
    const dataSource = app.get(typeorm_1.DataSource);
    console.log('Seeding data...');
    const adminEmail = 'admin@energysmart.ng';
    const adminCompanyLegalName = 'System Administration';
    let adminCompany = await companiesService.findByLegalName(adminCompanyLegalName);
    if (!adminCompany) {
        adminCompany = await companiesService.create({
            legalName: adminCompanyLegalName,
            contactEmail: adminEmail,
            password: 'admin-123456',
        });
        console.log(`✅ Admin company "${adminCompanyLegalName}" created.`);
    }
    else {
        console.log(`Admin company "${adminCompanyLegalName}" already exists.`);
    }
    const existingAdmin = await usersService.findByEmail(adminEmail);
    if (!existingAdmin) {
        await usersService.create({
            email: adminEmail,
            password: 'admin-password-123',
            firstName: 'System',
            lastName: 'Admin',
            role: role_enum_1.Role.ADMIN,
            companyId: adminCompany.id,
        });
        console.log('✅ Default Admin user created.');
    }
    else {
        console.log(`Admin user ${adminEmail} already exists.`);
    }
    console.log('Seeding complete.');
    await app.close();
}
bootstrap();
//# sourceMappingURL=seed.js.map