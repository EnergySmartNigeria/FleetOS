import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    Index,
} from 'typeorm';

export type CreditPackCode = 'AI_STARTER' | 'AI_BUSINESS' | 'AI_ENTERPRISE';
export type CreditPaymentMethod = 'PAYSTACK' | 'BANK_TRANSFER';
export type CreditRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

@Entity('ai_credit_requests')
export class AiCreditRequest {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index()
    @Column({ type: 'uuid' })
    companyId: string;

    @Column({ type: 'uuid' })
    requestedByUserId: string;

    @Column({ type: 'varchar', length: 32 })
    packCode: CreditPackCode;

    @Column({ type: 'int' })
    credits: number;

    @Column({ type: 'numeric', precision: 12, scale: 2 })
    amountNgn: number;

    @Column({ type: 'varchar', length: 24 })
    paymentMethod: CreditPaymentMethod;

    @Column({ type: 'varchar', length: 128, nullable: true })
    reference: string | null;

    @Column({ type: 'text', nullable: true })
    receiptUrl: string | null;

    @Column({ type: 'varchar', length: 24, default: 'PENDING' })
    status: CreditRequestStatus;

    @Column({ type: 'uuid', nullable: true })
    reviewedByAdminId: string | null;

    @Column({ type: 'timestamp', nullable: true })
    reviewedAt: Date | null;

    @CreateDateColumn()
    createdAt: Date;
}
