import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { WinstonModule } from 'nest-winston';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';
import { winstonConfig } from './common/logger/winston.config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { join } from 'path';
import * as express from 'express';

// ---------------------------------------------------------------------------
// Global Fail-Safes to prevent the Node.js process from crashing on unhandled errors
// ---------------------------------------------------------------------------
process.on('uncaughtException', (error: Error) => {
  Logger.error('💥 Global Uncaught Exception intercepted. Process kept alive.', error.stack, 'ProcessFailSafe');
});

process.on('unhandledRejection', (reason: any, promise: Promise<any>) => {
  const reasonText = reason instanceof Error ? reason.stack : String(reason);
  Logger.error(`💥 Global Unhandled Rejection intercepted at promise: ${promise}. Reason: ${reasonText}`, '', 'ProcessFailSafe');
});

import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: WinstonModule.createLogger(winstonConfig),
  });

  // Allow larger payloads for bulk client onboarding & base64 logos
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Serve static files for uploads (e.g. logos)
  app.useStaticAssets(join(process.cwd(), 'uploads'), { prefix: '/uploads/' });

  // Global exception filter for consistent error formatting
  app.useGlobalFilters(new AllExceptionsFilter());

  // Request logging middleware
  const logger = new Logger('HTTP');
  app.use((req, res, next) => {
    const start = Date.now();
    res.on('finish', () => {
      const duration = Date.now() - start;
      const msg = `${req.method} ${req.originalUrl} ${res.statusCode} (${duration}ms)`;
      if (res.statusCode >= 500) logger.error(msg);
      else if (res.statusCode >= 400) logger.warn(msg);
      else logger.log(msg);
    });
    next();
  });

  // Get configuration service
  const configService = app.get(ConfigService);

  // Enable CORS
  app.enableCors({
    origin: true,
    credentials: true,
  });

  // Global validation pipe
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: {
        enableImplicitConversion: true,
      },
    }),
  );

  // Swagger Configuration
  const options = new DocumentBuilder()
    .setTitle('Energy Smart Nigeria API')
    .setDescription(
      'API documentation for the ESN Backend including Admin and Client portals.\n\n' +
      '## Error Response Format\n' +
      'All error responses follow a consistent format:\n' +
      '```json\n' +
      '{\n' +
      '  "success": false,\n' +
      '  "statusCode": 400,\n' +
      '  "error": "Bad Request",\n' +
      '  "message": "Descriptive error message",\n' +
      '  "timestamp": "2026-03-06T00:30:00.000Z"\n' +
      '}\n' +
      '```\n\n' +
      '## Authentication\n' +
      'Use the **Authorize** button to set your JWT Bearer token for protected endpoints.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, options);

  // Add global error response schema
  document.components.schemas['ErrorResponse'] = {
    type: 'object',
    properties: {
      success: { type: 'boolean', example: false },
      statusCode: { type: 'integer', example: 400 },
      error: { type: 'string', example: 'Bad Request' },
      message: {
        oneOf: [
          { type: 'string', example: 'Descriptive error message' },
          { type: 'array', items: { type: 'string' }, example: ['email must be an email', 'password is too short'] },
        ],
      },
      timestamp: { type: 'string', format: 'date-time', example: '2026-03-06T00:30:00.000Z' },
    },
  };

  SwaggerModule.setup('api/docs', app, document);

  // Get port from config
  const port = configService.get<number>('port') || 3000;

  await app.listen(port, '0.0.0.0');

  console.log(`
    🚀 Application is running on: http://localhost:${port}
    📖 Swagger Docs:               http://localhost:${port}/api/docs

    ── CLIENT PORTAL ──────────────────────────────────────────
    Auth
      POST   /api/v1/client/auth/login
      GET    /api/v1/client/auth/me

    Fleet Management
      GET    /api/v1/client/vehicles                               ← Vehicle list
      POST   /api/v1/client/vehicles                              ← Register vehicle
      PUT    /api/v1/client/vehicles/:id
      DELETE /api/v1/client/vehicles/:id
      GET    /api/v1/client/vehicles/fleet-summary                 ← Full diagnostics
      GET    /api/v1/client/vehicles/alarms                        ← Fleet alarms
      GET    /api/v1/client/vehicles/trips                         ← Fleet trips
      GET    /api/v1/client/vehicles/analytics-summary             ← Fleet KPIs
      GET    /api/v1/client/vehicles/driver-scorecard              ← Driver rankings
      GET    /api/v1/client/vehicles/:id/location
      GET    /api/v1/client/vehicles/:id/dashboard
      GET    /api/v1/client/vehicles/:id/alarms
      GET    /api/v1/client/vehicles/:id/trips
      GET    /api/v1/client/vehicles/:id/maintenance
      GET    /api/v1/client/vehicles/:id/performance
      GET    /api/v1/client/vehicles/:id/predictive-analytics
      GET    /api/v1/client/vehicles/:id/refueling-history

    Driver Management
      GET    /api/v1/client/vehicles/drivers
      POST   /api/v1/client/vehicles/drivers
      PUT    /api/v1/client/vehicles/drivers/:id
      DELETE /api/v1/client/vehicles/drivers/:id

    Trip Management  [NEW]
      GET    /api/v1/client/trips/summary                          ← KPIs (active, completed today)
      GET    /api/v1/client/trips/active                           ← Live trips with progress %
      GET    /api/v1/client/trips                                  ← Full history
      POST   /api/v1/client/trips                                  ← Schedule trip
      PUT    /api/v1/client/trips/:id
      PATCH  /api/v1/client/trips/:id/status                       ← start | pause | cancel
      PATCH  /api/v1/client/trips/:id/complete
      GET    /api/v1/client/vehicle-efficiencies                   ← Fleet performance metrics
      GET    /api/v1/client/odometer-readings                      ← Historical odometer logs

    Fuel Management
      GET    /api/v1/client/fuel-status
      GET    /api/v1/client/fuel-logs
      POST   /api/v1/client/fuel-logs
      GET    /api/v1/client/fuel-logs/history
      GET    /api/v1/client/fuel-forecasts
      GET    /api/v1/client/fuel-realtime
      POST   /api/v1/client/fuel-consumption/calculate            ← Calculate and audit interval

    Geofencing
      GET    /api/v1/client/geofences
      POST   /api/v1/client/geofences
      GET    /api/v1/client/geofences/duration-report
      POST   /api/v1/client/geofences/:id/bind

    ── ADMIN PORTAL ───────────────────────────────────────────
      POST   /api/v1/admin/auth/login
      GET    /api/v1/admin/vehicles       PUT ...   DELETE ...
      GET    /api/v1/admin/card           POST .../issue  .../register-instant
      GET    /api/v1/admin/transactions
      GET    /api/v1/admin/dashboard/summary
      GET    /api/v1/admin/dashboard/analytics
      GET    /api/v1/admin/billing/dashboard
      GET    /api/v1/admin/billing/invoices
      POST   /api/v1/admin/billing/invoices/generate
    `);
}

bootstrap();
