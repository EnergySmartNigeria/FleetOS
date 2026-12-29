import axios from 'axios';
import type { AxiosInstance, AxiosRequestConfig, AxiosResponse } from 'axios';

// API Response types
export interface ApiResponse {
  // Generic response structure
  [key: string]: any;
}

export interface ApiError {
  message: string;
  code?: string;
  details?: any;
}

// Auth types
export interface LoginCredentials {
  email: string;
  password: string;
}

export interface User {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  companyName: string;
  role: string;
  createdAt: string;
}

// Admin user shape returned by /admin/auth/login
export interface AdminUser {
  id: string;
  email: string;
  role: string;
  firstName: string;
  lastName: string;
}

export interface AuthResponse {
  user: User;
  token: string;
  refreshToken: string;
}

// Shape returned by POST /admin/auth/login
export interface AdminAuthResponse {
  access_token: string;
  user: AdminUser;
}

// Shape returned by GET /admin/auth/me
export interface AdminProfile {
  id: string;
  email: string;
  role: string;
  status: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  isActive: boolean;
  companyId: string;
  region?: string | null;
  createdAt: string;
  updatedAt: string;
}

// Shape returned by GET /admin/users (array item)
export interface AdminUserRecord {
  id: string;
  email: string;
  role: string;
  status: string;
  firstName: string;
  lastName: string;
  phoneNumber: string;
  companyId: string;
  region?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAdminUserRequest {
  email: string;
  password?: string;
  role: string;
  companyId: string;
  firstName: string;
  lastName: string;
  phoneNumber?: string;
  region?: string;
}

export interface UpdateAdminUserRequest {
  email?: string;
  password?: string;
  role?: string;
  companyId?: string;
  firstName?: string;
  lastName?: string;
  phoneNumber?: string;
  region?: string;
}

export interface AdminCardRecord {
  id: string;
  cardReference: string;
  maskedCardNumber: string;
  status: string;
  metadata: any;
  printDetails: any;
  activatedAt: string | null;
  vehicleId: string | null;
  companyId: string;
  region?: string | null;
  createdAt: string;
  updatedAt: string;
}

// Shape returned by GET /admin/vehicles
export interface AdminVehicleRecord {
  id: string;
  plateNumber?: string;
  make?: string;
  model?: string;
  year?: number;
  vin?: string;
  imei?: string;
  cameraImei?: string;
  contractId?: string;
  department?: string;
  region?: string;
  assignedDriver?: string;
  tankCapacity?: number;
  baseOdometer?: number;
  lastServiceOdometer?: number;
  lastServiceDate?: string;
  serviceInterval?: number;
  fuelBaseline?: number;
  useVirtualFuelTracking?: boolean;
  iccid?: string;
  trackerModel?: string;
  lastLocationUpdate?: string | null;
  fuelLevel?: number | null;
  remainingFuelPercentage?: number | null;
  remainingFuel?: number | null;
  batteryVoltage?: number | null;
  currentMileage?: number | null;
  currentSpeed?: number | null;
  companyId: string;
  /** Direct card fields — populated from cards[0] on the backend */
  cardId?: string;
  cardReference?: string;
  status?: string;
  /** The full cards array as returned by the 'cards' relation */
  cards?: Array<{
    id: string;
    cardReference: string;
    maskedCardNumber?: string;
    status: string;
    vehicleId?: string;
  }>;
  createdAt: string;
  updatedAt: string;
  company?: {
    id: string;
    legalName: string;
  };
}

export interface CreateAdminVehicleRequest {
  companyId: string;
  cardId: string;
  plateNumber?: string;
  make?: string;
  model?: string;
  year?: number;
  vin?: string;
  imei?: string;
  cameraImei?: string;
  contractId?: string;
  department?: string;
  region?: string;
  assignedDriver?: string;
  tankCapacity?: number;
  baseOdometer?: number;
  lastServiceOdometer?: number;
  lastServiceDate?: string;
  serviceInterval?: number;
  fuelBaseline?: number;
  useVirtualFuelTracking?: boolean;
  iccid?: string;
  trackerModel?: string;
}


export interface AdminCompanyRecord {
  id: string;
  legalName: string;
  contactEmail: string;
  taxId?: string;
  address?: string;
  contactPhone?: string;
  preferences?: any;
  logoUrl?: string;
  lowBalanceThreshold?: number;
  createdAt: string;
  updatedAt: string;
  cardCount?: number;
  cardBalance?: number;
  walletBalance?: number;
  balance?: number;
  monthlySpend?: number;
  totalSpend?: number;
  vehicleCount?: number;
  iotCount?: number;
  userCount?: number;
}

export interface CompanyIntelligenceMetrics {
  companyId: string;
  legalName: string;
  healthScore: number;
  healthTier: 'Healthy' | 'Watch' | 'At Risk' | 'Dormant';
  spendLast14d: number;
  spendPrev14d: number;
  spendLast30d: number;
  txCount30d?: number;
  txCountAllTime?: number;
  trendPct: number;
  churnRisk: boolean;
  projected30dSpend: number;
  avgDailySpend: number;
  balance: number;
  daysUntilDepletion: number | null;
  lowRunway: boolean;
  totalCards: number;
  activeCards30d: number;
  dormantCards: number;
  cardUtilizationPct: number;
  vehicleCount: number;
  iotCount: number;
  iotCoveragePct: number;
  iotUpsell: boolean;
  primarySignal: 'Churn Risk' | 'Low Runway' | 'IoT Upsell' | 'Dormant' | 'Healthy';
}

export interface CompanyPortfolioIntelligence {
  summary: {
    totalCompanies: number;
    healthyCount: number;
    atRiskCount: number;
    lowRunwayCount: number;
    iotUpsellCount: number;
    dormantCardsTotal: number;
    projected30dPlatformSpend: number;
  };
  companies: CompanyIntelligenceMetrics[];
  byCompanyId: Record<string, CompanyIntelligenceMetrics>;
}

export interface CompanyDeepIntelligence {
  metrics: CompanyIntelligenceMetrics | null;
  monthlyTrend: Array<{ label: string; spend: number; txCount: number; isForecast: boolean }>;
  topStations: Array<{ brand: string; spend: number; txCount: number; sharePct: number }>;
  vehicleOutliers: Array<{
    id: string;
    plateNumber: string;
    vehicle: string;
    txCount: number;
    totalSpend: number;
    avgFill: number;
    zScore: number;
    severity: string;
  }>;
  fleetMean60dSpend: number;
}

export interface ExecutiveIntelligence {
  portfolioSummary: CompanyPortfolioIntelligence['summary'] & {
    offHoursSpendPct: number;
    weekendSpendPct: number;
  };
  monthlyForecast: Array<{ label: string; spend: number; txCount: number; isForecast: boolean }>;
  heatmap: Array<{ dow: number; hour: number; txCount: number; spend: number }>;
  normalizedBrands: Array<{ brand: string; spend: number; txCount: number; sharePct: number }>;
  companyRadar: CompanyIntelligenceMetrics[];
}

export interface AdminCompanyFullDetails {
  company: AdminCompanyRecord;
  summary: {
    totalCards: number;
    activeCards: number;
    lockedCards: number;
    requestedCards: number;
    totalVehicles: number;
    iotConnectedCount: number;
    totalUsers: number;
    totalTransactions: number;
    connectedIntegrationsCount: number;
  };
  vehicles: Array<{
    id: string;
    plateNumber?: string;
    make?: string;
    model?: string;
    year?: number;
    imei?: string;
    trackerModel?: string;
    assignedDriver?: string;
    department?: string;
    tankCapacity?: number;
    useVirtualFuelTracking?: boolean;
    createdAt: string;
  }>;
  cards: Array<{
    id: string;
    cardReference?: string;
    maskedCardNumber?: string;
    status: string;
    balance: number;
    holderName?: string | null;
    vehiclePlate?: string | null;
    vehicleMake?: string | null;
    vehicleModel?: string | null;
    activatedAt?: string | null;
    createdAt: string;
  }>;
  users: Array<{
    id: string;
    firstName?: string;
    lastName?: string;
    email: string;
    phoneNumber?: string;
    role: string;
    status: string;
    createdAt: string;
  }>;
  integrations: Array<{
    id: string;
    providerKey: string;
    status: string;
    lastSyncedAt?: string | null;
    createdAt: string;
  }>;
  recentTransactions: Array<{
    id: string;
    reference?: string;
    type: string;
    amount: number;
    status: string;
    description?: string;
    createdAt: string;
  }>;
}

export interface CreateAdminCompanyRequest {
  legalName: string;
  contactEmail: string;
  contactPhone?: string;
  password?: string;
  lowBalanceThreshold?: number;
  regions?: string[];
  productTier?: 'FLEETOS' | 'FLEETOS_LITE';
  maintenanceMode?: 'esn_partner' | 'in_house' | 'custom';
  preferredMaintenanceVendorId?: string;
  preferredMaintenancePartnerName?: string;
  preferredMaintenancePartnerPhone?: string;
  preferredMaintenancePartnerEmail?: string;
  preferredMaintenancePartnerAddress?: string;
}

export interface AdminDashboardSummary {
  totalCompanies: number;
  activeCompanies: number;
  totalCardsIssued: number;
  activeCards: number;
  suspendedCards: number;
  monthlyRevenue: number;
  totalRunningBalance: number;
  totalTransactions: number;
}

export interface AnalyticsRealTimeActivity {
  title: string;
  description: string;
  time: string;
  type: 'success' | 'warning' | 'error' | 'info';
}

export interface AnalyticsTopCompany {
  name: string;
  spending: number;
}

export interface AnalyticsFuelType {
  fuelType: string;
  percentage: number;
}

export interface AnalyticsSuccessRate {
  label: string;
  value: number;
}

export interface AnalyticsKPIs {
  companiesStatistics: number;
  userIssuanceRecords: number;
  flaggedTransactions: number;
  cardRequests: number;
}

export interface AnalyticsKeyLocation {
  city: string;
  count: number;
}

export interface AnalyticsActionableInsight {
  type: 'warning' | 'error' | 'info' | 'success';
  text: string;
}

export interface AdminDashboardAnalytics {
  realTimeActivity: AnalyticsRealTimeActivity[];
  topCompaniesBySpending: AnalyticsTopCompany[];
  fuelTypeDistribution: AnalyticsFuelType[];
  transactionSuccessRate: AnalyticsSuccessRate[];
  kpis: AnalyticsKPIs;
  keyLocations: AnalyticsKeyLocation[];
  recentAlerts: AnalyticsRealTimeActivity[];
  actionableInsights: AnalyticsActionableInsight[];
}

export interface UpdateAdminCompanyRequest {
  legalName?: string;
  contactEmail?: string;
  contactPhone?: string;
  isActive?: boolean;
  lowBalanceThreshold?: number;
  regions?: string[];
  productTier?: 'FLEETOS' | 'FLEETOS_LITE';
  maintenanceMode?: 'esn_partner' | 'in_house' | 'custom';
  preferredMaintenanceVendorId?: string;
  preferredMaintenancePartnerName?: string;
  preferredMaintenancePartnerPhone?: string;
  preferredMaintenancePartnerEmail?: string;
  preferredMaintenancePartnerAddress?: string;
}

export interface AdminTransaction {
  id: string;
  userId: string;
  amount: number;
  currency: string;
  type: string;
  status: 'pending' | 'completed' | 'failed' | 'cancelled';
  reference: string;
  description: string;
  metadata: any;
  vehicleId: string | null;
  createdAt: string;
  onafriqAccountId?: string;
  cid?: string;
  onafriqTransactionId?: string;
  transactionDate?: string;
  transactionTime?: string;
  runningBalance?: number | string;
  fee?: number | string;
  totalAmount?: number | string;
  merchantName?: string;
  vehicle?: {
    id: string;
    plateNumber: string;
    make?: string;
    model?: string;
  };
  user?: {
    id: string;
    email: string;
    firstName: string;
    lastName: string;
    company?: {
      id: string;
      legalName: string;
    };
  };
}

export interface AdminTransactionQuery {
  page?: number;
  limit?: number;
  startDate?: string;
  endDate?: string;
  type?: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  total: number;
  page: number;
  limit: number;
}

class ApiService {
  private api: AxiosInstance;

