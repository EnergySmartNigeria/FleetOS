import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Invoice, InvoiceStatus } from './entities/invoice.entity';
import { Transaction } from '../transactions/entities/transaction.entity';
import { FuelLog } from '../fuel/entities/fuel-log.entity';
import { Company } from '../users/entities/company.entity';
import { GenerateInvoiceDto, InvoiceQueryDto } from './dto/invoice.dto';
import { EmailService } from '../email/email.service';

@Injectable()
export class BillingService {
    constructor(
        @InjectRepository(Invoice)
        private readonly invoiceRepository: Repository<Invoice>,
        @InjectRepository(Transaction)
        private readonly transactionRepository: Repository<Transaction>,
        @InjectRepository(FuelLog)
        private readonly fuelLogRepository: Repository<FuelLog>,
        @InjectRepository(Company)
        private readonly companyRepository: Repository<Company>,
        private readonly emailService: EmailService,
    ) { }

    async generateInvoices(dto: GenerateInvoiceDto): Promise<Invoice[]> {
        const { period, startDate, endDate } = dto;
        const start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);

        // 1. Get all companies
        const companies = await this.companyRepository.find();
        const generatedInvoices: Invoice[] = [];

        for (const company of companies) {
            // Check if invoice already exists for this period
            const existingInvoice = await this.invoiceRepository.findOne({
                where: { companyId: company.id, period }
            });

            // 2. Aggregate completed company transactions (both user-linked and vehicle-linked)
            const transactions = await this.transactionRepository.createQueryBuilder('tx')
                .leftJoin('tx.user', 'user')
                .leftJoin('tx.vehicle', 'vehicle')
                .where('COALESCE(user."companyId", vehicle."companyId") = :companyId', { companyId: company.id })
                .andWhere('tx.createdAt BETWEEN :start AND :end', { start, end })
                .andWhere('tx.status = :status', { status: 'completed' })
                .andWhere('tx.type IN (:...types)', { types: ['card_load', 'fee', 'card_spend'] })
                .getMany();

            const transactionAmount = transactions.reduce((sum, tx) => sum + Math.abs(Number(tx.amount || 0)), 0);

            // 3. Fall back to Fuel Logs only if no card transactions exist (avoids double-counting)
            let totalAmount = transactionAmount;
            let totalCount = transactions.length;

            if (totalCount === 0) {
                const fuelLogs = await this.fuelLogRepository.createQueryBuilder('log')
                    .leftJoin('log.vehicle', 'vehicle')
                    .where('vehicle.companyId = :companyId', { companyId: company.id })
                    .andWhere('log.createdAt BETWEEN :start AND :end', { start, end })
                    .getMany();

                totalAmount = fuelLogs.reduce((sum, log) => sum + Math.abs(Number(log.cost || 0)), 0);
                totalCount = fuelLogs.length;
            }

            if (totalCount === 0 && totalAmount === 0) continue; // Skip companies with 0 activity

            if (existingInvoice) {
                existingInvoice.amount = totalAmount;
                existingInvoice.transactionCount = totalCount;
                existingInvoice.dueDate = new Date(end.getTime() + (30 * 24 * 60 * 60 * 1000));
                generatedInvoices.push(await this.invoiceRepository.save(existingInvoice));
            } else {
                const invoice = this.invoiceRepository.create({
                    invoiceId: `INV-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
                    companyId: company.id,
                    period,
                    amount: totalAmount,
                    transactionCount: totalCount,
                    dueDate: new Date(end.getTime() + (30 * 24 * 60 * 60 * 1000)),
                    status: InvoiceStatus.PENDING
                });
                generatedInvoices.push(await this.invoiceRepository.save(invoice));
            }
        }

        return generatedInvoices;
    }

    async markAsPaid(id: string): Promise<Invoice> {
        const invoice = await this.invoiceRepository.findOne({ where: { id }, relations: ['company'] });
        if (!invoice) {
            throw new NotFoundException(`Invoice ${id} not found`);
        }
        invoice.status = InvoiceStatus.PAID;
        return this.invoiceRepository.save(invoice);
    }

    async sendReminder(id: string): Promise<{ sent: boolean; to: string; invoiceId: string }> {
        const invoice = await this.invoiceRepository.findOne({ where: { id }, relations: ['company'] });
        if (!invoice) {
            throw new NotFoundException(`Invoice ${id} not found`);
        }
        const recipient = invoice.company?.contactEmail;
        if (!recipient) {
            throw new BadRequestException('Company does not have a contact email configured');
        }

        const formattedAmount = new Intl.NumberFormat('en-NG', {
            style: 'currency',
            currency: 'NGN',
            maximumFractionDigits: 2,
        }).format(Number(invoice.amount || 0));

        const formattedDue = new Date(invoice.dueDate).toLocaleDateString('en-GB', {
            year: 'numeric',
            month: 'short',
            day: 'numeric',
        });

        const subject = `Payment Reminder: Invoice ${invoice.invoiceId} (${invoice.period}) — Energy Smart NG`;
        const html = `
            <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
                <div style="background-color: #0f172a; padding: 24px 28px;">
                    <h2 style="color: #ffffff; margin: 0; font-size: 20px;">Invoice Payment Reminder</h2>
                    <p style="color: #fb923c; margin: 4px 0 0; font-size: 13px;">Energy Smart NG • FleetOS Billing</p>
                </div>
                <div style="padding: 28px; color: #334155; line-height: 1.6;">
                    <p>Hello <strong>${invoice.company.legalName}</strong>,</p>
                    <p>This is a friendly reminder regarding your outstanding FleetOS billing invoice:</p>
                    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px; margin: 20px 0;">
                        <p style="margin: 4px 0;"><strong>Invoice Number:</strong> ${invoice.invoiceId}</p>
                        <p style="margin: 4px 0;"><strong>Billing Period:</strong> ${invoice.period}</p>
                        <p style="margin: 4px 0;"><strong>Transactions Covered:</strong> ${invoice.transactionCount}</p>
                        <p style="margin: 4px 0;"><strong>Amount Due:</strong> <span style="color: #ea580c; font-weight: 700;">${formattedAmount}</span></p>
                        <p style="margin: 4px 0;"><strong>Due Date:</strong> ${formattedDue}</p>
                    </div>
                    <p style="font-size: 13px; color: #64748b;">If you have already settled this invoice, please disregard this reminder or reply to confirm payment.</p>
                    <p style="margin-top: 24px;">Best regards,<br/><strong>Energy Smart NG Billing Team</strong></p>
                </div>
            </div>
        `;

        await this.emailService.sendMail(recipient, subject, html);
        return { sent: true, to: recipient, invoiceId: invoice.invoiceId };
    }

    async findAllInvoices(query: InvoiceQueryDto): Promise<{ data: Invoice[]; total: number; page: number; limit: number }> {
        const { page = 1, limit = 10, status, companyId, period } = query;
        const where: any = {};

        if (status) where.status = status;
        if (companyId) where.companyId = companyId;
        if (period) where.period = period;

        const [data, total] = await this.invoiceRepository.findAndCount({
            where,
            relations: ['company'],
            order: { createdAt: 'DESC' },
            skip: (page - 1) * limit,
            take: limit,
        });

        return { data, total, page, limit };
    }

    async getBillingDashboard() {
        const now = new Date();
        const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        const invoices = await this.invoiceRepository.find();

        const monthlyRevenue = await this.invoiceRepository.createQueryBuilder('inv')
            .select('SUM(inv.amount)', 'total')
            .where('inv.createdAt >= :startDate', { startDate: firstDayOfMonth })
            .getRawOne();

        const outstanding = await this.invoiceRepository.createQueryBuilder('inv')
            .select('SUM(inv.amount)', 'total')
            .where('inv.status IN (:...statuses)', { statuses: [InvoiceStatus.PENDING, InvoiceStatus.OVERDUE] })
            .getRawOne();

        const paidThisMonth = await this.invoiceRepository.createQueryBuilder('inv')
            .select('SUM(inv.amount)', 'total')
            .where('inv.status = :status', { status: InvoiceStatus.PAID })
            .andWhere('inv.updatedAt >= :startDate', { startDate: firstDayOfMonth })
            .getRawOne();

        const avgPaymentResult = await this.invoiceRepository.createQueryBuilder('inv')
            .select('AVG(EXTRACT(EPOCH FROM (inv.updatedAt - inv.createdAt)) / 86400)', 'avgDays')
            .where('inv.status = :status', { status: InvoiceStatus.PAID })
            .getRawOne();

        let avgPaymentTimeDays = 0;
        if (avgPaymentResult && avgPaymentResult.avgDays) {
            avgPaymentTimeDays = Math.round(parseFloat(avgPaymentResult.avgDays));
        }

        return {
            monthlyRevenue: parseFloat(monthlyRevenue?.total || '0'),
            outstanding: parseFloat(outstanding?.total || '0'),
            paidThisMonth: parseFloat(paidThisMonth?.total || '0'),
            avgPaymentTimeDays
        };
    }
}
