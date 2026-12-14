import { ApiProperty } from '@nestjs/swagger';
import {
    Entity, PrimaryGeneratedColumn, Column,
    CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn,
} from 'typeorm';
import { Vehicle } from './vehicle.entity';

export enum WorkOrderType {
    PREVENTIVE = 'PREVENTIVE',
    CORRECTIVE = 'CORRECTIVE',
    INSPECTION = 'INSPECTION',
    BREAKDOWN = 'BREAKDOWN',
}

export enum WorkOrderStatus {
    PENDING = 'PENDING',
    IN_PROGRESS = 'IN_PROGRESS',
    COMPLETED = 'COMPLETED',
    CANCELLED = 'CANCELLED',
}

@Entity('work_orders')
export class WorkOrder {
    @ApiProperty()
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ApiProperty({ description: 'ID of the vehicle this work order belongs to' })
    @Column()
    vehicleId: string;

    @ManyToOne(() => Vehicle, { onDelete: 'CASCADE', nullable: true })
    @JoinColumn({ name: 'vehicleId' })
    vehicle: Vehicle;

    @ApiProperty({ description: 'Company that owns this vehicle' })
    @Column()
    companyId: string;

    @ApiProperty({ enum: WorkOrderType, description: 'Type of maintenance' })
    @Column({ type: 'enum', enum: WorkOrderType, default: WorkOrderType.PREVENTIVE })
    type: WorkOrderType;

    @ApiProperty({ enum: WorkOrderStatus, description: 'Current work order status' })
    @Column({ type: 'enum', enum: WorkOrderStatus, default: WorkOrderStatus.PENDING })
    status: WorkOrderStatus;

    @ApiProperty({ description: 'Short title of the work order', example: 'Engine Oil Change & Filter Replacement' })
    @Column()
    title: string;

    @ApiProperty({ description: 'Detailed description of work to be done', required: false })
    @Column({ nullable: true })
    description: string;

    @ApiProperty({ description: 'Service center / garage name', required: false, example: 'AutoCare Service Center' })
    @Column({ nullable: true })
    serviceCenter: string;

    @ApiProperty({ description: 'Date the work is scheduled for', required: false })
    @Column({ nullable: true })
    scheduledDate: Date;

    @ApiProperty({ description: 'Date the work was completed', required: false })
    @Column({ nullable: true })
    completedDate: Date;

    @ApiProperty({ description: 'Actual cost of the work order in naira', required: false, example: 28500 })
    @Column('float', { nullable: true })
    cost: number;

    @ApiProperty({ description: 'Vehicle odometer reading at time of service', required: false })
    @Column('float', { nullable: true })
    odometer: number;

    // ── Magic-Link Vendor Dispatch Fields ─────────────────────────────────────
    @ApiProperty({ description: 'Unique magic-link token for vendor job card', required: false })
    @Column({ type: 'varchar', length: 96, nullable: true, unique: true })
    vendorToken: string | null;

    @ApiProperty({ description: 'Expiration timestamp for vendor magic link', required: false })
    @Column({ type: 'timestamp', nullable: true })
    vendorTokenExpiresAt: Date | null;

    @ApiProperty({ description: 'Dispatched vendor email', required: false })
    @Column({ type: 'varchar', length: 160, nullable: true })
    vendorEmail: string | null;

    @ApiProperty({ description: 'Dispatched vendor phone', required: false })
    @Column({ type: 'varchar', length: 64, nullable: true })
    vendorPhone: string | null;

    @ApiProperty({ description: 'Vendor response status (DISPATCHED, ACCEPTED, IN_PROGRESS, COMPLETED, DECLINED)', required: false })
    @Column({ type: 'varchar', length: 32, nullable: true })
    vendorStatus: string | null;

    @ApiProperty({ description: 'Vendor estimated/quoted cost in naira', required: false })
    @Column('float', { nullable: true })
    vendorQuotedCost: number | null;

    @ApiProperty({ description: 'Notes provided by vendor via job card', required: false })
    @Column({ type: 'text', nullable: true })
    vendorNotes: string | null;

