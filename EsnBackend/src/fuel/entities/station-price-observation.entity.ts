import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
} from 'typeorm';
import { RegionalFuelType } from './regional-fuel-price.entity';

export type PriceObservationStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

@Entity('station_price_observations')
export class StationPriceObservation {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar', length: 64 })
    vehicleId: string;

    @Column({ type: 'varchar', length: 40 })
    vehiclePlate: string;

    @Column({ type: 'varchar', length: 64, nullable: true })
    stationId: string | null;

    @Column({ type: 'varchar', length: 160 })
    stationName: string;

    @Column({ type: 'varchar', length: 80, default: 'Lagos' })
    stationState: string;

    @Column({ type: 'varchar', length: 16, default: 'PMS' })
    fuelType: RegionalFuelType;

    @Column('decimal', { precision: 12, scale: 2 })
    amountPaid: number;

    @Column('decimal', { precision: 10, scale: 2 })
    litresAdded: number;

    @Column('decimal', { precision: 10, scale: 2 })
    calculatedPricePerLitre: number;

    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    benchmarkPriceAtTime: number | null;

    @Column('decimal', { precision: 6, scale: 2, nullable: true })
    variancePercent: number | null;

    @Column({ type: 'varchar', length: 64, nullable: true })
    transactionId: string | null;

    @Column({ type: 'varchar', length: 20, default: 'PENDING' })
    status: PriceObservationStatus;

    @Column({ type: 'varchar', length: 120, nullable: true })
    reviewedBy: string | null;

    @Column({ type: 'timestamp', nullable: true })
    reviewedAt: Date | null;

    @Column({ type: 'text', nullable: true })
    notes: string | null;

    @Column({ type: 'timestamp' })
    detectedAt: Date;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
