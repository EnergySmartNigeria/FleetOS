import { Controller, Get, Post, Delete, Body, Param, UseGuards, BadRequestException } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { Role } from '../../common/enums/role.enum';
import { ClientOnboardingService, CompleteOnboardingPayload } from '../../admin/client-onboarding.service';

@ApiTags('Admin Client Onboarding')
@ApiBearerAuth()
@Controller('api/v1/admin/onboarding')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.ADMIN)
export class AdminOnboardingController {
    constructor(private readonly onboardingService: ClientOnboardingService) { }

    @Post('complete')
    @ApiOperation({ summary: 'Complete full multi-region client onboarding (company, hubs, managers, vehicles, drivers & policies)' })
    async completeOnboarding(@Body() payload: CompleteOnboardingPayload) {
        return this.onboardingService.completeOnboarding({ ...payload, source: 'ADMIN_WIZARD' });
    }

    @Post('invites')
    @ApiOperation({ summary: 'Generate a private single-use client onboarding link' })
    async createInvite(
        @CurrentUser() user: any,
        @Body() body: { clientName: string; plan?: 'FLEETOS' | 'FLEETOS_LITE'; expiresInDays?: number },
    ) {
        return this.onboardingService.createInvite(body, user?.email);
    }

    @Get('invites')
    @ApiOperation({ summary: 'List generated private client onboarding links' })
    async listInvites() {
        return this.onboardingService.listInvites();
    }

    @Delete('invites/:id')
    @ApiOperation({ summary: 'Revoke an active client onboarding link' })
    async revokeInvite(@Param('id') id: string) {
        return this.onboardingService.revokeInvite(id);
    }
}

@ApiTags('Public Client Onboarding')
@Controller('api/v1/public/onboarding')
export class PublicOnboardingController {
    constructor(private readonly onboardingService: ClientOnboardingService) { }

    @Get('invite/:token')
    @ApiOperation({ summary: 'Validate a private client onboarding invite link' })
    async validateInvite(@Param('token') token: string) {
        return this.onboardingService.validateInvite(token);
    }

    @Post('submit')
    @ApiOperation({ summary: 'Private invite-gated client onboarding form submission from energysmartng.com' })
    async submitPublicOnboarding(@Body() payload: CompleteOnboardingPayload & { websiteUrl?: string }) {
        // Basic anti-bot honeypot field
        if (payload?.websiteUrl && String(payload.websiteUrl).trim().length > 0) {
            throw new BadRequestException('Invalid submission.');
        }
        return this.onboardingService.completeOnboarding({ ...payload, source: 'PUBLIC_WEBSITE' });
    }
}
