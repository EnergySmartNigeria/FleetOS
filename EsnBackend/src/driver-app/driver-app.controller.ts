import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  Get,
  Injectable,
  Post,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DriverAppService, type DriverAuthPayload } from './driver-app.service';

@Injectable()
export class DriverJwtGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest();
    const header = String(req.headers?.authorization || '');
    const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!token) {
      throw new UnauthorizedException('Driver authentication token missing');
    }
    try {
      const payload = this.jwtService.verify<DriverAuthPayload>(token);
      if (!payload?.driverId || !payload?.companyId) {
        throw new UnauthorizedException('Invalid driver session');
      }
      req.driverAuth = payload;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired driver session');
    }
  }
}

@ApiTags('Driver Mobile App')
@Controller('api/v1/driver')
export class DriverAppController {
  constructor(private readonly driverAppService: DriverAppService) {}

  @Post('auth/login')
  @ApiOperation({ summary: 'Driver mobile app login (email/phone + PIN/password)' })
  async login(@Body() body: { identifier?: string; email?: string; phone?: string; pin?: string; password?: string }) {
    const identifier = body.identifier || body.email || body.phone || '';
    const secret = body.pin || body.password || '';
    return this.driverAppService.login(identifier, secret);
  }

  @Get('home')
  @UseGuards(DriverJwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Driver app home summary (vehicle, card, loyalty tier, recent logs)' })
  async getHome(@Req() req: any) {
    return this.driverAppService.getHome(req.driverAuth);
  }

  @Post('receipts')
  @UseGuards(DriverJwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit fuel receipt & odometer verification (+20 loyalty points)' })
  async submitReceipt(@Req() req: any, @Body() body: any) {
    return this.driverAppService.submitReceipt(req.driverAuth, body);
  }

  @Post('station-prices')
  @UseGuards(DriverJwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Report filling station PMS/AGO pump price (+15 loyalty points)' })
  async submitStationPrice(@Req() req: any, @Body() body: any) {
    return this.driverAppService.submitStationPrice(req.driverAuth, body);
  }

  @Get('rewards')
  @UseGuards(DriverJwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Driver annual loyalty points wallet, tier progress, ledger & leaderboard' })
  async getRewards(@Req() req: any) {
    return this.driverAppService.getRewards(req.driverAuth);
  }

  @Post('pre-trip')
  @UseGuards(DriverJwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit daily pre-trip vehicle inspection (+10 loyalty points)' })
  async submitPreTrip(@Req() req: any, @Body() body: any) {
    return this.driverAppService.submitPreTrip(req.driverAuth, body);
  }

  @Post('sos')
  @UseGuards(DriverJwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Dispatch one-tap breakdown / tow truck SOS with GPS coordinates' })
  async submitSos(@Req() req: any, @Body() body: any) {
    return this.driverAppService.submitSos(req.driverAuth, body);
  }

  @Get('messages')
  @UseGuards(DriverJwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Fetch live dispatch text messages sent from FleetOS Driver Camera / Dispatch' })
  async getDispatchMessages(@Req() req: any) {
    return this.driverAppService.getDispatchMessages(req.driverAuth);
  }

  @Post('messages')
  @UseGuards(DriverJwtGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Send a driver reply back to FleetOS Dispatch / Driver Camera thread' })
  async replyDispatchMessage(@Req() req: any, @Body() body: { content?: string }) {
    return this.driverAppService.replyDispatchMessage(req.driverAuth, body?.content || '');
  }
}
