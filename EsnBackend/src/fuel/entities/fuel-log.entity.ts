import { ApiProperty } from '@nestjs/swagger';
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    ManyToOne,
} from 'typeorm';
import { Vehicle } from '../../fleet/entities/vehicle.entity';

@Entity('fuel_logs')
export class FuelLog {
    @ApiProperty({ description: 'The unique identifier of the fuel log' })
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Vehicle)
    vehicle: Vehicle;

    @ApiProperty({ description: 'The ID of the vehicle associated with this fuel log' })
    @Column()
    vehicleId: string;

    @ApiProperty({ description: 'The amount of fuel filled in liters', example: 45.5 })
    @Column('decimal', { precision: 10, scale: 2 })
    amount: number;

    @ApiProperty({ description: 'The cost of the fuel filling', example: 12000.50 })
    @Column('decimal', { precision: 10, scale: 2 })
    cost: number;

    @ApiProperty({ description: 'The odometer reading at the time of filling', example: 45200.5, required: false })
    @Column('decimal', { precision: 10, scale: 2, nullable: true })
    odometerAtFilling: number;

    @ApiProperty({ description: 'The date and time the fuel log was created' })
    @CreateDateColumn()
    createdAt: Date;
}
