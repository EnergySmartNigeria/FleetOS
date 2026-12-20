import { Controller, Get, Post, Body, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { Role } from '../common/enums/role.enum';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { DriverCameraService } from './driver-camera.service';
import { DriverMessageType } from './entities/driver-message.entity';

@ApiTags('Client Driver Camera & Intercom')
@ApiBearerAuth()
@Controller('api/v1/client/driver-camera')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(Role.CLIENT, Role.ADMIN)
export class DriverCameraController {
  constructor(private readonly driverCameraService: DriverCameraService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Get live driver camera monitor feeds and recent intercom communications' })
  getOverview(@CurrentUser() user: any) {
    return this.driverCameraService.getOverview(user.companyId);
  }

  @Post('messages')
  @ApiOperation({ summary: 'Send a dispatch intercom text, push-to-talk voice note, or call log to a vehicle driver' })
  sendMessage(
    @CurrentUser() user: any,
    @Body() body: { vehicleId: string; content: string; messageType?: DriverMessageType },
  ) {
    return this.driverCameraService.sendMessage(user.companyId, user, body);
  }

  @Post(':vehicleId/stream/start')
  @ApiOperation({ summary: 'Start live JC181 dashcam video stream (CH1=Road, CH2=Cabin) or two-way cabin intercom via Tracksolid Pro Open API' })
  startLiveStream(
    @CurrentUser() user: any,
    @Param('vehicleId') vehicleId: string,
    @Body() body: { channel?: '1' | '2'; voice?: '0' | '1'; preferMode?: 'stream' | 'intercom' },
  ) {
    return this.driverCameraService.startLiveStream(
      user.companyId,
      vehicleId,
      body?.channel || '1',
      body?.voice || '1',
      body?.preferMode || 'stream',
    );
  }

  @Post(':vehicleId/stream/stop')
  @ApiOperation({ summary: 'Stop active JC181 dashcam live stream to conserve SIM cellular data' })
  stopLiveStream(
    @CurrentUser() user: any,
    @Param('vehicleId') vehicleId: string,
    @Body() body: { channel?: '1' | '2'; appId?: string },
  ) {
    return this.driverCameraService.stopLiveStream(
      user.companyId,
      vehicleId,
      body?.channel || '1',
      body?.appId,
    );
  }

  @Get(':vehicleId/media-events')
  @ApiOperation({ summary: 'Get alarm snapshots and video event clips from Tracksolid Pro for a vehicle' })
  getMediaEvents(
    @CurrentUser() user: any,
    @Param('vehicleId') vehicleId: string,
    @Query('startTime') startTime?: string,
    @Query('endTime') endTime?: string,
  ) {
    return this.driverCameraService.getMediaEvents(user.companyId, vehicleId, startTime, endTime);
  }
}
