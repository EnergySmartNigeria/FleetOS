import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersService } from './users.service';
import { UserAuditService } from './user-audit.service';
import { User } from './entities/user.entity';
import { UserAuditLog } from './entities/user-audit-log.entity';
import { Company } from './entities/company.entity';
import { CompaniesModule } from './companies.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([User, UserAuditLog, Company]),
    forwardRef(() => CompaniesModule),
  ],
  controllers: [],
  providers: [UsersService, UserAuditService],
  exports: [UsersService, UserAuditService],
})
export class UsersModule { }
