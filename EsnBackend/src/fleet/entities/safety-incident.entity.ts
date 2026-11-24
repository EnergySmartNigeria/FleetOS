import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    ManyToOne,
} from 'typeorm';
import { ApiProperty } from '@nestjs/swagger';
import { Driver } from './driver.entity';
import { Vehicle } from './vehicle.entity';

export enum IncidentType {
    SPEEDING = 'Speeding',
    HARSH_BRAKING = 'Harsh Braking',
    HARSH_ACCELERATION = 'Harsh Acceleration',
    IDLE_VIOLATION = 'Idle Violation',
    FUEL_THEFT = 'Fuel Theft',
    FUEL_INCREASE = 'Fuel Increase',
    ENGINE_OVERHEATING = 'Engine Overheating',
    OIL_SENSOR_FAULT = 'Oil Sensor Fault',
    FUEL_FRAUD = 'Fuel Fraud',
    DEVICE_TAMPER = 'Device Tamper',
}

export enum IncidentSeverity {
    LOW = 'Low',
    MEDIUM = 'Medium',
    HIGH = 'High',
    CRITICAL = 'Critical',
}

@Entity('safety_incidents')
export class SafetyIncident {
    @ApiProperty({ example: 'a1b2c3d4-e5f6-7890-abcd-ef1234567890' })
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ApiProperty({ enum: IncidentType })
    @Column({ type: 'enum', enum: IncidentType })
    type: IncidentType;

    @ApiProperty({ enum: IncidentSeverity })
    @Column({ type: 'enum', enum: IncidentSeverity })
    severity: IncidentSeverity;

    @ApiProperty({ example: '2025-05-15T14:35:00Z' })
    @Column()
    timestamp: Date;

    @ApiProperty({ example: 'Exceeded 120km/h on Lagos-Ibadan Express' })
    @Column({ nullable: true })
    description: string;

    @ManyToOne(() => Driver, (driver) => driver.incidents, { nullable: true })
    driver: Driver;

    @Column({ nullable: true })
    driverId: string | null;

    @ManyToOne(() => Vehicle)
    vehicle: Vehicle;

    @Column()
    vehicleId: string;

    @CreateDateColumn()
    createdAt: Date;
}
