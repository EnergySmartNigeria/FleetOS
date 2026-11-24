import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';

export type IntegrationCategory = 'erp' | 'alerts' | 'bi' | 'developer';
export type IntegrationStatus = 'connected' | 'paused' | 'error';

@Entity('company_integrations')
@Index(['companyId', 'providerKey'], { unique: true })
export class CompanyIntegration {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  companyId: string;

  @Column({ type: 'varchar', length: 64 })
  providerKey: string;

  @Column({ type: 'varchar', length: 32 })
  category: IntegrationCategory;

  @Column({ type: 'varchar', length: 120 })
  displayName: string;

  @Column({ type: 'varchar', length: 32, default: 'connected' })
  status: IntegrationStatus;

  @Column({ type: 'jsonb', default: {} })
  config: Record<string, any>;

  @Column({ type: 'text', nullable: true })
  encryptedSecret: string | null;

  @Column({ type: 'timestamp', nullable: true })
  lastSyncAt: Date | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  lastSyncStatus: string | null;

  @Column({ type: 'text', nullable: true })
  lastSyncMessage: string | null;

  @Column({ type: 'int', default: 0 })
  totalSyncedRecords: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
