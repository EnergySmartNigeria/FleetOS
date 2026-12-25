import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('ev_battery_telemetry')
export class EvBatteryTelemetry {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 64 })
  companyId: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  vehicleId: string | null;

  @Column({ type: 'varchar', length: 48 })
  vehiclePlate: string;

  @Column({ type: 'varchar', length: 16, default: 'LFP' })
  chemistry: 'LFP' | 'NMC';

  @Column({ type: 'double precision', default: 60 })
  packCapacityKwh: number;

  @Column({ type: 'double precision', default: 80 })
  socPct: number;

  @Column({ type: 'double precision', default: 98 })
  sohPct: number;

  @Column({ type: 'double precision', default: 38 })
  ambientTempC: number;

  @Column({ type: 'double precision', default: 42 })
  packTempC: number;

  @Column({ type: 'double precision', default: 0.5 })
  chargeCRate: number;

  @Column({ type: 'int', default: 120 })
  cycleCount: number;

  @Column({ type: 'double precision', default: 2.4 })
  acLoadKw: number;

  @Column({ type: 'double precision', default: 1.1 })
  vibrationG: number;

  @Column({ type: 'double precision', default: 95.5 })
  projectedSoH1Yr: number;

  @Column({ type: 'double precision', default: 90.2 })
  projectedSoH3Yr: number;

  @Column({ type: 'double precision', default: 84.8 })
  projectedSoH5Yr: number;

  @Column({ type: 'timestamp', default: () => 'NOW()' })
  recordedAt: Date;

  @CreateDateColumn()
  createdAt: Date;
}
