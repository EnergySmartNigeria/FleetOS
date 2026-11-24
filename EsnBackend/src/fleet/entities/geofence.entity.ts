import { ApiProperty } from '@nestjs/swagger';
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    ManyToOne,
} from 'typeorm';
import { Company } from '../../users/entities/company.entity';

export enum GeofenceType {
    TERMINAL = 'TERMINAL',
    PLATFORM = 'PLATFORM',
}

export enum BoundaryType {
    CIRCLE = 'CIRCLE',
    POLYGON = 'POLYGON',
}

export type ZoneCategory = 'OPERATING' | 'RESTRICTED' | 'DEPOT';

@Entity('geofences')
export class Geofence {
    @ApiProperty({ description: 'The unique identifier of the geofence' })
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ApiProperty({ description: 'The name of the geofence', example: 'Lagos Main Depot' })
    @Column()
    name: string;

    @ApiProperty({ description: 'The type of geofence', enum: GeofenceType })
    @Column({ type: 'enum', enum: GeofenceType, default: GeofenceType.PLATFORM })
    type: GeofenceType;

    @ApiProperty({ description: 'The shape of the boundary', enum: BoundaryType })
    @Column({ type: 'enum', enum: BoundaryType, default: BoundaryType.CIRCLE })
    boundaryType: BoundaryType;

    @ApiProperty({ description: 'Zone role: OPERATING (alert on exit), RESTRICTED (alert on entry), DEPOT (dwell & after-hours)' })
    @Column({ type: 'varchar', length: 24, default: 'OPERATING' })
    zoneCategory: ZoneCategory;

    @ApiProperty({ description: 'Alert trigger direction (in, out, in,out)' })
    @Column({ type: 'varchar', length: 16, default: 'out' })
    alertOn: string;

    @ApiProperty({ description: 'Bound vehicle IDs (empty array = applies to all fleet vehicles)' })
    @Column({ type: 'jsonb', default: [] })
    boundVehicleIds: string[];

    @ApiProperty({ description: 'Whether this geofence is actively monitored' })
    @Column({ type: 'boolean', default: true })
    isActive: boolean;

    @ApiProperty({ description: 'Display color hex on map' })
    @Column({ type: 'varchar', length: 24, default: '#10b981' })
    color: string;

    @ApiProperty({ description: 'Send email alert on breach' })
    @Column({ type: 'boolean', default: true })
    notifyEmail: boolean;

    @ApiProperty({ description: 'Send SMS alert on breach' })
    @Column({ type: 'boolean', default: true })
    notifySms: boolean;

    @ApiProperty({ description: 'Auto-lock linked fuel card on breach' })
    @Column({ type: 'boolean', default: false })
    autoLockCardOnBreach: boolean;

    @ApiProperty({ description: 'The IMEI of the device (only for Terminal fences)', required: false })
    @Column({ nullable: true })
    imei: string;

    @ApiProperty({ description: 'The geometry data (Format: "lat,lng" for circle, "lat,lng#lat,lng" for polygon)', example: '6.5244,3.3792' })
    @Column({ type: 'text' })
    geom: string;

    @ApiProperty({ description: 'The radius in meters (for circular fences)', example: 500, nullable: true })
    @Column('float', { nullable: true })
    radius: number;

    @ApiProperty({ description: 'The Jimi platform fence ID (for Platform fences)', nullable: true })
    @Column({ nullable: true })
    fenceId: string;

    @ApiProperty({ description: 'The Jimi terminal serial number (for Terminal fences)', nullable: true })
    @Column({ nullable: true })
    serialNumber: string;

    @ApiProperty({ description: 'The company this geofence belongs to' })
    @ManyToOne(() => Company)
    company: Company;

    @ApiProperty({ description: 'The ID of the company' })
    @Column()
    companyId: string;

    @ApiProperty({ description: 'When the geofence was created' })
    @CreateDateColumn()
    createdAt: Date;

    @ApiProperty({ description: 'When the geofence was last updated' })
    @UpdateDateColumn()
    updatedAt: Date;
}
