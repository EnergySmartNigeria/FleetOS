import { ApiProperty } from '@nestjs/swagger';
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    ManyToOne,
    JoinColumn,
    Index,
} from 'typeorm';
import { Vehicle } from './vehicle.entity';

@Entity('telemetry_logs')
@Index(['vehicleId', 'timestamp'])
export class TelemetryLog {
    @ApiProperty({ description: 'The unique identifier of the telemetry log' })
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ApiProperty({ description: 'The unique IMEI number of the vehicle tracking device', example: '861234567890123' })
    @Column()
    imei: string;

    @ManyToOne(() => Vehicle, { nullable: true })
    @JoinColumn({ name: 'vehicleId' })
    vehicle: Vehicle;

    @ApiProperty({ description: 'The ID of the vehicle associated with this log', nullable: true })
    @Column({ nullable: true })
    vehicleId: string;

    @ApiProperty({ description: 'The latitude coordinate', example: 6.5244 })
    @Column('decimal', { precision: 10, scale: 7, nullable: true })
    latitude: number;

    @ApiProperty({ description: 'The longitude coordinate', example: 3.3792 })
    @Column('decimal', { precision: 10, scale: 7, nullable: true })
    longitude: number;

    @ApiProperty({ description: 'The speed in km/h', example: 45.5 })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    speed: number;

    @ApiProperty({ description: 'The odometer reading in km', example: 125000.5 })
    @Column('decimal', { precision: 15, scale: 2, nullable: true })
    mileage: number;

    @ApiProperty({ description: 'Engine speed in RPM', example: 2500, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    rpm: number;

    @ApiProperty({ description: 'Fuel level percentage', example: 75.5, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    fuelLevel: number;

    @ApiProperty({ description: 'Remaining fuel percentage (Oil Percentage)', example: 75.5, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    remainingFuelPercentage: number;

    @ApiProperty({ description: 'Coolant temperature in Celsius', example: 90.5, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    coolantTemp: number;

    @ApiProperty({ description: 'Time since engine start in seconds', example: 14, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    timeSinceEngineStart: number;

    @ApiProperty({ description: 'Mass air flow rate in g/s', example: 2.0, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    airFlow: number;

    @ApiProperty({ description: 'Engine intake air temperature in Celsius', example: 34, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    intakeAirTemp: number;

    @ApiProperty({ description: 'Accelerator pedal position percentage', example: 15, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    acceleratorPedalPosition: number;

    @ApiProperty({ description: 'Relative throttle opening percentage', example: 0, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    relativeThrottleOpening: number;

    @ApiProperty({ description: 'Absolute throttle opening percentage', example: 16, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    absoluteThrottleOpening: number;

    @ApiProperty({ description: 'Remaining fuel in Liters', example: 45.5, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    remainingFuel: number;

    @ApiProperty({ description: 'Calculated fuel consumption value (or null)', example: 8.5, nullable: true })
    @Column('decimal', { precision: 10, scale: 4, nullable: true })
    fuelConsumption: number;

    @ApiProperty({ description: 'The calculation method used ("L/100KM" or "L/Hour" or null)', example: 'L/100KM', nullable: true })
    @Column({ nullable: true })
    consumptionMethod: string;

    @ApiProperty({ description: 'Whether this interval represents a refuel event (> 1L increase)', example: false })
    @Column({ default: false })
    isRefuelEvent: boolean;

    @ApiProperty({ description: 'Whether the calculated consumption is an anomaly', example: false })
    @Column({ default: false })
    isAnomaly: boolean;

    @ApiProperty({ description: 'The raw JSON payload received from the telemetry provider' })
    @Column('jsonb', { nullable: true })
    rawPayload: Record<string, any>;

    @ApiProperty({ description: 'The date and time the log was recorded by the tracking device' })
    @Column({ type: 'timestamp', nullable: true })
    timestamp: Date;

    @ApiProperty({ description: 'The date and time the log was received by the system' })
    @CreateDateColumn()
    createdAt: Date;
}
