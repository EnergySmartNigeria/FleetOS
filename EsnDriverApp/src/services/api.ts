import * as SecureStore from 'expo-secure-store';

export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://api.energysmartng.com/api/v1';

const TOKEN_KEY = 'esn_driver_jwt';
const DRIVER_KEY = 'esn_driver_profile';

export interface DriverProfile {
  id: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  email: string;
  phoneNumber: string;
  licenseNumber: string;
  licenseExpiry: string | null;
  staffId: string | null;
  region: string | null;
  companyId: string;
  companyName: string;
  companyLogoUrl: string | null;
  productTier: 'FLEETOS' | 'FLEETOS_LITE';
}

export interface DriverHomeResponse {
  year: number;
  productTier: 'FLEETOS' | 'FLEETOS_LITE';
  loyalty: {
    annualPoints: number;
    tier: string;
    nextTier: string | null;
    nextThreshold: number;
    progressPct: number;
    rules: {
      RECEIPT_VERIFIED: number;
      STATION_PRICE_REPORT: number;
      PRETRIP_INSPECTION: number;
    };
  };
  vehicle: {
    id: string;
    plateNumber: string;
    make?: string;
    model?: string;
    year?: number;
    tankCapacity: number;
    fuelLevelPct: number | null;
    remainingLiters: number | null;
    currentMileage: number;
    speedLimit: number;
    lastServiceOdometer: number | null;
    serviceInterval: number;
    card: {
      cardReference: string;
      maskedCardNumber?: string;
      balance: number;
      status: string;
      dailyLimit: number | null;
    } | null;
  } | null;
  preTripDoneToday: boolean;
  recentReceipts: Array<{
    id: string;
    plateNumber: string;
    stationName: string;
    fuelType: string;
    amountNgn: number;
    liters?: number;
    pointsAwarded: number;
    createdAt: string;
  }>;
  recentPrices: Array<{
    id: string;
    stationName: string;
    brand?: string;
    fuelType: string;
    pricePerLiter: number;
    pointsAwarded: number;
    createdAt: string;
  }>;
}

export interface DriverRewardsResponse {
  year: number;
  annualPoints: number;
  totalEntries: number;
  tier: string;
  nextTier: string | null;
  nextThreshold: number;
  progressPct: number;
  rules: {
    RECEIPT_VERIFIED: number;
    STATION_PRICE_REPORT: number;
    PRETRIP_INSPECTION: number;
  };
  ledger: Array<{
    id: string;
    action: string;
    points: number;
    description: string;
    createdAt: string;
  }>;
  leaderboard: Array<{
    rank: number;
    driverId: string;
    driverName: string;
    points: number;
    isMe: boolean;
  }>;
}

export const saveSession = async (token: string, driver: DriverProfile) => {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  await SecureStore.setItemAsync(DRIVER_KEY, JSON.stringify(driver));
};

export const loadSession = async (): Promise<{ token: string; driver: DriverProfile } | null> => {
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  const raw = await SecureStore.getItemAsync(DRIVER_KEY);
  if (!token || !raw) return null;
  try {
    return { token, driver: JSON.parse(raw) as DriverProfile };
  } catch {
    return null;
  }
};

export const clearSession = async () => {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await SecureStore.deleteItemAsync(DRIVER_KEY);
};

async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = await SecureStore.getItemAsync(TOKEN_KEY);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg =
      Array.isArray(data?.message) ? data.message[0] : data?.message || `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}

export const driverApi = {
  login: (identifier: string, pin: string) =>
    apiRequest<{ accessToken: string; driver: DriverProfile }>('/driver/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, pin }),
    }),

  getHome: () => apiRequest<DriverHomeResponse>('/driver/home'),

  submitReceipt: (payload: {
    stationName: string;
    fuelType: 'PMS' | 'AGO';
    amountNgn: number;
    liters?: number;
    odometerKm?: number;
    receiptPhoto?: string;
    odometerPhoto?: string;
    latitude?: number;
    longitude?: number;
    notes?: string;
  }) =>
    apiRequest<{ id: string; status: string; pointsAwarded: number; message: string }>(
      '/driver/receipts',
      { method: 'POST', body: JSON.stringify(payload) }
    ),

  submitStationPrice: (payload: {
    stationName: string;
    brand?: string;
    region?: string;
    fuelType: 'PMS' | 'AGO';
    pricePerLiter: number;
    pumpPhoto?: string;
    latitude?: number;
    longitude?: number;
  }) =>
    apiRequest<{ id: string; pointsAwarded: number; message: string }>('/driver/station-prices', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getRewards: () => apiRequest<DriverRewardsResponse>('/driver/rewards'),

  submitPreTrip: (payload: {
    odometerKm?: number;
    checklist: Record<string, boolean>;
    hasDefect: boolean;
    defectNotes?: string;
  }) =>
    apiRequest<{ id: string; pointsAwarded: number; message: string }>('/driver/pre-trip', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  submitSos: (payload: {
    faultType: string;
    severity?: string;
    description?: string;
    photoData?: string;
    latitude?: number;
    longitude?: number;
  }) =>
    apiRequest<{ id: string; status: string; plateNumber: string; message: string }>('/driver/sos', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getDispatchMessages: () =>
    apiRequest<{
      vehicleId: string | null;
      plateNumber: string | null;
      messages: Array<{
        id: string;
        sender: 'DISPATCH' | 'DRIVER';
        messageType: 'TEXT' | 'VOICE_NOTE' | 'CALL_LOG';
        content: string;
        createdAt: string;
      }>;
    }>('/driver/messages'),

  replyToDispatch: (content: string) =>
    apiRequest<{ success: boolean; message: any }>('/driver/messages', {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),

  getStations: (params?: { stationType?: 'FUEL' | 'EV' | 'ALL'; state?: string; search?: string }) => {
    const qs = new URLSearchParams();
    if (params?.stationType) qs.set('stationType', params.stationType);
    if (params?.state && params.state !== 'All') qs.set('state', params.state);
    if (params?.search) qs.set('search', params.search);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiRequest<{
      stations: Array<{
        id: string;
        name: string;
        brand: string;
        stationType?: string;
        state: string;
        city: string | null;
        location: string;
        latitude: number | null;
        longitude: number | null;
        pmsPrice: number | null;
        agoPrice: number | null;
        cngPrice?: number | null;
        evTariffPerKwh?: number | null;
        connectorTypes?: string | null;
        chargerPowerKw?: number | null;
        powerStatus?: string | null;
        source: string;
      }>;
      states: string[];
      brands: string[];
    }>(`/driver/stations${suffix}`);
  },
};
