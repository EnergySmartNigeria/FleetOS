// Global type definitions
export interface User {
  id: string;
  fullName: string;
  email: string;
  role: 'admin' | 'user' | 'client';
  phoneNumber: string;
  companyName: string;
  companyId?: string;
  companyAddress?: string;
  companyLogoUrl?: string;
  companyTaxId?: string;
  companyContactEmail?: string;
  companyContactPhone?: string;
  companyPreferences?: any;
  walletBalance?: number;
  walletId?: string;
  status?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface ApiResponse<T> {
  data: T;
  message: string;
  success: boolean;
  timestamp: string;
}

export interface ApiError {
  message: string;
  code: string;
  details?: Record<string, unknown>;
}

// Environment variables type
export interface ImportMetaEnv {
  readonly VITE_APP_TITLE: string;
  readonly VITE_APP_VERSION: string;
  readonly VITE_APP_DESCRIPTION: string;
  readonly VITE_API_BASE_URL: string;
  readonly VITE_API_TIMEOUT: string;
  readonly VITE_ENABLE_ANALYTICS: string;
  readonly VITE_ENABLE_DEBUG: string;
}

export interface ImportMeta {
  readonly env: ImportMetaEnv;
}
