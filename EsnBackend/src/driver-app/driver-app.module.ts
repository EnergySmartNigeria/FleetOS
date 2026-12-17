import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DriverAppController, DriverJwtGuard } from './driver-app.controller';
import { DriverAppService } from './driver-app.service';

@Module({
  imports: [
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret: configService.get<string>('jwt.secret') || process.env.JWT_SECRET || 'fallback-secret-key',
        signOptions: { expiresIn: '30d' },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [DriverAppController],
  providers: [DriverAppService, DriverJwtGuard],
  exports: [DriverAppService],
})
export class DriverAppModule {}
