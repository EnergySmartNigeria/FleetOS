import { Injectable, Logger, NotFoundException, BadGatewayException, InternalServerErrorException, ServiceUnavailableException, BadRequestException, OnModuleInit, forwardRef, Inject, Optional } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';
import { Cron } from '@nestjs/schedule';
import { ConfigService } from '@nestjs/config';
import { Vehicle } from '../fleet/entities/vehicle.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, IsNull, Not } from 'typeorm';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { Readable } from 'stream';
import { Queue } from 'bullmq';
import { InjectQueue } from '@nestjs/bullmq';
import { OnafriqCard } from './entities/onafriq-card.entity';
import { FailedBulkImport } from './entities/failed-bulk-import.entity';
import { CardStatus } from '../common/enums/card-status.enum';
import { CardReference, CardStatusResponse, CardTransaction, InstantCardRegistrationResponse, CardDataResponse, OnafriqErrorResponse, CardBalanceResponse, TransferFundsResponse, TransactionHistoryResponse, ReverseTransactionResponse, SensitiveCardInfoResponse, MerchantWalletsResponse } from './interfaces/onafriq-response.interface';
import { Transaction } from '../transactions/entities/transaction.entity';
import { TransactionType } from '../common/enums/transaction-type.enum';
import { TransactionStatus } from '../common/enums/transaction-status.enum';
import { FuelTransaction } from '../transactions/entities/fuel-transaction.entity';
import { TelemetryLog } from '../fleet/entities/telemetry-log.entity';
import { InstantCardRegistrationDto } from './dto/instant-card-registration.dto';
import { SensitiveCardInfoDto } from './dto/sensitive-card-info.dto';
import { GetCardDataDto } from './dto/get-card-data.dto';
import { ChangePinDto } from './dto/change-pin.dto';
import { UpdateCardStatusDto } from './dto/update-card-status.dto';
import { OnafriqUpdateCardStatusDto } from './dto/onafriq-update-card-status.dto';
import { ReplaceCardDto } from './dto/replace-card.dto';
import { TransferFundsDto } from './dto/transfer-funds.dto';
import { TransactionHistoryQueryDto } from './dto/transaction-history-query.dto';
import { ReverseTransactionDto } from './dto/reverse-transaction.dto';
import { Wallet } from '../wallet/entities/wallet.entity';
import { convertOnafriqToWat } from '../common/utils/onafriq-time.util';
import { User } from '../users/entities/user.entity';
import { TransactionWebhookDto } from './dto/transaction-webhook.dto';
import { PinChangeWebhookDto } from './dto/pin-change-webhook.dto';
import { CardCreationWebhookDto } from './dto/card-creation-webhook.dto';
import { EmailService } from '../email/email.service';
import { JimiClient } from '../common/clients/jimi.client';
import { FuelFraudService } from '../fleet/fuel-fraud.service';

const csv = require('csv-parser');

@Injectable()
export class OnafriqService implements OnModuleInit {
  private readonly logger = new Logger(OnafriqService.name);
  private readonly apiUrl: string;
  private readonly tokenUrl: string;
  private readonly clientId: string;
  private readonly clientSecret: string;
  private readonly programId: string;
  private readonly subCompany: string;

  private cachedToken: string | null = null;
  private tokenExpiration: number | null = null;
  private tokenRequestPromise: Promise<string> | null = null;
  /** Lockout timestamp to prevent rate-limit exhaustion during repeated failures */
  private tokenFetchLockoutUntil: number | null = null;
  /** True once we have a live, valid token */
  public isConnected = false;

  /** Max number of token-fetch attempts before giving up */
  private readonly TOKEN_MAX_RETRIES = 3;
  /** Base delay in ms between token-fetch retries (doubles each attempt) */
  private readonly TOKEN_RETRY_BASE_MS = 5000;

  constructor(
    @InjectRepository(OnafriqCard)
    private readonly cardRepository: Repository<OnafriqCard>,
    @InjectRepository(FailedBulkImport)
    private readonly failedBulkImportRepository: Repository<FailedBulkImport>,
    @InjectRepository(Transaction)
    private readonly transactionRepository: Repository<Transaction>,
    @InjectRepository(Wallet)
    private readonly walletRepository: Repository<Wallet>,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    @InjectRepository(FuelTransaction)
    private readonly fuelTransactionRepository: Repository<FuelTransaction>,
    @InjectRepository(Vehicle)
    private readonly vehicleRepository: Repository<Vehicle>,
    @InjectRepository(TelemetryLog)
    private readonly telemetryRepository: Repository<TelemetryLog>,
    private readonly httpService: HttpService,
    private readonly configService: ConfigService,
    private readonly emailService: EmailService,
    private readonly jimiClient: JimiClient,
    @Inject(forwardRef(() => FuelFraudService)) private readonly fuelFraudService: FuelFraudService,
    @InjectQueue('bulk_import') private readonly bulkImportQueue: Queue,
    @Optional() @Inject(CACHE_MANAGER) private readonly cacheManager?: Cache,
  ) {
    this.apiUrl = this.configService.get<string>('onafriq.apiUrl');
    this.tokenUrl = this.configService.get<string>('onafriq.tokenUrl');
    this.clientId = this.configService.get<string>('onafriq.clientId');
    this.clientSecret = this.configService.get<string>('onafriq.clientSecret');
    this.programId = this.configService.get<string>('onafriq.programId');
    this.subCompany = this.configService.get<string>('onafriq.subCompany');
  }

  /**
   * Establish the Onafriq connection on application startup.
   * A failure here does NOT crash the app — the keep-alive cron will retry.
   */
  async onModuleInit(): Promise<void> {
    this.logger.log('🔌 Establishing initial Onafriq connection (non-blocking)...');
    // Fire-and-forget: do NOT await so the server starts immediately.
    // The keep-alive @Cron will handle retries on a regular schedule.
    this.getAccessToken()
      .then(() => {
        this.isConnected = true;
        this.logger.log('✅ Onafriq connection established successfully.');
      })
      .catch((err) => {
        this.isConnected = false;
        this.logger.warn(`⚠️  Onafriq initial connection failed: ${err.message}. Will retry via keep-alive scheduler.`);
      });
  }

  /**
   * Proactive keep-alive: refresh the token every 4 minutes so it never expires
   * between real requests. Runs independently of user-triggered API calls.
   */
  @Cron('0 */4 * * * *')
  async keepAlive(): Promise<void> {
    try {
      // Force a fresh token fetch by clearing the cache
      await this.forceRefreshToken();
      this.isConnected = true;
      this.logger.log('🔄 Onafriq keep-alive: token refreshed — connection is live.');
    } catch (err) {
      this.isConnected = false;
      this.logger.warn(`⚠️  Onafriq keep-alive failed: ${err.message}. Will retry in 4 minutes.`);
    }
  }

   /**
   * Periodic sync for card transactions to catch up on any missed webhooks.
   * Runs every 30 minutes.
   * [DEPRECATED] Moved to OnafriqSyncService in the transactions module.
   */
  // @Cron('*/10 * * * *')
  async syncAllCardTransactions(): Promise<void> {
    this.logger.debug('Cron: syncAllCardTransactions [DISABLED] — logic migrated to OnafriqSyncService.');
    return; // Early return to be safe if called manually
    /* 
    this.logger.debug('Cron: syncAllCardTransactions triggered — checking for active cards...');
    const activeCards = await this.cardRepository.find({
      where: { status: CardStatus.ACTIVE, onafriqAccountId: Not(IsNull()) }
    });

    if (activeCards.length === 0) {
      this.logger.debug('OnafriqSync: No active cards with Onafriq account IDs found in database.');
      return;
    }

    this.logger.log(`📊 Starting proactive transaction sync for ${activeCards.length} active fuel cards...`);

    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const formatDate = (d: Date) => {
      return `${d.getDate().toString().padStart(2, '0')}-${months[d.getMonth()]}-${d.getFullYear()}`;
    };

    const query: TransactionHistoryQueryDto = {
      StartDate: formatDate(new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)), // Last 30 days
      EndDate: formatDate(new Date()),
      ExtendedData: true,
      NumberOfTrans: 1000
    };

    let syncedCount = 0;

    for (let i = 0; i < activeCards.length; i++) {
      const card = activeCards[i];

      // Wait 15 seconds between requests to stay safely under 6 requests/minute (15s * 4 = 60s)
      if (i > 0) {
        this.logger.debug(`Waiting 15s before next card sync (respecting strict 6 req/m limits)...`);
        await this.delay(15000);
      }

      try {
        const history = await this.getTransactionHistory(card.onafriqAccountId, query);
        if (history && history.transactionActivities && Array.isArray(history.transactionActivities)) {
          for (const tx of history.transactionActivities) {
            // Map Onafriq TransactionActivity to Webhook DTO shape for re-use of processing logic
            const payload: TransactionWebhookDto = {
              transactionId: tx.transactionId,
              baseAmount: tx.baseAmount,
              currencyCode: 'USD',
              creditOrDebit: 'D',
              customerId: parseInt(card.onafriqAccountId),
              lastFourDigits: card.maskedCardNumber.split(' ').pop(),
              requestId: Date.now(),
              transactionName: tx.transactionDesc,
              transactionDate: tx.transactionDate,
              transactionTime: tx.transactionTime,
              transactionTimeHH24: tx.transactionTimeHH24,
              merchantCity: tx.extendedInformation?.merchantCity || 'N/A',
              totalAmount: tx.totalAmount,
              fees: tx.fee,
              runningBalance: tx.runningBalance
            } as any;

            await this.processWebhookTransaction(payload);
            syncedCount++;
          }
        }
      } catch (err) {
        this.logger.error(`❌ Failed to sync transactions for card ${card.maskedCardNumber}: ${err.message}`);
      }
    }

    this.logger.log(`✅ Proactive transaction sync completed. Processed ${syncedCount} entries.`);
    */
  }

  // ---------------------------------------------------------------------------
  // Connection & Token Management
  // ---------------------------------------------------------------------------


  /**
   * Get an OAuth2 access token, using the in-memory cache when still valid.
   * On failure, retries up to TOKEN_MAX_RETRIES times with exponential backoff.
   */
  private async getAccessToken(): Promise<string> {
    const now = Date.now();

    // Enforce lockout to prevent rate-limit exhaustion
    if (this.tokenFetchLockoutUntil && now < this.tokenFetchLockoutUntil) {
      const waitTimeStr = Math.ceil((this.tokenFetchLockoutUntil - now) / 1000) + 's';
      throw new ServiceUnavailableException(
        `Payment provider is temporarily locked out to prevent rate limit exhaustion. Please wait ${waitTimeStr}.`
      );
    }

    // Serve from cache if still valid (30 s buffer before expiry)
    if (this.cachedToken && this.tokenExpiration && now < this.tokenExpiration - 30_000) {
      return this.cachedToken;
    }

    // Mutex lock: If a request is already in flight, wait for it instead of sending another one
    if (this.tokenRequestPromise) {
      this.logger.debug('Token request already in flight. Waiting for it to resolve...');
      return this.tokenRequestPromise;
    }

    this.tokenRequestPromise = (async () => {
      const authHeader = Buffer.from(`${this.clientId}:${this.clientSecret}`).toString('base64');
      let lastError: any;

      for (let attempt = 1; attempt <= this.TOKEN_MAX_RETRIES; attempt++) {
        try {
          this.logger.log(`🔑 Fetching Onafriq access token (attempt ${attempt}/${this.TOKEN_MAX_RETRIES})...`);

          const response = await firstValueFrom(
            this.httpService.post(
              this.tokenUrl,
              'grant_type=client_credentials',
              {
                headers: {
                  'Authorization': `Basic ${authHeader}`,
                  'Content-Type': 'application/x-www-form-urlencoded',
                  'programId': this.programId,
                  'requestId': `REQ-${Date.now()}-${Math.floor(Math.random() * 10_000)}`,
                },
              },
            ),
          );

          const { access_token, expires_in } = response.data;

          if (!access_token) throw new Error('Token response did not contain access_token');

          this.cachedToken = access_token;
          // expires_in can be seconds-duration OR an absolute Unix timestamp
          this.tokenExpiration = expires_in > now / 1000
            ? expires_in * 1000
            : now + expires_in * 1000;

          this.logger.log('✅ Onafriq access token obtained successfully.');
          this.tokenFetchLockoutUntil = null; // Clear lockout on success
          this.tokenRequestPromise = null;
          return this.cachedToken;
        } catch (error) {
          lastError = error;
          const isLastAttempt = attempt === this.TOKEN_MAX_RETRIES;
          const delay = this.TOKEN_RETRY_BASE_MS * Math.pow(2, attempt - 1); // 2s, 4s, 8s

          // Extract detailed error message from response (e.g., ASP.NET crash HTML, or JSON)
          let errDetails = error.message;
          if (error.response?.data) {
            errDetails = typeof error.response.data === 'string'
              ? error.response.data.substring(0, 500).replace(/(\r\n|\n|\r)/gm, " ") // Truncate long HTML dump and remove newlines
              : JSON.stringify(error.response.data);
          }

          if (isLastAttempt) {
            this.logger.error(
              `❌ Onafriq token fetch failed after ${this.TOKEN_MAX_RETRIES} attempts: ${errDetails}`
            );
            // Lock out for 2 minutes
            this.tokenFetchLockoutUntil = Date.now() + 2 * 60 * 1000;
            this.logger.warn(`🔒 Token fetching is locked out for 2 minutes to respect rate limits.`);
          } else {
            this.logger.warn(
              `⚠️  Token fetch attempt ${attempt}/${this.TOKEN_MAX_RETRIES} failed: ${errDetails}. Retrying in ${delay / 1000}s...`
            );
            await this.delay(delay);
          }
        }
      }

      // Clear stale cache so next real request will re-try a fresh fetch
      this.cachedToken = null;
      this.tokenExpiration = null;
      this.tokenRequestPromise = null;
      throw new ServiceUnavailableException(
        `Unable to authenticate with Onafriq after ${this.TOKEN_MAX_RETRIES} attempts. Payment provider may be temporarily unavailable.`,
      );
    })();

    return this.tokenRequestPromise;
  }

