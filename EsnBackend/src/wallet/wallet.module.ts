import { Module, forwardRef } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { WalletService } from './wallet.service';
import { PaystackWebhookController } from './paystack-webhook.controller';
import { Wallet } from './entities/wallet.entity';
import { OnafriqModule } from '../onafriq/onafriq.module';
import { TransactionsModule } from '../transactions/transactions.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Wallet]),
    forwardRef(() => OnafriqModule),
    forwardRef(() => TransactionsModule)
  ],
  controllers: [PaystackWebhookController],
  providers: [WalletService],
  exports: [WalletService],
})
export class WalletModule { }

