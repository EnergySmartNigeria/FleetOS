import { ApiProperty } from '@nestjs/swagger';
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    ManyToOne,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { Company } from '../../users/entities/company.entity';
import { Driver } from './driver.entity';
import { SafetyIncident } from './safety-incident.entity';
import { OnafriqCard } from '../../onafriq/entities/onafriq-card.entity';
import { OneToMany } from 'typeorm';

@Entity('vehicles')
export class Vehicle {
    @ApiProperty({ description: 'The unique identifier of the vehicle' })
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ApiProperty({ description: 'The unique IMEI number of the vehicle tracking device', example: '861234567890123', required: false })
    @Column({ unique: true, nullable: true })
    imei: string; // JIMI reference

    @ApiProperty({ description: 'Optional separate Jimi JC181 dashcam IMEI (used when pairing a JC181 alongside a VL863 GPS tracker)', example: '861234567890999', required: false })
    @Column({ nullable: true })
    cameraImei: string;

    @ApiProperty({ description: 'The license plate number of the vehicle', example: 'LND-123-AB', required: false })
    @Column({ nullable: true })
    plateNumber: string;

    @ApiProperty({ description: 'The make of the vehicle', example: 'Toyota', required: false })
    @Column({ nullable: true })
    make: string;

    @ApiProperty({ description: 'The model of the vehicle', example: 'Hilux', required: false })
    @Column({ nullable: true })
    model: string;

    @ApiProperty({ description: 'The manufacturing year', example: 2022, required: false })
    @Column({ nullable: true })
    year: number;

    @ApiProperty({ description: 'Vehicle Identification Number', example: '1A2B3C4D5E6F7G8H9', required: false })
    @Column({ nullable: true })
    vin: string;

    @ApiProperty({ description: 'The contract identifier associated with this vehicle', example: 'CONTRACT-123', required: false })
    @Column({ nullable: true })
    contractId: string;

    @ApiProperty({ description: 'The department this vehicle is assigned to', example: 'Logistics', required: false })
    @Column({ nullable: true })
    department: string;

    @ApiProperty({ description: 'The operating region/hub this vehicle belongs to', example: 'Abuja / FCT', required: false })
    @Column({ type: 'varchar', length: 80, nullable: true })
    region: string | null;

    @ApiProperty({ description: 'The name of the driver assigned to this vehicle', example: 'John Doe', required: false })
    @Column({ nullable: true })
    assignedDriver: string;

    @ApiProperty({ description: 'The fuel tank capacity in liters', example: 70, required: false })
    @Column('float', { nullable: true })
    tankCapacity: number;

    @ApiProperty({ description: 'Fuel baseline (L/100km) according to device settings', example: 10.5, required: false })
    @Column('float', { nullable: true })
    fuelBaseline: number;

    @ApiProperty({ description: 'The user who owns the vehicle', type: () => User })
    @ManyToOne(() => User)
    user: User;

    @ApiProperty({ description: 'The ID of the user who owns the vehicle' })
    @Column()
    userId: string;

    @ApiProperty({ description: 'The company this vehicle belongs to', type: () => Company })
    @ManyToOne(() => Company)
    company: Company;

    @ApiProperty({ description: 'The ID of the company this vehicle belongs to' })
    @Column({ nullable: true })
    companyId: string;

    @ApiProperty({ description: 'The fuel cards assigned to this vehicle', type: () => [OnafriqCard], nullable: true })
    @OneToMany(() => OnafriqCard, (card) => card.vehicle)
    cards: OnafriqCard[];

    @ApiProperty({ description: 'Total mileage recorded from JIMI in kilometers', example: 12500.5, required: false })
    @Column('float', { nullable: true })
    currentMileage: number;

    @ApiProperty({ description: 'The actual car odometer reading at the time of device installation', example: 100000.0 })
    @Column('float', { default: 0 })
    baseOdometer: number;

    @ApiProperty({ description: 'The Jimi device total mileage at the time of installation (offset)', example: 50.5, nullable: true })
    @Column('float', { nullable: true })
    initialDeviceMileage: number | null;

    @ApiProperty({ description: 'Last known latitude', example: 40.7128, required: false })
    @Column('float', { nullable: true })
    lastLatitude: number;

    @ApiProperty({ description: 'Last known longitude', example: -74.0060, required: false })
    @Column('float', { nullable: true })
    lastLongitude: number;

    @ApiProperty({ description: 'Last known vehicle speed in km/h', example: 65.5, required: false })
    @Column('float', { nullable: true })
    currentSpeed: number;

    @ApiProperty({ description: 'Per-vehicle speed limit in km/h (overrides company base speed limit when set)', example: 100, required: false })
    @Column('float', { nullable: true })
    speedLimit: number | null;

    @ApiProperty({ description: 'Timestamp of the last location/mileage update from JIMI', required: false })
    @Column({ nullable: true })
    lastLocationUpdate: Date;

    @ApiProperty({ description: 'Current fuel level percentage from sensors', example: 75, required: false })
    @Column('float', { nullable: true })
    fuelLevel: number;

    @ApiProperty({ description: 'Remaining fuel percentage (Oil Percentage)', example: 75.5, required: false })
    @Column('float', { nullable: true })
    remainingFuelPercentage: number;

    @ApiProperty({ description: 'Vehicle battery voltage', example: 12.6, required: false })
    @Column('float', { nullable: true })
    batteryVoltage: number;

    @ApiProperty({ description: 'Current engine RPM', example: 2500, required: false })
    @Column('float', { nullable: true })
    currentRPM: number;