  /**
   * Force-clear the token cache and fetch a brand-new token.
   * Used by the keep-alive scheduler and the withRetry wrapper on 401 errors.
   */
  private async forceRefreshToken(): Promise<string> {
    this.cachedToken = null;
    this.tokenExpiration = null;
    return this.getAccessToken();
  }

  private readonly invalidTxHistoryAccountUntil = new Map<string, number>();

  private formatOnafriqDate(date: Date): string {
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    const d = date.getDate().toString().padStart(2, '0');
    const m = months[date.getMonth()];
    const y = date.getFullYear();
    return `${d}-${m}-${y}`;
  }

  private isTransientNetworkError(error: any): boolean {
    const code = String(error?.code || error?.cause?.code || '').toUpperCase();
    const msg = String(error?.message || '').toLowerCase();
    const status: number | undefined = error?.response?.status ?? error?.status;
    if (status && [502, 503, 504].includes(status)) return true;
    return (
      ['ECONNRESET', 'ETIMEDOUT', 'EPIPE', 'ECONNABORTED', 'EAI_AGAIN', 'ENOTFOUND', 'ERR_NETWORK'].includes(code) ||
      msg.includes('socket hang up') ||
      msg.includes('econnreset') ||
      msg.includes('etimedout') ||
      msg.includes('network error')
    );
  }

  /**
   * Wrap any Onafriq API call with automatic token-refresh (401) and transient
   * socket/network retry logic (socket hang up / ECONNRESET / 502-504).
   */
  private async withRetry<T>(fn: () => Promise<T>, maxNetworkRetries = 2): Promise<T> {
    let networkAttempt = 0;
    let authRetried = false;

    while (true) {
      try {
        return await fn();
      } catch (error: any) {
        const status: number | undefined = error?.response?.status ?? error?.status;

        if (status === 401 && !authRetried) {
          authRetried = true;
          this.logger.warn('🔁 Auth error detected — forcing token refresh and retrying request...');
          try {
            await this.forceRefreshToken();
            this.isConnected = true;
          } catch (refreshError: any) {
            this.isConnected = false;
            this.logger.error(
              `❌ Token refresh failed during retry: ${refreshError?.response?.data ? JSON.stringify(refreshError.response.data) : refreshError?.message}`,
            );
            throw new ServiceUnavailableException(
              'Unable to re-authenticate with Onafriq. Please try again later.',
            );
          }
          continue;
        }

        if (this.isTransientNetworkError(error) && networkAttempt < maxNetworkRetries) {
          networkAttempt += 1;
          const backoffMs = networkAttempt === 1 ? 1000 : 2500;
          this.logger.warn(
            `🔁 Transient Onafriq network error (${error?.code || error?.message || status}) — retry ${networkAttempt}/${maxNetworkRetries} in ${backoffMs}ms...`,
          );
          await this.delay(backoffMs);
          continue;
        }

        throw error;
      }
    }
  }

  /** Simple promise-based delay */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Helper to get standard headers for Onafriq API calls.
   * If isGlobal is true, subCompanyId headers are omitted (bypass specific PII scope restrictions).
   */
  private async getHeaders(isGlobal = false) {
    const token = await this.getAccessToken();
    const headers: any = {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'programId': this.programId,
      'requestId': `REQ-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      'Onafriq-Program-Id': this.programId,
      'X-Request-Id': `REQ-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    };

    if (!isGlobal && this.subCompany) {
      headers['subCompanyId'] = this.subCompany;
      headers['Onafriq-Sub-Company-Id'] = this.subCompany;
    }

    return headers;
  }

  /**
   * Standard error logger for Onafriq API calls
   */
  private logError(methodName: string, error: any, context?: any) {
    const status = error.response?.status;
    const errorData = error.response?.data;
    const requestUrl = error.config?.url;
    const requestHeaders = error.config?.headers;

    this.logger.error(
      `[OnafriqService] ${methodName} failed (Status: ${status || 'N/A'}) for context ${JSON.stringify(context || {})}: ` +
      `${typeof errorData === 'object' ? JSON.stringify(errorData) : errorData || error.message}`
    );

    if (requestUrl) {
      this.logger.error(`[OnafriqService] FAILED REQUEST URL: ${requestUrl}`);
      this.logger.error(`[OnafriqService] FAILED REQUEST HEADERS: ${JSON.stringify(requestHeaders)}`);
    }
  }

  /**
   * Connectivity test (Ping)
   */
  async ping(): Promise<number> {
    return this.withRetry(async () => {
      try {
        const headers = await this.getHeaders();
        const url = `${this.apiUrl}/api/v1/ping`;
        this.logger.log(`Pinging Onafriq URL: ${url}`);

        const response = await firstValueFrom(
          this.httpService.post(
            url,
            { pingId: 1 },
            { headers },
          ),
        );
        return response.data;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logError('ping', error);
        throw new ServiceUnavailableException('Payment provider connectivity test failed. The service may be temporarily unavailable.');
      }
    });
  }

