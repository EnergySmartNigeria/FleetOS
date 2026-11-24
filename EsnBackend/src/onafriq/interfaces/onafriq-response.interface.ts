import { CardStatus } from '../../common/enums/card-status.enum';

export interface CardReference {
  cardReference: string;
  maskedCardNumber?: string;
  status: CardStatus;
  metadata?: Record<string, any>;
}

export interface CardStatusResponse {
  cardReference: string;
  status: CardStatus;
  maskedCardNumber: string;
  expiryDate?: string;
  metadata?: Record<string, any>;
}

export interface CardTransaction {
  id: string;
  amount: number;
  currency: string;
  merchantName?: string;
  merchantCategory?: string;
  transactionDate: Date;
  status: string;
  reference: string;
}
export interface InstantCardRegistrationResponse {
  registrationAccountId: number;
  registrationLast4Digits: string;
  registrationPassCode: string;
}
export interface CardDataResponse {
  accountId: string;
  mobilePhone: string;
}
export interface OnafriqErrorResponse {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance: string;
}
export interface CardBalanceResponse {
  balance: number;
  currencyCode: string;
}

export interface TransferFundsResponse {
  transactionId: number;
  newBalance: number;
}

export interface ReverseTransactionResponse {
  transactionId: number;
}

export interface SensitiveCardInfoResponse {
  pan: string;
  name: string;
  expireDate: string;
  expireDateCardFormat: string;
  cvv: string;
  cardStatus: string;
}

export interface TransactionActivity {
  transactionId: number;
  transactionDate: string;
  transactionTime: string;
  transactionTimeHH24: string;
  baseAmount: number;
  fee: number;
  totalAmount: number;
  runningBalance: number;
  transactionDesc: string;
  referenceInformation: string;
  merchantCountry: string;
  extendedInformation: {
    terminalID: string;
    acquirerBin: number;
    merchantName: string;
    merchantID: string;
    mccCode: number;
    merchantCity: string;
    posEntryCode: number;
    cardholderIdMethod: number;
    externalReferenceNumber: string;
    currencyMarkupPercent: number;
    baseIIStatus: string;
    transCurrencyCode: number;
    cashbackTransAmount: number;
    cashbackBillingAmount: number;
    partialTransAmount: number;
    partialBillingAmount: number;
  };
}

export interface TransactionHistoryResponse {
  transactionActivities: TransactionActivity[];
}

export interface MerchantWallet {
  walletId: string;
  balance: number;
  currency: string;
}

export type MerchantWalletsResponse = MerchantWallet[];