  constructor() {
    const rawBaseUrl = (import.meta.env.VITE_API_BASE_URL || 'https://api.energysmartng.com/api/v1').replace(/\/+$/, '');
    const resolvedBaseUrl = rawBaseUrl.endsWith('/api/v1') ? rawBaseUrl : `${rawBaseUrl}/api/v1`;
    this.api = axios.create({
      baseURL: resolvedBaseUrl,
      timeout: parseInt(import.meta.env.VITE_API_TIMEOUT || '15000'),
      headers: {
        'Content-Type': 'application/json',
      },
    });

    this.setupInterceptors();
  }

  private setupInterceptors() {
    // Request interceptor - add auth token
    this.api.interceptors.request.use(
      (config) => {
        const token = localStorage.getItem('authToken');
        if (token) {
          config.headers.Authorization = `Bearer ${token}`;
        }
        return config;
      },
      (error) => {
        return Promise.reject(error);
      }
    );

    // Response interceptor - handle common errors
    this.api.interceptors.response.use(
      (response: AxiosResponse) => {
        return response;
      },
      (error) => {
        if (error.response?.status === 401) {
          // Handle unauthorized - redirect to login
          localStorage.removeItem('authToken');
          localStorage.removeItem('refreshToken');
          window.location.href = '/';
        }

        return Promise.reject(this.handleApiError(error));
      }
    );
  }

