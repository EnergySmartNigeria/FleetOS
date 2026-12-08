import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    Index,
} from 'typeorm';

export type ProposalSeverity = 'LOW' | 'MEDIUM' | 'HIGH';
export type ProposalStatus = 'PENDING' | 'APPROVED' | 'DISMISSED' | 'EXECUTED';

@Entity('ai_agent_proposals')
export class AiAgentProposal {
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index()
    @Column({ type: 'uuid' })
    companyId: string;

    @Column({ type: 'varchar', length: 64 })
    agentName: string;

    @Column({ type: 'varchar', length: 16, default: 'MEDIUM' })
    severity: ProposalSeverity;

    @Column({ type: 'varchar', length: 255 })
    title: string;

    @Column({ type: 'text' })
    summary: string;

    @Column({ type: 'jsonb', nullable: true })
    evidence: Record<string, any> | null;

    @Column({ type: 'jsonb', nullable: true })
    proposedAction: Record<string, any> | null;

    @Column({ type: 'varchar', length: 24, default: 'PENDING' })
    status: ProposalStatus;

    @Column({ type: 'uuid', nullable: true })
    decidedByUserId: string | null;

    @Column({ type: 'timestamp', nullable: true })
    decidedAt: Date | null;

    @CreateDateColumn()
    createdAt: Date;
}