    @ApiProperty({ description: 'Vendor invoice or job card reference number', required: false })
    @Column({ type: 'varchar', length: 120, nullable: true })
    vendorInvoiceRef: string | null;

    @ApiProperty({ description: 'Timestamp when work order was dispatched to vendor', required: false })
    @Column({ type: 'timestamp', nullable: true })
    vendorDispatchedAt: Date | null;

    @ApiProperty({ description: 'Timestamp when vendor last responded via job card', required: false })
    @Column({ type: 'timestamp', nullable: true })
    vendorRespondedAt: Date | null;

    // ── Vendor Portal, Itemized Quotes, Photos & Hybrid Settlement ───────────
    @Column({ type: 'uuid', nullable: true })
    vendorId: string | null;

    @Column({ type: 'jsonb', nullable: true })
    quoteItems: Array<{ description: string; category: 'PARTS' | 'LABOR'; qty: number; unitPrice: number }> | null;

    @Column({ type: 'varchar', length: 32, nullable: true })
    quoteStatus: string | null;

    @Column({ type: 'varchar', length: 160, nullable: true })
    quoteApprovedBy: string | null;

    @Column({ type: 'timestamp', nullable: true })
    quoteApprovedAt: Date | null;

    @Column({ type: 'text', nullable: true })
    quoteRevisionNote: string | null;

    @Column({ type: 'jsonb', nullable: true })
    photos: Array<{ url: string; label: string; stage: 'CHECK_IN' | 'DIAGNOSTIC' | 'COMPLETED'; uploadedAt: string }> | null;

    @Column({ type: 'varchar', length: 500, nullable: true })
    invoiceFileUrl: string | null;

    @Column({ type: 'varchar', length: 32, default: 'DIRECT_CLIENT' })
    settlementMode: string;

    @Column({ type: 'varchar', length: 32, default: 'UNPAID' })
    paymentStatus: string;

    @Column({ type: 'varchar', length: 120, nullable: true })
    paymentReference: string | null;

    @Column({ type: 'timestamp', nullable: true })
    paidAt: Date | null;

    @Column({ type: 'boolean', default: false })
    walletDebited: boolean;

    @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
    walletDebitedAmount: number | null;

    @Column({ type: 'varchar', length: 120, nullable: true })
    walletDebitRef: string | null;

    @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
    esnServiceFee: number | null;

    @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
    vendorNetPayout: number | null;

    @Column({ type: 'jsonb', nullable: true })
    activityLog: Array<{
        id: string;
        timestamp: string;
        actor: string;
        actorRole: 'VENDOR' | 'CLIENT' | 'SYSTEM';
        type: string;
        title: string;
        details?: string;
        amount?: number | null;
    }> | null;

    // ── Breakdown & Tow Truck Dispatch Fields ────────────────────────────────
    @Column({ type: 'boolean', default: false })
    isBreakdown: boolean;

    @Column({ type: 'varchar', length: 64, nullable: true })
    breakdownCategory: string | null;

    @Column('float', { nullable: true })
    breakdownLat: number | null;

    @Column('float', { nullable: true })
    breakdownLng: number | null;

    @Column({ type: 'text', nullable: true })
    breakdownAddress: string | null;

    @Column({ type: 'boolean', default: false })
    requiresTowing: boolean;

    @Column({ type: 'varchar', length: 32, nullable: true })
    towStatus: string | null;

    @Column({ type: 'varchar', length: 180, nullable: true })
    dropoffWorkshop: string | null;

    @Column({ type: 'text', nullable: true })
    dropoffAddress: string | null;

    @Column({ type: 'varchar', length: 64, nullable: true })
    driverPhone: string | null;

    @Column({ type: 'timestamp', nullable: true })
    towDeliveredAt: Date | null;

    @Column({ type: 'uuid', nullable: true })
    linkedRepairWorkOrderId: string | null;

    @ApiProperty()
    @CreateDateColumn()
    createdAt: Date;

    @ApiProperty()
    @UpdateDateColumn()
    updatedAt: Date;
}
