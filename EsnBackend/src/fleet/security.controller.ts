import { Controller, Get, Put, Post, Body, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { SecurityService, SecurityPolicyConfig } from './security.service';

@ApiTags('Fleet Security & Geofences')
@ApiBearerAuth()
@Controller('api/v1/client/security')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT, Role.ADMIN)
export class SecurityController {
    constructor(private readonly securityService: SecurityService) { }

    @Get('overview')
    @ApiOperation({ summary: 'Get live geofence evaluation, curfew breaches, tamper alarms, fuel security flags, and audit log' })
    getOverview(@CurrentUser() user: any) {
        return this.securityService.getSecurityOverview(user.companyId);
    }

    @Put('policy')
    @ApiOperation({ summary: 'Update curfew and automated fleet security rules' })
    updatePolicy(@CurrentUser() user: any, @Body() body: Partial<SecurityPolicyConfig>) {
        return this.securityService.updateSecurityPolicy(user.companyId, user, body);
    }

    @Post('playbook/engine')
    @ApiOperation({ summary: 'Execute remote engine cut-off or restore with security audit logging' })
    executeEngine(
        @CurrentUser() user: any,
        @Body() body: { vehicleId: string; action: 'cutoff' | 'restore'; mode?: string; safeSpeed?: number; reason?: string },
    ) {
        return this.securityService.executeEnginePlaybook(user.companyId, user, body);
    }

    @Post('playbook/card-lock')
    @ApiOperation({ summary: 'Lock or unlock a vehicle fuel card via Security Playbook with audit logging' })
    executeCardLock(@CurrentUser() user: any, @Body() body: { cardId: string; action: 'LOCK' | 'UNLOCK'; reason?: string }) {
        return this.securityService.executeCardLockPlaybook(user.companyId, user, body);
    }

    @Post('playbook/notify')
    @ApiOperation({ summary: 'Send immediate Email/SMS breach notification to company security contact' })
    notifyBreach(
        @CurrentUser() user: any,
        @Body() body: { plateNumber: string; title: string; message: string; vehicleId?: string; lat?: number | null; lng?: number | null },
    ) {
        return this.securityService.sendSecurityBreachNotification(user.companyId, user, body);
    }
}
