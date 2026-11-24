import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Geofence, GeofenceType } from './entities/geofence.entity';
import { CreateGeofenceDto, UpdateGeofenceDto, BindGeofenceDto } from './dto/geofence.dto';
import { JimiClient } from '../common/clients/jimi.client';
import { ConfigService } from '@nestjs/config';

@Injectable()
export class GeofenceService {
    private readonly logger = new Logger(GeofenceService.name);

    constructor(
        @InjectRepository(Geofence)
        private readonly geofenceRepository: Repository<Geofence>,
        private readonly jimiClient: JimiClient,
        private readonly configService: ConfigService,
    ) { }

    async create(companyId: string, dto: CreateGeofenceDto): Promise<Geofence> {
        const fenceType = dto.type || GeofenceType.PLATFORM;
        const zoneCategory = dto.zoneCategory || 'OPERATING';
        const defaultAlertOn =
            dto.alarmType ||
            (zoneCategory === 'RESTRICTED' ? 'in' : zoneCategory === 'DEPOT' ? 'in,out' : 'out');
        const defaultColor =
            dto.color ||
            (zoneCategory === 'RESTRICTED' ? '#ef4444' : zoneCategory === 'DEPOT' ? '#2563eb' : '#10b981');

        this.logger.log(`Creating ${fenceType} (${zoneCategory}) geofence for company ${companyId}: ${dto.name}`);

        let fenceId: string | null = null;
        let serialNumber: string | null = null;

        // Best-effort sync to Jimi IoT hardware/platform (never blocks server-side geofence creation)
        try {
            if (fenceType === GeofenceType.TERMINAL && dto.imei) {
                const radiusValue = Math.max(1, Math.round((dto.radius || 500) / 100)).toString();
                const [lat, lng] = dto.geom.split(',');
                const jimiResult = await this.jimiClient.createTerminalFence({
                    imei: dto.imei,
                    fence_name: dto.name,
                    alarm_type: defaultAlertOn as any,
                    lat,
                    lng,
                    radius: radiusValue,
                    alarm_switch: 'ON',
                });
                serialNumber = String(jimiResult?.result || jimiResult?.data || '');
            } else if (this.configService.get('jimi.userId')) {
                const jimiResult = await this.jimiClient.createPlatformFence({
                    account: this.configService.get('jimi.userId'),
                    fence_name: dto.name,
                    fence_type: dto.boundaryType.toLowerCase() as any,
                    geom: dto.geom,
                    radius: dto.radius,
                });
                fenceId = String(jimiResult?.data || jimiResult?.result || '');
            }
        } catch (error: any) {
            this.logger.warn(`Jimi geofence sync skipped/failed (saving server-side fence anyway): ${error?.message}`);
        }

        const geofence = this.geofenceRepository.create({
            name: dto.name.trim(),
            type: fenceType,
            boundaryType: dto.boundaryType,
            zoneCategory,
            alertOn: defaultAlertOn,
            boundVehicleIds: Array.isArray(dto.boundVehicleIds) ? dto.boundVehicleIds : [],
            isActive: dto.isActive !== undefined ? Boolean(dto.isActive) : true,
            color: defaultColor,
            notifyEmail: dto.notifyEmail !== undefined ? Boolean(dto.notifyEmail) : true,
            notifySms: dto.notifySms !== undefined ? Boolean(dto.notifySms) : true,
            autoLockCardOnBreach: Boolean(dto.autoLockCardOnBreach),
            imei: dto.imei || null,
            geom: dto.geom,
            radius: dto.radius ?? null,
            fenceId: fenceId || null,
            serialNumber: serialNumber || null,
            companyId,
        });

        const saved = await this.geofenceRepository.save(geofence);
        this.logger.log(`Geofence saved (ID: ${saved.id}, Category: ${zoneCategory})`);
        return saved;
    }

    async findAll(companyId: string): Promise<Geofence[]> {
        return this.geofenceRepository.find({
            where: { companyId },
            order: { createdAt: 'DESC' },
        });
    }

    async update(companyId: string, id: string, dto: UpdateGeofenceDto): Promise<Geofence> {
        const geofence = await this.geofenceRepository.findOne({ where: { id, companyId } });
        if (!geofence) throw new NotFoundException('Geofence not found');

        if (dto.name !== undefined) geofence.name = dto.name.trim();
        if (dto.zoneCategory !== undefined) geofence.zoneCategory = dto.zoneCategory;
        if (dto.alertOn !== undefined) geofence.alertOn = dto.alertOn;
        if (dto.boundVehicleIds !== undefined) geofence.boundVehicleIds = dto.boundVehicleIds;
        if (dto.isActive !== undefined) geofence.isActive = Boolean(dto.isActive);
        if (dto.color !== undefined) geofence.color = dto.color;
        if (dto.notifyEmail !== undefined) geofence.notifyEmail = Boolean(dto.notifyEmail);
        if (dto.notifySms !== undefined) geofence.notifySms = Boolean(dto.notifySms);
        if (dto.autoLockCardOnBreach !== undefined) geofence.autoLockCardOnBreach = Boolean(dto.autoLockCardOnBreach);
        if (dto.radius !== undefined) geofence.radius = dto.radius;
        if (dto.geom !== undefined) geofence.geom = dto.geom;

        return this.geofenceRepository.save(geofence);
    }

    async remove(companyId: string, id: string): Promise<void> {
        const geofence = await this.geofenceRepository.findOne({ where: { id, companyId } });
        if (!geofence) {
            throw new NotFoundException('Geofence not found');
        }

        try {
            if (geofence.type === GeofenceType.TERMINAL && geofence.imei && geofence.serialNumber) {
                await this.jimiClient.deleteTerminalFence(geofence.imei, geofence.serialNumber);
            } else if (geofence.fenceId) {
                await this.jimiClient.deletePlatformFence(
                    this.configService.get('jimi.userId') || '',
                    geofence.fenceId,
                );
            }
        } catch (error: any) {
            this.logger.warn(`Jimi geofence delete warning: ${error?.message}`);
        }

        await this.geofenceRepository.remove(geofence);
    }

    async bind(companyId: string, id: string, dto: BindGeofenceDto): Promise<any> {
        const geofence = await this.geofenceRepository.findOne({ where: { id, companyId } });
        if (!geofence) throw new NotFoundException('Geofence not found');
        if (!geofence.fenceId) {
            return { success: true, note: 'Server-side geofence binding active' };
        }
        try {
            return await this.jimiClient.bindPlatformFence({
                fence_id: geofence.fenceId,
                imeis: dto.imeis,
                alert_type: dto.alertType,
                stay_time_in: dto.stayTimeIn,
                stay_time_out: dto.stayTimeOut,
            });
        } catch (error: any) {
            this.logger.warn(`Jimi bindPlatformFence warning: ${error?.message}`);
            return { success: true, note: 'Saved server-side; Jimi sync skipped' };
        }
    }

    async getReport(imeis: string, startTime: string, endTime: string): Promise<any> {
        try {
            return await this.jimiClient.getGeofenceDurationReport({
                account: this.configService.get('jimi.userId') || '',
                imeis,
                start_time: startTime,
                end_time: endTime,
            });
        } catch (error: any) {
            throw new BadRequestException(`Jimi API Error: ${error.message}`);
        }
    }
}
