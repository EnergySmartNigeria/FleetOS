import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  Query,
  Headers,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { IntegrationsService } from './integrations.service';
import type { IntegrationStatus } from './entities/company-integration.entity';

@ApiTags('Client Integrations')
@ApiBearerAuth()
@Controller('api/v1/client/integrations')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.CLIENT)
export class ClientIntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) {}

  @Get()
  @ApiOperation({ summary: 'List integration directory, active connections, API keys, and sync logs' })
  async list(@CurrentUser() user: any) {
    return this.integrationsService.listForCompany(user.companyId);
  }

  @Post('connect')
  @ApiOperation({ summary: 'Connect or update an ERP, alert, BI, or webhook integration' })
  async connect(
    @CurrentUser() user: any,
    @Body()
    body: {
      providerKey: string;
      config?: Record<string, any>;
      secret?: string;
      status?: IntegrationStatus;
    },
  ) {
    return this.integrationsService.upsertConnection(user.companyId, body);
  }

  @Patch(':id/status')
  @ApiOperation({ summary: 'Pause or resume an integration connection' })
  async updateStatus(
    @CurrentUser() user: any,
    @Param('id') id: string,
    @Body() body: { status: IntegrationStatus },
  ) {
    return this.integrationsService.updateStatus(user.companyId, id, body.status);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Disconnect and remove an integration' })
  async remove(@CurrentUser() user: any, @Param('id') id: string) {
    return this.integrationsService.deleteConnection(user.companyId, id);
  }

  @Post(':id/test')
  @ApiOperation({ summary: 'Test live connectivity for an integration' })
  async test(@CurrentUser() user: any, @Param('id') id: string) {
    return this.integrationsService.testConnection(user.companyId, id);
  }

  @Post(':id/sync')
  @ApiOperation({ summary: 'Trigger an immediate ERP/webhook sync' })
  async syncNow(@CurrentUser() user: any, @Param('id') id: string) {
    return this.integrationsService.syncNow(user.companyId, id, 'manual');
  }

  @Get('export/:providerKey')
  @ApiOperation({ summary: 'Download ERP-ready journal export (CSV or JSON)' })
  async exportJournal(
    @CurrentUser() user: any,
    @Param('providerKey') providerKey: string,
    @Query('format') format: 'csv' | 'json' = 'csv',
    @Res() res: Response,
  ) {
    const result = await this.integrationsService.exportErpJournal(
      user.companyId,
      providerKey,
      format === 'json' ? 'json' : 'csv',
    );
    res.setHeader('Content-Type', result.contentType);
    res.setHeader('Content-Disposition', `attachment; filename="${result.filename}"`);
    res.send(result.content);
  }

  @Post('api-keys')
  @ApiOperation({ summary: 'Create a scoped company API key for BI & ERP pull feeds' })
  async createApiKey(
    @CurrentUser() user: any,
    @Body() body: { name: string; scopes?: string[] },
  ) {
    return this.integrationsService.createApiKey(user.companyId, body.name, body.scopes);
  }

  @Delete('api-keys/:id')
  @ApiOperation({ summary: 'Revoke a company API key' })
  async revokeApiKey(@CurrentUser() user: any, @Param('id') id: string) {
    return this.integrationsService.revokeApiKey(user.companyId, id);
  }
}

@ApiTags('External ERP & BI Feeds')
@Controller('api/v1/integrations/feed')
export class ExternalIntegrationFeedController {
  constructor(private readonly integrationsService: IntegrationsService) {}

  @Get('transactions')
  @ApiOperation({ summary: 'Pull company fuel transactions via API key (for Power BI, Google Sheets, ERP middleware)' })
  async getTransactionsFeed(
    @Headers('x-api-key') headerKey: string,
    @Query('apiKey') queryKey: string,
    @Query('format') format: 'json' | 'csv' = 'json',
    @Query('days') daysStr: string,
    @Res() res: Response,
  ) {
    const apiKey = await this.integrationsService.validateApiKey(headerKey || queryKey);
    const days = Math.min(365, Math.max(1, Number(daysStr) || 30));
    const rows = await this.integrationsService.fetchCompanyJournalLines(apiKey.companyId, days);

    if (format === 'csv') {
      const headers = ['id', 'reference', 'transactionDate', 'plateNumber', 'department', 'merchantName', 'amount', 'currency', 'type', 'status'];
      const csv = [
        headers.join(','),
        ...rows.map((r: any) =>
          headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(','),
        ),
      ].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      return res.send(csv);
    }

    return res.json({
      companyId: apiKey.companyId,
      days,
      count: rows.length,
      generatedAt: new Date().toISOString(),
      transactions: rows,
    });
  }

  @Get('vehicles')
  @ApiOperation({ summary: 'Pull company fleet vehicles via API key (for Power BI, Google Sheets, ERP asset sync)' })
  async getVehiclesFeed(
    @Headers('x-api-key') headerKey: string,
    @Query('apiKey') queryKey: string,
    @Query('format') format: 'json' | 'csv' = 'json',
    @Res() res: Response,
  ) {
    const apiKey = await this.integrationsService.validateApiKey(headerKey || queryKey);
    const vehicles = await this.integrationsService.getFeedVehicles(apiKey.companyId);

    if (format === 'csv') {
      const headers = ['id', 'plateNumber', 'make', 'model', 'year', 'department', 'assignedDriver', 'tankCapacity', 'fuelLevelPct', 'mileageKm', 'isOnline'];
      const csv = [
        headers.join(','),
        ...vehicles.map((v: any) =>
          headers.map((h) => `"${String(v[h] ?? '').replace(/"/g, '""')}"`).join(','),
        ),
      ].join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      return res.send(csv);
    }

    return res.json({
      companyId: apiKey.companyId,
      count: vehicles.length,
      generatedAt: new Date().toISOString(),
      vehicles,
    });
  }
}

@ApiTags('Admin Integrations Directory')
@ApiBearerAuth()
@Controller('api/v1/admin/integrations/providers')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminIntegrationsController {
  constructor(private readonly integrationsService: IntegrationsService) {}

  @Get()
  @ApiOperation({ summary: 'List all integration providers for Admin directory management' })
  async listProviders() {
    return this.integrationsService.listProviders(true);
  }

  @Post()
  @ApiOperation({ summary: 'Add a new ERP or app integration provider to the directory' })
  async createProvider(@Body() body: any) {
    return this.integrationsService.createProvider(body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update an integration provider (logo, name, tagline, description, status)' })
  async updateProvider(@Param('id') id: string, @Body() body: any) {
    return this.integrationsService.updateProvider(id, body);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an integration provider from the directory' })
  async deleteProvider(@Param('id') id: string) {
    return this.integrationsService.deleteProvider(id);
  }
}
