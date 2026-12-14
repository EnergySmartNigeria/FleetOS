import { Controller, Get, Put, Post, Delete, Body, Param, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { CardLoadService } from './card-load.service';
import { CardLoadMode } from './entities/card-load-batch.entity';

@ApiTags('Client Card Load & 3-Level Approval')
@ApiBearerAuth()
@Controller('api/v1/client/card-loads')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT, Role.ADMIN)
export class CardLoadController {
    constructor(private readonly cardLoadService: CardLoadService) { }

    @Get()
    @ApiOperation({ summary: 'Get company card load mode, role-scoped approval queue, and reconciliation summary' })
    getOverview(@CurrentUser() user: any) {
        return this.cardLoadService.getOverview(user.companyId, user);
    }

    @Get('team')
    @ApiOperation({ summary: 'List distinct Initiator, Reviewer, and Approver logins for this company' })
    getApprovalTeam(@CurrentUser() user: any) {
        return this.cardLoadService.getApprovalTeam(user.companyId, user);
    }

    @Post('team')
    @ApiOperation({ summary: 'Create a distinct Initiator, Reviewer, or Approver login for 3-level card load approval' })
    createApprovalTeamMember(
        @CurrentUser() user: any,
        @Body()
        body: {
            fullName: string;
            email: string;
            password: string;
            accessRole: 'CARD_LOAD_INITIATOR' | 'CARD_LOAD_REVIEWER' | 'CARD_LOAD_APPROVER';
        },
    ) {
        return this.cardLoadService.createApprovalTeamMember(user.companyId, user, body);
    }

    @Delete('team/:userId')
    @ApiOperation({ summary: 'Deactivate a card load approval team login' })
    removeApprovalTeamMember(@CurrentUser() user: any, @Param('userId') userId: string) {
        return this.cardLoadService.removeApprovalTeamMember(user.companyId, user, userId);
    }

    @Put('mode')
    @ApiOperation({ summary: 'Toggle company card load mode between DIRECT and THREE_LEVEL approval' })
    updateMode(@CurrentUser() user: any, @Body() body: { mode: CardLoadMode }) {
        return this.cardLoadService.updateMode(user.companyId, body.mode);
    }

    @Post('one-card')
    @ApiOperation({ summary: 'Submit a single card load (executes immediately in DIRECT mode or queues for review in THREE_LEVEL mode)' })
    submitOneCard(
        @CurrentUser() user: any,
        @Body() body: { cardId: string; amount: number; notes?: string },
    ) {
        return this.cardLoadService.submitOneCard(user.companyId, user, body);
    }

    @Post('batch-csv')
    @ApiOperation({ summary: 'Submit a CSV card load schedule with atomic row validation' })
    submitBatchCsv(
        @CurrentUser() user: any,
        @Body() body: { csvText: string; fileName?: string },
    ) {
        return this.cardLoadService.submitBatchCsv(user.companyId, user, body);
    }

    @Post(':id/review')
    @ApiOperation({ summary: 'Level 2 Reviewer decision (APPROVE moves to Level 3 Approver, REJECT cancels batch)' })
    reviewBatch(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body: { decision: 'APPROVE' | 'REJECT'; notes?: string },
    ) {
        return this.cardLoadService.reviewBatch(user.companyId, user, id, body);
    }

    @Post(':id/revise-csv')
    @ApiOperation({ summary: 'Upload a revised CSV schedule during Level 2 Review or Level 3 Approval' })
    reviseBatchCsv(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body: { csvText: string; fileName?: string; notes?: string },
    ) {
        return this.cardLoadService.reviseBatchCsv(user.companyId, user, id, body);
    }

    @Post(':id/approve')
    @ApiOperation({ summary: 'Level 3 Approver final sign-off or rejection with notes' })
    approveBatch(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Body() body: { decision?: 'APPROVE' | 'REJECT'; notes?: string },
    ) {
        return this.cardLoadService.approveAndExecuteBatch(user.companyId, user, id, body);
    }

    @Get(':id/correspondence')
    @ApiOperation({ summary: 'Download a branded HTML copy of the 3-level authorization email/correspondence for reference' })
    async downloadCorrespondence(
        @CurrentUser() user: any,
        @Param('id') id: string,
        @Res() res: Response,
    ) {
        const { filename, html } = await this.cardLoadService.generateBatchCorrespondenceHtml(
            user.companyId,
            id,
        );
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        return res.send(html);
    }

    @Post('reconcile')
    @ApiOperation({ summary: 'Run reconciliation comparing completed card load batches against platform ledger transactions' })
    runReconciliation(@CurrentUser() user: any) {
        return this.cardLoadService.runReconciliation(user.companyId);
    }
}