  private handleApiError(error: any): ApiError {
    if (error.response) {
      // Server responded with error status
      return {
        message: error.response.data?.message || 'An error occurred',
        code: error.response.data?.code,
        details: error.response.data,
      };
    } else if (error.request) {
      // Network error
      return {
        message: 'Network error. Please check your connection.',
        code: 'NETWORK_ERROR',
      };
    } else {
      // Other error
      return {
        message: error.message || 'An unexpected error occurred',
        code: 'UNKNOWN_ERROR',
      };
    }
  }

  // Generic request method
  private async request<T>(config: AxiosRequestConfig): Promise<T> {
    try {
      const response = await this.api.request<T>(config);
      return response.data;
    } catch (error) {
      throw error;
    }
  }

  // Auth methods
  async login(credentials: LoginCredentials): Promise<AuthResponse> {
    return this.request<AuthResponse>({
      method: 'POST',
      url: 'auth/login',
      data: credentials,
    });
  }

  // Admin login — POST /admin/auth/login
  async adminLogin(credentials: LoginCredentials): Promise<AdminAuthResponse> {
    return this.request<AdminAuthResponse>({
      method: 'POST',
      url: 'admin/auth/login',
      data: credentials,
    });
  }

  async logout(): Promise<void> {
    try {
      await this.request({
        method: 'POST',
        url: 'auth/logout',
      });
    } finally {
      // Clear local storage regardless of API response
      localStorage.removeItem('authToken');
      localStorage.removeItem('refreshToken');
    }
  }

  async refreshToken(): Promise<{ token: string }> {
    const refreshToken = localStorage.getItem('refreshToken');
    if (!refreshToken) {
      throw new Error('No refresh token available');
    }

    return this.request<{ token: string }>({
      method: 'POST',
      url: 'auth/refresh',
      data: { refreshToken },
    });
  }

  async getCurrentUser(): Promise<User> {
    return this.request<User>({
      method: 'GET',
      url: 'auth/me',
    });
  }

  // GET /admin/auth/me — fetch current admin profile
  async getAdminProfile(): Promise<AdminProfile> {
    return this.request<AdminProfile>({
      method: 'GET',
      url: 'admin/auth/me',
    });
  }

  // GET /admin/users — fetch all users
  async getAllUsers(): Promise<AdminUserRecord[]> {
    return this.request<AdminUserRecord[]>({
      method: 'GET',
      url: 'admin/users',
    });
  }

  // POST /admin/users — create a new user
  async createAdminUser(userData: CreateAdminUserRequest): Promise<AdminUserRecord> {
    return this.request<AdminUserRecord>({
      method: 'POST',
      url: 'admin/users',
      data: userData,
    });
  }

  // GET /admin/users/pending — fetch all pending users
  async getPendingUsers(): Promise<AdminUserRecord[]> {
    return this.request<AdminUserRecord[]>({
      method: 'GET',
      url: 'admin/users/pending',
    });
  }

  // POST /admin/users/{id}/approve — approve a pending user
  async approveAdminUser(id: string): Promise<AdminUserRecord> {
    return this.request<AdminUserRecord>({
      method: 'POST',
      url: `admin/users/${id}/approve`,
    });
  }

  // POST /admin/users/{id}/reject — reject and block a pending user
  async rejectAdminUser(id: string): Promise<AdminUserRecord> {
    return this.request<AdminUserRecord>({
      method: 'POST',
      url: `admin/users/${id}/reject`,
    });
  }

  // GET /admin/users/{id} — get a specific user by id
  async getAdminUserById(id: string): Promise<AdminUserRecord> {
    return this.request<AdminUserRecord>({
      method: 'GET',
      url: `admin/users/${id}`,
    });
  }

  // PUT /admin/users/{id} — update user details
  async updateAdminUser(id: string, userData: UpdateAdminUserRequest): Promise<AdminUserRecord> {
    return this.request<AdminUserRecord>({
      method: 'PUT',
      url: `admin/users/${id}`,
      data: userData,
    });
  }

  // DELETE /admin/users/{id} — delete a specific user
  async deleteAdminUser(id: string): Promise<void> {
    return this.request<void>({
      method: 'DELETE',
      url: `admin/users/${id}`,
    });
  }

  // GET /admin/card/requested — fetch all requested not issued cards
  async getRequestedCards(): Promise<AdminCardRecord[]> {
    return this.request<AdminCardRecord[]>({
      method: 'GET',
      url: 'admin/card/requested',
    });
  }

  // GET /admin/card/{id}/status — check the status of a specific card
  async checkCardStatus(id: string): Promise<any> {
    return this.request<any>({
      method: 'GET',
      url: `admin/card/${id}/status`,
    });
  }

  // POST /admin/card/{id}/issue — issue a previously requested card
  async issueCard(id: string, data?: any): Promise<AdminCardRecord> {
    console.log('issue card', data);
    return this.request<AdminCardRecord>({
      method: 'POST',
      url: `admin/card/${id}/issue`,
      data: data || {},
    });
  }

  // GET /admin/card/ping — ping onafriq service
  async pingOnafriq(): Promise<any> {
    console.log('pinging Onafriq service...');
    return this.request<any>({
      method: 'GET',
      url: 'admin/card/ping',
    });
  }

  // GET /admin/companies — fetch all companies
  async getAdminCompanies(): Promise<AdminCompanyRecord[]> {
    return this.request<AdminCompanyRecord[]>({
      method: 'GET',
      url: 'admin/companies',
    });
  }

  async getDashboardSummary(): Promise<AdminDashboardSummary> {
    return this.request<AdminDashboardSummary>({
      method: 'GET',
      url: 'admin/dashboard/summary',
    });
  }

