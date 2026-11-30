import {
    Controller,
    Get,
    Post,
    Put,
    Patch,
    Delete,
    Param,
    Query,
    Body,
    UseGuards,
    UseInterceptors,
    UploadedFile,
    BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { diskStorage } from 'multer';
import * as fs from 'fs';
import * as path from 'path';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { FuelFraudService, FraudRulesConfig } from './fuel-fraud.service';
import { FraudGovernanceService } from './fraud-governance.service';
import { FraudAlertStatus } from './entities/fraud-alert.entity';

@ApiTags('Fleet Fraud Center')
@ApiBearerAuth()
@Controller('api/v1/client/fraud')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT, Role.ADMIN)
export class FraudController {
    constructor(
        private readonly fraudService: FuelFraudService,
        private readonly governanceService: FraudGovernanceService,
    ) { }

    // ── Phase 1: Core Fraud Engine & Audit Checklist ────────────────────────────

    @Get('overview')
    @ApiOperation({ summary: 'Get Fraud Center KPIs, risk alerts, top risk vehicles/stations, and rules config' })
    getOverview(
        @CurrentUser() user: any,
        @Query('category') category?: string,
        @Query('status') status?: string,
        @Query('severity') severity?: string,
        @Query('fraudType') fraudType?: string,
        @Query('search') search?: string,
    ) {
        return this.fraudService.getFraudOverview(user.companyId, {
            category,
            status,
            severity,
            fraudType,
            search,
        });
    }

    @Post('scan')
    @ApiOperation({ summary: 'Run on-demand multi-rule fraud & odometer audit scan over recent transactions' })
    runScan(@CurrentUser() user: any, @Body() body?: { days?: number }) {
        return this.fraudService.runCompanyAuditScan(user.companyId, body?.days ?? 30);
    }

    @Get('audit-logs')
    @ApiOperation({ summary: 'Get ready-to-use Fuel Log Audit Checklist rows for reviewing transactions' })
    getAuditLogs(@CurrentUser() user: any, @Query('days') days?: string) {
        return this.fraudService.getAuditChecklistLogs(user.companyId, Number(days) || 30);
    }

    @Patch('alerts/:id')
    @ApiOperation({ summary: 'Update fraud alert investigation status and resolution notes' })
    updateAlert(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body: { status: FraudAlertStatus; resolutionNotes?: string },
    ) {
        return this.fraudService.updateAlertStatus(
            user.companyId,
            id,
            user,
            body.status,
            body.resolutionNotes,
        );
    }

    @Post('alerts/:id/freeze-card')
    @ApiOperation({ summary: 'Immediately freeze/lock the fuel card linked to a fraud alert' })
    freezeCard(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body?: { reason?: string },
    ) {
        return this.fraudService.freezeCardForAlert(user.companyId, id, user, body?.reason);
    }

    @Put('rules')
    @ApiOperation({ summary: 'Update company fraud detection thresholds and auto-freeze controls' })
    updateRules(@CurrentUser() user: any, @Body() body: Partial<FraudRulesConfig>) {
        return this.fraudService.updateFraudRules(user.companyId, user, body);
    }

    // ── Phase 2: JC181 Dashcam Clips, Station Watchlist & Receipt Reconciliation ─

    @Get('alerts/:id/dashcam')
    @ApiOperation({ summary: 'Fetch Tracksolid Pro JC181 dashcam clips (±15m) for a fraud alert' })
    getAlertDashcam(@CurrentUser() user: any, @Param('id') id: string) {
        return this.governanceService.getAlertDashcamEvidence(user.companyId, id);
    }

    @Get('stations/watchlist')
    @ApiOperation({ summary: 'List blacklisted/whitelisted filling stations and 14-day skimming clusters' })
    async getStationControls(@CurrentUser() user: any) {
        const [watchlists, skimmingClusters] = await Promise.all([
            this.governanceService.listStationWatchlist(user.companyId),
            this.governanceService.detectSkimmingClusters(user.companyId),
        ]);
        return { watchlists, skimmingClusters };
    }

