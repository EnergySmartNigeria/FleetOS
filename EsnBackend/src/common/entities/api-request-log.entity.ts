import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type ApiDirection = 'INCOMING' | 'OUTGOING';
export type ApiProvider = 'INTERNAL' | 'JIMI_IOT' | 'ONAFRIQ' | 'TERMII_SMS' | 'ZOHO_EMAIL' | 'OTHER';

@Entity('api_request_logs')
export class ApiRequestLog {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'varchar', length: 16 })
  direction: ApiDirection;

  @Index()
  @Column({ type: 'varchar', length: 32, default: 'INTERNAL' })
  provider: ApiProvider;

  @Column({ type: 'varchar', length: 12 })
  method: string;

  @Column({ type: 'text' })
  url: string;

  @Index()
  @Column({ type: 'int', default: 200 })
  statusCode: number;

  @Column({ type: 'int', default: 0 })
  durationMs: number;

  @Index()
  @Column({ type: 'boolean', default: false })
  isError: boolean;

  @Column({ type: 'varchar', length: 180, nullable: true })
  userEmail: string | null;

  @Column({ type: 'uuid', nullable: true })
  companyId: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ipAddress: string | null;

  @Column({ type: 'text', nullable: true })
  errorMessage: string | null;

  @Index()
  @CreateDateColumn()
  createdAt: Date;
}
