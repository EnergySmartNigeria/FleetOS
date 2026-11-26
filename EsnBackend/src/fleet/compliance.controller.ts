import { Controller, Get, Post, Delete, Body, Param, Query, UseGuards, ForbiddenException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { ComplianceService, UpsertVehicleDocumentPayload } from './compliance.service';

@ApiTags('Client Compliance & Documents')
@ApiBearerAuth()
@Controller('api/v1/client/compliance')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN, Role.CLIENT)
export class ComplianceController {
  constructor(private readonly complianceService: ComplianceService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get fleet-wide vehicle particulars & driver license compliance overview' })
  async getOverview(@CurrentUser() user: any, @Query('region') regionQuery?: string) {
    const effectiveRegion = user.region || (regionQuery && regionQuery !== 'ALL' ? regionQuery : null);
    return this.complianceService.getOverview(user.companyId, effectiveRegion);
  }

  @Get('vehicles/:vehicleId/documents')
  @ApiOperation({ summary: 'List all compliance documents for a specific vehicle' })
  async getVehicleDocuments(@CurrentUser() user: any, @Param('vehicleId') vehicleId: string) {
    return this.complianceService.getVehicleDocuments(user.companyId, vehicleId);
  }

  @Post('documents')
  @ApiOperation({ summary: 'Upload or renew a vehicle statutory or custom document' })
  async upsertDocument(@CurrentUser() user: any, @Body() payload: UpsertVehicleDocumentPayload) {
    if (user.accessRole === 'EXECUTIVE_VIEWER') {
      throw new ForbiddenException('Executive Read-Only accounts cannot modify compliance documents.');
    }
    return this.complianceService.upsertDocument(user.companyId, payload, user.email);
  }

  @Delete('documents/:id')
  @ApiOperation({ summary: 'Remove a compliance document' })
  async deleteDocument(@CurrentUser() user: any, @Param('id') id: string) {
    if (user.accessRole === 'EXECUTIVE_VIEWER') {
      throw new ForbiddenException('Executive Read-Only accounts cannot delete compliance documents.');
    }
    return this.complianceService.deleteDocument(user.companyId, id);
  }
}
