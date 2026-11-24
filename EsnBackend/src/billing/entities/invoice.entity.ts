import { ApiProperty } from '@nestjs/swagger';
import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Company } from '../../users/entities/company.entity';

export enum InvoiceStatus {
    PENDING = 'PENDING',
    PAID = 'PAID',
    OVERDUE = 'OVERDUE',
}

@Entity('invoices')
export class Invoice {
    @ApiProperty({ description: 'The unique identifier of the invoice record' })
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @ApiProperty({ description: 'The human-readable invoice ID', example: 'INV-2024-001' })
    @Column({ unique: true })
    invoiceId: string;

    @ManyToOne(() => Company)
    @JoinColumn({ name: 'companyId' })
    company: Company;

    @ApiProperty({ description: 'The ID of the company this invoice belongs to' })
    @Column()
    companyId: string;

    @ApiProperty({ description: 'The billing period', example: 'July 2024' })
    @Column()
    period: string;

    @ApiProperty({ description: 'Total amount of the invoice', example: 875000 })
    @Column('decimal', { precision: 12, scale: 2 })
    amount: number;

    @ApiProperty({ description: 'Number of transactions included in this invoice', example: 342 })
    @Column('int', { default: 0 })
    transactionCount: number;

    @ApiProperty({ description: 'Due date for the invoice' })
    @Column()
    dueDate: Date;

    @ApiProperty({ description: 'Current status of the invoice', enum: InvoiceStatus })
    @Column({
        type: 'enum',
        enum: InvoiceStatus,
        default: InvoiceStatus.PENDING,
    })
    status: InvoiceStatus;

    @ApiProperty({ description: 'Date the invoice was generated' })
    @CreateDateColumn()
    createdAt: Date;

    @ApiProperty({ description: 'Date the invoice was last updated' })
    @UpdateDateColumn()
    updatedAt: Date;
}
