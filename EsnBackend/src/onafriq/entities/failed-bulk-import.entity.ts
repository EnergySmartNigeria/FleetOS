import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn } from 'typeorm';

@Entity('failed_bulk_imports')
export class FailedBulkImport {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'account_id', type: 'varchar' })
  accountId: string;

  @Column({ name: 'contract_id', type: 'varchar', nullable: true })
  contractId: string;

  @Column({ name: 'error_message', type: 'text' })
  errorMessage: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