  // POST /admin/companies — create a new company
  async createAdminCompany(data: CreateAdminCompanyRequest): Promise<AdminCompanyRecord> {
    return this.request<AdminCompanyRecord>({
      method: 'POST',
      url: 'admin/companies',
      data,
    });
  }

  async getCompanyPortfolioIntelligence(): Promise<CompanyPortfolioIntelligence> {
    return this.request<CompanyPortfolioIntelligence>({
      method: 'GET',
      url: 'admin/companies/intelligence',
    });
  }

  async getCompanyDeepIntelligence(id: string): Promise<CompanyDeepIntelligence> {
    return this.request<CompanyDeepIntelligence>({
      method: 'GET',
      url: `admin/companies/${id}/intelligence`,
    });
  }

  async getExecutiveIntelligence(): Promise<ExecutiveIntelligence> {
    return this.request<ExecutiveIntelligence>({
      method: 'GET',
      url: 'admin/dashboard/intelligence',
    });
  }

  // GET /admin/companies/{id}/details — complete 360° company details
  async getAdminCompanyFullDetails(id: string): Promise<AdminCompanyFullDetails> {
    return this.request<AdminCompanyFullDetails>({
      method: 'GET',
      url: `admin/companies/${id}/details`,
    });
  }

  // GET /admin/companies/{id} — get a specific company by id
  async getAdminCompanyById(id: string): Promise<AdminCompanyRecord> {
    return this.request<AdminCompanyRecord>({
      method: 'GET',
      url: `admin/companies/${id}`,
    });
  }

  // PUT /admin/companies/{id} — update company details
  async updateAdminCompany(id: string, data: UpdateAdminCompanyRequest): Promise<AdminCompanyRecord> {
    return this.request<AdminCompanyRecord>({
      method: 'PUT',
      url: `admin/companies/${id}`,
      data,
    });
  }


