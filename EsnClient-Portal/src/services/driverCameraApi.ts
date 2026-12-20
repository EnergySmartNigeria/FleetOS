import api from './api';

export interface DriverMessageItem {
  id: string;
  companyId: string;
  vehicleId: string;
  plateNumber: string;
  driverName: string | null;
  sender: 'DISPATCH' | 'DRIVER';
  senderEmail: string | null;
  messageType: 'TEXT' | 'VOICE_NOTE' | 'CALL_LOG';
  content: string;
  createdAt: string;
}

export interface DriverCameraFeed {
  vehicleId: string;
  plateNumber: string;
  model: string;
  driverName: string;
  driverInitials: string;
  status: 'LIVE' | 'LOW_SIGNAL' | 'OFFLINE';
  signal: 'Strong' | 'Weak' | 'None';
  speedKmh: number;
  fuelPct: number;
  isLowFuel: boolean;
  locationLabel: string;
  lat: number | null;
  lng: number | null;
  imei: string | null;
  cameraImei?: string | null;
  activeCameraImei?: string | null;
  streamUrl: string | null;
  lastUpdated: string | null;
  messages: DriverMessageItem[];
}

export interface DriverCameraOverviewResponse {
  kpis: {
    totalFeeds: number;
    liveCount: number;
    lowSignalCount: number;
    offlineCount: number;
    alertCount: number;
  };
  feeds: DriverCameraFeed[];
  recentMessages: DriverMessageItem[];
}

export const getDriverCameraOverview = async (): Promise<DriverCameraOverviewResponse> => {
  const res = await api.get<DriverCameraOverviewResponse>('/client/driver-camera/overview');
  return res.data;
};

export const sendDriverIntercomMessage = async (payload: {
  vehicleId: string;
  content: string;
  messageType?: 'TEXT' | 'VOICE_NOTE' | 'CALL_LOG';
}): Promise<{ success: boolean; message: DriverMessageItem }> => {
  const res = await api.post('/client/driver-camera/messages', payload);
  return res.data;
};

export interface LiveStreamResponse {
  available: boolean;
  mode: 'stream' | 'page' | 'none';
  channel: '1' | '2';
  appId: string | null;
  streamUrl: string | null;
  pageUrl: string | null;
  imei: string | null;
  reason?: string;
}

export const startDriverLiveStream = async (
  vehicleId: string,
  channel: '1' | '2' = '1',
  voice: '0' | '1' = '1',
  preferMode: 'stream' | 'intercom' = 'stream',
): Promise<LiveStreamResponse> => {
  const res = await api.post<LiveStreamResponse>(`/client/driver-camera/${vehicleId}/stream/start`, {
    channel,
    voice,
    preferMode,
  });
  return res.data;
};

export const stopDriverLiveStream = async (
  vehicleId: string,
  channel: '1' | '2' = '1',
  appId?: string | null,
): Promise<{ success: boolean; closed: boolean }> => {
  const res = await api.post(`/client/driver-camera/${vehicleId}/stream/stop`, {
    channel,
    appId: appId || undefined,
  });
  return res.data;
};
