import {
    BadRequestException,
    Body,
    Controller,
    Get,
    Param,
    Post,
    Put,
    Query,
    UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { AiAgentsService } from './ai-agents.service';
import { AiBillingService } from './ai-billing.service';
import { AiMultimodalService } from './ai-multimodal.service';
import { MultimodalPipelineService } from './multimodal-pipeline.service';
import { CreditPackCode, CreditPaymentMethod } from './entities/ai-credit-request.entity';

@ApiTags('Client AI Agents')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('api/v1/client/ai-agents')
export class AiAgentsController {
    constructor(
        private readonly agentsService: AiAgentsService,
        private readonly billingService: AiBillingService,
        private readonly multimodalService: AiMultimodalService,
        private readonly pipelineService: MultimodalPipelineService,
    ) {}

    private ensureCompany(user: any): string {
        if (!user?.companyId) {
            throw new BadRequestException('User does not belong to a company');
        }
        return user.companyId;
    }

    @Get('proposals')
    @ApiOperation({ summary: 'List AI agent proposals in the approval queue' })
    async listProposals(@CurrentUser() user: any, @Query('status') status?: string) {
        const companyId = this.ensureCompany(user);
        return this.agentsService.listProposals(companyId, status);
    }

    @Post('proposals/:id/approve')
    @ApiOperation({ summary: 'Approve and execute an AI agent proposal' })
    async approveProposal(@CurrentUser() user: any, @Param('id') id: string) {
        const companyId = this.ensureCompany(user);
        return this.agentsService.approveProposal(companyId, id, user.id);
    }

    @Post('proposals/:id/dismiss')
    @ApiOperation({ summary: 'Dismiss an AI agent proposal' })
    async dismissProposal(@CurrentUser() user: any, @Param('id') id: string) {
        const companyId = this.ensureCompany(user);
        return this.agentsService.dismissProposal(companyId, id, user.id);
    }

    @Get('activity')
    @ApiOperation({ summary: 'Get AI agent decision & token usage activity log' })
    async getActivity(@CurrentUser() user: any) {
        const companyId = this.ensureCompany(user);
        return this.agentsService.getActivityLog(companyId);
    }

    @Get('briefing')
    @ApiOperation({ summary: 'Get latest Daily Ops Briefing' })
    async getLatestBriefing(@CurrentUser() user: any) {
        const companyId = this.ensureCompany(user);
        return this.agentsService.getLatestBriefing(companyId);
    }

    @Post('briefing/generate')
    @ApiOperation({ summary: 'Generate a fresh Daily Ops Briefing using Claude Sonnet (metered)' })
    async generateBriefing(@CurrentUser() user: any) {
        const companyId = this.ensureCompany(user);
        return this.agentsService.generateDailyOpsBriefing(companyId, user.id);
    }

    @Post('run-rules')
    @ApiOperation({ summary: 'Run all 6 free rule-based agents now (₦0 AI cost)' })
    async runRuleAgents(@CurrentUser() user: any) {
        const companyId = this.ensureCompany(user);
        return this.agentsService.runRuleAgentsForCompany(companyId);
    }

    @Post('ask')
    @ApiOperation({ summary: 'Ask Your Fleet — interactive read-only fleet Q&A powered by Claude Sonnet' })
    async askYourFleet(
        @CurrentUser() user: any,
        @Body() body: { question: string },
    ) {
        const companyId = this.ensureCompany(user);
        return this.agentsService.askYourFleet({
            companyId,
            userId: user.id,
            userRegion: user.region || null,
            question: body.question,
        });
    }

    @Post('multimodal/fuel-receipt')
    @ApiOperation({ summary: 'Multimodal Vision: verify fuel receipt or pump meter photo against card spend' })
    async analyzeFuelReceipt(
        @CurrentUser() user: any,
        @Body()
        body: {
            imageDataUrl: string;
            vehiclePlate?: string;
            cardDebitAmountNgn?: number;
            expectedFuelType?: string;
        },
    ) {
        const companyId = this.ensureCompany(user);
        return this.multimodalService.analyzeFuelReceipt({
            companyId,
            userId: user.id,
            imageDataUrl: body.imageDataUrl,
            vehiclePlate: body.vehiclePlate,
            cardDebitAmountNgn: body.cardDebitAmountNgn,
            expectedFuelType: body.expectedFuelType,
        });
    }

    @Post('multimodal/dashcam-frame')
    @ApiOperation({ summary: 'Multimodal Vision: inspect JC181 road/cabin dashcam frame for safety & refuel verification' })
    async analyzeDashcamFrame(
        @CurrentUser() user: any,
        @Body()
        body: {
            imageDataUrl: string;
            vehiclePlate?: string;
            alarmType?: string;
            speedKmh?: number;
        },
    ) {
        const companyId = this.ensureCompany(user);
        return this.multimodalService.analyzeDashcamFrame({
            companyId,
            userId: user.id,
            imageDataUrl: body.imageDataUrl,
            vehiclePlate: body.vehiclePlate,
            alarmType: body.alarmType,
            speedKmh: body.speedKmh,
        });
    }

    @Post('multimodal/workshop-scan')
    @ApiOperation({ summary: 'Multimodal Vision: extract mechanic invoice line items or inspect vehicle damage photo' })
    async analyzeWorkshopScan(
        @CurrentUser() user: any,
        @Body()
        body: {
            imageDataUrl: string;
            vehiclePlate?: string;
            vehicleModel?: string;
        },
    ) {
        const companyId = this.ensureCompany(user);
        return this.multimodalService.analyzeWorkshopScan({
            companyId,
            userId: user.id,
            imageDataUrl: body.imageDataUrl,
            vehiclePlate: body.vehiclePlate,
            vehicleModel: body.vehicleModel,
        });
    }

    @Get('multimodal/feed')
    @ApiOperation({ summary: 'Live automated Multimodal Pipeline feed (Driver Refuel Snaps, JC181 Auto-Triage, Workshop Auto-Orders)' })
    async getMultimodalPipelineFeed(@CurrentUser() user: any) {
        const companyId = this.ensureCompany(user);
        return this.pipelineService.listPipelineFeed(companyId, 40);
    }

    @Post('multimodal/ingest/refuel-snap')
    @ApiOperation({ summary: 'Automatic Driver App Pump/Receipt ingestion -> 3-way card check + National Datasets feed + Fraud Center' })
    async ingestDriverRefuelSnap(
        @CurrentUser() user: any,
        @Body()
        body: {
            pumpOrReceiptImageDataUrl: string;
            vehicleId?: string;
            vehiclePlate?: string;
            driverName?: string;
            gpsLat?: number;
            gpsLng?: number;
            state?: string;
        },
    ) {
        const companyId = this.ensureCompany(user);
        return this.pipelineService.ingestDriverRefuelSnap({
            companyId,
            userId: user.id,
            vehicleId: body.vehicleId,
            vehiclePlate: body.vehiclePlate,
            driverName: body.driverName,
            pumpOrReceiptImageDataUrl: body.pumpOrReceiptImageDataUrl,
            gpsLat: body.gpsLat,
            gpsLng: body.gpsLng,
            state: body.state,
        });
    }

    @Post('multimodal/ingest/dashcam-sweep')
    @ApiOperation({ summary: 'Run automatic JC181 dashcam keyframe Vision sweep for recent hardware alarms' })
    async runDashcamSweep(@CurrentUser() user: any) {
        const companyId = this.ensureCompany(user);
        return this.pipelineService.runDashcamAutoSweepForCompany(companyId, user.id, 5);
    }

    @Post('multimodal/ingest/workshop-snap')
    @ApiOperation({ summary: 'Automatic Workshop Invoice / Damage Snap ingestion -> auto-creates Maintenance Work Order' })
    async ingestWorkshopSnap(
        @CurrentUser() user: any,
        @Body()
        body: {
            imageDataUrl: string;
            vehicleId?: string;
            vehiclePlate?: string;
            vehicleModel?: string;
            driverName?: string;
        },
    ) {
        const companyId = this.ensureCompany(user);
        return this.pipelineService.ingestWorkshopOrDamageSnap({
            companyId,
            userId: user.id,
            vehicleId: body.vehicleId,
            vehiclePlate: body.vehiclePlate,
            vehicleModel: body.vehicleModel,
            driverName: body.driverName,
            imageDataUrl: body.imageDataUrl,
        });
    }

    @Get('billing')
    @ApiOperation({ summary: 'Get AI credits balance, pack catalog, BYOK status, and recent requests' })
    async getBilling(@CurrentUser() user: any) {
        const companyId = this.ensureCompany(user);
        return this.billingService.getCompanyBillingStatus(companyId);
    }

    @Put('byok')
    @ApiOperation({ summary: 'Configure or toggle Enterprise BYOK Anthropic API key' })
    async updateByok(
        @CurrentUser() user: any,
        @Body() body: { enabled?: boolean; apiKey?: string },
    ) {
        const companyId = this.ensureCompany(user);
        return this.billingService.updateByokSettings(companyId, body);
    }

    @Post('credits/purchase')
    @ApiOperation({ summary: 'Request AI Credit Pack purchase via Paystack or Bank Transfer' })
    async purchaseCredits(
        @CurrentUser() user: any,
        @Body() body: {
            packCode: CreditPackCode;
            paymentMethod: CreditPaymentMethod;
            reference?: string;
            receiptUrl?: string;
        },
    ) {
        const companyId = this.ensureCompany(user);
        return this.billingService.createCreditRequest({
            companyId,
            userId: user.id,
            packCode: body.packCode,
            paymentMethod: body.paymentMethod,
            reference: body.reference,
            receiptUrl: body.receiptUrl,
        });
    }

    @Post('credits/verify-paystack')
    @ApiOperation({ summary: 'Verify Paystack reference and credit AI balance' })
    async verifyPaystack(@CurrentUser() user: any, @Body() body: { reference: string }) {
        const companyId = this.ensureCompany(user);
        return this.billingService.verifyPaystackAndCredit(body.reference, companyId);
    }
}
