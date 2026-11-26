import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToOne,
  OneToMany,
} from 'typeorm';
import { Exclude } from 'class-transformer';
import { ApiProperty, ApiHideProperty } from '@nestjs/swagger';
import { Role } from '../../common/enums/role.enum';
import { UserStatus } from '../../common/enums/user-status.enum';
import { Wallet } from '../../wallet/entities/wallet.entity';
import { OnafriqCard } from '../../onafriq/entities/onafriq-card.entity';
import { Transaction } from '../../transactions/entities/transaction.entity';
import { Company } from './company.entity';
import { ManyToOne } from 'typeorm';

@Entity('users')
export class User {
  @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890', description: 'Unique user ID' })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ example: 'user@company.com', description: 'User email address' })
  @Column({ unique: true })
  email: string;

  @ApiHideProperty()
  @Column()
  @Exclude()
  password: string;

  @ApiProperty({ enum: Role, example: Role.CLIENT, description: 'User role' })
  @Column({
    type: 'enum',
    enum: Role,
    default: Role.CLIENT,
  })
  role: Role;

  @ApiProperty({ enum: UserStatus, example: UserStatus.PENDING, description: 'Account approval status' })
  @Column({
    type: 'enum',
    enum: UserStatus,
    default: UserStatus.PENDING,
  })
  status: UserStatus;

  @ApiProperty({ example: 'John', description: 'First name', nullable: true })
  @Column({ nullable: true })
  firstName: string;

  @ApiProperty({ example: 'Doe', description: 'Last name', nullable: true })
  @Column({ nullable: true })
  lastName: string;

  @ApiProperty({ example: '+234 800 000 0000', description: 'Phone number', nullable: true })
  @Column({ nullable: true })
  phoneNumber: string;

  @ApiProperty({ example: true, description: 'Whether the user account is active' })
  @Column({ default: true })
  isActive: boolean;

  @ManyToOne(() => Company, (company) => company.users, { nullable: true })
  company: Company;

  @ApiProperty({ description: 'The ID of the company this user belongs to', nullable: true })
  @Column({ nullable: true })
  companyId: string;

  @ApiProperty({ description: 'Optional regional hub scope (null = All Regions / HQ)', example: 'Abuja / FCT', nullable: true, required: false })
  @Column({ type: 'varchar', length: 80, nullable: true })
  region: string | null;

  @ApiProperty({ description: 'Client portal RBAC access role', example: 'HQ_ADMIN', nullable: true, required: false })
  @Column({ type: 'varchar', length: 40, nullable: true })
  accessRole: string | null;

  @OneToOne(() => Wallet, (wallet) => wallet.user, { cascade: true })
  wallet: Wallet;

  @OneToMany(() => Transaction, (transaction) => transaction.user)
  transactions: Transaction[];

  @ApiProperty({ description: 'Account creation timestamp' })
  @CreateDateColumn()
  createdAt: Date;

  @ApiProperty({ description: 'Last account update timestamp' })
  @UpdateDateColumn()
  updatedAt: Date;
}
