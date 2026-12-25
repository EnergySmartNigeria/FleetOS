import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
} from 'typeorm';

@Entity('depot_charging_sessions')
export class DepotChargingSession {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 64 })
  companyId: string;

  @Column({ type: 'varchar', length: 64 })
  chargerId: string;

  @Column({ type: 'varchar', length: 160 })
  chargerName: string;

  @Column({ type: 'varchar', length: 64, nullable: true })
  vehicleId: string | null;

  @Column({ type: 'varchar', length: 48 })
  vehiclePlate: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  driverName: string | null;

  @Column({ type: 'varchar', length: 16, default: 'RFID' })
  authMethod: 'RFID' | 'QR';

  @Column({ type: 'varchar', length: 100, nullable: true })
  authTag: string | null;

  @Column({ type: 'double precision', default: 0 })
  kwhDelivered: number;

  @Column({ type: 'double precision', default: 185 })
  blendedTariffPerKwh: number;

  @Column({ type: 'double precision', default: 0 })
  totalCostNgn: number;

  @Column({ type: 'jsonb', nullable: true })
  powerMix: {
    solarPct: number;
    bessPct: number;
    gridPct: number;
    genPct: number;
  } | null;

  @Column({ type: 'double precision', default: 0 })
  co2AvoidedKg: number;

  @Column({ type: 'varchar', length: 20, default: 'ACTIVE' })
  status: 'ACTIVE' | 'COMPLETED';

  @Column({ type: 'timestamp', default: () => 'NOW()' })
  startedAt: Date;

  @Column({ type: 'timestamp', nullable: true })
  endedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;
}
