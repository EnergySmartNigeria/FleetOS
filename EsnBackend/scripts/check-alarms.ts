import { NestFactory } from '@nestjs/core';
import { AppModule } from '../src/app.module';
import { getRepositoryToken } from '@nestjs/typeorm';
import { TelemetryAlarm } from '../src/fleet/entities/telemetry-alarm.entity';

async function bootstrap() {
    const app = await NestFactory.createApplicationContext(AppModule);
    const alarmRepo = app.get(getRepositoryToken(TelemetryAlarm));

    const alarms = await alarmRepo.find({ take: 20 });
    console.log(`🚨 Found ${alarms.length} raw alarms in DB:`);

    alarms.forEach(a => {
        console.log(`- Type: ${a.alarmType} | Code: ${a.alertTypeId} | Name: ${a.alertTypeName}`);
    });

    await app.close();
}

bootstrap();
