import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

@Entity('integration_sync_logs')
export class IntegrationSyncLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  companyId: string;

  @Index()
  @Column({ type: 'uuid', nullable: true })
  integrationId: string | null;

  @Column({ type: 'varchar', length: 64 })
  providerKey: string;

  @Column({ type: 'varchar', length: 32 })
  trigger: 'manual' | 'scheduled' | 'test' | 'export';

  @Column({ type: 'varchar', length: 32 })
  status: 'success' | 'failed' | 'partial';

  @Column({ type: 'int', default: 0 })
  recordsProcessed: number;

  @Column({ type: 'int', nullable: true })
  httpStatus: number | null;

  @Column({ type: 'text', nullable: true })
  message: string | null;

  @Column({ type: 'int', default: 0 })
  durationMs: number;

  @CreateDateColumn()
  createdAt: Date;
}
