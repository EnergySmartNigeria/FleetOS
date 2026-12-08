import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    Index,
} from 'typeorm';

@Entity('ai_usage_logs')
export class AiUsageLog {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index()
    @Column({ type: 'uuid' })
    companyId: string;

    @Column({ type: 'uuid', nullable: true })
    userId: string | null;

    @Column({ type: 'varchar', length: 64 })
    agentName: string;

    @Column({ type: 'varchar', length: 64 })
    model: string;

    @Column({ type: 'int', default: 0 })
    inputTokens: number;

    @Column({ type: 'int', default: 0 })
    outputTokens: number;

    @Column({ type: 'int', default: 0 })
    creditsDeducted: number;

    @Column({ type: 'boolean', default: false })
    usedByok: boolean;

    @Column({ type: 'decimal', precision: 10, scale: 6, default: 0 })
    estimatedCostUsd: number;

    @CreateDateColumn()
    createdAt: Date;
}
