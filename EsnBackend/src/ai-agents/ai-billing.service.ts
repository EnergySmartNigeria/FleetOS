import {
    BadRequestException,
    HttpException,
    HttpStatus,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ConfigService } from '@nestjs/config';
import { Repository } from 'typeorm';
import * as crypto from 'crypto';
import { Company } from '../users/entities/company.entity';
import { AiUsageLog } from './entities/ai-usage-log.entity';
import {
    AiCreditRequest,
    CreditPackCode,
    CreditPaymentMethod,
} from './entities/ai-credit-request.entity';
import { EmailService } from '../email/email.service';

export interface CreditPackDefinition {
    packCode: CreditPackCode;
    displayName: string;
    priceNgn: number;
    credits: number;
    tokenAllotment: number;
    effectiveRateNgn: number;
    mostPopular?: boolean;
}

export const AI_CREDIT_PACKS: Record<CreditPackCode, CreditPackDefinition> = {
    AI_STARTER: {
        packCode: 'AI_STARTER',
        displayName: 'Starter Pack',
        priceNgn: 15000,
        credits: 500,
        tokenAllotment: 500000,
        effectiveRateNgn: 30.0,
    },
    AI_BUSINESS: {
        packCode: 'AI_BUSINESS',
        displayName: 'Business Pack',
        priceNgn: 35000,
        credits: 1500,
        tokenAllotment: 1500000,
        effectiveRateNgn: 23.33,
        mostPopular: true,
    },
    AI_ENTERPRISE: {
        packCode: 'AI_ENTERPRISE',
        displayName: 'Enterprise Pack',
        priceNgn: 75000,
        credits: 4000,
        tokenAllotment: 4000000,
        effectiveRateNgn: 18.75,
    },
};

@Injectable()
export class AiBillingService {
    private readonly logger = new Logger(AiBillingService.name);

    constructor(
        @InjectRepository(Company)
        private readonly companyRepository: Repository<Company>,
        @InjectRepository(AiUsageLog)
        private readonly usageLogRepository: Repository<AiUsageLog>,
        @InjectRepository(AiCreditRequest)
        private readonly creditRequestRepository: Repository<AiCreditRequest>,
        private readonly configService: ConfigService,
        private readonly emailService: EmailService,
    ) {}

    private getEncryptionKey(): Buffer {
        const raw = this.configService.get<string>('AI_KEY_ENCRYPTION_SECRET') || '';
        if (raw.length === 64 && /^[0-9a-fA-F]+$/.test(raw)) {
            return Buffer.from(raw, 'hex');
        }
        return crypto.createHash('sha256').update(raw || 'fleetos-dev-fallback-key').digest();
    }

    encryptApiKey(plainKey: string): { encrypted: string; last4: string } {
        const trimmed = plainKey.trim();
        if (!trimmed.startsWith('sk-ant-')) {
            throw new BadRequestException('Invalid Anthropic API key format (must start with sk-ant-)');
        }
        const iv = crypto.randomBytes(12);
        const cipher = crypto.createCipheriv('aes-256-gcm', this.getEncryptionKey(), iv);
        const encrypted = Buffer.concat([cipher.update(trimmed, 'utf8'), cipher.final()]);
        const tag = cipher.getAuthTag();
        return {
            encrypted: `${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`,
            last4: trimmed.slice(-4),
        };
    }

    decryptApiKey(payload: string): string {
        const parts = payload.split(':');
        if (parts.length !== 3) {
            throw new Error('Malformed encrypted BYOK key');
        }
        const [ivHex, tagHex, dataHex] = parts;
        const decipher = crypto.createDecipheriv(
            'aes-256-gcm',
            this.getEncryptionKey(),
            Buffer.from(ivHex, 'hex'),
        );
        decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
        const decrypted = Buffer.concat([
            decipher.update(Buffer.from(dataHex, 'hex')),
            decipher.final(),
        ]);
        return decrypted.toString('utf8');
    }

