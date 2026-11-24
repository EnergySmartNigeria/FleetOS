import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CardBalanceResponseDto {
    @ApiProperty({ example: 25000.00 })
    balance: number;

    @ApiProperty({ example: 'NGN' })
    currencyCode: string;
}

export class TransferFundsResponseDto {
    @ApiProperty({ example: 123456 })
    transactionId: number;

    @ApiProperty({ example: 24500.00 })
    newBalance: number;
}

export class TransactionActivityExtendedDto {
    @ApiProperty({ example: 'TERM-001', description: 'The ID of the terminal where the transaction occurred' })
    terminalID: string;

    @ApiProperty({ example: 476173, description: 'The Bank Identification Number (BIN) of the acquirer' })
    acquirerBin: number;

    @ApiProperty({ example: 'Shell Station Ikeja', description: 'Name of the merchant' })
    merchantName: string;

    @ApiProperty({ example: 'M-12345', description: 'Merchant ID assigned by the acquirer' })
    merchantID: string;

    @ApiProperty({ example: 5541, description: 'Merchant Category Code (MCC)' })
    mccCode: number;

    @ApiProperty({ example: 'ikeja', description: 'City where the merchant is located' })
    merchantCity: string;

    @ApiProperty({ example: 1, description: 'POS Entry Mode (e.g., 1 for Chip)' })
    posEntryCode: number;

    @ApiProperty({ example: 2, description: 'Method used to identify the cardholder' })
    cardholderIdMethod: number;

    @ApiProperty({ example: 'REF-999', description: 'External reference number for the transaction' })
    externalReferenceNumber: string;

    @ApiProperty({ example: 0, description: 'Percentage markup applied to currency conversion' })
    currencyMarkupPercent: number;

    @ApiProperty({ example: 'SUCCESS', description: 'Status code from the base processing system' })
    baseIIStatus: string;

    @ApiProperty({ example: 566, description: 'Numeric code for the transaction currency' })
    transCurrencyCode: number;

    @ApiProperty({ example: 0, description: 'Amount of cashback requested, if any' })
    cashbackTransAmount: number;

    @ApiProperty({ example: 0, description: 'Cashback amount in billing currency' })
    cashbackBillingAmount: number;

    @ApiProperty({ example: 0, description: 'Partial transaction amount if authorized for less' })
    partialTransAmount: number;

    @ApiProperty({ example: 0, description: 'Partial billing amount' })
    partialBillingAmount: number;
}

export class TransactionActivityDto {
    @ApiProperty({ example: 123456, description: 'Unique transaction ID' })
    transactionId: number;

    @ApiProperty({ example: '2026-03-15', description: 'Date of the transaction' })
    transactionDate: string;

    @ApiProperty({ example: '12:00:00', description: 'Time of the transaction' })
    transactionTime: string;

    @ApiProperty({ example: '12:00:00', description: 'Time of the transaction in 24-hour format' })
    transactionTimeHH24: string;

    @ApiProperty({ example: 5000.00, description: 'Base amount of the transaction' })
    baseAmount: number;

    @ApiProperty({ example: 50.00, description: 'Processing fee charged' })
    fee: number;

    @ApiProperty({ example: 5050.00, description: 'Total amount including fees' })
    totalAmount: number;

    @ApiProperty({ example: 19450.00, description: 'Remaining balance after the transaction' })
    runningBalance: number;

    @ApiProperty({ example: 'POS Purchase', description: 'Description of the transaction' })
    transactionDesc: string;

    @ApiProperty({ example: 'Batch-123', description: 'Internal reference information' })
    referenceInformation: string;

    @ApiProperty({ example: 'NG', description: 'Country where the merchant is located' })
    merchantCountry: string;

    @ApiProperty({ type: TransactionActivityExtendedDto, description: 'Detailed merchant and processing info' })
    extendedInformation: TransactionActivityExtendedDto;
}

export class TransactionHistoryResponseDto {
    @ApiProperty({ type: [TransactionActivityDto] })
    transactionActivities: TransactionActivityDto[];
}

export class SensitiveCardInfoResponseDto {
    @ApiProperty({ example: '123456******1234' })
    pan: string;

    @ApiProperty({ example: 'JOHN DOE' })
    name: string;

    @ApiProperty({ example: '12/25' })
    expireDate: string;

    @ApiProperty({ example: '2512' })
    expireDateCardFormat: string;

    @ApiProperty({ example: '123' })
    cvv: string;

    @ApiProperty({ example: 'ACTIVE' })
    cardStatus: string;
}

export class CardDataResponseDto {
    @ApiProperty({ example: '2147483647', description: 'The card account ID' })
    accountId: string;

    @ApiProperty({ example: '+2348012345678', description: 'Associated mobile phone number' })
    mobilePhone: string;
}

export class InstantCardRegistrationResponseDto {
    @ApiProperty({ example: 2147483647, description: 'The unique account ID assigned to the new card' })
    registrationAccountId: number;

    @ApiProperty({ example: '3253', description: 'The last 4 digits of the registered card number' })
    registrationLast4Digits: string;

    @ApiProperty({ example: 'WIJFFNC', description: 'The initialization passcode for activating the card' })
    registrationPassCode: string;
}

export class ReverseTransactionResponseDto {
    @ApiProperty({ example: 123456, description: 'The ID of the reversed transaction' })
    transactionId: number;
}