    @Post('stations/watchlist')
    @ApiOperation({ summary: 'Add or update a station in the company blacklist/whitelist' })
    upsertStationWatchlist(
        @CurrentUser() user: any,
        @Body() body: { merchantName: string; status: 'BLACKLISTED' | 'WHITELISTED' | 'WATCHLIST'; reason?: string },
    ) {
        return this.governanceService.upsertStationWatchlist({
            companyId: user.companyId,
            merchantName: body.merchantName,
            status: body.status || 'BLACKLISTED',
            reason: body.reason,
            addedBy: user.email || user.id,
        });
    }

    @Delete('stations/watchlist/:id')
    @ApiOperation({ summary: 'Remove a station from the company watchlist' })
    removeStationWatchlist(@CurrentUser() user: any, @Param('id') id: string) {
        return this.governanceService.removeStationWatchlist(id, user.companyId);
    }

    @Get('receipts')
    @ApiOperation({ summary: 'List submitted fuel receipt reconciliations' })
    listReceipts(@CurrentUser() user: any) {
        return this.governanceService.listReceiptReconciliations(user.companyId);
    }

    @Post('receipts/upload')
    @ApiOperation({ summary: 'Upload a fuel receipt photo or PDF (max 5 MB)' })
    @UseInterceptors(
        FileInterceptor('file', {
            storage: diskStorage({
                destination: (_req, _file, cb) => {
                    const dir = path.join(process.cwd(), 'uploads', 'fraud-receipts');
                    if (!fs.existsSync(dir)) {
                        fs.mkdirSync(dir, { recursive: true });
                    }
                    cb(null, dir);
                },
                filename: (_req, file, cb) => {
                    const ext = path.extname(file.originalname || '').toLowerCase() || '.jpg';
                    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'].includes(ext) ? ext : '.jpg';
                    cb(null, `rcp-${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`);
                },
            }),
            limits: { fileSize: 5 * 1024 * 1024 },
            fileFilter: (_req, file, cb) => {
                const ok = /^image\/(jpeg|jpg|png|webp)$|^application\/pdf$/i.test(file.mimetype || '');
                if (!ok) {
                    return cb(new BadRequestException('Only JPG, PNG, WebP images or PDF files up to 5 MB are allowed.'), false);
                }
                cb(null, true);
            },
        }),
    )
    uploadReceiptPhoto(@UploadedFile() file: any) {
        if (!file) {
            throw new BadRequestException('Please attach a receipt photo or PDF file.');
        }
        return {
            receiptUrl: `/uploads/fraud-receipts/${file.filename}`,
            filename: file.filename,
        };
    }

    @Post('receipts')
    @ApiOperation({ summary: 'Submit a fuel receipt for duplicate & Onafriq webhook reconciliation' })
    submitReceipt(@CurrentUser() user: any, @Body() body: any) {
        return this.governanceService.submitReceiptReconciliation(user.companyId, user, body);
    }

    // ── Phase 3: Maker-Checker Approvals & Account 2FA Security ─────────────────

    @Get('approvals')
    @ApiOperation({ summary: 'List Maker-Checker dual-approval requests for high-risk card/limit actions' })
    listApprovals(@CurrentUser() user: any) {
        return this.governanceService.listApprovals(user.companyId);
    }

    @Post('approvals')
    @ApiOperation({ summary: 'Submit a Maker-Checker dual-approval request' })
    createApproval(@CurrentUser() user: any, @Body() body: any) {
        return this.governanceService.createApprovalRequest(user.companyId, user, body);
    }

    @Patch('approvals/:id')
    @ApiOperation({ summary: 'Approve or reject a pending Maker-Checker request (enforces Maker != Checker)' })
    reviewApproval(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body: { decision: 'APPROVED' | 'REJECTED'; reviewNotes?: string },
    ) {
        return this.governanceService.reviewApprovalRequest(id, user, body.decision, body.reviewNotes, user.companyId);
    }

    @Get('security/2fa')
    @ApiOperation({ summary: 'Get current user 2FA OTP status and recent login audit trail' })
    get2FAStatus(@CurrentUser() user: any) {
        return this.governanceService.get2FAStatus(user.id, user.email);
    }

    @Post('security/2fa/toggle')
    @ApiOperation({ summary: 'Enable or disable Email OTP 2FA for the current user' })
    toggle2FA(@CurrentUser() user: any, @Body() body: { enabled: boolean; channel?: string }) {
        return this.governanceService.toggle2FA(user.id, user.email, body.enabled, body.channel || 'EMAIL');
    }
}