    async getCompanyBillingStatus(companyId: string) {
        const company = await this.companyRepository.findOne({ where: { id: companyId } });
        if (!company) throw new NotFoundException('Company not found');

        const balance = company.aiCreditsBalance || 0;
        const totalPurchased = company.aiCreditsTotalPurchased || 0;
        const isLowBalance =
            !company.aiByokEnabled &&
            totalPurchased > 0 &&
            balance / totalPurchased <= 0.2;
        const isExhausted = !company.aiByokEnabled && balance <= 0;

        const recentRequests = await this.creditRequestRepository.find({
            where: { companyId },
            order: { createdAt: 'DESC' },
            take: 10,
        });

        const recentUsage = await this.usageLogRepository.find({
            where: { companyId },
            order: { createdAt: 'DESC' },
            take: 20,
        });

        return {
            aiCreditsBalance: balance,
            aiCreditsTotalPurchased: totalPurchased,
            isLowBalance,
            isExhausted,
            byok: {
                enabled: Boolean(company.aiByokEnabled),
                isConfigured: Boolean(company.aiByokEncryptedKey),
                maskedKey: company.aiByokKeyLast4 ? `sk-ant-...${company.aiByokKeyLast4}` : null,
            },
            packs: Object.values(AI_CREDIT_PACKS),
            recentRequests,
            recentUsage,
        };
    }

    async updateByokSettings(
        companyId: string,
        dto: { enabled?: boolean; apiKey?: string },
    ) {
        const company = await this.companyRepository.findOne({ where: { id: companyId } });
        if (!company) throw new NotFoundException('Company not found');

        if (dto.apiKey && dto.apiKey.trim()) {
            const { encrypted, last4 } = this.encryptApiKey(dto.apiKey);
            company.aiByokEncryptedKey = encrypted;
            company.aiByokKeyLast4 = last4;
        }
        if (dto.enabled !== undefined) {
            if (dto.enabled && !company.aiByokEncryptedKey) {
                throw new BadRequestException('Please provide an Anthropic API key before enabling BYOK.');
            }
            company.aiByokEnabled = dto.enabled;
        }

        await this.companyRepository.save(company);
        return {
            enabled: company.aiByokEnabled,
            isConfigured: Boolean(company.aiByokEncryptedKey),
            maskedKey: company.aiByokKeyLast4 ? `sk-ant-...${company.aiByokKeyLast4}` : null,
        };
    }

    /**
     * Pre-flight quota check before calling Claude.
     * Returns the API key to use and whether BYOK is active.
     */
    async resolveExecutionCredentials(companyId: string): Promise<{
        apiKey: string;
        usedByok: boolean;
        company: Company;
    }> {
        const company = await this.companyRepository.findOne({ where: { id: companyId } });
        if (!company) throw new NotFoundException('Company not found');

        if (company.aiByokEnabled && company.aiByokEncryptedKey) {
            return {
                apiKey: this.decryptApiKey(company.aiByokEncryptedKey),
                usedByok: true,
                company,
            };
        }

        if ((company.aiCreditsBalance || 0) <= 0) {
            throw new HttpException(
                {
                    code: 'AI_CREDITS_EXHAUSTED',
                    message: 'AI Credits exhausted. Purchase an AI Credit Pack or configure Enterprise BYOK to continue.',
                },
                HttpStatus.PAYMENT_REQUIRED,
            );
        }

        const platformKey = this.configService.get<string>('ANTHROPIC_API_KEY');
        if (!platformKey) {
            throw new HttpException(
                {
                    code: 'AI_PLATFORM_KEY_MISSING',
                    message: 'Platform Anthropic API key is not configured.',
                },
                HttpStatus.SERVICE_UNAVAILABLE,
            );
        }

        return {
            apiKey: platformKey,
            usedByok: false,
            company,
        };
    }

