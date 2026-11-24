import { ApiProperty } from '@nestjs/swagger';
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    ManyToOne,
    Index,
} from 'typeorm';
import { Vehicle } from './vehicle.entity';

@Entity('telemetry_alarms')
@Index(['imei', 'alarmTime', 'alertTypeId'], { unique: true })
export class TelemetryAlarm {
    @ApiProperty({ description: 'The unique identifier of the alarm' })
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ManyToOne(() => Vehicle)
    vehicle: Vehicle;

    @ApiProperty({ description: 'The ID of the vehicle associated with this alarm' })
    @Column()
    vehicleId: string;

    @ApiProperty({ description: 'The IMEI of the device that triggered the alarm' })
    @Column()
    imei: string;

    @ApiProperty({ description: 'The numeric or text ID of the alarm type', example: '2' })
    @Column({ nullable: true })
    alertTypeId: string;

    @ApiProperty({ description: 'The human-readable name of the alarm type', example: 'Power cut off alert' })
    @Column({ nullable: true })
    alertTypeName: string;

    @ApiProperty({ description: 'The type of alarm (Legacy field for backward compatibility)', example: 'power-cut' })
    @Column()
    alarmType: string;

    @ApiProperty({ description: 'The time the alarm was triggered' })
    @Column({ type: 'timestamp' })
    alarmTime: Date;

    @ApiProperty({ description: 'The time the GPS position was recorded', required: false })
    @Column({ type: 'timestamp', nullable: true })
    positioningTime: Date;

    @ApiProperty({ description: 'Geo-fence ID if applicable', required: false })
    @Column({ nullable: true })
    geoid: string;

    @ApiProperty({ description: 'Latitude at time of alarm', required: false, example: 6.5244 })
    @Column('float', { nullable: true })
    latitude: number;

    @ApiProperty({ description: 'Longitude at time of alarm', required: false })
    @Column('float', { nullable: true })
    longitude: number;

    @ApiProperty({ description: 'Speed at time of alarm in km/h', required: false })
    @Column('float', { nullable: true })
    speed: number;

    @ApiProperty({ description: 'Full raw payload from Jimi', required: false })
    @Column('jsonb', { nullable: true })
    rawPayload: any;

    @ApiProperty({ description: 'Alarm status (e.g., active, acknowledged)', default: 'active' })
    @Column({ default: 'active' })
    status: string;

    @ApiProperty({ description: 'The date and time the alarm was recorded in our system' })
    @CreateDateColumn()
    createdAt: Date;
}