  /**
   * Retrieve transaction history activity for a given customer via Onafriq API
   */
  async getTransactionHistory(id: string, query: TransactionHistoryQueryDto): Promise<TransactionHistoryResponse> {
    const accountId = await this.resolveOnafriqAccountId(id);
    if (!accountId || !/^\d+$/.test(String(accountId).trim())) {
      this.logger.warn(`Skipping getTransactionHistory: invalid non-numeric Onafriq AccountId "${accountId}" (input: "${id}")`);
      return { transactionActivities: [] } as any;
    }

    const cooldownUntil = this.invalidTxHistoryAccountUntil.get(accountId);
    if (cooldownUntil && Date.now() < cooldownUntil) {
      this.logger.debug(`Skipping getTransactionHistory for account ${accountId} (HTTP 400 invalid-account cooldown active).`);
      return { transactionActivities: [] } as any;
    }

    // Ensure required Onafriq date params (DD-MMM-YYYY) are always populated so empty {} queries never trigger HTTP 400
    const today = new Date();
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setMonth(today.getMonth() - 1);
    const normalizedQuery: TransactionHistoryQueryDto = {
      StartDate: query?.StartDate || this.formatOnafriqDate(thirtyDaysAgo),
      EndDate: query?.EndDate || this.formatOnafriqDate(today),
      ExtendedData: query?.ExtendedData ?? true,
      NumberOfTrans: query?.NumberOfTrans ?? 100,
      ...(query || {}),
    };

    const fetch = async (isGlobal = false) => {
      this.logger.log(`Retrieving transaction history for account: ${accountId} (Global: ${isGlobal})`);
      const headers = await this.getHeaders(isGlobal);
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.apiUrl}/api/v1/accounts/${accountId}/transactions`,
          { headers, params: normalizedQuery },
        ),
      );
      return response.data;
    };

    return this.withRetry(async () => {
      try {
        return await fetch(false);
      } catch (error: any) {
        const status = error.response?.status;

        // Re-throw transient socket/network errors so withRetry can retry them cleanly
        if (this.isTransientNetworkError(error)) {
          throw error;
        }

        // If 403 or 401, try a global lookup without subCompanyId headers
        if (status === 403 || status === 401) {
          this.logger.warn(`⚠️ Access denied for account ${accountId} (Status: ${status}), attempting Global lookup (no subCompany headers)...`);
          try {
            return await fetch(true);
          } catch (globalErr: any) {
            if (status === 401) throw error;
            if (this.isTransientNetworkError(globalErr)) throw globalErr;
            this.logError('getTransactionHistory (Global)', globalErr, { accountId });
            throw globalErr;
          }
        }

        // If Onafriq rejects the AccountId with HTTP 400, cool down for 6 hours instead of spamming errors every sync cycle
        if (status === 400) {
          const errorData = error.response?.data;
          this.invalidTxHistoryAccountUntil.set(accountId, Date.now() + 6 * 60 * 60 * 1000);
          this.logger.warn(
            `⚠️ Onafriq returned HTTP 400 for account ${accountId} (${typeof errorData === 'object' ? JSON.stringify(errorData) : errorData || error.message}). Cooling down for 6h and returning empty activity.`,
          );
          return { transactionActivities: [] } as any;
        }

        this.logError('getTransactionHistory', error, { accountId, query: normalizedQuery });
        const errorData = error.response?.data;
        throw new BadGatewayException(`Failed to retrieve transaction history: ${errorData?.detail || errorData?.title || 'Payment provider is not responding.'}`);
      }
    });
  }

  /**
   * Transfer funds to/from a cardholder’s account via Onafriq API
   */
  async transferFunds(id: string, data: TransferFundsDto): Promise<TransferFundsResponse> {
    const accountId = await this.resolveOnafriqAccountId(id);
    return this.withRetry(async () => {
      try {
        this.logger.log(`Transferring funds for account: ${accountId}. Type: ${data.transferType}, Amount: ${data.transferAmount}`);

        const headers = await this.getHeaders();

        const response = await firstValueFrom(
          this.httpService.post(
            `${this.apiUrl}/api/v1/accounts/${accountId}/transactions`,
            data,
            { headers },
          ),
        );

        return response.data;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logError('transferFunds', error, { accountId, data });
        const errorData = error.response?.data;
        throw new BadGatewayException(`Fund transfer failed: ${errorData?.detail || errorData?.title || 'Payment provider is not responding.'}`);
      }
    });
  }

  /**
   * Reverse a funds transfer transaction via Onafriq API
   */
  async reverseTransaction(data: ReverseTransactionDto): Promise<ReverseTransactionResponse> {
    return this.withRetry(async () => {
      try {
        this.logger.log(`Requesting reversal for transaction: ${data.transactionId} on account: ${data.accountId}`);

        const headers = await this.getHeaders();

        const response = await firstValueFrom(
          this.httpService.post(
            `${this.apiUrl}/api/v1/accounts/transactions/reverse`,
            data,
            { headers },
          ),
        );

        return response.data;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logError('reverseTransaction', error, { data });
        const errorData = error.response?.data;
        throw new BadGatewayException(`Transaction reversal failed: ${errorData?.detail || errorData?.title || 'Payment provider is not responding.'}`);
      }
    });
  }

  /**
   * Resolve an ID (which could be an internal UUID or an external numeric string)
   * to a valid numeric Onafriq Account ID.
   */
  private async resolveOnafriqAccountId(id: string): Promise<string> {
    // If it's a UUID (36 chars with hyphens), it's likely our internal ID
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    if (uuidRegex.test(id)) {
      const card = await this.cardRepository.findOne({
        where: [{ id }, { onafriqAccountId: id }],
      });
      if (!card || !card.onafriqAccountId) {
        throw new NotFoundException(`Onafriq account mapping not found for internal ID: ${id}`);
      }
      return card.onafriqAccountId;
    }
    // Otherwise, assume it's already a numeric account ID or reference
    return id;
  }

  /**
   * Replace a card for an account via Onafriq API
   */
  async replaceCard(id: string, data: ReplaceCardDto): Promise<InstantCardRegistrationResponse> {
    const accountId = await this.resolveOnafriqAccountId(id);
    return this.withRetry(async () => {
      try {
        this.logger.log(`Replacing card for account: ${accountId}`);

        const headers = await this.getHeaders();

        const response = await firstValueFrom(
          this.httpService.post(
            `${this.apiUrl}/api/v1/accounts/${accountId}/replace-card`,
            data,
            { headers },
          ),
        );

        return response.data;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logError('replaceCard', error, { accountId, data });
        const errorData = error.response?.data;
        throw new BadGatewayException(`Card replacement failed: ${errorData?.detail || errorData?.title || 'Payment provider is not responding.'}`);
      }
    });
  }

  /**
   * Update card status via Onafriq API
   */
  async updateOnafriqCardStatus(id: string, data: OnafriqUpdateCardStatusDto): Promise<{ success: boolean }> {
    const accountId = await this.resolveOnafriqAccountId(id);
    return this.withRetry(async () => {
      try {
        this.logger.log(`Updating Onafriq card status for account: ${accountId} to ${data.newCardStatus}`);

        const headers = await this.getHeaders();

        const response = await firstValueFrom(
          this.httpService.patch(
            `${this.apiUrl}/api/v1/accounts/${accountId}/status`,
            data,
            { headers },
          ),
        );

        return response.data;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logError('updateOnafriqCardStatus', error, { accountId, data });
        const errorData = error.response?.data;
        throw new BadGatewayException(`Card status update failed: ${errorData?.detail || errorData?.title || 'Payment provider is not responding.'}`);
      }
    });
  }

  /**
   * Map stored printDetails (CardPrintDetailsDto shape) into Onafriq InstantRegistrationRequest format.
   * Handles DD-MMM-YYYY date formatting, phone number splitting, and field mapping.
   */
  private mapPrintDetailsToOnafriqPayload(accountId: number | null, printDetails: Record<string, any>): InstantCardRegistrationDto {
    // Format birthDate from YYYY-MM-DD to DD-MMM-YYYY (e.g. 1990-01-17 → 17-JAN-1990)
    const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
    let formattedBirthDate = printDetails.birthDate;
    if (formattedBirthDate && /^\d{4}-\d{2}-\d{2}$/.test(formattedBirthDate)) {
      const [year, month, day] = formattedBirthDate.split('-');
      formattedBirthDate = `${day}-${months[parseInt(month, 10) - 1]}-${year}`;
    }

    // Split mobilePhoneNumber: accepts '+2348012345678' or '08012345678'
    // For Onafriq, we need { countryCode: '234', number: '8012345678' }
    let phoneCountryCode = '234'; // default Nigeria
    let phoneNumber = printDetails.mobilePhoneNumber || '';
    if (phoneNumber.startsWith('+')) {
      phoneNumber = phoneNumber.slice(1);
    }
    // Strip leading zeros from subscriber number; assume first 1-3 digits are country code
    // We use a simple heuristic: if number is > 10 digits, treat first digits as country code
    if (phoneNumber.length > 10) {
      phoneCountryCode = phoneNumber.slice(0, phoneNumber.length - 10);
      phoneNumber = phoneNumber.slice(phoneNumber.length - 10);
      // Remove leading zero from subscriber number if present
      if (phoneNumber.startsWith('0')) phoneNumber = phoneNumber.slice(1);
    }

    // Normalize Country (expecting 2-letter ISO code 'NG')
    let country = (printDetails.country || 'NG').toUpperCase();
    if (country === 'NIGERIA' || country === 'NGA') country = 'NG';

    // Normalize State/Region (Onafriq Oracle DB usually expects 3-letter codes)
    // Common GTP/Oracle codes for Nigeria: Lagos = LOS, Abuja = FCT
    const stateMap: Record<string, string> = {
      'LAGOS': 'LOS',
      'IKEJA': 'LOS',
      'ABUJA': 'FCT',
      'FEDERAL CAPITAL TERRITORY': 'FCT',
      'FCT': 'FCT',
      'OGUN': 'OGU',
      'OYO': 'OYO',
      'EDO': 'EDO',
      'DELTA': 'DEL',
      'RIVERS': 'RIV',
      'KADUNA': 'KAD',
      'KANO': 'KAN',
      'ENUGU': 'ENU',
      'ANAMBRA': 'ANA',
      'KWARA': 'KWA',
    };

    let stateRegion = (printDetails.stateRegion || 'LOS').trim().toUpperCase();
    
    // Map full names to codes
    if (stateMap[stateRegion]) {
      stateRegion = stateMap[stateRegion];
    }

    // Safety truncation: Onafriq regex limit is 3 chars
    if (stateRegion.length > 3) {
      stateRegion = stateRegion.substring(0, 3);
    }

    // Default Postal Code for Nigeria if null (GTP often requires 6 digits)
    let postalCode = printDetails.postalCode || null;
    if (country === 'NG' && !postalCode) {
      postalCode = '100001';
    }

    return {
      accountId: accountId || 0,
      firstName: printDetails.firstName,
      lastName: printDetails.lastName,
      middleName: printDetails.middleName || null,
      preferredName: printDetails.preferredName || `${printDetails.firstName} ${printDetails.lastName}`,
      emailAddress: printDetails.emailAddress,
      address1: printDetails.address1,
      address2: printDetails.address2 || null,
      address3: null,
      city: printDetails.city,
      country,
      stateRegion,
      postalCode,
      birthDate: formattedBirthDate,
      idType: printDetails.idType,
      idValue: printDetails.idValue,
      mobilePhoneNumber: { countryCode: phoneCountryCode, number: phoneNumber },
      alternatePhoneNumber: null,
      accountSource: printDetails.accountSource || 'OTHER',
      subCompany: this.subCompany,
      otherAccountId: null,
      bvn: printDetails.bvn || '',
    } as any;
  }

  /**
   * Register an Instant Issue card using an existing card record's printDetails.
   * Looks up the card by localCardId, maps its printDetails to the Onafriq format,
   * then calls the Onafriq /api/v1/accounts/instant endpoint.
   */
  async registerInstantCardFromRecord(localCardId: string, accountId: number): Promise<InstantCardRegistrationResponse> {
    const card = await this.cardRepository.findOne({ where: { id: localCardId } });
    if (!card) throw new NotFoundException(`Card record '${localCardId}' not found`);
    if (!card.printDetails || Object.keys(card.printDetails).length === 0) {
      throw new BadGatewayException('Card record has no printDetails. Please request the card first.');
    }

    const payload = this.mapPrintDetailsToOnafriqPayload(accountId, card.printDetails);
    return this.registerInstantCard(payload, localCardId);
  }

  /**
   * Register an Instant Issue card via Onafriq API
   */
  async registerInstantCard(data: InstantCardRegistrationDto, localCardId?: string): Promise<InstantCardRegistrationResponse> {
    return this.withRetry(async () => {
      try {
        this.logger.log(`Registering instant card for account: ${data.accountId} (${data.firstName} ${data.lastName})`);

        const headers = await this.getHeaders();

        const response = await firstValueFrom(
          this.httpService.post(
            `${this.apiUrl}/api/v1/accounts/instant`,
            data,
            { headers },
          ),
        );

        const responseData = response.data;

        // Update local record
        if (localCardId) {
          const localCard = await this.cardRepository.findOne({ where: { id: localCardId } });
          if (localCard) {
            await this.cardRepository.update(localCard.id, {
              onafriqAccountId: responseData.registrationAccountId.toString(),
              cardReference: responseData.registrationAccountId.toString(),
              maskedCardNumber: `**** **** **** ${responseData.registrationLast4Digits}`,
              status: CardStatus.ACTIVE,
              activatedAt: new Date(),
              metadata: {
                ...(localCard.metadata || {}),
                registrationPassCode: responseData.registrationPassCode,
                registeredAt: new Date().toISOString()
              } as any,
            });

            // Trigger initial balance sync in the background
            this.getCardBalance(responseData.registrationAccountId.toString()).catch(e => 
              this.logger.warn(`Failed initial balance sync for registered instant card ${responseData.registrationAccountId}: ${e.message}`)
            );
          }
        } else if (responseData.registrationAccountId) {
          // Fallback: discover by last 4 digits if localCardId not provided
          const masked = `**** **** **** ${responseData.registrationLast4Digits}`;
          const existingCard = await this.cardRepository.findOne({ where: { maskedCardNumber: masked } });
          if (existingCard) {
            await this.cardRepository.update(existingCard.id, {
              onafriqAccountId: responseData.registrationAccountId.toString(),
              status: CardStatus.ACTIVE,
              activatedAt: new Date(),
            });
          }
        }

        return responseData;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logError('registerInstantCard', error, { data, localCardId });
        const errorData = error.response?.data;
        throw new BadGatewayException(`Card registration failed: ${errorData?.detail || errorData?.title || 'Payment provider is not responding.'}`);
      }
    });
  }

  /**
   * Retrieve real-time card balance and currency via Onafriq API.
   * Persists the fetched balance into card.metadata so fleet summary
   * endpoints can surface runningBalance without extra Onafriq calls.
   */
  async getCardBalance(id: string): Promise<CardBalanceResponse> {
    const accountId = await this.resolveOnafriqAccountId(id);
    return this.withRetry(async () => {
      try {
        this.logger.log(`Retrieving balance for account: ${accountId}`);

        const headers = await this.getHeaders();
        const response = await firstValueFrom(
          this.httpService.get(
            `${this.apiUrl}/api/v1/accounts/${accountId}/balance`,
            { headers },
          ),
        );

        const balanceData: CardBalanceResponse = response.data;

        // Persist balance into card.metadata so fleet summary can read it
        // without calling Onafriq again on every list request.
        try {
          const card = await this.cardRepository.findOne({
            where: { onafriqAccountId: accountId },
          });
          if (card) {
            const updatedMetadata = {
              ...(card.metadata || {}),
              balance: balanceData.balance,
              currencyCode: balanceData.currencyCode,
              lastBalanceSync: new Date().toISOString(),
            };
            this.logger.debug(`[LIFECYCLE] getCardBalance: Updating metadata for card ${card.id} (Ref: ${card.cardReference}). vehicleId NOT touched.`);
            // ⚠️  Use targeted update — only the metadata field changes here.
            await this.cardRepository.update(card.id, { metadata: updatedMetadata as any });
            this.logger.log(`💾 Cached balance ${balanceData.balance} ${balanceData.currencyCode} for account ${accountId}`);
          }
        } catch (cacheErr) {
          // Non-fatal: log and continue — the live balance is still returned
          this.logger.warn(`⚠️ Could not persist balance for account ${accountId}: ${cacheErr instanceof Error ? cacheErr.message : String(cacheErr)}`);
        }

        return balanceData;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logError('getCardBalance', error, { accountId });
        const errorData = error.response?.data;
        throw new BadGatewayException(`Failed to retrieve card balance: ${errorData?.detail || errorData?.title || 'Payment provider is not responding.'}`);
      }
    });
  }

  /**
   * Retrieve full account/card holder profile from Onafriq API
   * GET /api/v1/accounts/{accountId}
   * Also caches the response in onafriq_cards.metadata.holderProfile
   * If companyId/contractId provided, ensures the local card record is linked/updated.
   */
  async getAccountDetails(id: string, contractId?: string, companyId?: string): Promise<any> {
    const accountId = await this.resolveOnafriqAccountId(id);
    return this.withRetry(async () => {
      try {
        this.logger.log(`Retrieving account details for: ${accountId}.  ---- contractId ---- ${contractId}`);

        const headers = await this.getHeaders();
        const columnSetDefault = 'customerData'; // User suggests contractId IS the columnSet name
        const url = `${this.apiUrl}/api/v1/accounts/${accountId}`;
        this.logger.log(`Calling Onafriq Account Details URL: ${url}?columnSet=${columnSetDefault}`);

        let response;
        try {
          // Attempt 1: Standard documented URL with customerData
          response = await firstValueFrom(
            this.httpService.get(
              `${url}?columnSet=${columnSetDefault}`,
              { headers },
            ),
          );
          this.logger.log(`Account details retrieved successfully: ${JSON.stringify(response.data)}`);
        } catch (err) {
          const status = err.response?.status;
          const errorHeaders = err.response?.headers;
          this.logger.error(`Onafriq Header Debug: ${JSON.stringify(errorHeaders)}`);

          if (status === 403) {
            this.logger.warn(`⚠️ 403 Forbidden on base URL, trying customerDataL4 and global lookup...`);

            // Try 2: customerDataL4 (this often bypasses PII scope requirements)
            try {
              headers['X-Request-Id'] = `REQ-${Date.now()}-L4`;
              response = await firstValueFrom(this.httpService.get(`${url}?columnSet=customerDataL4`, { headers }));
            } catch (err2) {
              // Try 3: Global lookup (without subCompanyId header)
              const globalHeaders = { ...headers };
              delete globalHeaders['subCompanyId'];
              delete globalHeaders['Onafriq-Sub-Company-Id'];
              globalHeaders['X-Request-Id'] = `REQ-${Date.now()}-GL`;

              this.logger.warn(`⚠️ customerDataL4 failed, trying GLOBAL lookup (no subCompanyId)...`);
              try {
                response = await firstValueFrom(this.httpService.get(`${url}?columnSet=customerData`, { headers: globalHeaders }));
              } catch (err3) {
                try {
                  const statusInfo = await this.checkCardStatus(accountId);
                  // Map status info into the expected detail format
                  response = {
                    data: {
                      cardStatus: statusInfo.status,
                      l4: statusInfo.maskedCardNumber?.split(' ').pop(), // last 4 from "X XXXX XXXX 1234"
                      ...statusInfo.metadata
                    }
                  };
                } catch (err4) {
                  // Final Fallback 2: If even card status fails (likely because these are Account IDs, not Card Refs),
                  // but we KNOW the account exists from balance checks in syncs, return a minimal 'restricted' profile.
                  this.logger.warn(`⚠️ checkCardStatus failed (likely ID mismatch), performing final EXISTENCE check via balance...`);
                  try {
                    await this.getCardBalance(accountId);
                    response = {
                      data: {
                        onafriqAccountId: accountId,
                        restricted: true,
                        cardStatus: 'ACTIVE', // If balance was reachable, it's likely active
                        l4: contractId || '****' // Use contractId as an identifier if available
                      }
                    };
                  } catch (err5) {
                    throw err; // If even balance fails, then the account is truly dead or unreachable
                  }
                }
              }
            }
          } else {
            throw err;
          }
        }

        const isUuid = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
        const mapToPrintDetails = (data: any, existingPrintDetails: any = {}) => ({
          city: data.city || existingPrintDetails.city || 'N/A',
          idType: data.idType || existingPrintDetails.idType || 1,
          country: data.country || existingPrintDetails.country || 'NG',
          idValue: data.idValue || existingPrintDetails.idValue || 'N/A',
          address1: data.address1 || existingPrintDetails.address1 || 'N/A',
          lastName: data.lastName || existingPrintDetails.lastName || 'N/A',
          birthDate: data.birthDate || existingPrintDetails.birthDate || 'N/A',
          firstName: data.firstName || existingPrintDetails.firstName || 'N/A',
          plateNumber: data.plateNumber || existingPrintDetails.plateNumber || 'N/A',
          stateRegion: data.stateRegion || existingPrintDetails.stateRegion || 'N/A',
          emailAddress: data.emailAddress || existingPrintDetails.emailAddress || 'N/A',
          mobilePhoneNumber: data.mobilePhoneNumber || existingPrintDetails.mobilePhoneNumber || 'N/A',
        });

        const details = response.data;

        // Persist into metadata.holderProfile on the matching card record (no migration needed)
        let card = await this.cardRepository.findOne({
          where: { onafriqAccountId: accountId },
        });

        if (card) {
          // Update existing card with provided IDs (only if companyId is a valid UUID)
          if (companyId && isUuid(companyId)) {
            card.company = { id: companyId } as any;
          } else if (companyId) {
            this.logger.warn(`⚠️ Skipping company link for account ${accountId}: "${companyId}" is not a valid UUID.`);
          }

          card.metadata = {
            ...(card.metadata || {}),
            holderProfile: details,
            lastProfileSync: new Date().toISOString(),
          };

          if (contractId) card.metadata.contractId = contractId;

          // Sync printDetails with actual profile data
          card.printDetails = mapToPrintDetails(details, card.printDetails);

          this.logger.debug(`[LIFECYCLE] getAccountDetails: Updating metadata/printDetails for card ${card.id} (Ref: ${card.cardReference}). vehicleId NOT touched.`);
          // ⚠️  Use targeted update — we only intend to change metadata and printDetails here.
          await this.cardRepository.update(card.id, {
            metadata: card.metadata,
            printDetails: card.printDetails,
            ...(companyId && isUuid(companyId) ? { company: { id: companyId } as any } : {}),
          });
          this.logger.log(`💾 Updated holder profile and printDetails for account ${accountId} → card ${card.id}`);
        } else if (companyId && isUuid(companyId)) {
          // AUTO-IMPORT: Card exists on Onafriq but not in our database.
          // Create it directly as ACTIVE for the provided company.
          this.logger.log(`📥 Auto-importing registered card for account: ${accountId} to company: ${companyId}`);

          const maskedCardNumber = details.l4 ? `**** **** **** ${details.l4}` : `**** **** **** ${contractId || '****'}`;

          const newCard = this.cardRepository.create({
            company: { id: companyId },
            companyId: companyId,
            onafriqAccountId: accountId,
            cardReference: accountId,
            status: CardStatus.ACTIVE,
            maskedCardNumber,
            activatedAt: new Date(),
            printDetails: mapToPrintDetails(details),
            metadata: {
              contractId,
              importedAt: new Date().toISOString(),
              holderProfile: details,
              lastProfileSync: new Date().toISOString()
            }
          });

          card = await this.cardRepository.save(newCard);
          this.logger.log(`✅ Successfully auto-imported card ${card.id} for company ${companyId}`);
        } else if (companyId) {
          this.logger.warn(`⚠️ Skipping auto-import for account ${accountId}: "${companyId}" is not a valid UUID.`);
        } else {
          this.logger.warn(`⚠️ No valid companyId provided for account ${accountId} — auto-import skipped`);
        }

        return details;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logError('getAccountDetails', error, { accountId, companyId, contractId });
        const errorData = error.response?.data;
        throw new BadGatewayException(`Failed to retrieve account details: ${errorData?.detail || errorData?.title || 'Payment provider is not responding.'}`);
      }
    });
  }

  /**
   * Directly import an already registered/active card from Onafriq into the local database.
   * This bypasses the normal "Request -> Approval" flow, occupying the ACTIVE status immediately
   * and assigning it to the provided company.
   */
  async importRegisteredCard(accountId: string, companyId: string, contractId?: string, contract?: string): Promise<OnafriqCard> {
    const cleanAccountId = accountId.trim();
    this.logger.log(`Importing registered card for account: ${cleanAccountId} to company: ${companyId} with contractId: ${contractId}, contract: ${contract}`);

    // 1. Verify card doesn't already exist locally (check both onafriqAccountId and cardReference to avoid UQ errors)
    const existing = await this.cardRepository.findOne({
      where: [
        { onafriqAccountId: cleanAccountId },
        { cardReference: cleanAccountId }
      ]
    });
    if (existing) {
      this.logger.warn(`Card with account ID/reference ${cleanAccountId} already exists. Updating companyId/metadata if changed.`);
      if ((companyId && existing.companyId !== companyId) || contractId || contract) {
        const setClauses = [`"updatedAt" = NOW()`];
        const params: any[] = [existing.id];
        let pIdx = 2;

        if (companyId && existing.companyId !== companyId) {
          setClauses.push(`"companyId" = $${pIdx++}`);
          params.push(companyId);
        }

        if (contractId || contract) {
          const newMetadata = { ...(existing.metadata || {}) };
          if (contractId) newMetadata.contractId = contractId;
          if (contract && contract.trim()) newMetadata.contract = contract.trim();
          setClauses.push(`metadata = $${pIdx++}::jsonb`);
          params.push(JSON.stringify(newMetadata));
        }

        this.logger.debug(`[LIFECYCLE] importRegisteredCard: Saving card ${existing.id} (Ref: ${existing.cardReference}). Current vehicleId: ${existing.vehicleId}`);
        await this.cardRepository.query(
          `UPDATE onafriq_cards SET ${setClauses.join(', ')} WHERE id = $1`,
          params,
        );
        this.logger.log(`Updated existing card ${cleanAccountId}`);
      }
      return this.cardRepository.findOne({ where: { id: existing.id } }) as Promise<OnafriqCard>;
    }

    // 2. Fetch live details from Onafriq DIRECTLY.
    // ⚠️  Do NOT call this.getAccountDetails() here — that method auto-imports the card as a
    //    side-effect (saves a DB row with cardReference = cleanAccountId). We would then crash
    //    on the cardRepository.save() below due to the UNIQUE constraint on cardReference.
    let details: any = {};
    try {
      const headers = await this.getHeaders();
      const response = await firstValueFrom(
        this.httpService.get(
          `${this.apiUrl}/api/v1/accounts/${cleanAccountId}?columnSet=customerData`,
          { headers },
        ),
      );
      details = response.data;
      this.logger.log(`Retrieved Onafriq profile for account ${cleanAccountId}`);
    } catch (err) {
      this.logger.warn(
        `Could not fetch Onafriq profile for ${cleanAccountId} (HTTP ${err.response?.status || 'N/A'}). Importing with minimal data.`
      );
    }

    // We expect details.l4 to contain the last 4 digits if it's a valid card profile
    const maskedCardNumber = details.l4 ? `**** **** **** ${details.l4}` : `**** **** **** ${contractId || '****'}`;

    // 3. Find a user belonging to the company to own this card (Fallback to primary admin)
    const companyUser = await this.userRepository.findOne({
      where: { companyId },
      order: { createdAt: 'ASC' }
    });

    // 4. Heuristic: Check if the card holder name matches a vehicle plate for this company
    const plateCandidate = (details.firstName || details.lastName || '').trim().toUpperCase();
    const vehicle = plateCandidate ? await this.vehicleRepository.findOne({
      where: { plateNumber: plateCandidate, companyId }
    }) : null;

    if (vehicle) {
      this.logger.log(`Auto-pairing imported card ${cleanAccountId} with vehicle ${vehicle.plateNumber}`);
    }

    // 5. Create the local card record seamlessly transitioning directly to ACTIVE
    const newCard = this.cardRepository.create({
      company: { id: companyId },
      companyId: companyId,
      user: companyUser?.id ? { id: companyUser.id } : undefined,
      userId: companyUser?.id || undefined,
      vehicle: vehicle?.id ? { id: vehicle.id } : undefined,
      vehicleId: vehicle?.id || undefined,
      onafriqAccountId: cleanAccountId,
      cardReference: cleanAccountId,
      status: CardStatus.ACTIVE,
      maskedCardNumber,
      activatedAt: new Date(),
      metadata: {
        contractId,
        ...(contract && contract.trim() ? { contract: contract.trim() } : {}),
        importedAt: new Date().toISOString(),
        holderProfile: details,
        lastProfileSync: new Date().toISOString()
      }
    });

    const savedCard = await this.cardRepository.save(newCard);
    this.logger.log(`✅ Successfully imported and activated card ${savedCard.id} for company ${companyId}`);

    // Trigger initial balance sync in the background
    this.getCardBalance(savedCard.onafriqAccountId).catch(e => 
      this.logger.warn(`Failed initial balance sync for imported card ${savedCard.onafriqAccountId}: ${e.message}`)
    );

    return savedCard;
  }

  /**
   * Processes a CSV upload to bulk import cards asynchronously via BullMQ.
   * CSV format should be: accountId, contractId (or similar)
   * The file should have a header row which is skipped.
   */
  async processBulkImport(companyId: string, csvBuffer: Buffer, adminEmail?: string): Promise<{ message: string; rowsDetected: number; jobId?: string }> {
    return new Promise((resolve, reject) => {
      const results: any[] = [];
      const stream = Readable.from(csvBuffer);

      stream
        .pipe(csv({ headers: ['accountId', 'contractId'], skipLines: 1 }))
        .on('data', (data: any) => results.push(data))
        .on('end', async () => {
          if (results.length === 0) {
            return reject(new BadRequestException('CSV file is empty or missing headers'));
          }

          try {
            // Add single batch job to Queue
            const job = await this.bulkImportQueue.add('import_batch', {
              companyId,
              adminEmail,
              rows: results,
            });

            this.logger.log(`[Bulk Import] Enqueued job ${job.id} for ${results.length} rows`);
            resolve({
              message: `Bulk import enqueued. Processing ${results.length} cards.`,
              rowsDetected: results.length,
              jobId: job.id,
            });
          } catch (error) {
            reject(new InternalServerErrorException('Failed to enqueue bulk import job: ' + error.message));
          }
        })
        .on('error', (error: Error) => {
          reject(new BadRequestException('Failed to parse CSV file: ' + error.message));
        });
    });
  }


  /**
   * Fetches the ledger of failed bulk imports for a given company.
   */
  async getFailedBulkImports(companyId: string): Promise<FailedBulkImport[]> {
    return this.failedBulkImportRepository.find({
      where: { companyId },
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Change card PIN via Onafriq API
   */
  async changePin(id: string, data: ChangePinDto): Promise<{ success: boolean }> {
    const accountId = await this.resolveOnafriqAccountId(id);
    return this.withRetry(async () => {
      try {
        this.logger.log(`Changing PIN for account: ${accountId}`);

        const headers = await this.getHeaders();

        const response = await firstValueFrom(
          this.httpService.put(
            `${this.apiUrl}/api/v1/accounts/${accountId}/pin-change`,
            data,
            { headers },
          ),
        );

        return response.data;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        const errorData = error.response?.data as OnafriqErrorResponse;
        this.logger.error('Card PIN change failed:', errorData || error.message);
        throw new BadGatewayException(`PIN change failed: ${errorData?.detail || errorData?.title || 'Payment provider is not responding.'}`);
      }
    });
  }

  /**
   * Retrieve card data (accountId/mobilePhone) via Onafriq API
   */
  async getCardData(data: GetCardDataDto): Promise<CardDataResponse> {
    return this.withRetry(async () => {
      try {
        this.logger.log(`Retrieving card data for PAN: ${data.pan.substring(0, 6)}...`);

        const headers = await this.getHeaders();

        const response = await firstValueFrom(
          this.httpService.post(
            `${this.apiUrl}/api/v1/accounts/get-card-data`,
            data,
            { headers },
          ),
        );

        return response.data;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logError('getCardData', error, { data });
        const errorData = error.response?.data;
        throw new BadGatewayException(`Failed to retrieve card data: ${errorData?.detail || errorData?.title || 'Payment provider is not responding.'}`);
      }
    });
  }

  /**
   * Fetch merchant wallets from the Onafriq Merchantlite API
   * 
   * @param merchantId The unique identifier of the merchant
   * @returns An array of merchant wallets containing walletId, balance, and currency
   */
  async getMerchantWallets(merchantId: string): Promise<MerchantWalletsResponse> {
    return this.withRetry(async () => {
      try {
        this.logger.log(`Fetching merchant wallets for merchant ID: ${merchantId}`);

        const headers = await this.getHeaders();
        const response = await firstValueFrom(
          this.httpService.get(
            `${this.apiUrl}/api/v1/merchants/${merchantId}/wallets`,
            { headers },
          ),
        );

        return response.data;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logError('getMerchantWallets', error, { merchantId });
        const status = error.response?.status;
        const errorData = error.response?.data;
        const errorMessage = errorData?.detail || errorData?.title || error.message;

        if (status === 401) {
          throw new BadGatewayException('Unauthorized: Invalid or expired token.');
        } else if (status === 404) {
          throw new NotFoundException(`Merchant with ID ${merchantId} not found.`);
        }

        throw new InternalServerErrorException(`Failed to retrieve merchant wallets: ${errorMessage}`);
      }
    });
  }

  /**
   * Retrieve sensitive card information (PCI info) via Onafriq API
   */
  async getSensitiveCardInfo(id: string, data: SensitiveCardInfoDto): Promise<SensitiveCardInfoResponse> {
    const accountId = await this.resolveOnafriqAccountId(id);
    return this.withRetry(async () => {
      try {
        this.logger.log(`Retrieving sensitive card info for account: ${accountId}`);

        const headers = await this.getHeaders();

        const response = await firstValueFrom(
          this.httpService.post(
            `${this.apiUrl}/api/v1/accounts/${accountId}/pci-info`,
            {
              Last4Digits: data.last4Digits,
              cardHash: data.cardHash,
            },
            { headers },
          ),
        );

        return response.data;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logError('getSensitiveCardInfo', error, { accountId, data });
        const errorData = error.response?.data;
        throw new BadGatewayException(`Failed to retrieve sensitive card info: ${errorData?.detail || errorData?.title || 'Payment provider is not responding.'}`);
      }
    });
  }

  /**
   * Request a new card (local record only, for admin to later issue)
   */
  async requestCard(companyId: string, printDetails: any, cid?: string, contractId?: string): Promise<OnafriqCard> {
    let vehicleId: string | null = null;
    let userId: string | null = null;

    // Try to auto-link vehicle if plateNumber is provided in printDetails
    if (printDetails?.plateNumber) {
      const vehicle = await this.vehicleRepository.findOne({
        where: { plateNumber: printDetails.plateNumber },
      });

      if (vehicle) {
        this.logger.log(`Auto-linking vehicle ${vehicle.id} to new card request for plate ${printDetails.plateNumber}`);
        vehicleId = vehicle.id;
        userId = vehicle.userId;
      }
    }

    const metadata: any = {};
    if (contractId) {
      metadata.contractId = contractId;
    }

    const card = this.cardRepository.create({
      company: companyId ? { id: companyId } : undefined,
      companyId: companyId || undefined,
      vehicle: vehicleId ? { id: vehicleId } : undefined,
      vehicleId: vehicleId || undefined,
      user: userId ? { id: userId } : undefined,
      userId: userId || undefined,
      status: CardStatus.REQUESTED,
      printDetails: printDetails || {},
      onafriqAccountId: cid || undefined,
      metadata
    });

    return this.cardRepository.save(card);
  }

  /**
   * Issue a new card via Onafriq API (Admin triggered)
   */
  async issueNewCard(cardId: string, accountId?: string, contractId?: string): Promise<OnafriqCard> {
    const card = await this.cardRepository.findOne({ where: { id: cardId } });
    if (!card) throw new NotFoundException('Card request not found');

    return this.withRetry(async () => {
      this.logger.log(`Issuing new card for card request: ${cardId} - accountId: ${accountId} - contractId: ${contractId}`);

      if (!card.printDetails || Object.keys(card.printDetails).length === 0) {
        throw new BadRequestException('Card record has no printDetails - cannot issue card without cardholder data');
      }

      // Map print details to full GTP registration payload
      // If card already has an onafriqAccountId, we pass it down to the payload
      const accountIdNum = card.onafriqAccountId ? parseInt(card.onafriqAccountId, 10) : null;
      const registrationPayload = this.mapPrintDetailsToOnafriqPayload(accountIdNum, card.printDetails);

      // In a real scenario, we might pass company details or a specific user ID if Onafriq requires it
      const payload: any = {
        ...registrationPayload,
        companyId: card.companyId
      };
      if (accountId) payload.accountId = accountId;
      if (contractId) payload.contractId = contractId;

      try {
        const url = `${this.apiUrl}/api/v1/accounts/instant`;
        this.logger.log(`Calling Onafriq Issue Card (Create Account) URL: ${url}`);
        this.logger.debug(`Issue Card Payload: ${JSON.stringify(payload, null, 2)}`);

        const headers = await this.getHeaders();

        const response = await firstValueFrom(
          this.httpService.post(
            url,
            payload,
            { headers },
          ),
        );

        const responseData = response.data;
        this.logger.log(`Onafriq Card Issuance Success Response: ${JSON.stringify(responseData, null, 2)}`);

        // Update local record with Onafriq account ID and other info
        const accountIdFromResponse = (responseData.registrationAccountId || responseData.accountId)?.toString();

        const newMetadata: any = {
          ...(card.metadata || {}),
          issuanceResponse: responseData,
          issuedAt: new Date().toISOString(),
        };
        if (accountId) newMetadata.accountId = accountId;
        if (contractId) newMetadata.contractId = contractId;

        await this.cardRepository.update(card.id, {
          onafriqAccountId: accountIdFromResponse,
          cardReference: accountIdFromResponse,
          ...(responseData.registrationLast4Digits ? { maskedCardNumber: `**** **** **** ${responseData.registrationLast4Digits}` } : {}),
          status: CardStatus.ACTIVE,
          activatedAt: new Date(),
          metadata: newMetadata as any,
        });

        this.logger.log(`Successfully issued card ${cardId}. Onafriq Account ID: ${accountIdFromResponse}`);
        
        // Trigger initial balance sync in the background
        if (accountIdFromResponse) {
          this.getCardBalance(accountIdFromResponse).catch(e => 
            this.logger.warn(`Failed initial balance sync for newly issued card ${accountIdFromResponse}: ${e.message}`)
          );
        }

        return this.cardRepository.findOne({ where: { id: cardId } }) as Promise<OnafriqCard>;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        
        // Log the actual payload that failed for easier debugging
        const errorData = error.response?.data;
        this.logger.error(`❌ Card issuance failed for card ${cardId}. Payload: ${JSON.stringify(payload)}`);
        this.logError('issueNewCard', error, { cardId, accountId, contractId, response: errorData });
        
        throw new BadGatewayException(
          `Card issuance failed: ${errorData?.detail || errorData?.title || 'Payment provider error.'}`
        );
      }
    });
  }

  /**
   * Manually index an existing Onafriq account/card into the system.
   * Useful for migration or manual recovery.
   */
  async indexExistingCard(companyId: string, accountId: string, cardRef?: string): Promise<OnafriqCard> {
    const existing = await this.cardRepository.findOne({ where: { onafriqAccountId: accountId } });
    if (existing) return existing;

    const card = this.cardRepository.create({
      company: companyId ? { id: companyId } : undefined,
      companyId: companyId || undefined,
      onafriqAccountId: accountId,
      cardReference: cardRef || `MIG-${accountId}`,
      status: CardStatus.ACTIVE,
      metadata: { indexedAt: new Date().toISOString() }
    });

    return this.cardRepository.save(card);
  }

  /**
   * Check card status from Onafriq API
   */
  async checkCardStatus(cardRef: string): Promise<CardStatusResponse> {
    return this.withRetry(async () => {
      try {
        this.logger.log(`Checking status for card: ${cardRef}`);

        const response = await firstValueFrom(
          this.httpService.get(`${this.apiUrl}/api/v1/cards/${cardRef}/status`, {
            headers: await this.getHeaders(),
          }),
        );

        const statusData = response.data;

        // Update local database
        const card = await this.cardRepository.findOne({
          where: { cardReference: cardRef },
        });

        if (card) {
          const updatedMeta = { ...card.metadata, ...statusData.metadata };
          const newStatus = statusData.status;
          this.logger.debug(`[LIFECYCLE] checkCardStatus: Updating status for card ${card.id} (Ref: ${card.cardReference}). vehicleId NOT touched.`);
          // ⚠️  Use targeted update — only status and metadata change here.
          await this.cardRepository.update(card.id, { status: newStatus, metadata: updatedMeta });
        }

        return {
          cardReference: cardRef,
          status: statusData.status,
          maskedCardNumber: statusData.maskedCardNumber,
          expiryDate: statusData.expiryDate,
          metadata: statusData.metadata,
        };
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logError('checkCardStatus', error, { cardRef });
        throw new BadGatewayException('Failed to check card status. The payment provider is not responding.');
      }
    });
  }

  /**
   * Get card usage/transactions from Onafriq API
   */
  async getCardUsage(cardRef: string): Promise<Transaction[]> {
    try {
      this.logger.log(`Fetching card usage for: ${cardRef}`);

      // We use getTransactionHistory to automatically resolve internal UUIDs
      // and hit the correct /accounts/{accountId}/transactions endpoint
      const response = await this.getTransactionHistory(cardRef, {} as any);
      const transactions = response.transactionActivities || [];

      // Transform Onafriq transactions to our Transaction format
      return transactions.map((tx: any) => {
        const watDateTime = convertOnafriqToWat(
          tx.transactionDate,
          tx.transactionTimeHH24,
          tx.transactionTime,
        );
        return {
          id: tx.transactionId?.toString() || Date.now().toString(),
          userId: null, // Will be set by caller
          amount: tx.baseAmount || tx.totalAmount || 0,
          currency: 'NGN',
          type: TransactionType.CARD_SPEND,
          status: TransactionStatus.COMPLETED, // History items are usually complete
          reference: tx.extendedInformation?.externalReferenceNumber || `TXN-${tx.transactionId}`,
          description: `${tx.extendedInformation?.merchantName || tx.transactionDesc || 'Card Transaction'}`,
          transactionDate: watDateTime?.transactionDate || tx.transactionDate,
          transactionTime: watDateTime?.transactionTime || tx.transactionTimeHH24 || tx.transactionTime,
          metadata: {
            merchantName: tx.extendedInformation?.merchantName,
            merchantCategory: tx.extendedInformation?.mccCode,
            merchantCity: tx.extendedInformation?.merchantCity,
            fee: tx.fee,
            runningBalance: tx.runningBalance,
          },
          createdAt: watDateTime ? watDateTime.utcDate.toISOString() : new Date(),
        };
      }) as any;
    } catch (error) {
      this.logError('getCardUsage', error, { cardRef });
      return []; // Return empty array on failure
    }
  }

  /**
   * Get card usage for a specific vehicle
   */
  async getCardUsageForVehicle(vehicleId: string): Promise<Transaction[]> {
    const cards = await this.cardRepository.find({
      where: { vehicleId },
    });

    if (cards.length === 0) {
      return [];
    }

    // Combine transactions for all cards linked to this vehicle
    const allTransactions = await Promise.all(
      cards.filter(c => !!c.cardReference).map(card => this.getCardUsage(card.cardReference))
    );

    const transactions = allTransactions.flat();

    // Set metadata for all transactions
    return transactions.map(tx => ({ ...tx, metadata: { ...tx.metadata, vehicleId } }));
  }

  /**
   * Update card status (lock/unlock)
   */
  async updateCardStatus(cardRef: string, action: 'LOCK' | 'UNLOCK'): Promise<any> {
    return this.withRetry(async () => {
      try {
        this.logger.log(`Updating card status: ${cardRef} - ${action}`);

        const response = await firstValueFrom(
          this.httpService.patch(
            `${this.apiUrl}/api/v1/cards/${cardRef}/status`,
            { action },
            { headers: await this.getHeaders() },
          ),
        );

        // Update local database
        const card = await this.cardRepository.findOne({
          where: { cardReference: cardRef },
        });

        if (card) {
          const newStatus = action === 'LOCK' ? CardStatus.LOCKED : CardStatus.ACTIVE;
          const extraFields: Partial<OnafriqCard> = { status: newStatus };
          if (action === 'UNLOCK') {
            extraFields.activatedAt = new Date();
          }
          this.logger.debug(`[LIFECYCLE] updateCardStatus: Updating status for card ${card.id} (Ref: ${card.cardReference}). vehicleId NOT touched.`);
          // ⚠️  Use targeted update — only status/activatedAt change here.
          await this.cardRepository.update(card.id, extraFields);
        }

        return response.data;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logError('updateCardStatus', error, { cardRef, action });
        throw new BadGatewayException('Failed to update card status. The payment provider is not responding.');
      }
    });
  }

  /**
   * Get card by vehicle ID
   */
  async getCardByVehicleId(vehicleId: string): Promise<OnafriqCard> {
    const card = await this.cardRepository.findOne({
      where: { vehicleId },
      order: { createdAt: 'DESC' }
    });

    if (!card) {
      throw new NotFoundException('No card found for this vehicle');
    }

    return card;
  }

  /**
   * Activate a card
   */
  async activateCard(vehicleId: string): Promise<OnafriqCard> {
    const card = await this.getCardByVehicleId(vehicleId);

    if (card.status === CardStatus.ACTIVE) {
      return card;
    }

    // Call Onafriq API to activate
    await this.updateCardStatus(card.cardReference, 'UNLOCK');

    this.logger.debug(`[LIFECYCLE] activateCard: Updating status for card ${card.id} (Ref: ${card.cardReference}). vehicleId NOT touched.`);
    await this.cardRepository.update(card.id, {
      status: CardStatus.ACTIVE,
      activatedAt: new Date(),
    });
    return this.cardRepository.findOne({ where: { id: card.id } }) as Promise<OnafriqCard>;
  }

  /**
   * Get all requested cards
   */
  async getRequestedCards(): Promise<OnafriqCard[]> {
    return this.cardRepository.find({
      where: { status: CardStatus.REQUESTED },
      relations: ['company'],
      order: { createdAt: 'DESC' },
    });
  }

  /**
   * Get unassigned cards for a company
   */
  async getUnassignedCards(companyId: string): Promise<OnafriqCard[]> {
    return this.cardRepository.createQueryBuilder('card')
      .where('card.companyId = :companyId', { companyId })
      .andWhere('card.vehicleId IS NULL')
      .andWhere('card.status != :requestedStatus', { requestedStatus: CardStatus.REQUESTED })
      .orderBy('card.createdAt', 'DESC')
      .getMany();
  }

  /**
   * Admin: Update a card record (reassign company, change status, unassign vehicle)
   */
  async updateCardAdmin(
    cardId: string,
    updates: {
      companyId?: string;
      status?: CardStatus;
      vehicleId?: string | null;
      contractId?: string | null;
      contract?: string | null;
    },
  ): Promise<OnafriqCard> {
    const card = await this.cardRepository.findOne({ where: { id: cardId } });
    if (!card) {
      throw new NotFoundException(`Card with id ${cardId} not found`);
    }

    // Apply the updates via raw query to bypass the insert:false/update:false column decorators
    const setClauses: string[] = [];
    const params: any[] = [];
    let paramIdx = 1;

    if (updates.companyId !== undefined) {
      setClauses.push(`"companyId" = $${paramIdx++}`);
      params.push(updates.companyId);
    }

    if (updates.status !== undefined) {
      setClauses.push(`status = $${paramIdx++}`);
      params.push(updates.status);
    }

    if (updates.vehicleId !== undefined) {
      setClauses.push(`"vehicleId" = $${paramIdx++}`);
      params.push(updates.vehicleId || null);
    }

    if (updates.contractId !== undefined || updates.contract !== undefined) {
      const nextMeta = { ...(card.metadata || {}) };
      if (updates.contractId !== undefined) {
        if (updates.contractId && updates.contractId.trim()) {
          nextMeta.contractId = updates.contractId.trim();
        } else {
          delete nextMeta.contractId;
        }
      }
      if (updates.contract !== undefined) {
        if (updates.contract && updates.contract.trim()) {
          nextMeta.contract = updates.contract.trim();
        } else {
          delete nextMeta.contract;
        }
      }
      setClauses.push(`metadata = $${paramIdx++}::jsonb`);
      params.push(JSON.stringify(nextMeta));
    }

    if (setClauses.length === 0) {
      return card; // Nothing to update
    }

    setClauses.push(`"updatedAt" = NOW()`);
    params.push(cardId);
    await this.cardRepository.query(
      `UPDATE onafriq_cards SET ${setClauses.join(', ')} WHERE id = $${paramIdx}`,
      params,
    );

    return this.cardRepository.findOne({ where: { id: cardId } });
  }

  /**
   * Admin: Permanently delete a card record.
   * Cleans up foreign key references (e.g., fuel_transactions) and removes the card entity.
   */
  async deleteCard(cardIdOrReference: string): Promise<{ success: boolean; message: string; id: string }> {
    let card: OnafriqCard | null = null;
    const isUUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(cardIdOrReference);

    if (isUUID) {
      card = await this.cardRepository.findOne({ where: { id: cardIdOrReference } });
    }
    if (!card) {
      card = await this.cardRepository.findOne({ where: { cardReference: cardIdOrReference } });
    }

    if (!card) {
      throw new NotFoundException(`Card with ID or reference '${cardIdOrReference}' not found`);
    }

    this.logger.warn(`[LIFECYCLE] Admin deleteCard: Deleting card ${card.id} (Ref: ${card.cardReference}). Previous vehicleId: ${card.vehicleId}`);

    // Decouple any fuel_transactions referencing this card to satisfy foreign key constraints
    await this.fuelTransactionRepository.update({ cardId: card.id }, { cardId: null });

    // Delete the card record
    await this.cardRepository.delete(card.id);

    return {
      success: true,
      message: `Card ${card.maskedCardNumber || card.cardReference || card.id} was deleted successfully`,
      id: card.id,
    };
  }



  /**
   * Get all cards for a company
   */
  async getCardsByCompanyId(companyId: string): Promise<any[]> {
    const cards = await this.cardRepository.createQueryBuilder('card')
      .leftJoinAndSelect('card.vehicle', 'vehicle')
      .leftJoinAndSelect('card.company', 'company')
      .where('card.companyId = :companyId', { companyId })
      .orderBy('card.createdAt', 'DESC')
      .getMany();

    if (cards.length === 0) return cards;

    // Compute real today's card_spend per onafriqAccountId and vehicleId (in Africa/Lagos timezone)
    const todayRows: Array<{ onafriqAccountId: string | null; vehicleId: string | null; total: string }> =
      await this.transactionRepository.query(
        `
        SELECT t."onafriqAccountId", t."vehicleId", COALESCE(SUM(ABS(t.amount)), 0) AS total
        FROM transactions t
        INNER JOIN users u ON u.id = t."userId"::uuid
        WHERE u."companyId" = $1
          AND t.type = 'card_spend'
          AND t.status = 'completed'
          AND COALESCE(t."transactionDate", (t."createdAt" AT TIME ZONE 'Africa/Lagos')::date) = (NOW() AT TIME ZONE 'Africa/Lagos')::date
        GROUP BY t."onafriqAccountId", t."vehicleId"
        `,
        [companyId],
      );

    const spendByAccount = new Map<string, number>();
    const spendByVehicle = new Map<string, number>();
    for (const row of todayRows) {
      const amt = parseFloat(row.total) || 0;
      if (row.onafriqAccountId) {
        spendByAccount.set(row.onafriqAccountId, (spendByAccount.get(row.onafriqAccountId) || 0) + amt);
      }
      if (row.vehicleId) {
        spendByVehicle.set(row.vehicleId, (spendByVehicle.get(row.vehicleId) || 0) + amt);
      }
    }

    return cards.map((card) => {
      const usedToday =
        (card.onafriqAccountId && spendByAccount.get(card.onafriqAccountId)) ||
        (card.vehicleId && spendByVehicle.get(card.vehicleId)) ||
        0;
      return {
        ...card,
        usedToday: Number(usedToday.toFixed(2)),
      };
    });
  }

  /**
   * Get all card records from the database
   */
  async getAllCards(): Promise<any[]> {
    const cards = await this.cardRepository.find({
      relations: ['company', 'user', 'user.wallet', 'vehicle'],
      order: { createdAt: 'DESC' },
    });

    return cards.map(card => {
      let rawBalance = 0;
      if (card.metadata && card.metadata.balance != null) {
        rawBalance = Number(card.metadata.balance);
      } else if (card.user && card.user.wallet) {
        rawBalance = Number(card.user.wallet.balance);
      }

      // Format balance safely
      const balance = `₦${Number(rawBalance).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

      // Attempt to extract limit from metadata if it exists
      const dailyLimit = card.metadata && card.metadata.dailyLimit
        ? `₦${Number(card.metadata.dailyLimit).toLocaleString()}`
        : 'N/A';

      return {
        ...card,
        balance,
        dailyLimit
      };
    });
  }

  /**
   * Repair existing card records that have onafriqAccountId but missing cardReference.
   * This is a one-time fix for existing data.
   */
  async repairMissingCardReferences(): Promise<{ updated: number }> {
    const cards = await this.cardRepository.find({
      where: {
        cardReference: IsNull(),
        onafriqAccountId: Not(IsNull()),
      },
    });

    this.logger.log(`Found ${cards.length} cards with missing cardReference to repair.`);

    let updatedCount = 0;
    for (const card of cards) {
      this.logger.debug(`[LIFECYCLE] repairMissingCardReferences: Updating cardReference for card ${card.id} to ${card.onafriqAccountId}. vehicleId NOT touched.`);
      await this.cardRepository.update(card.id, {
        cardReference: card.onafriqAccountId,
      });
      updatedCount++;
    }

    if (updatedCount > 0) {
      this.logger.log(`Successfully repaired ${updatedCount} card references.`);
    }

    return { updated: updatedCount };
  }

  /**
   * Get card usage history by reference from Onafriq
   */
  async getCardUsageByReference(cardRef: string): Promise<TransactionHistoryResponse[]> {
    return this.withRetry(async () => {
      try {
        const response = await firstValueFrom(
          this.httpService.get(
            `${this.apiUrl}/api/v1/cards/${cardRef}/transactions`,
            { headers: await this.getHeaders() },
          ),
        );
        return response.data;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logger.error(`Failed to fetch card usage for ${cardRef}:`, error.message);
        return [];
      }
    });
  }

  /**
   * Initiate a wallet top-up via Onafriq
   */
  async initiateTopUp(userId: string, amount: number, currency: string = 'NGN'): Promise<any> {
    return this.withRetry(async () => {
      try {
        this.logger.log(`Initiating top-up for user ${userId}: ${amount} ${currency}`);

        const response = await firstValueFrom(
          this.httpService.post(
            `${this.apiUrl}/payments/top-up`,
            { userId, amount, currency },
            { headers: await this.getHeaders() },
          ),
        );

        return response.data;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        this.logger.error(`Top-up initiation failed for user ${userId}:`, error.message);
        throw new Error(`Failed to initiate top-up: ${error.message}`);
      }
    });
  }

  /**
   * Load funds onto a fuel card from wallet.
   * Uses the account-based `/accounts/{accountId}/transactions` endpoint with
   * transferType='WalletToCard', which is the correct mechanism for this Onafriq program.
   */
  async loadCard(userId: string, accountId: string, amount: number, cardDetails?: { last4Digits?: string; mobilePhoneNumber?: string; }): Promise<any> {
    return this.withRetry(async () => {
      try {
        this.logger.log(`Loading card for account ${accountId} (user ${userId}): ${amount}`);

        // Build a reference memo matching Onafriq regex: ^[a-zA-Z0-9\s\/ .:]{1,100}$
        const now = new Date();
        const datePart = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
        const timePart = `${String(now.getHours()).padStart(2, '0')}${String(now.getMinutes()).padStart(2, '0')}`;
        const referenceMemo = `Card Load ${datePart} ${timePart}`;

        // Sanitize mobilePhoneNumber to digits only, 10-18 chars: ^[0-9]{10,18}$
        const rawPhone = cardDetails?.mobilePhoneNumber || '';
        const sanitizedPhone = rawPhone.replace(/\D/g, '').slice(0, 18);
        const phone = sanitizedPhone.length >= 10 ? sanitizedPhone : '00000000000'; // fallback if unset

        const payload = {
          transferType: 'WalletToCard',
          transferAmount: amount,
          currencyCode: 'NGN',
          referenceMemo,
          mobilePhoneNumber: phone,
          last4Digits: cardDetails?.last4Digits || '',
          transactionIdAccount: 'ToCardAccount',
        };

        const headers = await this.getHeaders();

        const response = await firstValueFrom(
          this.httpService.post(
            `${this.apiUrl}/api/v1/accounts/${accountId}/transactions`,
            payload,
            { headers },
          ),
        );

        this.logger.log(`Card load successful for account ${accountId}. TransactionId: ${response.data?.transactionId}`);

        // Update Card metadata with new balance immediately
        const card = await this.cardRepository.findOne({ where: { onafriqAccountId: accountId } });
        if (card && response.data?.newBalance != null) {
          const updatedMetadata = {
            ...(card.metadata || {}),
            balance: response.data.newBalance.toString(),
            lastBalanceSync: new Date().toISOString(),
          };
          this.logger.debug(`[LIFECYCLE] loadCard: Updating metadata for card ${card.id} (Ref: ${card.cardReference}). vehicleId NOT touched.`);
          // ⚠️  Use targeted update — only metadata changes here, never vehicleId.
          await this.cardRepository.update(card.id, { metadata: updatedMetadata as any });
          this.logger.log(`Updated balance for card ${card.cardReference} after load: ${response.data.newBalance}`);
        }

        return {
          transactionId: response.data?.transactionId,
          newBalance: response.data?.newBalance,
          reference: `LOAD-${response.data?.transactionId || Date.now()}`,
        };
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        const errorData = error.response?.data as OnafriqErrorResponse;
        this.logger.error(`Card load failed for account ${accountId}:`, errorData || error.message);
        throw new BadGatewayException(`Failed to load card: ${errorData?.detail || errorData?.title || 'Payment provider is not responding.'}`);
      }
    });
  }

  /**
   * Initiate a withdrawal to a bank account via Onafriq
   */
  async initiateWithdrawal(userId: string, amount: number, bankDetails: any): Promise<any> {
    return this.withRetry(async () => {
      try {
        this.logger.log(`Initiating withdrawal for user ${userId}: ${amount}`);

        const response = await firstValueFrom(
          this.httpService.post(
            `${this.apiUrl}/payments/withdraw`,
            { userId, amount, ...bankDetails },
            { headers: await this.getHeaders() },
          ),
        );

        return response.data;
      } catch (error) {
        if (error.response?.status === 401 || this.isTransientNetworkError(error)) throw error;
        const errorData = error.response?.data as OnafriqErrorResponse;
        this.logger.error(`Withdrawal initiation failed for user ${userId}:`, errorData || error.message);
        throw new BadGatewayException(`Failed to initiate withdrawal: ${errorData?.detail || errorData?.title || 'Payment provider is not responding.'}`);
      }
    });
  }
  /**
   * Process an incoming Onafriq Transaction Webhook
   *
   * - Identifies the card and its linked vehicle/user
   * - Records the transaction in the database
   * - Updates the linked company wallet balance (credit or debit)
   */
  async processWebhookTransaction(payload: TransactionWebhookDto): Promise<void> {
    this.logger.log(`Processing webhook transaction: txId=${payload.transactionId}, type=${payload.creditOrDebit}`);

    // 1. Identification: Card, Vehicle, User
    const card = await this.cardRepository.findOne({
      where: { maskedCardNumber: payload.lastFourDigits ? `**** **** **** ${payload.lastFourDigits}` : undefined },
      relations: ['vehicle', 'company'],
    });

    const isDebit = payload.creditOrDebit === 'D';
    const txName = payload.transactionName?.toLowerCase() || '';
    const isTransfer = txName.includes('transfer') || txName.includes('load');
    const amount = payload.baseAmount;
    const onafriqTxId = payload.transactionId.toString();
    const watDateTime = convertOnafriqToWat(
      payload.transactionDate,
      payload.transactionTimeHH24,
      payload.transactionTime,
    );

    // Default Categorization
    let transactionType = isDebit ? TransactionType.CARD_SPEND : TransactionType.CARD_LOAD;
    if (isTransfer) transactionType = TransactionType.CARD_LOAD;

    // --- RECOGNITION: Linked User Resolve ---
    let userId: string | null = null;
    if (card?.companyId) {
      const companyUser = await this.userRepository.findOne({
        where: { companyId: card.companyId },
        order: { createdAt: 'ASC' },
      });
      userId = companyUser?.id || null;
    }

    // --- ENHANCEMENT: Jimi Telemetry & Audit (Spends Only) ---
    let mileageAtTx = null;
    let latAtTx = null;
    let lngAtTx = null;
    let isLegitimate = true;
    let verificationNotes = 'Verified: No vehicle linked.';

    if (transactionType === TransactionType.CARD_SPEND) {
      const vehicleId = card?.vehicleId;
      if (vehicleId) {
        try {
          const vehicle = await this.vehicleRepository.findOne({ where: { id: vehicleId } });
          if (vehicle) {
            let obdData: any[] = [];
            if (vehicle.imei) {
              this.logger.log(`🔍 Webhook Audit: Fetching real-time Jimi data for vehicle ${vehicle.plateNumber} (IMEI: ${vehicle.imei})`);
              const [locationData, obdRes] = await Promise.all([
                this.jimiClient.getLocation(vehicle.imei).catch(() => []),
                this.jimiClient.getObdData(vehicle.imei).catch(() => []),
              ]);
              obdData = Array.isArray(obdRes) ? obdRes : [];

              if (locationData && Array.isArray(locationData) && locationData.length > 0) {
                latAtTx = parseFloat(locationData[0].lat);
                lngAtTx = parseFloat(locationData[0].lng);
                vehicle.lastLatitude = latAtTx;
                vehicle.lastLongitude = lngAtTx;
                vehicle.lastLocationUpdate = new Date();
                this.logger.debug(`📍 Recorded vehicle location during spend: ${latAtTx}, ${lngAtTx}`);
              }

              if (obdData.length > 0) {
                const obd = obdData[0];
                const rawDeviceMileage = obd.odometerReading != null
                  ? parseFloat(obd.odometerReading)
                  : (obd.totalMileage != null ? parseFloat(obd.totalMileage) / 1000 : null);

                if (rawDeviceMileage != null && !isNaN(rawDeviceMileage)) {
                  this.logger.debug(`📊 Recorded vehicle odometer during spend: ${rawDeviceMileage} km`);
                  if (vehicle.initialDeviceMileage === null || vehicle.initialDeviceMileage === undefined) {
                    vehicle.initialDeviceMileage = rawDeviceMileage;
                    this.logger.log(`🏁 Initialized odometer baseline for vehicle ${vehicle.plateNumber}: ${rawDeviceMileage} km`);
                  }
                  const mileageOffset = rawDeviceMileage - (vehicle.initialDeviceMileage || 0);
                  mileageAtTx = (vehicle.baseOdometer || 0) + mileageOffset;
                  vehicle.currentMileage = mileageAtTx;
                }
              }
            }

            const existingTx = await this.transactionRepository.findOne({
              where: { onafriqTransactionId: onafriqTxId },
              select: ['id'],
            });
            await this.applyFuelUpdateOnSpend(
              vehicle,
              obdData[0],
              Math.abs(Number(amount || 0)),
              !existingTx,
              'Card Webhook Top-Up',
              watDateTime?.utcDate,
            );

            await this.vehicleRepository.save(vehicle).catch(err =>
              this.logger.error(`❌ Failed to update real-time vehicle status: ${err.message}`)
            );
            if (vehicle.companyId && this.cacheManager) {
              await this.cacheManager.del(`fleet_summary_${vehicle.companyId}`).catch(() => {});
            }

            // --- Robust Fuel Theft & Fraud Detection ---
            const txRecord = existingTx
              ? await this.transactionRepository.findOne({ where: { onafriqTransactionId: onafriqTxId } })
              : null;
            const txToVerify = txRecord || this.transactionRepository.create({
              userId,
              vehicleId: card?.vehicleId || null,
              onafriqAccountId: card?.onafriqAccountId || payload.customerId?.toString(),
              onafriqTransactionId: onafriqTxId,
              amount,
              currency: payload.currencyCode || 'NGN',
              type: transactionType,
              status: TransactionStatus.COMPLETED,
              reference: onafriqTxId,
              description: payload.transactionName,
              transactionDate: watDateTime?.transactionDate || payload.transactionDate,
              transactionTime: watDateTime?.transactionTime || payload.transactionTimeHH24 || payload.transactionTime,
              merchantName: payload.merchantCity || 'N/A',
              totalAmount: payload.totalAmount || amount,
              fee: payload.fees || 0,
              runningBalance: payload.runningBalance || 0,
              metadata: {
                onafriqData: payload,
              },
            });

            const verification = await this.fuelFraudService.verifyTransaction(txToVerify, vehicle);
            isLegitimate = verification.isLegitimate;
            verificationNotes = verification.reason;

            if (!isLegitimate) {
              this.logger.warn(`🚩 THEFT / FRAUD ALERT: ${verificationNotes}`);
            } else {
              this.logger.log(`✅ Transaction verified: ${verificationNotes}`);
            }
          }
        } catch (jimiErr) {
          this.logger.error(`❌ Failed to fetch real-time Jimi data during webhook for vehicle ${card?.vehicleId}: ${jimiErr.message}`);
          verificationNotes = `Error verifying: ${jimiErr.message}`;
        }
      }

      // Record in fuel_transaction audit table
      await this.fuelTransactionRepository.upsert({
        onafriqTransactionId: onafriqTxId,
        webhookType: 'transaction',
        rawPayload: payload as any,
        latitudeAtTransaction: latAtTx,
        longitudeAtTransaction: lngAtTx,
        mileageAtTransaction: mileageAtTx,
        isLegitimate,
        verificationNotes,
      }, ['onafriqTransactionId']).catch(err =>
        this.logger.error(`Failed to save fuel transaction audit log: ${err.message}`)
      );
    }

    // Record the actual transaction record (always)
    if (userId) {
      await this.transactionRepository.upsert(
        this.transactionRepository.create({
          userId,
          vehicleId: card?.vehicleId || null,
          onafriqAccountId: card?.onafriqAccountId || payload.customerId?.toString(),
          onafriqTransactionId: onafriqTxId,
          amount,
          currency: payload.currencyCode || 'NGN',
          type: transactionType,
          status: TransactionStatus.COMPLETED,
          reference: onafriqTxId,
          description: payload.transactionName,
          transactionDate: watDateTime?.transactionDate || payload.transactionDate,
          transactionTime: watDateTime?.transactionTime || payload.transactionTimeHH24 || payload.transactionTime,
          merchantName: payload.merchantCity || 'N/A',
          totalAmount: payload.totalAmount || amount,
          fee: payload.fees || 0,
          runningBalance: payload.runningBalance || 0,
          metadata: {
            onafriqData: payload,
            verification: { isLegitimate, reason: verificationNotes }
          },
        }),
        ['onafriqTransactionId']
      );

      // Wallet Sync Logic
      if (transactionType !== TransactionType.CARD_SPEND && transactionType !== TransactionType.CARD_LOAD) {
        const wallet = await this.walletRepository.findOne({ where: { userId } });
        if (wallet) {
          const currentBalance = Number(wallet.balance);
          wallet.balance = isDebit ? Math.max(0, currentBalance - amount) : currentBalance + amount;
          await this.walletRepository.save(wallet);
          this.logger.log(`Wallet updated for userId=${userId}: ${isDebit ? '-' : '+'}${amount} ${payload.currencyCode}.`);
        }
      } else {
        this.logger.log(`Skipping wallet update for ${transactionType} txId=${onafriqTxId} (already handled or prepaid).`);
      }
    } else {
      this.logger.warn(`Could not identify user for webhook txId=${payload.transactionId}. Transaction recording skipped.`);
    }
  }

  private fuelPriceCache = new Map<string, { price: number; loadedAt: number }>();

  /**
   * Resolves regional PMS fuel price (NGN/L) from regional_fuel_prices with a 5-min cache,
   * falling back to National Default or 1350 when unavailable.
   */
  private async resolveFuelUnitPrice(region?: string | null): Promise<number> {
    const key = (region || 'DEFAULT').trim().toUpperCase();
    const cached = this.fuelPriceCache.get(key);
    if (cached && Date.now() - cached.loadedAt < 5 * 60 * 1000) {
      return cached.price;
    }

    let resolved = 1350;
    try {
      const normalized = (region || '').split('/')[0].trim();
      const rows: Array<{ pricePerLitre: string | number }> = normalized
        ? await this.vehicleRepository.manager.query(
            `SELECT "pricePerLitre" FROM regional_fuel_prices
             WHERE "fuelType" = 'PMS' AND (state ILIKE $1 OR city ILIKE $1 OR state ILIKE 'National%')
             ORDER BY CASE WHEN state ILIKE $1 OR city ILIKE $1 THEN 0 ELSE 1 END, "updatedAt" DESC
             LIMIT 1`,
            [`%${normalized}%`],
          )
        : await this.vehicleRepository.manager.query(
            `SELECT "pricePerLitre" FROM regional_fuel_prices
             WHERE "fuelType" = 'PMS' AND (state ILIKE 'National%' OR state ILIKE 'Lagos%')
             ORDER BY CASE WHEN state ILIKE 'National%' THEN 0 ELSE 1 END, "updatedAt" DESC
             LIMIT 1`,
          );

      const candidate = Number(rows?.[0]?.pricePerLitre);
      if (!Number.isNaN(candidate) && candidate > 200) {
        resolved = candidate;
      }
    } catch (err: any) {
      this.logger.debug(`Regional price lookup fallback to 1350: ${err?.message}`);
    }

    this.fuelPriceCache.set(key, { price: resolved, loadedAt: Date.now() });
    return resolved;
  }

  /**
   * Shared fuel level updater on card spend: applies OBD fuel sensor reading if
   * vehicle uses hardware tracking, otherwise credits virtual tank top-up once per tx.
   */
  async applyFuelUpdateOnSpend(
    vehicle: Vehicle,
    obd0: any,
    spendAmountNgn: number,
    isNewTx: boolean,
    sourceLabel: string,
    eventTimestamp?: Date,
  ): Promise<void> {
    const hwFuelRaw = obd0
      ? (obd0.remainingFuelPercentage ?? obd0.remaining_fuel_percentage ?? obd0.oilPercent ?? obd0.oil_percent ?? obd0.fuelPercent ?? obd0.fuelLevel ?? obd0.fuel_level)
      : undefined;

    if (!vehicle.useVirtualFuelTracking && hwFuelRaw !== undefined && hwFuelRaw !== null && !isNaN(parseFloat(hwFuelRaw))) {
      const parsedFuel = parseFloat(hwFuelRaw);
      if (parsedFuel >= 0 && parsedFuel <= 100) {
        vehicle.fuelLevel = parsedFuel;
        vehicle.remainingFuelPercentage = parsedFuel;
        if (vehicle.tankCapacity) {
          vehicle.remainingFuel = (parsedFuel / 100) * vehicle.tankCapacity;
        }
        this.logger.debug(`⛽ Real-time fuel level at spend for ${vehicle.plateNumber}: ${parsedFuel}%`);
      }
      return;
    }

    if (!isNewTx || !vehicle.useVirtualFuelTracking) return;

    const capacity = vehicle.tankCapacity && Number(vehicle.tankCapacity) > 0 ? Number(vehicle.tankCapacity) : 70;
    const nowMs = Date.now();
    const logTs =
      eventTimestamp && !isNaN(eventTimestamp.getTime()) && eventTimestamp.getTime() <= nowMs + 60_000
        ? eventTimestamp
        : new Date(nowMs);

    // Resolve the vehicle's actual GPS location at the transaction time first so we can match an approved filling station's verified pump price
    let topUpMileage = vehicle.currentMileage ?? null;
    let topUpLat = vehicle.lastLatitude != null ? Number(vehicle.lastLatitude) : null;
    let topUpLng = vehicle.lastLongitude != null ? Number(vehicle.lastLongitude) : null;

    if (vehicle.imei && nowMs - logTs.getTime() > 5 * 60_000) {
      try {
        const fmtUtc = (d: Date) => d.toISOString().replace('T', ' ').split('.')[0];
        const track = await this.jimiClient.getTrackList(
          vehicle.imei,
          fmtUtc(new Date(logTs.getTime() - 10 * 60_000)),
          fmtUtc(new Date(logTs.getTime() + 10 * 60_000)),
        );
        if (Array.isArray(track) && track.length > 0) {
          const valid = track.filter((pt: any) => pt.lat != null && pt.lng != null && pt.gpsTime);
          const parseMs = (pt: any) => new Date(String(pt.gpsTime).replace(' ', 'T') + 'Z').getTime();
          const stopped = valid
            .filter((pt: any) => Number(pt.gpsSpeed ?? pt.speed ?? 0) <= 5 || pt.ignition === 'OFF' || pt.accStatus === 'OFF')
            .sort((a: any, b: any) => Math.abs(parseMs(a) - logTs.getTime()) - Math.abs(parseMs(b) - logTs.getTime()))[0];
          const chosen = stopped || valid.slice().sort((a: any, b: any) => Math.abs(parseMs(a) - logTs.getTime()) - Math.abs(parseMs(b) - logTs.getTime()))[0];
          if (chosen) {
            topUpLat = Number(chosen.lat);
            topUpLng = Number(chosen.lng);
          }
        }
      } catch {
        // Fallback to prior/vehicle coords below
      }
    }

    // Prefer verified pump price from an approved filling station within 250 m of the refuel GPS point
    let unitPrice: number | null = null;
    let matchedStationName: string | null = null;
    if (topUpLat != null && topUpLng != null && (topUpLat !== 0 || topUpLng !== 0)) {
      try {
        const nearbyStations: Array<{ name: string; latitude: number; longitude: number; pmsPrice: number }> =
          await this.vehicleRepository.manager.query(
            `SELECT name, latitude::float AS latitude, longitude::float AS longitude, "pmsPrice"::float AS "pmsPrice"
             FROM fuel_stations
             WHERE "isApproved" = true
               AND "pmsPrice" IS NOT NULL AND "pmsPrice" > 200
               AND latitude IS NOT NULL AND longitude IS NOT NULL
               AND latitude BETWEEN $1 - 0.0025 AND $1 + 0.0025
               AND longitude BETWEEN $2 - 0.0025 AND $2 + 0.0025`,
            [topUpLat, topUpLng],
          );
        let bestDistKm = 0.25;
        for (const st of nearbyStations) {
          const dLat = ((st.latitude - topUpLat) * Math.PI) / 180;
          const dLng = ((st.longitude - topUpLng) * Math.PI) / 180;
          const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos((topUpLat * Math.PI) / 180) *
              Math.cos((st.latitude * Math.PI) / 180) *
              Math.sin(dLng / 2) *
              Math.sin(dLng / 2);
          const distKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
          if (distKm <= bestDistKm) {
            bestDistKm = distKm;
            unitPrice = st.pmsPrice;
            matchedStationName = st.name;
          }
        }
      } catch {
        // Fall back to regional PMS price below
      }
    }
    if (unitPrice == null) {
      unitPrice = await this.resolveFuelUnitPrice(vehicle.region);
    }

    const litresPurchased = Math.round((Math.abs(spendAmountNgn) / unitPrice) * 1000) / 1000;
    if (litresPurchased <= 0) return;

    const currentFuel = vehicle.remainingFuel != null ? Number(vehicle.remainingFuel) : (capacity * 0.2);
    vehicle.remainingFuel = Math.min(capacity, Math.round((currentFuel + litresPurchased) * 1000) / 1000);
    vehicle.fuelLevel = Math.round(((vehicle.remainingFuel / capacity) * 100) * 10) / 10;
    vehicle.remainingFuelPercentage = vehicle.fuelLevel;
    this.logger.log(
      `⛽ ${sourceLabel}: Credited ${litresPurchased}L (@ ₦${unitPrice}/L${matchedStationName ? ` via ${matchedStationName}` : ''}) to virtual tank for ${vehicle.plateNumber}. New Level: ${vehicle.fuelLevel}% (${vehicle.remainingFuel}L) at ${logTs.toISOString()}`,
    );

    // Anchor the top-up log at its real transaction time; if delayed sync ran after later driving telemetry,
    // use the tank/mileage at logTs and shift subsequent non-calibration/non-refuel rows so consumption shows after top-up.
    let topUpFuel = vehicle.remainingFuel;
    let topUpPct = vehicle.fuelLevel;

    try {
      const priorLog = await this.telemetryRepository
        .createQueryBuilder('t')
        .where('t."vehicleId" = :vid AND t.timestamp <= :ts AND t."remainingFuel" IS NOT NULL', {
          vid: vehicle.id,
          ts: logTs,
        })
        .orderBy('t.timestamp', 'DESC')
        .getOne();

      const laterLogs = await this.telemetryRepository
        .createQueryBuilder('t')
        .where('t."vehicleId" = :vid AND t.timestamp > :ts', { vid: vehicle.id, ts: logTs })
        .orderBy('t.timestamp', 'ASC')
        .getMany();

      if (laterLogs.length > 0) {
        const baseAtPurchase = priorLog?.remainingFuel != null ? Number(priorLog.remainingFuel) : currentFuel;
        topUpFuel = Math.min(capacity, Math.round((baseAtPurchase + litresPurchased) * 1000) / 1000);
        topUpPct = Math.round(((topUpFuel / capacity) * 100) * 10) / 10;
        if (priorLog?.mileage != null) topUpMileage = Number(priorLog.mileage);

        const toShift: TelemetryLog[] = [];
        for (const row of laterLogs) {
          if (row.isRefuelEvent || row.consumptionMethod === 'Manual Calibration') break;
          if (row.remainingFuel != null) {
            const shiftedFuel = Math.min(capacity, Math.round((Number(row.remainingFuel) + litresPurchased) * 1000) / 1000);
            const shiftedPct = Math.round(((shiftedFuel / capacity) * 100) * 10) / 10;
            row.remainingFuel = shiftedFuel;
            row.fuelLevel = shiftedPct;
            row.remainingFuelPercentage = shiftedPct;
            toShift.push(row);
          }
        }
        if (toShift.length > 0) {
          await this.telemetryRepository.save(toShift);
        }
      }
    } catch (err: any) {
      this.logger.warn(`Could not align historical telemetry around top-up for ${vehicle.plateNumber}: ${err?.message}`);
    }

    await this.telemetryRepository.save(
      this.telemetryRepository.create({
        imei: vehicle.imei || '',
        vehicleId: vehicle.id,
        timestamp: logTs,
        latitude: topUpLat,
        longitude: topUpLng,
        speed: 0,
        mileage: topUpMileage,
        fuelLevel: topUpPct,
        remainingFuelPercentage: topUpPct,
        remainingFuel: topUpFuel,
        consumptionMethod: sourceLabel,
        isRefuelEvent: true,
        isAnomaly: false,
      }),
    ).catch(err => this.logger.warn(`Could not log refuel telemetry for ${vehicle.plateNumber}: ${err.message}`));
  }

  /**
   * Process an incoming Onafriq PIN Change Webhook
   *
   * - Identifies the card by its last 4 digits
   * - Currently just logs the event, but can be expanded to notify the user
   */
  async processPinChangeWebhook(payload: PinChangeWebhookDto): Promise<void> {
    this.logger.log(`Processing PIN change webhook for card ending in *${payload.lastFourDigits}`);

    // Find the card by its last 4 digits
    const card = await this.cardRepository.findOne({
      where: { maskedCardNumber: `**** **** **** ${payload.lastFourDigits}` },
      relations: ['vehicle', 'company'],
    });

    if (card) {
      this.logger.log(
        `PIN change acknowledged for card ID=${card.id}, linked to vehicleId=${card.vehicleId || 'None'}`
      );
      // Optional: Add a metadata flag that PIN was changed, or send an email/SMS notification
      const updatedMeta = {
        ...card.metadata,
        lastPinChangeDate: payload.transactionDate || new Date().toISOString(),
      };
      this.logger.debug(`[LIFECYCLE] processPinChangeWebhook: Updating metadata for card ${card.id} (Ref: ${card.cardReference}). vehicleId NOT touched.`);
      await this.cardRepository.update(card.id, { metadata: updatedMeta as any });

      const companyName = card.company ? card.company.legalName : 'Unknown Company';
      this.emailService.sendAdminPinChangeNotification(`**** **** **** ${payload.lastFourDigits}`, companyName).catch(err => {
        this.logger.error('Failed to send admin email notification for PIN change', err.stack);
      });
    } else {
      this.logger.warn(
        `Could not identify card in database for PIN change webhook: lastFour=${payload.lastFourDigits}`
      );
    }
  }

  /**
   * Process an incoming Onafriq Card Creation Webhook
   *
   * - Identifies the card by its last 4 digits
   * - Updates card metadata to reflect successful creation and links the customerId
   */
  async processCardCreationWebhook(payload: CardCreationWebhookDto): Promise<void> {
    this.logger.log(`Processing Card Creation webhook for card ending in *${payload.lastFourDigits}`);

    // Find the card by its last 4 digits. It might be in REQUESTED or INACTIVE state.
    const card = await this.cardRepository.findOne({
      where: { maskedCardNumber: `**** **** **** ${payload.lastFourDigits}` },
      relations: ['company'],
    });

    if (card) {
      this.logger.log(`Card Creation verified for card ID=${card.id}, customerId=${payload.customerId}`);

      const updatedMeta = {
        ...card.metadata,
        onafriqCustomerId: payload.customerId,
        issuingBankIdAlias: payload.issuingBankIdAlias,
        creationDate: payload.transactionDate || new Date().toISOString(),
      };

      this.logger.debug(`[LIFECYCLE] processCardCreationWebhook: Updating metadata for card ${card.id} (Ref: ${card.cardReference}). vehicleId NOT touched.`);
      await this.cardRepository.update(card.id, { metadata: updatedMeta as any });
      this.logger.log(`Successfully linked customer ID ${payload.customerId} to local card record.`);

    } else {
      // If we don't have the card natively yet, we log a warning.
      // This is expected if the card was created directly in Onafriq's portal and not through our API.
      this.logger.warn(
        `Received Card Creation webhook for card *${payload.lastFourDigits}, but could not find a matching record in our database.`
      );
    }
  }
}

