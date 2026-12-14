import api from './api';

export interface CompanySettingsUpdate {
  legalName?: string;
  taxId?: string;
  contactEmail?: string;
  contactPhone?: string;
  address?: string;
}

export interface PreferencesUpdate {
  notifications?: {
    email?: boolean;
    sms?: boolean;
    lowBalance?: boolean;
    transactions?: boolean;
    maintenance?: boolean;
    fuelTheft?: boolean;
    fraud?: boolean;
  };
  security?: {
    twoFactorAuth?: boolean;
    sessionTimeout?: number;
  };
  fuelPricing?: {
    enabled?: boolean;
    changeThreshold?: number;
    updateFrequency?: string;
  };
  baseSpeedLimit?: number;
  speedLimitMode?: 'UNIFORM' | 'PER_VEHICLE';
}

export const updateCompanyInfo = async (data: CompanySettingsUpdate) => {
  const response = await api.put('/client/settings/company', data);
  return response.data;
};

export const updatePreferences = async (data: PreferencesUpdate) => {
  const response = await api.put('/client/settings/preferences', data);
  return response.data;
};

export const updatePassword = async (data: { currentPassword?: string; newPassword?: string }) => {
  const response = await api.put('/client/settings/password', data);
  return response.data;
};

export const uploadCompanyLogo = async (file: File) => {
  const formData = new FormData();
  formData.append('logo', file);
  
  const response = await api.post('/client/settings/logo', formData, {
    headers: {
      'Content-Type': 'multipart/form-data',
    },
  });
  return response.data;
};


export interface MaintenanceVendor {
  id: string;
  name: string;
  specialty: string;
  city: string;
  address?: string;
  contactPerson?: string;
  phone?: string;
  email?: string;
  logoUrl?: string;
  isVerified?: boolean;
  isPreferred?: boolean;
  source: 'esn' | 'custom';
  createdAt?: string;
}

export const getMaintenanceVendors = async (): Promise<{
  vendors: MaintenanceVendor[];
  recommendedCatalog: MaintenanceVendor[];
}> => {
  const response = await api.get('/client/settings/maintenance-vendors');
  return response.data;
};

export const addMaintenanceVendor = async (
  payload: Partial<MaintenanceVendor> & { name: string }
): Promise<{ vendor: MaintenanceVendor; vendors: MaintenanceVendor[] }> => {
  const response = await api.post('/client/settings/maintenance-vendors', payload);
  return response.data;
};

export const updateMaintenanceVendor = async (
  vendorId: string,
  payload: Partial<MaintenanceVendor>
): Promise<{ vendor: MaintenanceVendor; vendors: MaintenanceVendor[] }> => {
  const response = await api.put(`/client/settings/maintenance-vendors/${vendorId}`, payload);
  return response.data;
};

export const deleteMaintenanceVendor = async (
  vendorId: string
): Promise<{ deleted: boolean; vendors: MaintenanceVendor[] }> => {
  const response = await api.delete(`/client/settings/maintenance-vendors/${vendorId}`);
  return response.data;
};
