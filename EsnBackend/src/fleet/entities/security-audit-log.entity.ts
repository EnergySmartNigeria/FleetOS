import { ApiProperty } from '@nestjs/swagger';
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    Index,
} from 'typeorm';

export type SecurityAuditAction =
    | 'ENGINE_CUTOFF'
    | 'ENGINE_RESTORE'
    | 'CARD_LOCK'
    | 'CARD_UNLOCK'
    | 'GEOFENCE_CREATED'
    | 'GEOFENCE_UPDATED'
    | 'GEOFENCE_DELETED'
    | 'CURFEW_UPDATED'
    | 'BREACH_ALERT_SENT';

@Entity('security_audit_logs')
export class SecurityAuditLog {
    @ApiProperty()
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Index()
    @Column()
    companyId: string;

    @Column({ nullable: true })
    userId: string | null;

    @Column({ type: 'varchar', length: 160, nullable: true })
    userEmail: string | null;

    @Column({ type: 'varchar', length: 48 })
    action: SecurityAuditAction;

    @Column({ type: 'varchar', length: 32, default: 'VEHICLE' })
    targetType: string;

    @Column({ nullable: true })
    targetId: string | null;

    @Column({ type: 'varchar', length: 200, nullable: true })
    targetLabel: string | null;

    @Column({ type: 'text', nullable: true })
    reason: string | null;

    @Column({ type: 'jsonb', nullable: true })
    metadata: Record<string, any> | null;

    @CreateDateColumn()
    createdAt: Date;
}
