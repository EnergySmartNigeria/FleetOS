import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('depot_chargers')
export class DepotCharger {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 64 })
  companyId: string;

  @Column({ type: 'varchar', length: 160 })
  name: string;

  @Column({ type: 'varchar', length: 100 })
  ocppChargePointId: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  location: string | null;

  @Column({ type: 'varchar', length: 32, default: 'CCS2' })
  connectorType: 'CCS2' | 'Type 2' | 'GB/T' | 'CHAdeMO';

  @Column({ type: 'double precision', default: 22 })
  maxPowerKw: number;

  @Column({ type: 'varchar', length: 24, default: 'AVAILABLE' })
  status: 'AVAILABLE' | 'CHARGING' | 'FAULTED' | 'OFFLINE' | 'GRID_OUTAGE';

  @Column({ type: 'varchar', length: 24, default: 'HYBRID' })
  powerSource: 'SOLAR_BESS' | 'GRID_BAND_A' | 'DIESEL_GEN' | 'HYBRID';

  @Column({ type: 'double precision', default: 45 })
  solarSharePct: number;

  @Column({ type: 'double precision', default: 25 })
  bessSharePct: number;

  @Column({ type: 'double precision', default: 20 })
  gridSharePct: number;

  @Column({ type: 'double precision', default: 10 })
  genSharePct: number;

  @Column({ type: 'double precision', default: 185 })
  blendedTariffPerKwh: number;

  @Column({ type: 'double precision', default: 0 })
  currentLoadKw: number;

  @Column({ type: 'double precision', default: 100 })
  inverterCapKw: number;

  @Column({ type: 'varchar', length: 48, nullable: true })
  activeSessionVehiclePlate: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  activeSessionRfid: string | null;

  @Column({ type: 'timestamp', nullable: true })
  activeSessionStartedAt: Date | null;

  @Column({ type: 'double precision', default: 0 })
  activeSessionKwh: number;

  @Column({ type: 'timestamp', nullable: true })
  lastHeartbeatAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
