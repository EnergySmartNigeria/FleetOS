import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Index,
} from 'typeorm';
import type { IntegrationCategory } from './company-integration.entity';

@Entity('integration_providers')
export class IntegrationProvider {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64 })
  providerKey: string;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 16 })
  shortCode: string;

  @Column({ type: 'varchar', length: 24, default: '#0F172A' })
  brandColor: string;

  @Column({ type: 'text', nullable: true })
  logoUrl: string | null;

  @Column({ type: 'varchar', length: 32, default: 'erp' })
  category: IntegrationCategory;

  @Column({ type: 'varchar', length: 160, default: '' })
  tagline: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'varchar', length: 48, default: 'api_key' })
  authType: 'oauth2_client_credentials' | 'api_key' | 'webhook' | 'feed_key';

  @Column({ type: 'boolean', default: true })
  supportsJournalExport: boolean;

  @Column({ type: 'jsonb', default: ['fuel_transactions', 'invoices_topups'] })
  defaultActivities: string[];

  @Column({ type: 'jsonb', default: [] })
  fields: Array<{
    key: string;
    label: string;
    placeholder: string;
    type?: 'text' | 'url' | 'password';
    required?: boolean;
    isSecret?: boolean;
  }>;

  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @Column({ type: 'int', default: 100 })
  sortOrder: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
