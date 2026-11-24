import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Company } from './entities/company.entity';
import { CompaniesService } from './companies.service';
import { UsersModule } from './users.module';

@Module({
    imports: [
        TypeOrmModule.forFeature([Company]),
        forwardRef(() => UsersModule),
    ],
    controllers: [],
    providers: [CompaniesService],
    exports: [CompaniesService],
})
export class CompaniesModule { }
