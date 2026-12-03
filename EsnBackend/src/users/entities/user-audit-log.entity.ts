import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type UserAuditAction =
  | 'USER_CREATED'
  | 'USER_APPROVED'
  | 'USER_REJECTED'
  | 'USER_UPDATED'
  | 'USER_DELETED'
  | 'LOGIN_SUCCESS'
  | 'LOGIN_FAILED';

export type UserRegistrationSource =
  | 'ADMIN_PORTAL'
  | 'CORPORATE_ONBOARDING'
  | 'COMPANY_SIGNUP'
  | 'CLIENT_TEAM_INVITE'
  | 'SELF_REGISTRATION'
  | 'SYSTEM_PROCESS'
  | 'LEGACY_PRE_AUDIT';

@Entity('user_audit_logs')
export class UserAuditLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 64, nullable: true })
  targetUserId: string | null;

  @Index()
  @Column({ type: 'varchar', length: 180 })
  targetEmail: string;

  @Column({ type: 'varchar', length: 40, nullable: true })
  targetRole: string | null;

  @Index()
  @Column({ type: 'varchar', length: 64, nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 40 })
  action: UserAuditAction;

  @Column({ type: 'varchar', length: 48, default: 'SYSTEM_PROCESS' })
  registrationSource: UserRegistrationSource;

  @Column({ type: 'varchar', length: 64, nullable: true })
  actorUserId: string | null;

  @Column({ type: 'varchar', length: 180, nullable: true })
  actorEmail: string | null;

  @Column({ type: 'varchar', length: 40, nullable: true })
  actorRole: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ipAddress: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  device: string | null;

  @Column({ type: 'text', nullable: true })
  userAgent: string | null;

  @Column({ type: 'varchar', length: 180, nullable: true })
  location: string | null;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any> | null;

  @CreateDateColumn()
  createdAt: Date;
}
