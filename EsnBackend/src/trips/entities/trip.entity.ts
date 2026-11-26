import { ApiProperty } from '@nestjs/swagger';
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    ManyToOne,
    JoinColumn,
} from 'typeorm';
import { Vehicle } from '../../fleet/entities/vehicle.entity';

export interface TripStop {
    id: string;
    order: number;
    location: string;
    type: 'dropoff' | 'pickup' | 'fuel' | 'checkpoint';
    notes?: string | null;
    plannedDwellMins?: number;
    lat?: number | null;
    lng?: number | null;
    legDistanceKm?: number | null;
    eta?: string | null;
    status: 'pending' | 'arrived' | 'completed' | 'skipped';
    arrivedAt?: string | null;
    completedAt?: string | null;
    autoDetected?: boolean;
}

@Entity('trips')
export class Trip {
    @ApiProperty({ description: 'The unique identifier of the trip' })
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Vehicle)
    vehicle: Vehicle;

    @ApiProperty({ description: 'The ID of the vehicle used for this trip' })
    @Column()
    vehicleId: string;

    @ApiProperty({ description: 'The start time of the trip' })
    @Column({ type: 'timestamp' })
    startTime: Date;

    @ApiProperty({ description: 'The end time of the trip', required: false })
    @Column({ type: 'timestamp', nullable: true })
    endTime: Date;

    @ApiProperty({ description: 'The starting location name or address', example: 'Lagos Office', required: false })
    @Column({ nullable: true })
    startLocation: string;

    @ApiProperty({ description: 'The destination location name or address', example: 'Abuja Branch', required: false })
    @Column({ nullable: true })
    endLocation: string;

    @ApiProperty({ description: 'The total distance covered in km', example: 520.5 })
    @Column('decimal', { precision: 10, scale: 2, default: 0 })
    distance: number;

    @ApiProperty({ description: 'The status of the trip', enum: ['scheduled', 'in-progress', 'paused', 'completed', 'cancelled'] })
    @Column({ default: 'scheduled' })
    status: string;

    @ApiProperty({ description: 'Name of the assigned driver', example: 'Chukwuemeka Okafor', required: false })
    @Column({ nullable: true })
    driverName: string;

    @ApiProperty({ description: 'Scheduled start time for the trip', required: false })
    @Column({ type: 'timestamp', nullable: true })
    scheduledStartTime: Date;

    @ApiProperty({ description: 'Estimated time of arrival', required: false })
    @Column({ type: 'timestamp', nullable: true })
    eta: Date;

    @ApiProperty({ description: 'Planned route distance in km', example: 200, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    plannedDistance: number;

    @ApiProperty({ description: 'Current location of vehicle during trip', example: 'Sagamu, Ogun State', required: false })
    @Column({ nullable: true })
    currentLocation: string;

    @ApiProperty({ description: 'Estimated fuel cost for the trip in NGN', example: 42500, required: false })
    @Column('decimal', { precision: 12, scale: 2, nullable: true })
    estimatedCost: number;

    @ApiProperty({ description: 'Estimated fuel consumption for trip in liters', example: 25.0, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    estimatedFuel: number;

    @ApiProperty({ description: 'Trip purpose or description', example: 'Lagos to Ibadan Delivery', required: false })
    @Column({ nullable: true })
    tripName: string;

    @ApiProperty({ description: 'The date and time the trip record was created' })
    @CreateDateColumn()
    createdAt: Date;

    @ApiProperty({ description: 'The date and time the trip record was last updated' })
    @UpdateDateColumn()
    updatedAt: Date;

    @ApiProperty({ description: 'Odometer reading at the start of the trip in KM', example: 12500.5, required: false })
    @Column('decimal', { precision: 15, scale: 2, nullable: true })
    startMileage: number;

    @ApiProperty({ description: 'Odometer reading at the end of the trip in KM', example: 12515.2, required: false })
    @Column('decimal', { precision: 15, scale: 2, nullable: true })
    endMileage: number;

    @ApiProperty({ description: 'Total time spent idling during the trip in minutes', example: 15, required: false })
    @Column('integer', { nullable: true })
    idlingDuration: number;

    @ApiProperty({ description: 'Total fuel consumed during the trip in liters', example: 5.2, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    fuelConsumption: number;

    @ApiProperty({ description: 'Fuel consumption per 100 kilometers (Oil Wear)', example: 8.5, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    fuelEfficiency: number;

    @ApiProperty({ description: 'Maximum speed reached during the trip in km/h', example: 110.5, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    maxSpeed: number;

    @ApiProperty({ description: 'Average speed during the trip in km/h', example: 65.2, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    avgSpeed: number;

    @ApiProperty({ description: 'Ordered intermediate stops along the trip route', required: false })
    @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
    stops: TripStop[];
}
