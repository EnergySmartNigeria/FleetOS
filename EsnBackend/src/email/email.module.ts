import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EmailService } from './email.service';
import { AlertNotificationService } from './alert-notification.service';
import { Company } from '../users/entities/company.entity';

@Global()
@Module({
    imports: [ConfigModule, TypeOrmModule.forFeature([Company])],
    providers: [EmailService, AlertNotificationService],
    exports: [EmailService, AlertNotificationService],
})
export class EmailModule { }
