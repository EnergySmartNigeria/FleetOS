import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    Index,
} from 'typeorm';

export type CardLoadMode = 'DIRECT' | 'THREE_LEVEL';
export type CardLoadSource = 'BATCH_CSV' | 'ONE_CARD';
export type CardLoadBatchStatus =
    | 'PENDING_REVIEW'
    | 'PENDING_APPROVAL'
    | 'COMPLETED'
    | 'PARTIAL'
    | 'REJECTED';

export interface CardLoadBatchItem {
    rowNumber: number;
    vehicleId: string | null;
    plateNumber: string;
    cardId: string;
    cardReference: string;
    lastFour: string;
    amount: number;
    status: 'PENDING' | 'LOADED' | 'FAILED';
    reference?: string | null;
    error?: string | null;
    reconciled?: boolean;
}

@Entity('card_load_batches')
export class CardLoadBatch {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index()
    @Column({ type: 'uuid' })
    companyId: string;

    @Column({ type: 'varchar', length: 48, unique: true })
    batchReference: string;

    @Column({ type: 'varchar', length: 24, default: 'ONE_CARD' })
    source: CardLoadSource;

    @Column({ type: 'varchar', length: 24, default: 'THREE_LEVEL' })
    mode: CardLoadMode;

    @Column({ type: 'varchar', length: 32, default: 'PENDING_REVIEW' })
    status: CardLoadBatchStatus;

    @Column({ type: 'varchar', length: 180, nullable: true })
    fileName: string | null;

    @Column({ type: 'decimal', precision: 14, scale: 2, default: 0 })
    totalAmount: number;

    @Column({ type: 'int', default: 0 })
    totalCards: number;

    @Column({ type: 'int', default: 0 })
    loadedCount: number;

    @Column({ type: 'int', default: 0 })
    failedCount: number;

    @Column({ type: 'jsonb', default: () => "'[]'" })
    items: CardLoadBatchItem[];

    @Column({ type: 'uuid', nullable: true })
    initiatedByUserId: string | null;

    @Column({ type: 'varchar', length: 180, nullable: true })
    initiatedByEmail: string | null;

    @Column({ type: 'timestamp', nullable: true })
    initiatedAt: Date | null;

    @Column({ type: 'uuid', nullable: true })
    reviewedByUserId: string | null;

    @Column({ type: 'varchar', length: 180, nullable: true })
    reviewedByEmail: string | null;

    @Column({ type: 'timestamp', nullable: true })
    reviewedAt: Date | null;

    @Column({ type: 'text', nullable: true })
    reviewNotes: string | null;

    @Column({ type: 'varchar', length: 128, nullable: true })
    approvalCodeHash: string | null;

    @Column({ type: 'varchar', length: 8, nullable: true })
    approvalCodeHint: string | null;

    @Column({ type: 'varchar', length: 180, nullable: true })
    approvalCodeSentTo: string | null;

    @Column({ type: 'timestamp', nullable: true })
    approvalCodeExpiresAt: Date | null;

    @Column({ type: 'uuid', nullable: true })
    approvedByUserId: string | null;

    @Column({ type: 'varchar', length: 180, nullable: true })
    approvedByEmail: string | null;

    @Column({ type: 'timestamp', nullable: true })
    approvedAt: Date | null;

    @Column({ type: 'varchar', length: 180, nullable: true })
    rejectedByEmail: string | null;

    @Column({ type: 'timestamp', nullable: true })
    rejectedAt: Date | null;

    @Column({ type: 'text', nullable: true })
    rejectionReason: string | null;

    @Column({ type: 'varchar', length: 24, default: 'UNRECONCILED' })
    reconciliationStatus: 'UNRECONCILED' | 'MATCHED' | 'DISCREPANCY';

    @Column({ type: 'text', nullable: true })
    reconciliationNotes: string | null;

    @Column({ type: 'timestamp', nullable: true })
    lastReconciledAt: Date | null;

    @CreateDateColumn()
    createdAt: Date;

    @UpdateDateColumn()
    updatedAt: Date;
}
