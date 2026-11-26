import { ApiProperty } from '@nestjs/swagger';
import {
    Entity,
    PrimaryGeneratedColumn,
    Column,
    CreateDateColumn,
    ManyToOne,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

export enum ReportFormat {
    PDF = 'PDF',
    CSV = 'CSV',
    EXCEL = 'EXCEL',
}

export enum ReportStatus {
    PENDING = 'pending',
    PROCESSING = 'processing',
    COMPLETED = 'completed',
    FAILED = 'failed',
}

@Entity('reports')
export class Report {
    @ApiProperty()
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({ nullable: true })
    scheduleId: string;

    @ApiProperty({ example: 'Fleet Overview Report - 2026-04-01' })
    @Column()
    title: string;

    @ApiProperty({ example: 'fleet-overview' })
    @Column()
    type: string;

    @ApiProperty({ example: 'Dashboard' })
    @Column({ nullable: true })
    category: string;

    @ApiProperty({ enum: ReportFormat, example: ReportFormat.PDF })
    @Column({ default: ReportFormat.PDF })
    format: string;

    @ApiProperty({ enum: ReportStatus, example: ReportStatus.COMPLETED })
    @Column({ default: ReportStatus.COMPLETED })
    status: string;

    @ApiProperty({ example: 'https://storage.supabase.co/reports/demo.pdf', nullable: true })
    @Column({ nullable: true })
    url: string;

    @ApiProperty({ example: 0 })
    @Column({ default: 0 })
    downloadCount: number;

    @ApiProperty({ example: 102400, description: 'File size in bytes', nullable: true })
    @Column('int', { nullable: true })
    fileSizeBytes: number;

    // Kept for backward compatibility before migration
    @Column('float', { nullable: true })
    fileSizeKb: number;

    @ApiProperty({ example: '2026-01-01', nullable: true })
    @Column({ nullable: true })
    dateFrom: string;

    @ApiProperty({ example: '2026-01-31', nullable: true })
    @Column({ nullable: true })
    dateTo: string;

    @ApiProperty({ example: 'Abuja / FCT', description: 'Optional region this report is scoped to (null = All Regions)', nullable: true })
    @Column({ type: 'varchar', length: 80, nullable: true })
    region: string | null;

    @ApiProperty({ nullable: true, description: 'Set if this is a scheduled report' })
    @Column({ nullable: true })
    scheduledAt: Date;

    @Column({ nullable: true })
    companyId: string;

    @ManyToOne(() => User)
    user: User;

    @ApiProperty()
    @Column()
    userId: string;

    @ApiProperty()
    @CreateDateColumn()
    createdAt: Date;
}
