import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsArray, IsBoolean, IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { GeofenceType, BoundaryType, ZoneCategory } from '../entities/geofence.entity';

export class CreateGeofenceDto {
    @ApiProperty({ description: 'The name of the geofence', example: 'Lagos Warehouse' })
    @IsString()
    name: string;

    @ApiPropertyOptional({ description: 'The type of geofence', enum: GeofenceType, default: GeofenceType.PLATFORM })
    @IsOptional()
    @IsEnum(GeofenceType)
    type?: GeofenceType;

    @ApiProperty({ description: 'The shape of the boundary', enum: BoundaryType })
    @IsEnum(BoundaryType)
    boundaryType: BoundaryType;

    @ApiPropertyOptional({ description: 'Zone category: OPERATING, RESTRICTED, or DEPOT', default: 'OPERATING' })
    @IsOptional()
    @IsString()
    zoneCategory?: ZoneCategory;

    @ApiPropertyOptional({ description: 'Bound vehicle IDs (empty = all vehicles)' })
    @IsOptional()
    @IsArray()
    boundVehicleIds?: string[];

    @ApiPropertyOptional({ description: 'Active flag', default: true })
    @IsOptional()
    @IsBoolean()
    isActive?: boolean;

    @ApiPropertyOptional({ description: 'Display color hex' })
    @IsOptional()
    @IsString()
    color?: string;

    @ApiPropertyOptional({ description: 'Email notifications enabled', default: true })
    @IsOptional()
    @IsBoolean()
    notifyEmail?: boolean;

    @ApiPropertyOptional({ description: 'SMS notifications enabled', default: true })
    @IsOptional()
    @IsBoolean()
    notifySms?: boolean;

    @ApiPropertyOptional({ description: 'Auto-lock fuel card on breach', default: false })
    @IsOptional()
    @IsBoolean()
    autoLockCardOnBreach?: boolean;

    @ApiPropertyOptional({ description: 'The IMEI of the device (Required for TERMINAL type)' })
    @IsOptional()
    @IsString()
    imei?: string;

    @ApiProperty({ description: 'The geometry data (Format: "lat,lng" for circle, "lat,lng#lat,lng" for polygon)', example: '6.5244,3.3792' })
    @IsString()
    geom: string;

    @ApiPropertyOptional({ description: 'The radius in meters (Required for CIRCLE boundaries)', example: 500 })
    @IsOptional()
    @IsNumber()
    radius?: number;

    @ApiPropertyOptional({ description: 'Alarm type for fences', enum: ['in', 'out', 'in,out'], default: 'in,out' })
    @IsOptional()
    @IsString()
    alarmType?: 'in' | 'out' | 'in,out';
}

export class UpdateGeofenceDto {
    @IsOptional()
    @IsString()
    name?: string;

    @IsOptional()
    @IsString()
    zoneCategory?: ZoneCategory;

    @IsOptional()
    @IsString()
    alertOn?: string;

    @IsOptional()
    @IsArray()
    boundVehicleIds?: string[];

    @IsOptional()
    @IsBoolean()
    isActive?: boolean;

    @IsOptional()
    @IsString()
    color?: string;

    @IsOptional()
    @IsBoolean()
    notifyEmail?: boolean;

    @IsOptional()
    @IsBoolean()
    notifySms?: boolean;

    @IsOptional()
    @IsBoolean()
    autoLockCardOnBreach?: boolean;

    @IsOptional()
    @IsNumber()
    radius?: number;

    @IsOptional()
    @IsString()
    geom?: string;
}

export class BindGeofenceDto {
    @ApiProperty({ description: 'Comma-separated IMEIs to bind to this platform fence' })
    @IsString()
    imeis: string;

    @ApiProperty({ description: 'Alarm type for binding', enum: ['in', 'out', 'stayTimeIn', 'stayTimeOut'] })
    @IsEnum(['in', 'out', 'stayTimeIn', 'stayTimeOut'])
    alertType: 'in' | 'out' | 'stayTimeIn' | 'stayTimeOut';

    @ApiPropertyOptional({ description: 'Days before stayTimeIn alarm triggers' })
    @IsOptional()
    @IsNumber()
    stayTimeIn?: number;

    @ApiPropertyOptional({ description: 'Days before stayTimeOut alarm triggers' })
    @IsOptional()
    @IsNumber()
    stayTimeOut?: number;
}
