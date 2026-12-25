import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('simulator_assignments')
export class SimulatorAssignment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 64 })
  companyId: string;

  @Column({ type: 'varchar', length: 140 })
  driverName: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  vehicleId: string | null;

  @Column({ type: 'varchar', length: 48, nullable: true })
  vehiclePlate: string | null;

  @Column({ type: 'varchar', length: 48 })
  moduleCode: string;

  @Column({ type: 'varchar', length: 180 })
  moduleTitle: string;

  @Column({ type: 'varchar', length: 240 })
  triggerReason: string;

  @Column({ type: 'int', default: 1 })
  triggerAlertCount: number;

  @Column({ type: 'varchar', length: 24, default: 'ASSIGNED' })
  status: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED';

  @Column({ type: 'double precision', nullable: true })
  preTrainingFuelL100km: number | null;

  @Column({ type: 'double precision', nullable: true })
  postTrainingFuelL100km: number | null;

  @Column({ type: 'double precision', nullable: true })
  preTrainingIncidentsPer1000km: number | null;

  @Column({ type: 'double precision', nullable: true })
  postTrainingIncidentsPer1000km: number | null;

  @Column({ type: 'double precision', default: 0 })
  estimated90DaySavingsNgn: number;

  @Column({ type: 'timestamp', default: () => 'NOW()' })
  assignedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  completedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
