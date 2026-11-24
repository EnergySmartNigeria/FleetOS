import { ApiProperty } from '@nestjs/swagger';
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    UpdateDateColumn,
    ManyToOne,
    JoinColumn
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { ReportFormat } from './report.entity';

export enum ScheduleFrequency {
    DAILY = 'daily',
    WEEKLY = 'weekly',
    MONTHLY = 'monthly',
    QUARTERLY = 'quarterly',
}

@Entity('report_schedules')
export class ReportSchedule {
    @ApiProperty()
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ApiProperty({ example: 'fleet-overview' })
    @Column()
    templateId: string;

    @ApiProperty({ enum: ReportFormat, example: ReportFormat.PDF })
    @Column({ default: ReportFormat.PDF })
    format: string;

    @ApiProperty({ enum: ScheduleFrequency, example: ScheduleFrequency.WEEKLY })
    @Column({ type: 'enum', enum: ScheduleFrequency, default: ScheduleFrequency.WEEKLY })
    frequency: ScheduleFrequency;

    @ApiProperty({ example: ['admin@example.com'] })
    @Column('simple-array')
    recipients: string[];

    @ApiProperty({ example: true })
    @Column({ default: true })
    isActive: boolean;

    @ApiProperty({ nullable: true })
    @Column({ type: 'timestamp', nullable: true })
    lastRunAt: Date;

    @ApiProperty({ nullable: true })
    @Column({ type: 'timestamp', nullable: true })
    nextRunAt: Date;

    @Column({ nullable: true })
    companyId: string;

    @ManyToOne(() => User)
    @JoinColumn({ name: 'userId' })
    user: User;

    @ApiProperty()
    @Column()
    userId: string;

    @ApiProperty()
    @CreateDateColumn()
    createdAt: Date;

    @ApiProperty()
    @UpdateDateColumn()
    updatedAt: Date;
}