    /**
     * Deducts 1 credit per 1,000 tokens (rounded up) for non-BYOK calls,
     * logs usage to ai_usage_logs, and triggers 7-day cooldown low-credit email if <= 20%.
     */
    async recordUsageAndDeduct(params: {
        company: Company;
        userId?: string | null;
        agentName: string;
        model: string;
        inputTokens: number;
        outputTokens: number;
        usedByok: boolean;
    }): Promise<AiUsageLog> {
        const totalTokens = (params.inputTokens || 0) + (params.outputTokens || 0);
        const creditsToDeduct = params.usedByok ? 0 : Math.max(1, Math.ceil(totalTokens / 1000));

        // Rough internal cost tracking in USD (Haiku vs Sonnet)
        const isSonnet = params.model.includes('sonnet');
        const inRate = isSonnet ? 3.0 / 1_000_000 : 0.8 / 1_000_000;
        const outRate = isSonnet ? 15.0 / 1_000_000 : 4.0 / 1_000_000;
        const estimatedCostUsd = Number(
            ((params.inputTokens * inRate) + (params.outputTokens * outRate)).toFixed(6),
        );

        if (!params.usedByok && creditsToDeduct > 0) {
            await this.companyRepository
                .createQueryBuilder()
                .update(Company)
                .set({
                    aiCreditsBalance: () => `GREATEST(0, "aiCreditsBalance" - ${creditsToDeduct})`,
                })
                .where('id = :id', { id: params.company.id })
                .execute();

            const updated = await this.companyRepository.findOne({ where: { id: params.company.id } });
            if (updated) {
                await this.maybeSendLowBalanceEmail(updated);
            }
        }

        const log = this.usageLogRepository.create({
            companyId: params.company.id,
            userId: params.userId || null,
            agentName: params.agentName,
            model: params.model,
            inputTokens: params.inputTokens,
            outputTokens: params.outputTokens,
            creditsDeducted: creditsToDeduct,
            usedByok: params.usedByok,
            estimatedCostUsd,
        });

        return this.usageLogRepository.save(log);
    }

    private async maybeSendLowBalanceEmail(company: Company): Promise<void> {
        const total = company.aiCreditsTotalPurchased || 0;
        const balance = company.aiCreditsBalance || 0;
        if (total <= 0 || balance / total > 0.2) return;

        const prefs = company.preferences || {};
        const lastSent = prefs.lastLowAiCreditEmailAt ? new Date(prefs.lastLowAiCreditEmailAt).getTime() : 0;
        const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
        if (Date.now() - lastSent < sevenDaysMs) return;

        try {
            if (company.contactEmail) {
                await this.emailService.sendMail(
                    company.contactEmail,
                    'FleetOS AI Credits Low (≤ 20% Remaining)',
                    `
                    <div style="font-family:sans-serif;max-width:560px;margin:0 auto;">
                      <h2 style="color:#f97316;">FleetOS AI Credits Running Low</h2>
                      <p>Hello <strong>${company.legalName}</strong>,</p>
                      <p>Your FleetOS AI Credit balance is now <strong>${balance.toLocaleString()} credits</strong> (out of ${total.toLocaleString()} purchased).</p>
                      <p>Rule-based fleet agents continue running at no cost, while Claude briefings and Q&A pause if credits reach 0. Top up anytime from the <strong>AI Agents</strong> page in your Client Portal.</p>
                    </div>
                    `,
                );
            }
            company.preferences = { ...prefs, lastLowAiCreditEmailAt: new Date().toISOString() };
            await this.companyRepository.save(company);
        } catch (err: any) {
            this.logger.warn(`Failed to send low AI credit email to ${company.legalName}: ${err?.message}`);
        }
    }

    async createCreditRequest(params: {
        companyId: string;
        userId: string;
        packCode: CreditPackCode;
        paymentMethod: CreditPaymentMethod;
        reference?: string;
        receiptUrl?: string;
    }) {
        const pack = AI_CREDIT_PACKS[params.packCode];
        if (!pack) {
            throw new BadRequestException(`Invalid packCode: ${params.packCode}`);
        }

        const reference =
            params.reference?.trim() ||
            `ESN-AI-${Date.now()}-${Math.floor(1000 + Math.random() * 9000)}`;

        const req = this.creditRequestRepository.create({
            companyId: params.companyId,
            requestedByUserId: params.userId,
            packCode: pack.packCode,
            credits: pack.credits,
            amountNgn: pack.priceNgn,
            paymentMethod: params.paymentMethod,
            reference,
            receiptUrl: params.receiptUrl || null,
            status: 'PENDING',
        });

        const saved = await this.creditRequestRepository.save(req);

        // If Paystack is configured and selected, initialize checkout URL
        let authorizationUrl: string | null = null;
        const paystackSecret = this.configService.get<string>('PAYSTACK_SECRET_KEY');
        if (params.paymentMethod === 'PAYSTACK' && paystackSecret) {
            const company = await this.companyRepository.findOne({ where: { id: params.companyId } });
            try {
                const res = await fetch('https://api.paystack.co/transaction/initialize', {
                    method: 'POST',
                    headers: {
                        Authorization: `Bearer ${paystackSecret}`,
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        email: company?.contactEmail || 'billing@energysmartng.com',
                        amount: pack.priceNgn * 100,
                        reference,
                        metadata: { companyId: params.companyId, packCode: pack.packCode, requestId: saved.id },
                    }),
                });
                const json: any = await res.json();
                if (json?.status && json?.data?.authorization_url) {
                    authorizationUrl = json.data.authorization_url;
                }
            } catch (err: any) {
                this.logger.warn(`Paystack init failed for ${reference}: ${err?.message}`);
            }
        }

