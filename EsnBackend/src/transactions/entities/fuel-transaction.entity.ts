import { ApiProperty } from '@nestjs/swagger';
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    ManyToOne,
    JoinColumn,
    Unique,
} from 'typeorm';
import { Vehicle } from '../../fleet/entities/vehicle.entity';
import { OnafriqCard } from '../../onafriq/entities/onafriq-card.entity';

@Entity('fuel_transactions')
@Unique(['onafriqTransactionId'])
export class FuelTransaction {
    @ApiProperty({ description: 'The unique identifier of the audit log entry' })
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ApiProperty({ description: 'The original transaction ID from Onafriq', example: '123456789' })
    @Column({ nullable: true })
    onafriqTransactionId: string;

    @ApiProperty({ description: 'The type of webhook payload', example: 'transaction' })
    @Column({ nullable: true })
    webhookType: string;

    @ApiProperty({ description: 'The raw JSON payload received from the webhook' })
    @Column('jsonb', { nullable: true })
    rawPayload: Record<string, any>;

    @ManyToOne(() => Vehicle, { nullable: true })
    @JoinColumn({ name: 'vehicleId' })
    vehicle: Vehicle;

    @ApiProperty({ description: 'The ID of the vehicle associated with this transaction', nullable: true })
    @Column({ nullable: true })
    vehicleId: string;

    @ManyToOne(() => OnafriqCard, { nullable: true })
    @JoinColumn({ name: 'cardId' })
    card: OnafriqCard;

    @ApiProperty({ description: 'The ID of the fuel card associated with this transaction', nullable: true })
    @Column({ nullable: true })
    cardId: string;

    @ApiProperty({ description: 'Vehicle mileage at the time of transaction', example: 12500.5, nullable: true })
    @Column('float', { nullable: true })
    mileageAtTransaction: number;

    @ApiProperty({ description: 'Vehicle latitude at the time of transaction', example: 40.7128, nullable: true })
    @Column('float', { nullable: true })
    latitudeAtTransaction: number;

    @ApiProperty({ description: 'Vehicle longitude at the time of transaction', example: -74.0060, nullable: true })
    @Column('float', { nullable: true })
    longitudeAtTransaction: number;

    @ApiProperty({ description: 'Whether the transaction passed fraud detection checks', default: true })
    @Column({ default: true })
    isLegitimate: boolean;

    @ApiProperty({ description: 'Detailed notes on why the transaction was flagged or verified', nullable: true })
    @Column('text', { nullable: true })
    verificationNotes: string;

    @ApiProperty({ description: 'The date and time the audit log was created' })
    @CreateDateColumn()
    createdAt: Date;
}
