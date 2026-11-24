import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Vehicle } from '../src/fleet/entities/vehicle.entity';
import { Repository } from 'typeorm';

async function bootstrap() {
  const app = await NestFactory.createApplicationContext(AppModule);
  const repo = app.get<Repository<Vehicle>>(getRepositoryToken(Vehicle));
  const vehicles = await repo.find();
  console.log(vehicles.map(v => ({ id: v.id, isOnline: v.isOnline, lastHeartbeat: v.lastHeartbeat, trips_today: 'unknown' })));
  await app.close();
}
bootstrap();
