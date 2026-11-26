import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

export type FraudCategory = 'INTERNAL_DRIVER' | 'COLLUSION_STATION' | 'EXTERNAL_CYBER';

export type FraudType =
    | 'SIDE_PUMPING'
    | 'DRUM_JERRYCAN'
    | 'SPLIT_TRANSACTION'
    | 'CARD_SHARING'
    | 'NON_FUEL_PURCHASE'
    | 'ODOMETER_MANIPULATION'
    | 'OFF_HOURS_REFUEL'
    | 'PHANTOM_REFUEL'
    | 'CASHBACK_KICKBACK'
    | 'OVER_BILLING'
    | 'FICTITIOUS_MERCHANT'
    | 'RECEIPT_FORGERY'
    | 'CARD_SKIMMING'
    | 'CARD_CLONING'
    | 'ACCOUNT_TAKEOVER'
    | 'IDENTITY_IMPERSONATION'
    | 'LOST_STOLEN_ABUSE';

export type FraudSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
export type FraudAlertStatus = 'OPEN' | 'INVESTIGATING' | 'CONFIRMED_FRAUD' | 'FALSE_POSITIVE' | 'RESOLVED';

@Entity('fraud_alerts')
@Index(['companyId', 'detectedAt'])
export class FraudAlert {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ type: 'varchar' })
    companyId: string;

    @Column({ type: 'varchar', nullable: true })
    vehicleId: string | null;

    @Column({ type: 'varchar', length: 64, nullable: true })
    vehiclePlate: string | null;

    @Column({ type: 'varchar', length: 160, nullable: true })
    driverName: string | null;

    @Column({ type: 'varchar', nullable: true })
    cardId: string | null;

    @Column({ type: 'varchar', length: 120, nullable: true })
    cardReference: string | null;

    @Column({ type: 'varchar', length: 160, nullable: true })
    transactionId: string | null;

    @Column({ type: 'varchar', length: 32 })
    category: FraudCategory;

    @Column({ type: 'varchar', length: 48 })
    fraudType: FraudType;

    @Column({ type: 'varchar', length: 16, default: 'HIGH' })
    severity: FraudSeverity;

    @Column({ type: 'int', default: 70 })
    riskScore: number;

    @Column({ type: 'varchar', length: 24, default: 'OPEN' })
    status: FraudAlertStatus;

    @Column({ type: 'varchar', length: 240 })
    title: string;

    @Column({ type: 'text' })
    description: string;

    @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
    amount: number;

    @Column({ type: 'varchar', length: 200, nullable: true })
    merchantName: string | null;

    @Column({ type: 'float', nullable: true })
    expectedLiters: number | null;

    @Column({ type: 'float', nullable: true })
    actualLiters: number | null;

    @Column({ type: 'float', nullable: true })
    distanceKm: number | null;

    @Column({ type: 'jsonb', nullable: true })
    evidence: Record<string, any> | null;

    @Column({ type: 'text', nullable: true })
    resolutionNotes: string | null;

    @Column({ type: 'varchar', length: 160, nullable: true })
    resolvedBy: string | null;

    @Column({ type: 'timestamp', nullable: true })
    resolvedAt: Date | null;

    @Column({ type: 'timestamp', default: () => 'CURRENT_TIMESTAMP' })
    detectedAt: Date;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
