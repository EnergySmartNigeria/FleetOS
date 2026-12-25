import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('fuel_quality_observations')
export class FuelQualityObservation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 64 })
  companyId: string;

  @Column({ type: 'varchar', length: 180 })
  stationName: string;

  @Column({ type: 'varchar', length: 100, nullable: true })
  brand: string | null;

  @Column({ type: 'varchar', length: 80, default: 'Lagos' })
  state: string;

  @Column({ type: 'varchar', length: 16, default: 'PMS' })
  fuelType: 'PMS' | 'AGO';

  @Column({ type: 'varchar', length: 64, nullable: true })
  vehicleId: string | null;

  @Column({ type: 'varchar', length: 48, nullable: true })
  vehiclePlate: string | null;

  @Column({ type: 'varchar', length: 32, default: 'INLINE_DIELECTRIC' })
  sensorType: 'INLINE_DIELECTRIC' | 'OPTICAL_DENSITY' | 'EMPIRICAL_KML';

  @Column({ type: 'double precision', nullable: true })
  dielectricConstant: number | null;

  @Column({ type: 'double precision', nullable: true })
  waterContentPpm: number | null;

  @Column({ type: 'double precision', nullable: true })
  densityKgM3: number | null;

  @Column({ type: 'double precision', nullable: true })
  impliedKmPerL: number | null;

  @Column({ type: 'double precision', nullable: true })
  baselineKmPerL: number | null;

  @Column({ type: 'double precision', default: 92 })
  purityScore: number;

  @Column({ type: 'varchar', length: 8, default: 'A' })
  grade: 'A+' | 'A' | 'B' | 'C';

  @Column({ type: 'varchar', length: 16, default: 'LOW' })
  adulterationRisk: 'LOW' | 'MODERATE' | 'HIGH';

  @Column({ type: 'text', nullable: true })
  notes: string | null;

  @Column({ type: 'timestamp', default: () => 'NOW()' })
  observedAt: Date;

  @CreateDateColumn()
  createdAt: Date;
}
