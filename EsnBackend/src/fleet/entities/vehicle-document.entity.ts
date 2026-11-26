import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type VehicleDocumentType =
  | 'VEHICLE_LICENSE'
  | 'INSURANCE'
  | 'ROADWORTHINESS'
  | 'HACKNEY_PERMIT'
  | 'CMR'
  | 'PROOF_OF_OWNERSHIP'
  | 'HEAVY_DUTY_PERMIT'
  | 'TINTED_PERMIT'
  | 'TRACKER_CERT'
  | 'CUSTOM';

@Entity('vehicle_documents')
export class VehicleDocument {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  companyId: string;

  @Column({ type: 'uuid' })
  vehicleId: string;

  @Column({ type: 'varchar', length: 64 })
  documentType: VehicleDocumentType;

  @Column({ type: 'varchar', length: 160, nullable: true })
  customTitle: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  documentNumber: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  issueDate: string | null;

  @Column({ type: 'varchar', length: 32, nullable: true })
  expiryDate: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  fileUrl: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  fileName: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  renewalCost: number | null;

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'varchar', length: 160, nullable: true })
  uploadedBy: string | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
