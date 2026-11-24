import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse, ApiParam } from '@nestjs/swagger';
import { ReportsService } from '../../reports/reports.service';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '../../common/enums/role.enum';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { ReportResponseDto, ReportsDashboardResponseDto } from './dto/report-response.dto';
import { GenerateReportDto } from '../../reports/dto/report.dto';
import { CreateReportScheduleDto } from '../../reports/dto/report-schedule.dto';
import { ReportTemplateDto } from '../../reports/dto/report-template.dto';

@ApiTags('Client Reports')
@ApiBearerAuth()
@Controller('api/v1/client/reports')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT)
export class ClientReportsController {
    constructor(private readonly reportsService: ReportsService) {}

    @Get('dashboard')
    @ApiOperation({ summary: 'Get Reports & Analytics dashboard stats' })
    @ApiResponse({ status: 200, type: ReportsDashboardResponseDto })
    async getDashboardStats(@CurrentUser() user: any): Promise<ReportsDashboardResponseDto> {
        return this.reportsService.getDashboardStats(user.companyId);
    }

    @Get()
    @ApiOperation({ summary: 'Get report history for the company' })
    @ApiResponse({ status: 200, type: [ReportResponseDto] })
    async getReports(@CurrentUser() user: any): Promise<ReportResponseDto[]> {
        const reports = await this.reportsService.findAllByCompany(user.companyId);
        return reports.map(r => ({
            id: r.id,
            title: r.title,
            type: r.type,
            category: r.category,
            format: r.format,
            status: r.status,
            url: r.url,
            downloadCount: r.downloadCount,
            fileSizeBytes: r.fileSizeBytes,
            dateFrom: r.dateFrom,
            dateTo: r.dateTo,
            scheduledAt: r.scheduledAt?.toISOString(),
            userId: r.userId,
            createdAt: r.createdAt?.toISOString(),
        }));
    }

    @Get('scheduled')
    @ApiOperation({ summary: 'Get scheduled reports for the company' })
    async getScheduledReports(@CurrentUser() user: any) {
        return this.reportsService.findSchedulesByCompany(user.companyId);
    }

    @Post('schedule')
    @ApiOperation({ summary: 'Create a new scheduled report' })
    async createScheduledReport(@CurrentUser() user: any, @Body() dto: CreateReportScheduleDto) {
        return this.reportsService.createSchedule(user.id, user.companyId, dto);
    }

    @Patch('schedule/:id/toggle')
    @ApiOperation({ summary: 'Toggle active status of a scheduled report' })
    async toggleSchedule(@CurrentUser() user: any, @Param('id') id: string) {
        return this.reportsService.toggleSchedule(user.id, user.companyId, id);
    }

    @Get('templates')
    @ApiOperation({ summary: 'Get available report templates' })
    @ApiResponse({ status: 200, type: [ReportTemplateDto] })
    async getTemplates(@CurrentUser() user: any) {
        return this.reportsService.findTemplates(user.companyId);
    }

    @Post('generate')
    @ApiOperation({ summary: 'Generate a report' })
    async generateReport(@CurrentUser() user: any, @Body() dto: GenerateReportDto) {
        return this.reportsService.generateReport(user.id, user.companyId, dto);
    }

    @Post(':id/download')
    @ApiOperation({ summary: 'Download a report' })
    async downloadReport(@CurrentUser() user: any, @Param('id') id: string) {
        return this.reportsService.downloadReport(user.id, id);
    }

    @Post(':id/share')
    @ApiOperation({ summary: 'Share a report via email' })
    async shareReport(
        @CurrentUser() user: any, 
        @Param('id') id: string, 
        @Body('recipients') recipients: string[]
    ) {
        return this.reportsService.shareReport(user.id, id, recipients);
    }

    @Delete(':id')
    @ApiOperation({ summary: 'Delete a report' })
    async removeReport(@CurrentUser() user: any, @Param('id') id: string) {
        await this.reportsService.remove(user.id, id);
        return { success: true };
    }
}