    @ApiProperty({ description: 'Engine coolant temperature in Celsius', example: 90, required: false })
    @Column('float', { nullable: true })
    coolantTemp: number;

    @ApiProperty({ description: 'Remaining fuel in Liters', example: 45.5, required: false })
    @Column('float', { nullable: true })
    remainingFuel: number;

    @ApiProperty({ description: 'Mileage counted specifically by hardware (Meters converted to KM)', example: 12500.5, required: false })
    @Column('float', { nullable: true })
    deviceAccumulatedMileage: number;

    @ApiProperty({ description: 'The actual car odometer reading when it was last serviced', example: 40000, required: false })
    @Column({ type: 'float', nullable: true })
    lastServiceOdometer: number;

    @ApiProperty({ description: 'Date when the vehicle was last serviced/maintained', required: false })
    @Column({ type: 'timestamp', nullable: true })
    lastServiceDate: Date | null;

    @ApiProperty({ description: 'Accumulated fuel consumption reported by the tracker directly (Liters)', example: 1250.5, required: false })
    @Column('float', { nullable: true })
    trackerOil: number;

    @ApiProperty({ description: 'Time since engine start in seconds', example: 14, required: false })
    @Column('float', { nullable: true })
    timeSinceEngineStart: number;

    @ApiProperty({ description: 'Mass air flow rate in g/s', example: 2.0, required: false })
    @Column('float', { nullable: true })
    airFlow: number;

    @ApiProperty({ description: 'Engine intake air temperature in Celsius', example: 34, required: false })
    @Column('float', { nullable: true })
    intakeAirTemp: number;

    @ApiProperty({ description: 'Accelerator pedal position percentage', example: 15, required: false })
    @Column('float', { nullable: true })
    acceleratorPedalPosition: number;

    @ApiProperty({ description: 'Relative throttle opening percentage', example: 0, required: false })
    @Column('float', { nullable: true })
    relativeThrottleOpening: number;

    @ApiProperty({ description: 'Absolute throttle opening percentage', example: 16, required: false })
    @Column('float', { nullable: true })
    absoluteThrottleOpening: number;

    @ApiProperty({ description: 'The interval in kilometers between services', example: 5000, required: false })
    @Column({ type: 'float', default: 5000 })
    serviceInterval: number;

    @ManyToOne(() => Driver, (driver) => driver.vehicles, { nullable: true })
    driver: Driver;

    @ApiProperty({ description: 'The unique ID of the assigned driver', nullable: true })
    @Column({ nullable: true })
    driverId: string;

    @OneToMany(() => SafetyIncident, (incident) => incident.vehicle)
    incidents: SafetyIncident[];

    @ApiProperty({ example: 4000, description: 'Planned distance for current route/dispatch' })
    @Column({ type: 'float', nullable: true })
    plannedDistance: number;

    @ApiProperty({ example: 250000, description: 'Odometer threshold for vehicle replacement' })
    @Column({ type: 'float', default: 250000 })
    replacementThresholdKm: number;

    @ApiProperty({ description: 'The date and time the vehicle was added to the fleet' })
    @CreateDateColumn()
    createdAt: Date;

    @ApiProperty({ description: 'The date and time the vehicle details were last updated' })
    @UpdateDateColumn()
    updatedAt: Date;

    @ApiProperty({ description: 'SIM card identifier (ICCID) of the tracker', required: false })
    @Column({ nullable: true })
    iccid: string;

    @ApiProperty({ description: 'Hardware model of the tracking device', required: false })
    @Column({ nullable: true })
    trackerModel: string;

    @ApiProperty({ description: 'Last known human-readable address', example: 'Surulere, Lagos', required: false })
    @Column({ nullable: true })
    lastAddress: string;

    @ApiProperty({ description: 'Subscription expiry date for the tracking service', required: false })
    @Column({ nullable: true })
    serviceExpiry: Date;

    @ApiProperty({ description: 'Date when the device was first activated on Jimi', required: false })
    @Column({ nullable: true })
    activationDate: Date;

    @ApiProperty({ description: 'Real-time ignition status (ACC)', example: true })
    @Column({ default: false })
    ignitionStatus: boolean;

    @ApiProperty({ description: 'Real-time device connectivity status', example: true })
    @Column({ default: false })
    isOnline: boolean;

    @ApiProperty({ description: 'Most recent calculated fuel consumption rate', example: 8.5, nullable: true })
    @Column('float', { nullable: true })
    currentFuelConsumption: number | null;

    @ApiProperty({ description: 'The method used for most recent calculation ("L/100KM" or "L/Hour" or null)', example: 'L/100KM', nullable: true })
    @Column({ nullable: true })
    currentConsumptionMethod: string | null;

    @ApiProperty({ description: 'Last heartbeat timestamp from the device', required: false })
    @Column({ nullable: true })
    lastHeartbeat: Date;

    @ApiProperty({ description: 'If true, ignores Jimi IoT fuel hardware sensor and calculates consumption mathematically based on GPS distance.', example: false })
    @Column({ default: false })
    useVirtualFuelTracking: boolean;

    @ApiProperty({ description: 'Whether the vehicle engine/fuel relay is currently immobilized via remote cut-off', example: false })
    @Column({ default: false })
    isImmobilized: boolean;

    @ApiProperty({ description: 'Shutdown mode used to immobilize the vehicle so restore dispatches the matching command', example: 'SAFE_STOP', nullable: true })
    @Column({ type: 'varchar', length: 32, nullable: true })
    immobilizationMode: string | null;
}
