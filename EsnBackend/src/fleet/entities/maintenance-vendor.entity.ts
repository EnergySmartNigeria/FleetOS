import { ApiProperty } from '@nestjs/swagger';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('maintenance_vendors')
export class MaintenanceVendor {
  @ApiProperty()
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @ApiProperty({ example: 'AA Rescue Nigeria' })
  @Column({ type: 'varchar', length: 160 })
  name: string;

  @ApiProperty({ example: 'Roadside Rescue & Towing' })
  @Column({ type: 'varchar', length: 120, default: 'General Mechanical & Fleet' })
  specialty: string;

  @ApiProperty({ example: 'Lagos / Abuja / Port Harcourt' })
  @Column({ type: 'varchar', length: 160, default: 'Lagos' })
  city: string;

  @ApiProperty({ required: false })
  @Column({ type: 'text', nullable: true })
  address: string | null;

  @ApiProperty({ required: false })
  @Column({ type: 'varchar', length: 120, nullable: true })
  contactPerson: string | null;

  @ApiProperty({ required: false })
  @Column({ type: 'varchar', length: 64, nullable: true })
  phone: string | null;

  @ApiProperty({ required: false })
  @Column({ type: 'varchar', length: 160, nullable: true })
  email: string | null;

  @ApiProperty({ required: false })
  @Column({ type: 'varchar', length: 200, nullable: true })
  website: string | null;

  @ApiProperty({ required: false })
  @Column({ type: 'text', nullable: true })
  logoUrl: string | null;

  @ApiProperty({ required: false })
  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @ApiProperty({ default: true })
  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  @ApiProperty({ default: true })
  @Column({ type: 'boolean', default: true })
  isVerified: boolean;

  // ── Settlement Bank Details & ESN Margin ──────────────────────────────────
  @Column({ type: 'varchar', length: 120, nullable: true })
  bankName: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  bankAccountNumber: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  bankAccountName: string | null;

  @Column({ type: 'numeric', precision: 5, scale: 2, default: 5 })
  esnCommissionRate: number;

  @ApiProperty()
  @CreateDateColumn()
  createdAt: Date;

  @ApiProperty()
  @UpdateDateColumn()
  updatedAt: Date;
}
