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
import { Vehicle } from '../../fleet/entities/vehicle.entity';
import { CardStatus } from '../../common/enums/card-status.enum';
import { Company } from '../../users/entities/company.entity';
import { User } from '../../users/entities/user.entity';
import { ManyToOne } from 'typeorm';

@Entity('onafriq_cards')
export class OnafriqCard {
  @ApiProperty({ description: 'The unique identifier of the card record' })
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ description: 'The reference identifier for the card from Onafriq', example: 'CRD-123456', required: false })
  @Column({ unique: true, nullable: true })
  cardReference: string;

  @ApiProperty({ description: 'The unique token associated with this card from Onafriq', example: 'tok_12345abc', required: false })
  @Column({ unique: true, nullable: true })
  card_token: string;

  @ApiProperty({ description: 'The Onafriq account ID associated with this card', example: '123456', required: false })
  @Column({ nullable: true })
  onafriqAccountId: string;

  @ApiProperty({ description: 'The masked card number', example: '4111********1111', required: false })
  @Column({ nullable: true })
  maskedCardNumber: string;

  @ApiProperty({ description: 'The current status of the card', enum: CardStatus })
  @Column({
    type: 'enum',
    enum: CardStatus,
    default: CardStatus.PENDING,
  })
  status: CardStatus;

  @ApiProperty({ description: 'Additional metadata related to the card', required: false })
  @Column('jsonb', { nullable: true })
  metadata: Record<string, any>;

  @ApiProperty({ description: 'Details to be printed on the physical card', required: false })
  @Column('jsonb', { nullable: true })
  printDetails: Record<string, any>;

  @ApiProperty({ description: 'The date and time the card was activated', required: false })
  @Column({ nullable: true })
  activatedAt: Date;

  @ManyToOne(() => Vehicle, (vehicle) => vehicle.cards, { nullable: true })
  @JoinColumn({ name: 'vehicleId' })
  vehicle: Vehicle;

  @ApiProperty({ description: 'The ID of the vehicle this card is tied to', nullable: true })
  @Column({ nullable: true })
  vehicleId: string;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'userId' })
  user: User;

  @ApiProperty({ description: 'The ID of the user who owns this card', nullable: true })
  @Column({ nullable: true })
  userId: string;

  @ManyToOne(() => Company, { nullable: true })
  @JoinColumn({ name: 'companyId' })
  company: Company;

  @ApiProperty({ description: 'The ID of the company that owns this card', nullable: true })
  @Column({ nullable: true })
  companyId: string;

  @ApiProperty({ description: 'The timestamp of the last successful background sync', nullable: true })
  @Column({ nullable: true })
  lastSyncAt: Date;

  @ApiProperty({ description: 'The status of the last background sync attempt', nullable: true })
  @Column({ nullable: true })
  lastSyncStatus: string;

  @ApiProperty({ description: 'The date and time the card record was created' })
  @CreateDateColumn()
  createdAt: Date;

  @ApiProperty({ description: 'The date and time the card record was last updated' })
  @UpdateDateColumn()
  updatedAt: Date;
}
