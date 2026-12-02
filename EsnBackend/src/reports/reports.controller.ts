import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ReportTemplateDto } from './dto/report-template.dto';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam } from '@nestjs/swagger';
import { ReportsService } from './reports.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { GenerateReportDto } from './dto/report.dto';
import { CreateReportScheduleDto, UpdateReportScheduleDto } from './dto/report-schedule.dto';
import { Report } from './entities/report.entity';
import { ReportSchedule } from './entities/report-schedule.entity';

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('api/v1/client')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT)
export class ReportsController {
    constructor(private readonly reportsService: ReportsService) {}

    @Get('reports/dashboard')
    @ApiOperation({ summary: 'Get Reports & Analytics dashboard stats' })
    @ApiResponse({
        status: 200,
        description: 'Returns KPI cards: reports generated, downloads, scheduled, storage',
        schema: {
            properties: {
                reportsGenerated: { type: 'number', example: 125 },
                reportsThisMonth: { type: 'number', example: 12 },
                totalDownloads: { type: 'number', example: 34 },
                scheduledReports: { type: 'number', example: 5 },
                scheduledActive: { type: 'number', example: 4 },
                storageUsedGb: { type: 'number', example: 0.1524 }
            }
        }
    })
    async getDashboardStats(@CurrentUser() user: any) {
        return this.reportsService.getDashboardStats(user.companyId);
    }

    @Get('reports')
    @ApiOperation({ summary: 'Get report history for the company (scoped to user region if regional manager)' })
    @ApiResponse({ status: 200, type: [Report] })
    async getReports(@CurrentUser() user: any) {
        return this.reportsService.findAllByCompany(user.companyId, user.region || null);
    }

    @Get('reports/scheduled')
    @ApiOperation({ summary: 'Get scheduled reports for the company' })
    @ApiResponse({ status: 200, type: [ReportSchedule] })
    async getScheduledReports(@CurrentUser() user: any) {
        return this.reportsService.findSchedulesByCompany(user.companyId);
    }

    @Post('reports/schedule')
    @ApiOperation({ summary: 'Create a new scheduled report' })
    async createScheduledReport(@CurrentUser() user: any, @Body() dto: CreateReportScheduleDto) {
        return this.reportsService.createSchedule(user.id, user.companyId, dto);
    }

    @Patch('reports/schedule/:id/toggle')
    @ApiOperation({ summary: 'Toggle active status of a scheduled report' })
    async toggleSchedule(@CurrentUser() user: any, @Param('id') id: string) {
        return this.reportsService.toggleSchedule(user.id, user.companyId, id);
    }

    @Get('report-templates')
    @ApiOperation({ summary: 'Get all 8 available report templates with last generated date' })
    @ApiResponse({ status: 200, type: [ReportTemplateDto] })
    async getTemplates(@CurrentUser() user: any) {
        return this.reportsService.findTemplates(user.companyId);
    }

    @Get('reports/templates')
    @ApiOperation({ summary: 'Alias for GET /client/report-templates' })
    @ApiResponse({ status: 200, type: [ReportTemplateDto] })
    async getTemplatesAlias(@CurrentUser() user: any) {
        return this.reportsService.findTemplates(user.companyId);
    }

    @Post('reports/generate')
    @ApiOperation({ summary: 'Generate or schedule a report (supports per-region scoping)' })
    @ApiResponse({ status: 201, type: Report })
    async generateReport(@CurrentUser() user: any, @Body() dto: GenerateReportDto) {
        const effectiveRegion = user.region || (dto.region && dto.region !== 'ALL' ? dto.region : null);
        return this.reportsService.generateReport(user.id, user.companyId, {
            ...dto,
            ...(effectiveRegion ? { region: effectiveRegion } : { region: undefined }),
        });
    }

    @Post('reports/:id/download')
    @ApiOperation({ summary: 'Download a report — increments download counter and returns data' })
    @ApiParam({ name: 'id', description: 'Report ID' })
    @ApiResponse({ status: 200, description: 'Returns report metadata and data payload' })
    async downloadReport(@CurrentUser() user: any, @Param('id') id: string) {
        return this.reportsService.downloadReport(user.id, id, user.companyId);
    }

    @Delete('reports/:id')
    @ApiOperation({ summary: 'Delete a report' })
    @ApiParam({ name: 'id', description: 'Report ID' })
    @ApiResponse({ status: 200, schema: { properties: { success: { type: 'boolean' } } } })
    async removeReport(@CurrentUser() user: any, @Param('id') id: string) {
        await this.reportsService.remove(user.id, id);
        return { success: true };
    }
}
