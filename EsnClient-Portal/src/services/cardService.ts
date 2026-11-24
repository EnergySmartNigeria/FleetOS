import api from './api';

export interface CardDetailsResponse {
    id: string;
    cardReference: string;
    maskedCardNumber: string;
    status: string;
    metadata: any;
    activatedAt: string;
    userId: string;
    createdAt: string;
    updatedAt: string;
}

export interface CardBalanceResponse {
    balance: number;
    currencyCode: string;
}

export interface CardRegistrationRequest {
    firstName: string;
    middleName?: string;
    lastName: string;
    preferredName?: string;
    otherAccountId?: string;
    otherCompanyName?: string;
    address1: string;
    address2?: string;
    address3?: string;
    city: string;
    country: string;
    stateRegion: string;
    postalCode: string;
    birthDate: string;
    idType: number;
    idValue: string;
    mobilePhoneNumber: {
        countryCode: string;
        number: string;
    };
    alternatePhoneNumber?: {
        countryCode: string;
        number: string;
    };
    emailAddress: string;
    accountSource: string;
    referredBy?: number;
    subCompany?: number;
    return?: string;
    solId?: string;
    bvn: string;
}

export interface CardRegistrationResponse {
    registrationAccountId: number;
    registrationLast4Digits: string;
    registrationPassCode: string;
}

export interface CardRequestData {
    companyId: string;
    printDetails: {
        firstName: string;
        lastName: string;
        birthDate: string;
        emailAddress: string;
        mobilePhoneNumber: string;
        idType: number;
        idValue: string;
        plateNumber: string;
        country: string;
        stateRegion?: string | undefined;
        city?: string | undefined;
        address1: string;
    };
}

export interface CardRequestResponse {
    id: string;
    cardReference: string;
    maskedCardNumber: string;
    status: string;
    metadata: any;
    printDetails: any;
    activatedAt: string;
    vehicleId: string;
    companyId: string;
    createdAt: string;
    updatedAt: string;
}

/**
 * Get the current authenticated user's card details (single card, legacy).
 * GET /client/card - returns all company cards as an array
 */
export const getCardDetails = async (): Promise<CardDetailsResponse> => {
    const response = await api.get<CardDetailsResponse>('/client/card');
    return response.data;
};

/**
 * Get all cards for the authenticated user's company.
 * GET /client/card
 */
export const getCompanyCards = async (): Promise<CardRequestResponse[]> => {
    const response = await api.get<CardRequestResponse[]>('/client/card');
    return response.data;
};


/**
 * Activate the current authenticated user's card.
 * POST /client/card/{vehicleId}/activate
 */
export const activateCardApi = async (vehicleId: string): Promise<CardDetailsResponse> => {
    const response = await api.post<CardDetailsResponse>(`/client/card/${vehicleId}/activate`);
    return response.data;
};

/**
 * Register a personalized card.
 * POST /client/card/register
 */
export const registerCardApi = async (data: CardRegistrationRequest): Promise<CardRegistrationResponse> => {
    const response = await api.post<CardRegistrationResponse>('/client/card/register', data);
    return response.data;
};

/**
 * Place a request for a new card.
 * POST /client/card/request
 */
export const requestCardApi = async (data: CardRequestData): Promise<CardRequestResponse> => {
    const response = await api.post<CardRequestResponse>('/client/card/request', data);
    return response.data;
};

/**
 * Get all issued but unassigned cards for the company.
 * GET /client/card/unassigned
 */
export const getUnassignedCardsApi = async (): Promise<CardRequestResponse[]> => {
    const response = await api.get<CardRequestResponse[]>('/client/card/unassigned');
    return response.data;
};

/**
 * Get the balance for a specific card account.
 * GET /client/card/{accountId}/balance
 */
export const getCardBalance = async (accountId: string): Promise<CardBalanceResponse> => {
    const response = await api.get<CardBalanceResponse>(`/client/card/${accountId}/balance`);
    return response.data;
};

/**
 * Assign an unassigned card to a vehicle.
 * POST /client/card/:cardId/assign
 */
export const assignCardApi = async (cardId: string, vehicleId: string): Promise<CardRequestResponse> => {
    const response = await api.post<CardRequestResponse>(`/client/card/${cardId}/assign`, { vehicleId });
    return response.data;
};

/**
 * Unassign a card from a vehicle.
 * POST /client/card/:cardId/unassign
 */
export const unassignCardApi = async (cardId: string): Promise<CardRequestResponse> => {
    const response = await api.post<CardRequestResponse>(`/client/card/${cardId}/unassign`);
    return response.data;
};

/**
 * Block a card.
 * POST /client/card/:cardId/block
 */
export const blockCardApi = async (cardId: string): Promise<CardRequestResponse> => {
    const response = await api.post<CardRequestResponse>(`/client/card/${cardId}/block`);
    return response.data;
};

/**
 * Unblock a card.
 * POST /client/card/:cardId/unblock
 */
export const unblockCardApi = async (cardId: string): Promise<CardRequestResponse> => {
    const response = await api.post<CardRequestResponse>(`/client/card/${cardId}/unblock`);
    return response.data;
};

