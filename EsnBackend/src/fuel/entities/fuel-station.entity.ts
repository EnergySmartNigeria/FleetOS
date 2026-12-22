import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';

@Entity('fuel_stations')
export class FuelStation {
    @ApiProperty()
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ApiProperty({ required: false })
    @Column({ type: 'varchar', length: 120, nullable: true, unique: true })
    externalStationId: string | null;

    @ApiProperty({ example: 'TotalEnergies Victoria Island' })
    @Column({ type: 'varchar', length: 160 })
    name: string;

    @ApiProperty({ example: 'TotalEnergies' })
    @Column({ type: 'varchar', length: 80, default: 'Independent' })
    brand: string;

    @ApiProperty({ required: false, description: 'Station or brand logo URL or base64 data URI' })
    @Column({ type: 'text', nullable: true })
    logoUrl: string | null;

    @ApiProperty({ example: 'Lagos' })
    @Column({ type: 'varchar', length: 80 })
    state: string;

    @ApiProperty({ example: 'Victoria Island', required: false })
    @Column({ type: 'varchar', length: 100, nullable: true })
    city: string | null;

    @ApiProperty({ example: 'Ahmadu Bello Way, Victoria Island, Lagos' })
    @Column({ type: 'varchar', length: 255 })
    location: string;

    @ApiProperty({ required: false })
    @Column('decimal', { precision: 10, scale: 7, nullable: true })
    latitude: number | null;

    @ApiProperty({ required: false })
    @Column('decimal', { precision: 10, scale: 7, nullable: true })
    longitude: number | null;

    @ApiProperty({ example: 1345, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    pmsPrice: number | null;

    @ApiProperty({ example: 1455, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    agoPrice: number | null;

    @ApiProperty({ example: 1250, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    dpkPrice: number | null;

    @ApiProperty({ example: 'FUEL', description: 'Station category: FUEL, EV, or HYBRID', required: false })
    @Column({ type: 'varchar', length: 20, default: 'FUEL' })
    stationType: string;

    @ApiProperty({ example: 280, description: 'CNG price per SCM in NGN', required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    cngPrice: number | null;

    @ApiProperty({ example: 260, description: 'EV charging tariff per kWh in NGN', required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    evTariffPerKwh: number | null;

    @ApiProperty({ example: 'CCS2, Type 2, GB/T', description: 'Supported EV charging connectors', required: false })
    @Column({ type: 'varchar', length: 160, nullable: true })
    connectorTypes: string | null;

    @ApiProperty({ example: 60, description: 'Max EV charger output in kW', required: false })
    @Column('decimal', { precision: 8, scale: 2, nullable: true })
    chargerPowerKw: number | null;

    @ApiProperty({ example: 'SOLAR_BESS', description: 'Live power source / uptime status for EV chargers', required: false })
    @Column({ type: 'varchar', length: 40, nullable: true })
    powerStatus: string | null;

    @ApiProperty({ example: 'Fuel Price Watch' })
    @Column({ type: 'varchar', length: 80, default: 'Verified Directory' })
    source: string;

    @ApiProperty({ required: false })
    @Column({ type: 'timestamp', nullable: true })
    lastUpdated: Date | null;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
