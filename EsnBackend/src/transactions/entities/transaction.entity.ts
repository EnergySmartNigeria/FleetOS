import { ApiProperty } from '@nestjs/swagger';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { TransactionType } from '../../common/enums/transaction-type.enum';
import { TransactionStatus } from '../../common/enums/transaction-status.enum';
import { User } from '../../users/entities/user.entity';
import { Vehicle } from '../../fleet/entities/vehicle.entity';

@Entity('transactions')
export class Transaction {
  @ApiProperty({ description: 'The unique identifier of the transaction' })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ description: 'The ID of the user associated with this transaction' })
  @Column()
  userId: string;

  @ManyToOne(() => User, (user) => user.transactions)
  @JoinColumn({ name: 'userId' })
  user: User;

  @ApiProperty({ description: 'The transaction amount', example: 100.00 })
  @Column('decimal', { precision: 10, scale: 2 })
  amount: number;

  @ApiProperty({ description: 'The currency of the transaction', example: 'NGN' })
  @Column({ default: 'NGN' })
  currency: string;

  @ApiProperty({ description: 'The type of transaction', enum: TransactionType })
  @Column({
    type: 'enum',
    enum: TransactionType,
  })
  type: TransactionType;

  @ApiProperty({ description: 'The current status of the transaction', enum: TransactionStatus })
  @Column({
    type: 'enum',
    enum: TransactionStatus,
    default: TransactionStatus.PENDING,
  })
  status: TransactionStatus;

  @ApiProperty({ description: 'The unique reference for the transaction', example: 'TRX-1234567890' })
  @Column({ unique: true })
  reference: string;

  @ApiProperty({ description: 'The Onafriq account ID associated with this transaction', required: false })
  @Column({ nullable: true })
  onafriqAccountId: string;

  @ApiProperty({ description: 'The original Onafriq transaction ID', required: false })
  @Column({ type: 'bigint', nullable: true, unique: true })
  onafriqTransactionId: string;

  @ApiProperty({ description: 'The date the transaction occurred (from provider)', required: false })
  @Column({
    type: 'date',
    nullable: true,
    transformer: {
      to: (value: string) => value,
      from: (value: any) => {
        if (!value) return value;
        if (value instanceof Date) {
          // Extract YYYY-MM-DD in local time to prevent UTC timezone shift
          const y = value.getFullYear();
          const m = String(value.getMonth() + 1).padStart(2, '0');
          const d = String(value.getDate()).padStart(2, '0');
          return `${y}-${m}-${d}`;
        }
        return value;
      },
    },
  })
  transactionDate: string;

  @ApiProperty({ description: 'The time the transaction occurred (from provider)', required: false })
  @Column({ nullable: true })
  transactionTime: string;

  @ApiProperty({ description: 'Transaction fee charged by provider', required: false })
  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  fee: number;

  @ApiProperty({ description: 'Total transaction amount including fees', required: false })
  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  totalAmount: number;

  @ApiProperty({ description: 'Running balance after this transaction', required: false })
  @Column('decimal', { precision: 15, scale: 2, nullable: true })
  runningBalance: number;

  @ApiProperty({ description: 'Merchant name for card transactions', required: false })
  @Column({ nullable: true })
  merchantName: string;

  @ApiProperty({ description: 'Additional metadata related to the transaction', required: false })
  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>;

  @ApiProperty({ description: 'The ID of the vehicle associated with this transaction', required: false })
  @Column({ nullable: true })
  vehicleId: string;

  @ManyToOne(() => Vehicle, { nullable: true, eager: false, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'vehicleId' })
  vehicle: Vehicle;

  @ApiProperty({ description: 'A brief description of the transaction', example: 'Wallet top-up', required: false })
  @Column({ nullable: true })
  description: string;

  @ApiProperty({ description: 'The date and time the transaction was recorded' })
  @CreateDateColumn()
  createdAt: Date;
}
