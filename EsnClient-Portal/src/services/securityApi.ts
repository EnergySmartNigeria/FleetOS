import api from './api';
import type { EngineControlMode } from './vehicleService';

export type ZoneCategory = 'OPERATING' | 'RESTRICTED' | 'DEPOT';

export interface GeofenceRecord {
  id: string;
  name: string;
  type: 'TERMINAL' | 'PLATFORM';
  boundaryType: 'CIRCLE' | 'POLYGON';
  zoneCategory: ZoneCategory;
  alertOn: string;
  boundVehicleIds: string[];
  isActive: boolean;
  color: string;
  notifyEmail: boolean;
  notifySms: boolean;
  autoLockCardOnBreach: boolean;
  geom: string;
  radius: number | null;
  vehiclesInsideCount?: number;
  breachingPlates?: string[];
  createdAt: string;
}

export interface SecurityVehiclePin {
  id: string;
  plateNumber: string;
  model: string;
  imei: string | null;
  lat: number | null;
  lng: number | null;
  isOnline: boolean;
  ignitionStatus: boolean;
  lastLocationUpdate: string | null;
  cardId: string | null;
  cardReference: string | null;
  cardStatus: string | null;
}

export interface SecurityBreachItem {
  id: string;
  type: 'RESTRICTED_ZONE_ENTRY' | 'OPERATING_ZONE_EXIT' | 'CURFEW_VIOLATION';
  severity: 'HIGH' | 'MEDIUM';
  zoneId: string | null;
  zoneName: string;
  vehicleId: string;
  plateNumber: string;
  model: string;
  hasIot: boolean;
  relaySupported?: boolean;
  trackerModel?: string | null;
  isImmobilized?: boolean;
  immobilizationMode?: EngineControlMode | null;
  lat: number | null;
  lng: number | null;
  distanceMeters?: number;
  cardId: string | null;
  cardReference: string | null;
  cardStatus: string | null;
  message: string;
  timestamp: string;
}

export interface HardwareAlarmItem {
  id: string;
  vehicleId: string;
  plateNumber: string;
  alarmType: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  alarmTime: string;
}

export interface FuelSecurityFlagItem {
  id: string;
  reference: string;
  amount: number;
  merchant: string;
  vehicleId: string | null;
  plateNumber: string;
  cardId: string | null;
  cardReference: string | null;
  cardStatus: string | null;
  reason: string;
  timestamp: string;
}

export interface SecurityPolicy {
  curfewEnabled: boolean;
  curfewStartHour: number;
  curfewEndHour: number;
  curfewDays: number[];
  notifyEmail: boolean;
  notifySms: boolean;
  fuelGeofenceProtection: boolean;
  autoLockCardOnTamper: boolean;
  autoLockCardOnRestrictedBreach: boolean;
}

export interface SecurityAuditLogItem {
  id: string;
  userEmail: string | null;
  action: string;
  targetType: string;
  targetId: string | null;
  targetLabel: string | null;
  reason: string | null;
  createdAt: string;
}

export interface SecurityOverviewResponse {
  kpis: {
    activeGeofences: number;
    totalGeofences: number;
    vehiclesInsideZones: number;
    totalVehicles: number;
    activeBreaches: number;
    tamperAlerts24h: number;
    curfewViolations: number;
    fuelSecurityFlags: number;
    lockedCards: number;
  };
  geofences: GeofenceRecord[];
  vehicles: SecurityVehiclePin[];
  liveBreaches: SecurityBreachItem[];
  hardwareAlarms: HardwareAlarmItem[];
  fuelSecurityFlags: FuelSecurityFlagItem[];
  policy: SecurityPolicy;
  auditLogs: SecurityAuditLogItem[];
}

export const getSecurityOverview = async (): Promise<SecurityOverviewResponse> => {
  const res = await api.get<SecurityOverviewResponse>('/client/security/overview');
  return res.data;
};

export const createGeofence = async (payload: {
  name: string;
  boundaryType: 'CIRCLE' | 'POLYGON';
  zoneCategory: ZoneCategory;
  geom: string;
  radius?: number;
  boundVehicleIds?: string[];
  color?: string;
  notifyEmail?: boolean;
  notifySms?: boolean;
  autoLockCardOnBreach?: boolean;
}): Promise<GeofenceRecord> => {
  const res = await api.post<GeofenceRecord>('/client/geofences', {
    type: 'PLATFORM',
    ...payload,
  });
  return res.data;
};

export const updateGeofence = async (
  id: string,
  payload: Partial<GeofenceRecord>
): Promise<GeofenceRecord> => {
  const res = await api.put<GeofenceRecord>(`/client/geofences/${id}`, payload);
  return res.data;
};

export const deleteGeofence = async (id: string): Promise<{ deleted: boolean }> => {
  const res = await api.delete<{ deleted: boolean }>(`/client/geofences/${id}`);
  return res.data;
};

export const updateSecurityPolicy = async (
  policy: Partial<SecurityPolicy>
): Promise<{ policy: SecurityPolicy }> => {
  const res = await api.put<{ policy: SecurityPolicy }>('/client/security/policy', policy);
  return res.data;
};

export const executeEnginePlaybook = async (payload: {
  vehicleId: string;
  action: 'cutoff' | 'restore';
  mode?: EngineControlMode;
  reason?: string;
}): Promise<{
  success: boolean;
  isImmobilized?: boolean;
  immobilizationMode?: EngineControlMode | null;
  message: string;
}> => {
  const res = await api.post('/client/security/playbook/engine', payload);
  return res.data;
};

export const executeCardLockPlaybook = async (payload: {
  cardId: string;
  action: 'LOCK' | 'UNLOCK';
  reason?: string;
}): Promise<{ success: boolean; status: string; message: string }> => {
  const res = await api.post<{ success: boolean; status: string; message: string }>(
    '/client/security/playbook/card-lock',
    payload
  );
  return res.data;
};

export const sendBreachNotification = async (payload: {
  plateNumber: string;
  title: string;
  message: string;
  vehicleId?: string;
  lat?: number | null;
  lng?: number | null;
}): Promise<{
  success: boolean;
  emailSent: boolean;
  smsSent: boolean;
  recipientEmails?: string[];
  recipientPhones?: string[];
  details?: string[];
}> => {
  const res = await api.post('/client/security/playbook/notify', payload);
  return res.data;
};
