import { ApiProperty } from '@nestjs/swagger';
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    ManyToOne,
} from 'typeorm';
import { Vehicle } from '../../fleet/entities/vehicle.entity';

@Entity('odometer_readings')
export class OdometerReading {
    @ApiProperty({ description: 'The unique identifier of the odometer reading' })
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Vehicle)
    vehicle: Vehicle;

    @ApiProperty({ description: 'The ID of the vehicle associated with this reading' })
    @Column()
    vehicleId: string;

    @ApiProperty({ description: 'The odometer reading in km', example: 45721.0 })
    @Column('decimal', { precision: 10, scale: 2 })
    reading: number;

    @ApiProperty({ description: 'The date and time the reading was recorded' })
    @CreateDateColumn()
    createdAt: Date;
}
