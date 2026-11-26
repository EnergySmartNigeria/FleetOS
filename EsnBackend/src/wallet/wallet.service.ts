import { Injectable, NotFoundException, BadRequestException, Logger, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import * as crypto from 'crypto';
import * as fs from 'fs';
import * as path from 'path';
import { Wallet } from './entities/wallet.entity';
import { OnafriqService } from '../onafriq/onafriq.service';
import { TransactionsService } from '../transactions/transactions.service';
import { TransactionType } from '../common/enums/transaction-type.enum';
import { TransactionStatus } from '../common/enums/transaction-status.enum';

@Injectable()
export class WalletService implements OnModuleInit {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    @InjectRepository(Wallet)
    private readonly walletRepository: Repository<Wallet>,
    private readonly onafriqService: OnafriqService,
    private readonly transactionsService: TransactionsService,
    private readonly dataSource: DataSource,
  ) { }

  async onModuleInit() {
    try {
      await this.dataSource.query(`
        CREATE TABLE IF NOT EXISTS "wallet_funding_requests" (
          "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
          "userId" uuid NOT NULL,
          "companyId" uuid,
          "amount" numeric(14,2) NOT NULL,
          "method" varchar(32) NOT NULL DEFAULT 'BANK_TRANSFER',
          "status" varchar(24) NOT NULL DEFAULT 'PENDING',
          "reference" varchar(120) UNIQUE NOT NULL,
          "transferReference" varchar(160),
          "bankName" varchar(120),
          "receiptUrl" varchar(500),
          "receiptFileName" varchar(200),
          "notes" text,
          "reviewedBy" varchar(160),
          "reviewedAt" timestamp,
          "rejectionReason" text,
          "createdAt" timestamp NOT NULL DEFAULT now(),
          "updatedAt" timestamp NOT NULL DEFAULT now()
        );
      `);
      await this.dataSource.query(`CREATE INDEX IF NOT EXISTS "idx_wfr_user" ON "wallet_funding_requests" ("userId");`);
      await this.dataSource.query(`CREATE INDEX IF NOT EXISTS "idx_wfr_status" ON "wallet_funding_requests" ("status");`);
    } catch (err: any) {
      this.logger.warn(`wallet_funding_requests auto-migration notice: ${err?.message}`);
    }
  }

  getFundingConfig() {
    return {
      paystackEnabled: Boolean(process.env.PAYSTACK_SECRET_KEY),
      collectionBank: {
        bankName: process.env.ESN_COLLECTION_BANK_NAME || 'Providus Bank / GTBank (Energy Smart Nigeria)',
        accountNumber: process.env.ESN_COLLECTION_ACCOUNT_NUMBER || 'Contact ESN Finance for Corporate Account #',
        accountName: process.env.ESN_COLLECTION_ACCOUNT_NAME || 'Energy Smart Nigeria Limited',
      },
    };
  }

  async createWallet(userId: string): Promise<Wallet> {
    const wallet = this.walletRepository.create({
      userId,
      balance: 0,
      currency: 'NGN',
    });
    return this.walletRepository.save(wallet);
  }

  async getWalletByUserId(userId: string): Promise<Wallet> {
    const wallet = await this.walletRepository.findOne({
      where: { userId },
    });

    if (!wallet) {
      this.logger.log(`Initializing missing wallet for user ${userId}`);
      return this.createWallet(userId);
    }

    return wallet;
  }

  async updateBalance(userId: string, amount: number): Promise<Wallet> {
    const wallet = await this.getWalletByUserId(userId);
    wallet.balance = Number(wallet.balance) + amount;
    return this.walletRepository.save(wallet);
  }

  async topUp(
    userId: string,
    amount: number,
    opts?: {
      method?: string;
      transferReference?: string;
      bankName?: string;
      receiptDataUrl?: string;
      receiptFileName?: string;
      notes?: string;
      email?: string;
      companyId?: string;
    },
  ) {
    if (!amount || amount <= 0) throw new BadRequestException('Amount must be greater than 0');

    const rawMethod = String(opts?.method || 'BANK_TRANSFER').toUpperCase();
    const isPaystack = rawMethod === 'PAYSTACK' || rawMethod === 'CARD' || rawMethod === 'USSD';
    const reference = `ESN-WLT-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    // Resolve user email & companyId if not provided
    const userRows = await this.dataSource.query(
      `SELECT email, "companyId" FROM users WHERE id = $1 LIMIT 1`,
      [userId],
    );
    const userEmail = opts?.email || userRows[0]?.email || 'client@energysmartng.com';
    const companyId = opts?.companyId || userRows[0]?.companyId || null;

    if (isPaystack) {
      const secretKey = process.env.PAYSTACK_SECRET_KEY;
      if (!secretKey) {
        throw new BadRequestException(
          'Instant online checkout (Paystack) is not configured on this server yet. Please use Corporate Bank Transfer to fund your wallet.',
        );
      }

      const callbackBase = (process.env.FRONTEND_URL || 'https://client.energysmartng.com').replace(/\/$/, '');
      const psRes = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${secretKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email: userEmail,
          amount: Math.round(Number(amount) * 100), // Paystack expects kobo
          reference,
          callback_url: `${callbackBase}/vehicle-maintenance?paystack_ref=${reference}`,
          metadata: { userId, companyId, purpose: 'FLEETOS_WALLET_TOPUP' },
        }),
      });
      const psJson = await psRes.json().catch(() => ({}));
      if (!psRes.ok || !psJson?.status || !psJson?.data?.authorization_url) {
        throw new BadRequestException(psJson?.message || 'Unable to initialize Paystack checkout.');
      }

      await this.dataSource.query(
        `INSERT INTO "wallet_funding_requests" ("userId", "companyId", amount, method, status, reference, notes)
         VALUES ($1, $2, $3, 'PAYSTACK', 'PENDING', $4, $5)`,
        [userId, companyId, amount, reference, opts?.notes?.trim() || 'Paystack instant checkout'],
      );

      return {
        mode: 'PAYSTACK',
        status: 'PENDING_PAYMENT',
        reference,
        authorizationUrl: psJson.data.authorization_url,
        message: 'Redirecting to Paystack secure checkout...',
        balance: (await this.getWalletByUserId(userId)).balance,
      };
    }

    // Corporate Bank Transfer + ESN Finance Approval Flow
    let receiptUrl: string | null = null;
    if (opts?.receiptDataUrl && typeof opts.receiptDataUrl === 'string') {
      const match = opts.receiptDataUrl.match(/^data:(application\/pdf|image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (match) {
        const mime = match[1];
        const ext = mime === 'application/pdf' ? 'pdf' : mime.split('/')[1] === 'jpeg' ? 'jpg' : mime.split('/')[1];
        const buf = Buffer.from(match[2], 'base64');
        if (buf.length <= 5 * 1024 * 1024) {
          const dir = path.join(process.cwd(), 'uploads', 'receipts');
          fs.mkdirSync(dir, { recursive: true });
          const fileName = `wlt-${Date.now()}-${crypto.randomBytes(3).toString('hex')}.${ext}`;
          fs.writeFileSync(path.join(dir, fileName), buf);
          receiptUrl = `/uploads/receipts/${fileName}`;
        }
      }
    }

    const rows = await this.dataSource.query(
      `INSERT INTO "wallet_funding_requests"
         ("userId", "companyId", amount, method, status, reference, "transferReference", "bankName", "receiptUrl", "receiptFileName", notes)
       VALUES ($1, $2, $3, 'BANK_TRANSFER', 'PENDING', $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        userId,
        companyId,
        amount,
        reference,
        opts?.transferReference?.trim() || null,
        opts?.bankName?.trim() || null,
        receiptUrl,
        opts?.receiptFileName?.trim() || null,
        opts?.notes?.trim() || null,
      ],
    );

    const wallet = await this.getWalletByUserId(userId);
    return {
      mode: 'BANK_TRANSFER',
      status: 'PENDING_APPROVAL',
      requestId: rows[0]?.id,
      reference,
      balance: wallet.balance,
      message: 'Bank transfer funding request submitted. ESN Finance will verify and credit your wallet shortly.',
    };
  }

  async listMyFundingRequests(userId: string) {
    return this.dataSource.query(
      `SELECT * FROM "wallet_funding_requests" WHERE "userId" = $1 ORDER BY "createdAt" DESC LIMIT 30`,
      [userId],
    );
  }

  async getWalletTransactionsList(userId: string) {
    const rows = await this.dataSource.query(
      `SELECT id, amount, type, status, reference, description, "createdAt"
       FROM transactions
       WHERE "userId" = $1
       ORDER BY "createdAt" DESC
       LIMIT 30`,
      [userId],
    ).catch(() => []);
    return { data: rows, total: rows.length, page: 1, limit: 30 };
  }

  async listAdminFundingRequests() {
    return this.dataSource.query(
      `SELECT r.*, u.email AS "userEmail", u."firstName", u."lastName", c."legalName" AS "companyName"
       FROM "wallet_funding_requests" r
       LEFT JOIN users u ON u.id = r."userId"
       LEFT JOIN companies c ON c.id = r."companyId"
       ORDER BY CASE WHEN r.status = 'PENDING' THEN 0 ELSE 1 END, r."createdAt" DESC
       LIMIT 100`,
    );
  }

  private async creditRequestAtomically(requestRow: any, reviewerLabel: string) {
    if (!requestRow) throw new NotFoundException('Funding request not found.');
    if (requestRow.status === 'APPROVED') {
      const w = await this.getWalletByUserId(requestRow.userId);
      return { alreadyApproved: true, balance: w.balance, request: requestRow };
    }
    if (requestRow.status !== 'PENDING') {
      throw new BadRequestException(`Cannot approve a request with status ${requestRow.status}.`);
    }

    const amount = Number(requestRow.amount);
    const wallet = await this.getWalletByUserId(requestRow.userId);

    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      await qr.query(`UPDATE wallets SET balance = balance + $1, "updatedAt" = now() WHERE id = $2`, [amount, wallet.id]);
      await qr.query(
        `UPDATE "wallet_funding_requests"
         SET status = 'APPROVED', "reviewedBy" = $1, "reviewedAt" = now(), "updatedAt" = now()
         WHERE id = $2`,
        [reviewerLabel, requestRow.id],
      );
      await this.transactionsService.createTransaction({
        userId: requestRow.userId,
        amount,
        type: TransactionType.WALLET_FUNDING,
        status: TransactionStatus.COMPLETED,
        reference: requestRow.reference,
        description:
          requestRow.method === 'PAYSTACK'
            ? `Instant Wallet Top-Up (Paystack • ${requestRow.reference})`
            : `Corporate Bank Transfer Top-Up (${requestRow.transferReference || requestRow.reference})`,
        manager: qr.manager,
      });
      await qr.commitTransaction();
    } catch (err) {
      await qr.rollbackTransaction();
      throw err;
    } finally {
      await qr.release();
    }

    const updatedWallet = await this.getWalletByUserId(requestRow.userId);
    return { success: true, balance: updatedWallet.balance, reference: requestRow.reference };
  }

  async approveFundingRequest(requestId: string, adminEmail?: string) {
    const rows = await this.dataSource.query(`SELECT * FROM "wallet_funding_requests" WHERE id = $1 LIMIT 1`, [requestId]);
    if (!rows.length) throw new NotFoundException('Funding request not found.');
    return this.creditRequestAtomically(rows[0], adminEmail || 'ESN Admin');
  }

  async rejectFundingRequest(requestId: string, reason: string, adminEmail?: string) {
    const rows = await this.dataSource.query(`SELECT * FROM "wallet_funding_requests" WHERE id = $1 LIMIT 1`, [requestId]);
    if (!rows.length) throw new NotFoundException('Funding request not found.');
    if (rows[0].status !== 'PENDING') {
      throw new BadRequestException(`Cannot reject a request with status ${rows[0].status}.`);
    }
    await this.dataSource.query(
      `UPDATE "wallet_funding_requests"
       SET status = 'REJECTED', "rejectionReason" = $1, "reviewedBy" = $2, "reviewedAt" = now(), "updatedAt" = now()
       WHERE id = $3`,
      [reason?.trim() || 'Transfer could not be verified.', adminEmail || 'ESN Admin', requestId],
    );
    return { success: true };
  }

  async verifyPaystackReference(reference: string) {
    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey) throw new BadRequestException('Paystack is not configured on this server.');
    const rows = await this.dataSource.query(
      `SELECT * FROM "wallet_funding_requests" WHERE reference = $1 LIMIT 1`,
      [reference],
    );
    if (!rows.length) throw new NotFoundException('Funding reference not found.');
    if (rows[0].status === 'APPROVED') {
      const w = await this.getWalletByUserId(rows[0].userId);
      return { success: true, alreadyVerified: true, balance: w.balance };
    }

    const res = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
      headers: { Authorization: `Bearer ${secretKey}` },
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json?.status || json?.data?.status !== 'success') {
      throw new BadRequestException(json?.data?.gateway_response || json?.message || 'Payment not completed yet.');
    }

    return this.creditRequestAtomically(rows[0], 'PAYSTACK_VERIFIED');
  }

  async handlePaystackWebhook(body: any, signature?: string) {
    const secretKey = process.env.PAYSTACK_SECRET_KEY;
    if (!secretKey || !signature) return { ignored: true };
    const hash = crypto.createHmac('sha512', secretKey).update(JSON.stringify(body)).digest('hex');
    if (hash !== signature) {
      throw new BadRequestException('Invalid Paystack signature.');
    }
    if (body?.event === 'charge.success' && body?.data?.reference) {
      const rows = await this.dataSource.query(
        `SELECT * FROM "wallet_funding_requests" WHERE reference = $1 LIMIT 1`,
        [body.data.reference],
      );
      if (rows.length && rows[0].status === 'PENDING') {
        await this.creditRequestAtomically(rows[0], 'PAYSTACK_WEBHOOK');
      }
    }
    return { received: true };
  }

  async loadCard(userId: string, vehicleId: string, amount: number) {
    const wallet = await this.getWalletByUserId(userId);
    if (Number(wallet.balance) < amount) {
      throw new BadRequestException('Insufficient wallet balance');
    }

    const card = await this.onafriqService.getCardByVehicleId(vehicleId);
    if (!card) {
      throw new NotFoundException('Card not found for this vehicle');
    }

    if (!card.onafriqAccountId) {
      throw new BadRequestException('Card is not yet linked to a payment provider account. Please contact support.');
    }

    // Extract card details for the transfer (last 4 digits and phone from printDetails)
    const last4Digits = card.maskedCardNumber?.slice(-4) || '';
    const mobilePhoneNumber = card.printDetails?.mobilePhoneNumber || '';

    // Start transaction to ensure atomicity
    const queryRunner = this.dataSource.createQueryRunner();
    await queryRunner.connect();
    await queryRunner.startTransaction();

    try {
      // 1. Deduct from wallet
      wallet.balance = Number(wallet.balance) - amount;
      await queryRunner.manager.save(wallet);

      // 2. Call Onafriq to load card via account-based transfer
      const response = await this.onafriqService.loadCard(userId, card.onafriqAccountId, amount, {
        last4Digits,
        mobilePhoneNumber,
      });

      // 3. Log transaction
      await this.transactionsService.createTransaction({
        userId,
        vehicleId,
        amount,
        type: TransactionType.CARD_LOAD,
        status: TransactionStatus.COMPLETED,
        reference: response.reference || `LOAD-${Date.now()}`,
        onafriqTransactionId: response.transactionId?.toString() || response.reference,
        onafriqAccountId: card.onafriqAccountId,
        description: 'Funds loaded to card',
        manager: queryRunner.manager,
      });

      await queryRunner.commitTransaction();

      return {
        message: 'Funds loaded to card successfully',
        balance: wallet.balance,
        reference: response.reference,
      };
    } catch (error) {
      await queryRunner.rollbackTransaction();
      throw error;
    } finally {
      await queryRunner.release();
    }
  }

  async withdraw(userId: string, amount: number, bankDetails: any) {
    const wallet = await this.getWalletByUserId(userId);
    if (Number(wallet.balance) < amount) {
      throw new BadRequestException('Insufficient balance for withdrawal');
    }

    // 1. Initiate withdrawal via Onafriq
    const response = await this.onafriqService.initiateWithdrawal(userId, amount, bankDetails);

    // 2. Deduct from balance
    wallet.balance = Number(wallet.balance) - amount;
    await this.walletRepository.save(wallet);

    // 3. Log transaction
    await this.transactionsService.createTransaction({
      userId,
      amount,
      type: TransactionType.WITHDRAWAL,
      status: TransactionStatus.COMPLETED,
      reference: response.reference || `WITHDRAW-${Date.now()}`,
      onafriqTransactionId: response.transactionId?.toString() || response.reference,
      onafriqAccountId: response.accountId?.toString(),
      description: 'Funds withdrawn to bank account',
    });

    return {
      message: 'Withdrawal initiated successfully',
      balance: wallet.balance,
      reference: response.reference,
    };
  }
}
