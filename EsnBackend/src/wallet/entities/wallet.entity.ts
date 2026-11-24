import { ApiProperty } from '@nestjs/swagger';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
  JoinColumn,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity('wallets')
export class Wallet {
  @ApiProperty({ description: 'The unique identifier of the wallet' })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ description: 'The current balance of the wallet', example: 1500.50 })
  @Column('decimal', { precision: 10, scale: 2, default: 0 })
  balance: number;

  @ApiProperty({ description: 'The currency of the wallet balance', example: 'NGN' })
  @Column({ default: 'NGN' })
  currency: string;

  @OneToOne(() => User, (user) => user.wallet)
  @JoinColumn()
  user: User;

  @ApiProperty({ description: 'The ID of the user who owns this wallet' })
  @Column()
  userId: string;

  @ApiProperty({ description: 'The date and time the wallet was created' })
  @CreateDateColumn()
  createdAt: Date;

  @ApiProperty({ description: 'The date and time the wallet was last updated' })
  @UpdateDateColumn()
  updatedAt: Date;
}
