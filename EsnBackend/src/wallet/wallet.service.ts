import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Wallet } from './entities/wallet.entity';
import { OnafriqService } from '../onafriq/onafriq.service';
import { TransactionsService } from '../transactions/transactions.service';
import { TransactionType } from '../common/enums/transaction-type.enum';
import { TransactionStatus } from '../common/enums/transaction-status.enum';

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    @InjectRepository(Wallet)
    private readonly walletRepository: Repository<Wallet>,
    private readonly onafriqService: OnafriqService,
    private readonly transactionsService: TransactionsService,
    private readonly dataSource: DataSource,
  ) { }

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

  async topUp(userId: string, amount: number) {
    if (amount <= 0) throw new BadRequestException('Amount must be greater than 0');

    // 1. Call Onafriq to initiate payment
    const payment = await this.onafriqService.initiateTopUp(userId, amount);

    // 2. Update local balance and log transaction
    await this.updateBalance(userId, amount);
    await this.transactionsService.createTransaction({
      userId,
      amount,
      type: TransactionType.WALLET_FUNDING,
      status: TransactionStatus.COMPLETED,
      reference: payment.reference,
      description: 'Wallet top-up',
    });

    return {
      message: 'Top-up successful',
      balance: (await this.getWalletByUserId(userId)).balance,
      reference: payment.reference,
    };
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
