import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Vehicle } from '../src/fleet/entities/vehicle.entity';
import { Driver } from '../src/fleet/entities/driver.entity';

async function bootstrap() {
    const app = await NestFactory.createApplicationContext(AppModule);
    const vehicleRepo = app.get(getRepositoryToken(Vehicle));
    const driverRepo = app.get(getRepositoryToken(Driver));

    const totalDrivers = await driverRepo.count();
    const assignedVehicles = await vehicleRepo.count({ where: { driverId: Not(IsNull()) } });

    console.log(`👤 Drivers in DB: ${totalDrivers}`);
    console.log(`🚗 Vehicles with assigned drivers: ${assignedVehicles}`);

    if (assignedVehicles > 0) {
        const samples = await vehicleRepo.find({
            where: { driverId: Not(IsNull()) },
            relations: ['driver'],
            take: 5
        });
        samples.forEach(v => {
            console.log(`- Vehicle: ${v.plateNumber} -> Driver: ${v.driver?.firstName} ${v.driver?.lastName} (ID: ${v.driverId})`);
        });
    }

    await app.close();
}

import { Not, IsNull } from 'typeorm';
bootstrap();