        return { request: saved, authorizationUrl };
    }

    async verifyPaystackAndCredit(reference: string, companyId?: string) {
        const req = await this.creditRequestRepository.findOne({ where: { reference } });
        if (!req) throw new NotFoundException('Credit request not found');
        if (companyId && req.companyId !== companyId) {
            throw new BadRequestException('Reference does not belong to your company');
        }
        if (req.status === 'APPROVED') {
            return { alreadyCredited: true, request: req };
        }

        const paystackSecret = this.configService.get<string>('PAYSTACK_SECRET_KEY');
        if (!paystackSecret) {
            throw new BadRequestException('Paystack is not configured on this server; use Bank Transfer.');
        }

        const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
            headers: { Authorization: `Bearer ${paystackSecret}` },
        });
        const json: any = await res.json();
        if (!json?.status || json?.data?.status !== 'success') {
            throw new BadRequestException(`Paystack payment not verified: ${json?.data?.gateway_response || 'incomplete'}`);
        }

        return this.grantCreditsForRequest(req.id, null);
    }

    async listAllCreditRequests(status?: string) {
        const where: any = status ? { status } : {};
        const requests = await this.creditRequestRepository.find({
            where,
            order: { createdAt: 'DESC' },
            take: 100,
        });

        const companyIds = [...new Set(requests.map((r) => r.companyId))];
        const companies = companyIds.length
            ? await this.companyRepository.findByIds(companyIds)
            : [];
        const companyMap = new Map(companies.map((c) => [c.id, c]));

        return requests.map((r) => ({
            ...r,
            companyName: companyMap.get(r.companyId)?.legalName || 'Unknown Company',
            companyCreditsBalance: companyMap.get(r.companyId)?.aiCreditsBalance ?? 0,
        }));
    }

    async grantCreditsForRequest(requestId: string, adminUserId: string | null) {
        const req = await this.creditRequestRepository.findOne({ where: { id: requestId } });
        if (!req) throw new NotFoundException('Credit request not found');
        if (req.status === 'APPROVED') {
            return { alreadyCredited: true, request: req };
        }
        if (req.status === 'REJECTED') {
            throw new BadRequestException('Cannot approve a rejected credit request');
        }

        await this.companyRepository
            .createQueryBuilder()
            .update(Company)
            .set({
                aiCreditsBalance: () => `"aiCreditsBalance" + ${req.credits}`,
                aiCreditsTotalPurchased: () => `"aiCreditsTotalPurchased" + ${req.credits}`,
            })
            .where('id = :id', { id: req.companyId })
            .execute();

        req.status = 'APPROVED';
        req.reviewedByAdminId = adminUserId;
        req.reviewedAt = new Date();
        await this.creditRequestRepository.save(req);

        return { credited: req.credits, request: req };
    }

    async rejectCreditRequest(requestId: string, adminUserId: string) {
        const req = await this.creditRequestRepository.findOne({ where: { id: requestId } });
        if (!req) throw new NotFoundException('Credit request not found');
        if (req.status !== 'PENDING') {
            throw new BadRequestException(`Request is already ${req.status}`);
        }
        req.status = 'REJECTED';
        req.reviewedByAdminId = adminUserId;
        req.reviewedAt = new Date();
        return this.creditRequestRepository.save(req);
    }

    async adminGrantCredits(companyId: string, credits: number) {
        if (!credits || credits <= 0) throw new BadRequestException('Credits must be > 0');
        const company = await this.companyRepository.findOne({ where: { id: companyId } });
        if (!company) throw new NotFoundException('Company not found');

        company.aiCreditsBalance = (company.aiCreditsBalance || 0) + credits;
        company.aiCreditsTotalPurchased = (company.aiCreditsTotalPurchased || 0) + credits;
        await this.companyRepository.save(company);
        return {
            companyId: company.id,
            legalName: company.legalName,
            aiCreditsBalance: company.aiCreditsBalance,
            aiCreditsTotalPurchased: company.aiCreditsTotalPurchased,
        };
    }
}