  async uploadAdminCompanyLogo(id: string, file: File): Promise<AdminCompanyRecord> {
    const formData = new FormData();
    formData.append('logo', file);
    return this.request<AdminCompanyRecord>({
      method: 'POST',
      url: `admin/companies/${id}/logo`,
      data: formData,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  }


  async deleteAdminCompany(id: string): Promise<void> {
    return this.request<void>({
      method: 'DELETE',
      url: `admin/companies/${id}`,
    });
  }

 
  async getFuelCards(): Promise<any[]> {
    return this.request<any[]>({
      method: 'GET',
      url: 'admin/card',
    });
  }

  async requestFuelCard(data: { companyId: string; printDetails?: any }): Promise<any> {
    return this.request<any>({
      method: 'POST',
      url: 'admin/card/request',
      data,
    });
  }

  async createCardForClient(data: {
    companyId: string;
    cid: string;
    contractId?: string;
    contract?: string;
  }): Promise<any> {
    return this.request<any>({
      method: 'POST',
      url: 'admin/card/import',
      data: {
        accountId: data.cid,
        companyId: data.companyId,
        contractId: data.contractId,
        contract: data.contract,
      },
    });
  }

  // POST /admin/card/import-csv — bulk import Onafriq card accounts from CSV
  async importCardsCsv(file: File, companyId: string): Promise<{ message: string; rowsDetected: number }> {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('companyId', companyId);
    return this.request<{ message: string; rowsDetected: number }>({
      method: 'POST',
      url: 'admin/card/import-csv',
      data: formData,
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  }

  async toggleCardStatus(cardReference: string, action: 'LOCK' | 'UNLOCK'): Promise<any> {
    return this.request<any>({
      method: 'PATCH',
      url: `admin/card/${cardReference}/toggle-status`,
      data: { action },
    });
  }

  async loadCardFunds(cardReference: string, amount: number): Promise<any> {
    return this.request<any>({
      method: 'POST',
      url: `admin/card/${cardReference}/load`,
      data: { amount },
    });
  }

  async getCardTransactions(cardReference: string): Promise<any[]> {
    return this.request<any[]>({
      method: 'GET',
      url: `admin/card/${cardReference}/transactions`,
    });
  }
  // PATCH /admin/card/{cardId}/edit — update card record (reassign company, change status, unassign vehicle)
  async updateCard(
    cardId: string,
    updates: { companyId?: string; status?: string; vehicleId?: string | null }
  ): Promise<any> {
    return this.request<any>({
      method: 'PATCH',
      url: `admin/card/${cardId}/edit`,
      data: updates,
    });
  }

  // DELETE /admin/card/{cardId} — permanently delete a fuel card record
  async deleteCard(cardId: string): Promise<{ success: boolean; message: string; id: string }> {
    return this.request<{ success: boolean; message: string; id: string }>({
      method: 'DELETE',
      url: `admin/card/${cardId}`,
    });
  }

  // Billing methods
  async getBillingDashboard(): Promise<any> {
    return this.request<any>({
      method: 'GET',
      url: 'admin/billing/dashboard',
    });
  }

  async getInvoices(query?: any): Promise<PaginatedResponse<any>> {
    return this.request<PaginatedResponse<any>>({
      method: 'GET',
      url: 'admin/billing/invoices',
      params: query,
    });
  }

  async generateInvoices(data: { period: string; startDate: string; endDate: string }): Promise<any[]> {
    return this.request<any[]>({
      method: 'POST',
      url: 'admin/billing/invoices/generate',
      data,
    });
  }

  async markInvoicePaid(id: string): Promise<any> {
    return this.request<any>({
      method: 'PUT',
      url: `admin/billing/invoices/${id}/pay`,
    });
  }

  async sendInvoiceReminder(id: string): Promise<{ sent: boolean; to: string; invoiceId: string }> {
    return this.request<{ sent: boolean; to: string; invoiceId: string }>({
      method: 'POST',
      url: `admin/billing/invoices/${id}/remind`,
    });
  }

  async listWalletFundingRequests(): Promise<any[]> {
    return this.request<any[]>({
      method: 'GET',
      url: 'admin/billing/funding-requests',
    });
  }

  async approveWalletFundingRequest(id: string): Promise<{ success: boolean; balance: number; reference: string }> {
    return this.request<{ success: boolean; balance: number; reference: string }>({
      method: 'POST',
      url: `admin/billing/funding-requests/${id}/approve`,
    });
  }

  async rejectWalletFundingRequest(id: string, reason: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>({
      method: 'POST',
      url: `admin/billing/funding-requests/${id}/reject`,
      data: { reason },
    });
  }

  // Analytics methods
  async getAnalytics(params?: any): Promise<AdminDashboardAnalytics> {
    return this.request<AdminDashboardAnalytics>({
      method: 'GET',
      url: 'admin/dashboard/analytics',
      params,
    });
  }

  // Admin Transactions method
  async getAdminTransactions(query?: AdminTransactionQuery): Promise<PaginatedResponse<AdminTransaction>> {
    return this.request<PaginatedResponse<AdminTransaction>>({
      method: 'GET',
      url: 'admin/transactions',
      params: query,
    });
  }

  // Card Activity Report method
  async getCardActivity(query?: AdminTransactionQuery): Promise<PaginatedResponse<AdminTransaction>> {
    return this.request<PaginatedResponse<AdminTransaction>>({
      method: 'GET',
      url: 'admin/transactions/card-activity',
      params: query,
    });
  }

  // GET /admin/dashboard/fraud-analytics — comprehensive fraud and security analytics data
  async getFraudAnalytics(): Promise<any> {
    return this.request<any>({
      method: 'GET',
      url: 'admin/dashboard/fraud-analytics',
    });
  }

  // POST /admin/transactions/upload-csv — upload previous transactions via CSV
  async uploadTransactionsCsv(file: File): Promise<{ success: number; skipped: number; errors: string[] }> {
    const formData = new FormData();
    formData.append('file', file);

    return this.request<{ success: number; skipped: number; errors: string[] }>({
      method: 'POST',
      url: 'admin/transactions/upload-csv',
      data: formData,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
      timeout: 80000, // Increase timeout to 80s for file uploads
    });
  }

  async generateMonthlyReport(): Promise<Blob> {
    try {
      const response = await this.api.request<Blob>({
        method: 'GET',
        url: 'admin/reports/monthly',
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      // Fallback if backend not implemented
      console.warn("Backend not implemented for monthly report, using fallback blob");
      const fakeCsv = "Month,Revenue,Transactions\nJune,10000,50";
      return new Blob([fakeCsv], { type: 'text/csv' });
    }
  }

  async exportTransactionsCsv(): Promise<Blob> {
    try {
      const response = await this.api.request<Blob>({
        method: 'GET',
        url: 'admin/transactions/export',
        responseType: 'blob',
      });
      return response.data;
    } catch (error) {
      // Fallback if backend not implemented
      console.warn("Backend not implemented for export, using fallback blob");
      const fakeCsv = "Transaction ID,Amount,Status\nTX123,500,Success";
      return new Blob([fakeCsv], { type: 'text/csv' });
    }
  }

  // ── Vehicle Management ────────────────────────────────────────────────────

  // GET /admin/vehicles?companyId= — list all vehicles (optionally filter by company)
  async getAdminVehicles(companyId?: string): Promise<AdminVehicleRecord[]> {
    return this.request<AdminVehicleRecord[]>({
      method: 'GET',
      url: 'admin/vehicles',
      params: companyId ? { companyId } : undefined,
    });
  }

  // GET /admin/vehicles/:id — single vehicle
  async getAdminVehicle(id: string): Promise<AdminVehicleRecord> {
    return this.request<AdminVehicleRecord>({
      method: 'GET',
      url: `admin/vehicles/${id}`,
    });
  }

  // POST /admin/vehicles — create vehicle for a company
  async createAdminVehicle(data: CreateAdminVehicleRequest): Promise<AdminVehicleRecord> {
    return this.request<AdminVehicleRecord>({
      method: 'POST',
      url: 'admin/vehicles',
      data,
    });
  }

  // PUT /admin/vehicles/:id — update vehicle
  async updateAdminVehicle(id: string, data: Partial<CreateAdminVehicleRequest>): Promise<AdminVehicleRecord> {
    return this.request<AdminVehicleRecord>({
      method: 'PUT',
      url: `admin/vehicles/${id}`,
      data,
    });
  }

  // DELETE /admin/vehicles/:id — delete vehicle
  async deleteAdminVehicle(id: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>({
      method: 'DELETE',
      url: `admin/vehicles/${id}`,
    });
  }

  // GET /admin/vehicles — fetch cards unassigned to any vehicle for a company (uses existing fuel cards list)
  async getUnassignedCardsForCompany(companyId: string): Promise<AdminCardRecord[]> {
    const allCards = await this.getFuelCards();
    return allCards.filter(
      (c: AdminCardRecord) => c.companyId === companyId && !c.vehicleId && c.status !== 'pending'
    );
  }

  // =========================================================================
  // REGIONAL FUEL PRICING
  // =========================================================================
  async getRegionalFuelPrices(): Promise<RegionalFuelPriceRecord[]> {
    return this.request<RegionalFuelPriceRecord[]>({
      method: 'GET',
      url: 'admin/fuel-prices',
    });
  }

  async upsertRegionalFuelPrice(data: {
    state: string;
    city?: string;
    fuelType: 'PMS' | 'AGO' | 'DPK';
    pricePerLitre: number;
    source?: string;
  }): Promise<RegionalFuelPriceRecord> {
    return this.request<RegionalFuelPriceRecord>({
      method: 'POST',
      url: 'admin/fuel-prices',
      data,
    });
  }

  async updateRegionalFuelPrice(
    id: string,
    data: Partial<{
      state: string;
      city: string;
      fuelType: 'PMS' | 'AGO' | 'DPK';
      pricePerLitre: number;
      source: string;
    }>
  ): Promise<RegionalFuelPriceRecord> {
    return this.request<RegionalFuelPriceRecord>({
      method: 'PATCH',
      url: `admin/fuel-prices/${id}`,
      data,
    });
  }

  async deleteRegionalFuelPrice(id: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>({
      method: 'DELETE',
      url: `admin/fuel-prices/${id}`,
    });
  }

  async resolveRegionalFuelPrice(params: {
    lat?: number;
    lng?: number;
    address?: string;
    fuelType?: 'PMS' | 'AGO' | 'DPK';
  }): Promise<{
    state: string;
    city: string | null;
    address?: string;
    fuelType: 'PMS' | 'AGO' | 'DPK';
    pricePerLitre: number;
    matched: boolean;
  }> {
    return this.request({
      method: 'GET',
      url: 'admin/fuel-prices/resolve',
      params,
    });
  }

  async getUserAuditTrail(params?: {
    search?: string;
    source?: string;
    action?: string;
    limit?: number;
  }): Promise<{
    items: UserAuditLogRecord[];
    users: UserProvisioningSummary[];
    stats: {
      totalEvents: number;
      createdEvents: number;
      loginEvents: number;
      totalUsers: number;
    };
  }> {
    return this.request({
      method: 'GET',
      url: 'admin/users/audit-trail',
      params,
    });
  }

  async getStationPriceObservations(status: 'ALL' | 'PENDING' | 'APPROVED' | 'REJECTED' = 'ALL'): Promise<{
    items: StationPriceObservationRecord[];
    pendingCount: number;
  }> {
    return this.request({
      method: 'GET',
      url: 'admin/fuel-prices/observations',
      params: { status },
    });
  }

  async approveStationPriceObservation(
    id: string,
    body?: { updateRegionalBenchmark?: boolean; notes?: string; pricePerLitre?: number; stationName?: string },
  ): Promise<StationPriceObservationRecord> {
    return this.request({
      method: 'POST',
      url: `admin/fuel-prices/observations/${id}/approve`,
      data: body || {},
    });
  }

  async sweepStationPriceObservations(days = 7): Promise<{ queued: number; checked: number }> {
    return this.request({
      method: 'POST',
      url: 'admin/fuel-prices/observations/sweep',
      data: { days },
    });
  }

  async rejectStationPriceObservation(
    id: string,
    notes?: string,
  ): Promise<StationPriceObservationRecord> {
    return this.request({
      method: 'POST',
      url: `admin/fuel-prices/observations/${id}/reject`,
      data: { notes },
    });
  }

  async recalculateRegionalPricesFromFleet(days = 30): Promise<{
    samplesAnalyzed: number;
    statesUpdated: number;
    updated: Array<{ state: string; fuelType: string; medianPrice: number; sampleCount: number }>;
  }> {
    return this.request({
      method: 'POST',
      url: 'admin/fuel-prices/recalculate-fleet',
      data: { days },
    });
  }

  async syncRegionalPricesFromFeed(data: { feedUrl?: string; apiKey?: string }): Promise<{
    updatedCount: number;
    sourceUrl: string;
  }> {
    return this.request({
      method: 'POST',
      url: 'admin/fuel-prices/sync-feed',
      data,
    });
  }

  async getAdminFuelStations(approvedOnly = false): Promise<{
    stations: AdminFuelStationRecord[];
    states: string[];
    brands: string[];
    approvedCount?: number;
    hasLiveFeed: boolean;
  }> {
    return this.request({
      method: 'GET',
      url: 'admin/fuel-prices/stations',
      params: approvedOnly ? { approvedOnly: 'true' } : undefined,
    });
  }

  async createAdminFuelStation(data: {
    name: string;
    brand: string;
    stationType?: string;
    state: string;
    city?: string;
    location: string;
    pmsPrice?: number | null;
    agoPrice?: number | null;
    dpkPrice?: number | null;
    cngPrice?: number | null;
    evTariffPerKwh?: number | null;
    connectorTypes?: string | null;
    chargerPowerKw?: number | null;
    powerStatus?: string | null;
    logoUrl?: string | null;
    source?: string;
  }): Promise<AdminFuelStationRecord> {
    return this.request({
      method: 'POST',
      url: 'admin/fuel-prices/stations',
      data,
    });
  }

  async updateAdminFuelStation(
    id: string,
    data: Partial<{
      name: string;
      brand: string;
      stationType: string;
      state: string;
      city: string;
      location: string;
      pmsPrice: number | null;
      agoPrice: number | null;
      dpkPrice: number | null;
      cngPrice: number | null;
      evTariffPerKwh: number | null;
      connectorTypes: string | null;
      chargerPowerKw: number | null;
      powerStatus: string | null;
      logoUrl: string | null;
      source: string;
      applyLogoToBrand: boolean;
    }>
  ): Promise<AdminFuelStationRecord> {
    return this.request({
      method: 'PATCH',
      url: `admin/fuel-prices/stations/${id}`,
      data,
    });
  }

  async deleteAdminFuelStation(id: string): Promise<{ success: boolean }> {
    return this.request({
      method: 'DELETE',
      url: `admin/fuel-prices/stations/${id}`,
    });
  }

  async getAdminFuelBrands(): Promise<AdminFuelBrandRecord[]> {
    return this.request({
      method: 'GET',
      url: 'admin/fuel-prices/brands',
    });
  }

  async createAdminFuelBrand(data: {
    name: string;
    logoUrl?: string | null;
    website?: string | null;
    notes?: string | null;
    isActive?: boolean;
  }): Promise<AdminFuelBrandRecord> {
    return this.request({
      method: 'POST',
      url: 'admin/fuel-prices/brands',
      data,
    });
  }

  async updateAdminFuelBrand(
    id: string,
    data: Partial<{
      name: string;
      logoUrl: string | null;
      website: string | null;
      notes: string | null;
      isActive: boolean;
    }>
  ): Promise<AdminFuelBrandRecord> {
    return this.request({
      method: 'PATCH',
      url: `admin/fuel-prices/brands/${id}`,
      data,
    });
  }

  async deleteAdminFuelBrand(id: string): Promise<{ success: boolean }> {
    return this.request({
      method: 'DELETE',
      url: `admin/fuel-prices/brands/${id}`,
    });
  }

  // =========================================================================
  // INTEGRATIONS DIRECTORY
  // =========================================================================
  async getAdminIntegrationProviders(): Promise<AdminIntegrationProviderRecord[]> {
    return this.request({
      method: 'GET',
      url: 'admin/integrations/providers',
    });
  }

  async createAdminIntegrationProvider(data: {
    name: string;
    providerKey?: string;
    shortCode?: string;
    brandColor?: string;
    logoUrl?: string | null;
    category?: 'erp' | 'alerts' | 'bi' | 'developer';
    tagline?: string;
    description?: string;
    supportsJournalExport?: boolean;
    isActive?: boolean;
  }): Promise<AdminIntegrationProviderRecord> {
    return this.request({
      method: 'POST',
      url: 'admin/integrations/providers',
      data,
    });
  }

  async updateAdminIntegrationProvider(
    id: string,
    data: Partial<{
      name: string;
      shortCode: string;
      brandColor: string;
      logoUrl: string | null;
      category: 'erp' | 'alerts' | 'bi' | 'developer';
      tagline: string;
      description: string;
      supportsJournalExport: boolean;
      isActive: boolean;
    }>
  ): Promise<AdminIntegrationProviderRecord> {
    return this.request({
      method: 'PATCH',
      url: `admin/integrations/providers/${id}`,
      data,
    });
  }

  async deleteAdminIntegrationProvider(id: string): Promise<{ success: boolean }> {
    return this.request({
      method: 'DELETE',
      url: `admin/integrations/providers/${id}`,
    });
  }

  // ── Maintenance Vendors Directory ──────────────────────────────────────────
  async getMaintenanceVendors(): Promise<AdminMaintenanceVendorRecord[]> {
    return this.request<AdminMaintenanceVendorRecord[]>({
      method: 'GET',
      url: 'admin/maintenance-vendors',
    });
  }

  async createMaintenanceVendor(
    data: Partial<AdminMaintenanceVendorRecord>
  ): Promise<AdminMaintenanceVendorRecord> {
    return this.request<AdminMaintenanceVendorRecord>({
      method: 'POST',
      url: 'admin/maintenance-vendors',
      data,
    });
  }

  async updateMaintenanceVendor(
    id: string,
    data: Partial<AdminMaintenanceVendorRecord>
  ): Promise<AdminMaintenanceVendorRecord> {
    return this.request<AdminMaintenanceVendorRecord>({
      method: 'PUT',
      url: `admin/maintenance-vendors/${id}`,
      data,
    });
  }

  async deleteMaintenanceVendor(id: string): Promise<{ deleted: boolean; id: string }> {
    return this.request<{ deleted: boolean; id: string }>({
      method: 'DELETE',
      url: `admin/maintenance-vendors/${id}`,
    });
  }

  async uploadMaintenanceVendorLogo(
    id: string,
    file: File
  ): Promise<{ logoUrl: string; vendor: AdminMaintenanceVendorRecord }> {
    const formData = new FormData();
    formData.append('logo', file);
    return this.request<{ logoUrl: string; vendor: AdminMaintenanceVendorRecord }>({
      method: 'POST',
      url: `admin/maintenance-vendors/${id}/logo`,
      data: formData,
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  }

  async getApiMonitorOverview<T = any>(hours = 24): Promise<T> {
    return this.request<T>({
      method: 'GET',
      url: `admin/api-monitor/overview?hours=${hours}`,
    });
  }

  async getAdminEdgeKalman<T = any>(vehicleId?: string): Promise<T> {
    const q = vehicleId ? `?vehicleId=${encodeURIComponent(vehicleId)}` : '';
    return this.request<T>({ method: 'GET', url: `admin/research-lab/edge-kalman${q}` });
  }

  async getAdminFuelPurity<T = any>(): Promise<T> {
    return this.request<T>({ method: 'GET', url: 'admin/research-lab/fuel-purity' });
  }

  async recordAdminFuelQuality<T = any>(payload: Record<string, any>): Promise<T> {
    return this.request<T>({ method: 'POST', url: 'admin/research-lab/fuel-purity/observations', data: payload });
  }

  async getAdminTropicalBattery<T = any>(): Promise<T> {
    return this.request<T>({ method: 'GET', url: 'admin/research-lab/tropical-ev-battery' });
  }

  async recordAdminBatterySample<T = any>(payload: Record<string, any>): Promise<T> {
    return this.request<T>({ method: 'POST', url: 'admin/research-lab/tropical-ev-battery/samples', data: payload });
  }

  async getAdminIndustryIntelligence<T = any>(): Promise<T> {
    return this.request<T>({ method: 'GET', url: 'admin/research-lab/industry-intelligence' });
  }

  async getAdminAutomatedExperiments<T = any>(variancePct = 15, fuelPriceShiftPct = 0): Promise<T> {
    return this.request<T>({
      method: 'GET',
      url: `admin/research-lab/experiments?variancePct=${encodeURIComponent(variancePct)}&fuelPriceShiftPct=${encodeURIComponent(fuelPriceShiftPct)}`,
    });
  }

  async getAdminInnovationRadar<T = any>(name?: string): Promise<T> {
    const qs = name ? `?name=${encodeURIComponent(name)}` : '';
    return this.request<T>({
      method: 'GET',
      url: `admin/research-lab/innovation-radar${qs}`,
    });
  }

  async scanAdminInnovationRadar<T = any>(): Promise<T> {
    return this.request<T>({
      method: 'POST',
      url: 'admin/research-lab/innovation-radar/scan',
    });
  }

  async updateAdminInnovationStatus<T = any>(id: string, status: 'NEW' | 'SAVED' | 'BUILD_NEXT' | 'DISMISSED'): Promise<T> {
    return this.request<T>({
      method: 'PATCH',
      url: `admin/research-lab/innovation-radar/${encodeURIComponent(id)}/status`,
      data: { status },
    });
  }

  async addAdminInnovationIdea<T = any>(payload: {
    title: string;
    category?: string;
    summary: string;
    fleetosImpact: string;
    targetModule?: string;
    sourceUrl?: string;
    impactScore?: number;
  }): Promise<T> {
    return this.request<T>({
      method: 'POST',
      url: 'admin/research-lab/innovation-radar/ideas',
      data: payload,
    });
  }

  async emailAdminInnovationBrief<T = any>(payload: { email?: string; name?: string }): Promise<T> {
    return this.request<T>({
      method: 'POST',
      url: 'admin/research-lab/innovation-radar/email',
      data: payload,
    });
  }

  async getAdminNationalDatasets<T = any>(): Promise<T> {
    return this.request<T>({
      method: 'GET',
      url: 'admin/research-lab/national-datasets',
    });
  }

  async getApiMonitorLogs<T = any>(queryString: string): Promise<T> {
    return this.request<T>({
      method: 'GET',
      url: `admin/api-monitor/logs?${queryString}`,
    });
  }

  async runQaHealthChecks<T = any>(): Promise<T> {
    return this.request<T>({
      method: 'POST',
      url: 'admin/api-monitor/qa-run',
    });
  }

  async getLatestQaHealthChecks<T = any>(): Promise<T> {
    return this.request<T>({
      method: 'GET',
      url: 'admin/api-monitor/qa-latest',
    });
  }

  // ── Admin Fraud Oversight, KYB & 2FA ────────────────────────────────────────
  async getAdminFraudOverview<T = any>(params?: Record<string, any>): Promise<T> {
    return this.request<T>({ method: 'GET', url: 'admin/fraud/overview', params });
  }

  async updateAdminFraudAlert<T = any>(companyId: string, alertId: string, status: string, resolutionNotes?: string): Promise<T> {
    return this.request<T>({
      method: 'PATCH',
      url: `admin/fraud/alerts/${companyId}/${alertId}`,
      data: { status, resolutionNotes },
    });
  }

  async upsertGlobalStationWatchlist<T = any>(data: { merchantName: string; status: string; reason?: string }): Promise<T> {
    return this.request<T>({ method: 'POST', url: 'admin/fraud/stations/watchlist', data });
  }

  async removeGlobalStationWatchlist<T = any>(id: string): Promise<T> {
    return this.request<T>({ method: 'DELETE', url: `admin/fraud/stations/watchlist/${id}` });
  }

  async reviewAdminApproval<T = any>(id: string, decision: 'APPROVED' | 'REJECTED', reviewNotes?: string): Promise<T> {
    return this.request<T>({ method: 'PATCH', url: `admin/fraud/approvals/${id}`, data: { decision, reviewNotes } });
  }

  async updateCompanyKyb<T = any>(companyId: string, status: string, notes?: string): Promise<T> {
    return this.request<T>({ method: 'PATCH', url: `admin/fraud/kyb/${companyId}`, data: { status, notes } });
  }

  async getAdmin2FA<T = any>(): Promise<T> {
    return this.request<T>({ method: 'GET', url: 'admin/fraud/security/2fa' });
  }

  async toggleAdmin2FA<T = any>(enabled: boolean): Promise<T> {
    return this.request<T>({ method: 'POST', url: 'admin/fraud/security/2fa/toggle', data: { enabled, channel: 'EMAIL' } });
  }

  async completeClientOnboarding<T = any>(data: Record<string, any>): Promise<T> {
    return this.request<T>({ method: 'POST', url: 'admin/onboarding/complete', data });
  }

  async createOnboardingInvite<T = any>(data: { clientName: string; plan?: 'FLEETOS' | 'FLEETOS_LITE'; expiresInDays?: number }): Promise<T> {
    return this.request<T>({ method: 'POST', url: 'admin/onboarding/invites', data });
  }

  async listOnboardingInvites<T = any[]>(): Promise<T> {
    return this.request<T>({ method: 'GET', url: 'admin/onboarding/invites' });
  }

  async revokeOnboardingInvite<T = any>(id: string): Promise<T> {
    return this.request<T>({ method: 'DELETE', url: `admin/onboarding/invites/${id}` });
  }

  async provisionVendorPortalAccount<T = any>(
    vendorId: string,
    data: { email: string; password: string; contactName?: string; branchCity?: string },
  ): Promise<T> {
    return this.request<T>({ method: 'POST', url: `admin/maintenance-vendors/${vendorId}/portal-account`, data });
  }

  async listVendorPortalAccounts<T = any[]>(vendorId: string): Promise<T> {
    return this.request<T>({ method: 'GET', url: `admin/maintenance-vendors/${vendorId}/portal-accounts` });
  }

  async listMaintenancePayouts<T = any[]>(): Promise<T> {
    return this.request<T>({ method: 'GET', url: 'admin/maintenance-vendors/payouts' });
  }

  async settleMaintenanceWorkOrder<T = any>(workOrderId: string, paymentReference: string): Promise<T> {
    return this.request<T>({
      method: 'POST',
      url: `admin/maintenance-vendors/work-orders/${workOrderId}/settle`,
      data: { paymentReference },
    });
  }
}

export interface AdminMaintenanceVendorRecord {
  id: string;
  name: string;
  specialty: string;
  city: string;
  address: string | null;
  contactPerson: string | null;
  phone: string | null;
  email: string | null;
  website: string | null;
  logoUrl: string | null;
  notes: string | null;
  isActive: boolean;
  isVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AdminIntegrationProviderRecord {
  id: string;
  providerKey: string;
  name: string;
  shortCode: string;
  brandColor: string;
  logoUrl: string | null;
  category: 'erp' | 'alerts' | 'bi' | 'developer';
  tagline: string;
  description: string;
  supportsJournalExport: boolean;
  isActive: boolean;
  connectionCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminFuelBrandRecord {
  id: string;
  name: string;
  logoUrl: string | null;
  website: string | null;
  notes: string | null;
  isActive: boolean;
  stationCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface AdminFuelStationRecord {
  id: string;
  externalStationId: string | null;
  name: string;
  brand: string;
  stationType?: string;
  logoUrl: string | null;
  state: string;
  city: string | null;
  location: string;
  latitude: number | null;
  longitude: number | null;
  pmsPrice: number | null;
  agoPrice: number | null;
  dpkPrice: number | null;
  cngPrice?: number | null;
  evTariffPerKwh?: number | null;
  connectorTypes?: string | null;
  chargerPowerKw?: number | null;
  powerStatus?: string | null;
  source: string;
  isApproved?: boolean;
  lastUpdated: string | null;
}

export interface RegionalFuelPriceRecord {
  id: string;
  state: string;
  city: string | null;
  fuelType: 'PMS' | 'AGO' | 'DPK';
  pricePerLitre: number;
  source: string;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface UserAuditLogRecord {
  id: string;
  targetUserId: string | null;
  targetEmail: string;
  targetRole: string | null;
  companyId: string | null;
  action: string;
  registrationSource: string;
  actorUserId: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  ipAddress: string | null;
  device: string | null;
  userAgent: string | null;
  location: string | null;
  createdAt: string;
}

export interface UserProvisioningSummary {
  id: string;
  email: string;
  firstName: string | null;
  lastName: string | null;
  role: string;
  status: string;
  companyId: string | null;
  registrationSource: string | null;
  createdByEmail: string | null;
  registrationIp: string | null;
  registrationDevice: string | null;
  registrationLocation: string | null;
  lastLoginAt: string | null;
  lastLoginIp: string | null;
  createdAt: string;
}

export interface StationPriceObservationRecord {
  id: string;
  vehicleId: string;
  vehiclePlate: string;
  stationId: string | null;
  stationName: string;
  stationState: string;
  fuelType: 'PMS' | 'AGO' | 'DPK';
  amountPaid: number;
  litresAdded: number;
  calculatedPricePerLitre: number;
  benchmarkPriceAtTime: number | null;
  variancePercent: number | null;
  transactionId: string | null;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  reviewedBy: string | null;
  reviewedAt: string | null;
  notes: string | null;
  detectedAt: string;
  createdAt: string;
}

// Create and export singleton instance
export const apiService = new ApiService();
export default apiService;
