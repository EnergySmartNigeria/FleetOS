import {
  Injectable,
  Logger,
  BadRequestException,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { DriverMessage, DriverMessageType } from './entities/driver-message.entity';
import { Vehicle } from './entities/vehicle.entity';
import { JimiClient } from '../common/clients/jimi.client';

@Injectable()
export class DriverCameraService implements OnModuleInit {
  private readonly logger = new Logger(DriverCameraService.name);

  constructor(
    @InjectRepository(DriverMessage)
    private readonly messageRepo: Repository<DriverMessage>,
    @InjectRepository(Vehicle)
    private readonly vehicleRepo: Repository<Vehicle>,
    private readonly dataSource: DataSource,
    private readonly jimiClient: JimiClient,
  ) {}

  async onModuleInit() {
    try {
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS "driver_messages" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          "companyId" uuid NOT NULL,
          "vehicleId" uuid NOT NULL,
          "plateNumber" varchar(64) NOT NULL,
          "driverName" varchar(120),
          "sender" varchar(16) NOT NULL DEFAULT 'DISPATCH',
          "senderEmail" varchar(180),
          "messageType" varchar(24) NOT NULL DEFAULT 'TEXT',
          "content" text NOT NULL,
          "createdAt" timestamp NOT NULL DEFAULT now()
        );
        CREATE INDEX IF NOT EXISTS "IDX_driver_messages_companyId" ON "driver_messages" ("companyId");
        CREATE INDEX IF NOT EXISTS "IDX_driver_messages_vehicleId" ON "driver_messages" ("vehicleId");
        CREATE INDEX IF NOT EXISTS "IDX_driver_messages_createdAt" ON "driver_messages" ("createdAt" DESC);
        ALTER TABLE "vehicles" ADD COLUMN IF NOT EXISTS "cameraImei" varchar(64);
      `);
    } catch (err: any) {
      this.logger.warn(`driver_messages table init warning: ${err?.message}`);
    }
  }

  private getInitials(name: string): string {
    const parts = String(name || 'DR')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (parts.length === 0) return 'DR';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  }

  async getOverview(companyId: string) {
    const [vehicles, recentMessages] = await Promise.all([
      this.vehicleRepo.find({
        where: { companyId },
        order: { plateNumber: 'ASC' },
      }),
      this.messageRepo.find({
        where: { companyId },
        order: { createdAt: 'DESC' },
        take: 40,
      }),
    ]);

    const messagesByVehicle = new Map<string, DriverMessage[]>();
    for (const m of recentMessages) {
      if (!messagesByVehicle.has(m.vehicleId)) messagesByVehicle.set(m.vehicleId, []);
      messagesByVehicle.get(m.vehicleId)!.push(m);
    }

    let liveCount = 0;
    let offlineCount = 0;
    let lowSignalCount = 0;
    let alertCount = 0;

    const feeds = vehicles.map((v: any) => {
      const driverName = v.assignedDriver || 'Unassigned Driver';
      const fuelPct =
        v.fuelLevel != null
          ? Math.max(0, Math.min(100, Math.round(Number(v.fuelLevel))))
          : 0;
      const speedKmh = Math.max(0, Math.round(Number(v.speed || 0)));
      const isOnline = Boolean(v.isOnline);
      const lastUpdateMs = v.lastLocationUpdate ? new Date(v.lastLocationUpdate).getTime() : 0;
      const staleMinutes = lastUpdateMs > 0 ? (Date.now() - lastUpdateMs) / 60000 : 999;

      let status: 'LIVE' | 'LOW_SIGNAL' | 'OFFLINE' = 'OFFLINE';
      let signal: 'Strong' | 'Weak' | 'None' = 'None';
      if (isOnline && staleMinutes <= 30) {
        status = 'LIVE';
        signal = 'Strong';
        liveCount++;
      } else if (isOnline) {
        status = 'LOW_SIGNAL';
        signal = 'Weak';
        lowSignalCount++;
      } else {
        offlineCount++;
      }

      const isLowFuel = fuelPct > 0 && fuelPct <= 25;
      if (isLowFuel || status === 'LOW_SIGNAL') {
        alertCount++;
      }

      const lat = v.lastLatitude != null ? Number(v.lastLatitude) : null;
      const lng = v.lastLongitude != null ? Number(v.lastLongitude) : null;
      const locationLabel =
        v.lastAddress ||
        (lat && lng && (lat !== 0 || lng !== 0)
          ? `${lat.toFixed(4)}, ${lng.toFixed(4)}`
          : 'Lagos, Nigeria');

      const vMsgs = (messagesByVehicle.get(v.id) || []).slice().reverse();

      return {
        vehicleId: v.id,
        plateNumber: v.plateNumber,
        model: `${v.year || ''} ${v.make || ''} ${v.model || ''}`.trim() || 'Fleet Vehicle',
        driverName,
        driverInitials: this.getInitials(driverName),
        status,
        signal,
        speedKmh,
        fuelPct,
        isLowFuel,
        locationLabel,
        lat,
        lng,
        imei: v.imei || null,
        cameraImei: v.cameraImei || null,
        activeCameraImei: (v.cameraImei || v.imei || '').trim() || null,
        streamUrl: v.metadata?.cameraStreamUrl || null,
        lastUpdated: v.lastLocationUpdate || v.updatedAt || null,
        messages: vMsgs,
      };
    });

    return {
      kpis: {
        totalFeeds: feeds.length,
        liveCount,
        lowSignalCount,
        offlineCount,
        alertCount,
      },
      feeds,
      recentMessages: recentMessages.slice(0, 10),
    };
  }

  async sendMessage(
    companyId: string,
    user: any,
    body: { vehicleId: string; content: string; messageType?: DriverMessageType },
  ) {
    if (!body?.vehicleId) throw new BadRequestException('vehicleId is required');
    const content = String(body?.content || '').trim();
    if (!content) throw new BadRequestException('Message content cannot be empty');

    const vehicle = await this.vehicleRepo.findOne({
      where: { id: body.vehicleId, companyId },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');

    const msg = this.messageRepo.create({
      companyId,
      vehicleId: vehicle.id,
      plateNumber: vehicle.plateNumber,
      driverName: (vehicle as any).assignedDriver || 'Driver',
      sender: 'DISPATCH',
      senderEmail: user?.email || null,
      messageType: body.messageType || 'TEXT',
      content: content.slice(0, 1000),
    });

    const saved = await this.messageRepo.save(msg);
    return { success: true, message: saved };
  }

  private readonly illegalCameraImeiUntil = new Map<string, number>();

  /**
   * Start a live JC181 dashcam stream via Tracksolid Pro Open API.
   * JC181 uses 1-based JT808/1078 channels: "1" = Front/Road, "2" = In-Cabin/Driver.
   * Falls back to hosted live page URL (jimi.device.live.page.url) if direct stream is unavailable.
   */
  async startLiveStream(
    companyId: string,
    vehicleId: string,
    channel: '1' | '2' = '1',
    voice: '0' | '1' = '1',
    preferMode: 'stream' | 'intercom' = 'stream',
  ) {
    const vehicle = await this.vehicleRepo.findOne({
      where: { id: vehicleId, companyId },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');

    const ch = channel === '2' ? '2' : '1';
    const imei = ((vehicle as any).cameraImei || (vehicle as any).imei || '').trim();

    // If vehicle has a direct custom cameraStreamUrl configured in metadata, honor it
    const customUrl = (vehicle as any).metadata?.cameraStreamUrl;
    if (!imei) {
      if (customUrl) {
        return {
          available: true,
          mode: 'stream',
          channel: ch,
          appId: null,
          streamUrl: customUrl,
          pageUrl: null,
          imei: null,
        };
      }
      return {
        available: false,
        mode: 'none',
        channel: ch,
        appId: null,
        streamUrl: null,
        pageUrl: null,
        imei: null,
        reason: 'No Jimi IoT dashcam IMEI bound to this vehicle yet.',
      };
    }

    const illegalUntil = this.illegalCameraImeiUntil.get(imei);
    if (illegalUntil && Date.now() < illegalUntil) {
      return {
        available: false,
        mode: 'none',
        channel: ch,
        appId: null,
        streamUrl: null,
        pageUrl: null,
        imei,
        reason: `Device IMEI ${imei} is not authorized as a live-streaming dashcam in Jimi TrackSolid Pro. Please verify the camera IMEI in Fleet Settings.`,
      };
    }

    let primaryError = '';
    if (preferMode !== 'intercom') {
      try {
        const live = await this.jimiClient.getLiveStreamAddress(imei, ch);
        if (live?.streamUrl) {
          return {
            available: true,
            mode: 'stream',
            channel: ch,
            appId: live.appId,
            streamUrl: live.streamUrl,
            pageUrl: null,
            imei,
          };
        }
      } catch (err: any) {
        primaryError = err?.message || 'Live stream request failed';
        const lowerErr = primaryError.toLowerCase();
        if (lowerErr.includes('illegal device') || lowerErr.includes('device does not exist') || lowerErr.includes('not bound')) {
          this.illegalCameraImeiUntil.set(imei, Date.now() + 15 * 60 * 1000);
          this.logger.warn(`Jimi dashcam IMEI ${imei} rejected as illegal/unbound device — skipping live.page.url fallback and cooling down 15m.`);
          return {
            available: false,
            mode: 'none',
            channel: ch,
            appId: null,
            streamUrl: null,
            pageUrl: null,
            imei,
            reason: `Device IMEI ${imei} is not authorized as a live-streaming dashcam in Jimi TrackSolid Pro. Please verify the camera IMEI in Fleet Settings.`,
          };
        }
        this.logger.warn(`Jimi media.live.stream failed for ${imei} CH${ch}: ${primaryError}`);
      }
    }

    // Fallback to hosted Tracksolid Pro live player URL (jimi.device.live.page.url)
    try {
      const page = await this.jimiClient.getLivePageUrl(imei, { type: '1', voice });
      if (page?.urlCamera) {
        return {
          available: true,
          mode: 'page',
          channel: ch,
          appId: null,
          streamUrl: null,
          pageUrl: page.urlCamera,
          imei,
        };
      }
    } catch (err: any) {
      const fallbackError = err?.message || 'Hosted live page request failed';
      this.logger.warn(`Jimi live.page.url fallback failed for ${imei}: ${fallbackError}`);
      return {
        available: false,
        mode: 'none',
        channel: ch,
        appId: null,
        streamUrl: null,
        pageUrl: null,
        imei,
        reason: primaryError || fallbackError,
      };
    }

    return {
      available: false,
      mode: 'none',
      channel: ch,
      appId: null,
      streamUrl: null,
      pageUrl: null,
      imei,
      reason: primaryError || 'Dashcam returned no active stream URL (device may be offline or standby).',
    };
  }

  /**
   * Close an active JC181 live stream to conserve SIM cellular data.
   */
  async stopLiveStream(
    companyId: string,
    vehicleId: string,
    channel: '1' | '2' = '1',
    appId?: string,
  ) {
    const vehicle = await this.vehicleRepo.findOne({
      where: { id: vehicleId, companyId },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');

    const imei = ((vehicle as any).cameraImei || (vehicle as any).imei || '').trim();
    const ch = channel === '2' ? '2' : '1';
    if (!imei || !appId) {
      return { success: true, closed: false, reason: 'No active Jimi stream session to close' };
    }

    try {
      await this.jimiClient.closeLiveStream(imei, ch, appId);
      return { success: true, closed: true, imei, channel: ch, appId };
    } catch (err: any) {
      this.logger.warn(`Jimi close.stream warning for ${imei}: ${err?.message}`);
      return { success: true, closed: false, reason: err?.message };
    }
  }

  /**
   * Fetch alarm/event media URLs (snapshots & clips) for a vehicle's JC181 dashcam.
   */
  async getMediaEvents(companyId: string, vehicleId: string, startTime?: string, endTime?: string) {
    const vehicle = await this.vehicleRepo.findOne({
      where: { id: vehicleId, companyId },
    });
    if (!vehicle) throw new NotFoundException('Vehicle not found');

    const imei = ((vehicle as any).cameraImei || (vehicle as any).imei || '').trim();
    if (!imei) return { available: false, items: [], reason: 'No IMEI bound to vehicle' };

    try {
      const data = await this.jimiClient.getMediaEventUrl(imei, { startTime, endTime });
      return { available: true, items: Array.isArray(data) ? data : data ? [data] : [] };
    } catch (err: any) {
      return { available: false, items: [], reason: err?.message || 'Failed to fetch media events' };
    }
  }
}
