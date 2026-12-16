import api from './api';

// ── Types ──────────────────────────────────────────────────────────────────────

export interface RegisterRequest {
    email: string;
    password: string;
    fullName: string;
    companyName: string;
    phoneNumber: string;
}

export interface LoginRequest {
    email: string;
    password: string;
    portalTier?: 'FLEETOS' | 'FLEETOS_LITE';
}

export interface AuthCompany {
    id: string;
    legalName: string;
    contactEmail: string;
    address: string;
    logoUrl?: string;
}

export interface AuthWallet {
    id: string;
    balance: number;
}

export interface AuthUser {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    phoneNumber: string;
    role: string;
    status: string;
    companyId: string;
    company?: AuthCompany;
    wallet?: AuthWallet;
    companyName?: string;
    isActive?: boolean;
    createdAt: string;
    updatedAt?: string;
}

export interface AuthResponse {
    accessToken: string;
    user: AuthUser;
}

// ── Service Functions ──────────────────────────────────────────────────────────

/**
 * Register a new client account.
 * POST /client/auth/register
 */
export const registerClient = async (data: RegisterRequest): Promise<AuthResponse> => {
    const response = await api.post<AuthResponse>('/client/auth/register', data);
    return response.data;
};

/**
 * Login an existing client.
 * POST /client/auth/login
 */
export const loginClient = async (data: LoginRequest): Promise<AuthResponse> => {
    const response = await api.post<AuthResponse>('/client/auth/login', data);
    return response.data;
};

/**
 * Get the current authenticated user's profile.
 * GET /client/auth/me
 */
export const getMe = async (): Promise<AuthUser> => {
    const response = await api.get<AuthUser>('/client/auth/me');
    console.log('[/client/auth/me] raw response:', response.data);
    return response.data;
};
