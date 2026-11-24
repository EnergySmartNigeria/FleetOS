import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
} from 'typeorm';

export type DriverMessageSender = 'DISPATCH' | 'DRIVER';
export type DriverMessageType = 'TEXT' | 'VOICE_NOTE' | 'CALL_LOG';

@Entity('driver_messages')
export class DriverMessage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Index()
  @Column({ type: 'uuid' })
  companyId: string;

  @Index()
  @Column({ type: 'uuid' })
  vehicleId: string;

  @Column({ type: 'varchar', length: 64 })
  plateNumber: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  driverName: string | null;

  @Column({ type: 'varchar', length: 16, default: 'DISPATCH' })
  sender: DriverMessageSender;

  @Column({ type: 'varchar', length: 180, nullable: true })
  senderEmail: string | null;

  @Column({ type: 'varchar', length: 24, default: 'TEXT' })
  messageType: DriverMessageType;

  @Column({ type: 'text' })
  content: string;

  @Index()
  @CreateDateColumn()
  createdAt: Date;
}
