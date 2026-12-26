import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchFuelStatuses } from '@/store/slices/fuelStatusSlice';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import CommandCenterMapbox from '@/components/CommandCenterMapbox';
import { formatConsumption } from '@/utils/fuelConsumptionTracker';
import {
  getFleetAlarms,
  getFleetIncidents,
  getLiveVehiclePositions,
  type VehicleAlarm,
  type SafetyIncident,
  type LiveVehiclePosition,
} from '@/services/vehicleService';
import { getSecurityOverview, type GeofenceRecord } from '@/services/securityApi';
import { MAP_TILE_LAYERS as CC_TILE_LAYERS, type MapStyle as CCMapStyle } from '@/config/mapTiles';

const CommandCenterPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { vehicles, isLoading } = useAppSelector((state) => state.fuelStatus);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(() => searchParams.get('vehicleId'));
  const [isMapFullscreen, setIsMapFullscreen] = useState(false);
  const [ccMapStyle, setCcMapStyle] = useState<CCMapStyle>('dark');
  const [showGeofences, setShowGeofences] = useState(true);
  const [ccGeofences, setCcGeofences] = useState<GeofenceRecord[]>([]);
  const [fitFleetTrigger, setFitFleetTrigger] = useState(0);
  const [tableSearch, setTableSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | 'Alert' | 'Idling' | 'Offline' | 'Good'>('All');
  const [hardwareAlarms, setHardwareAlarms] = useState<VehicleAlarm[]>([]);
  const [safetyIncidents, setSafetyIncidents] = useState<SafetyIncident[]>([]);
  const [livePositions, setLivePositions] = useState<Record<string, LiveVehiclePosition>>({});

  useEffect(() => {
    if (!isMapFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsMapFullscreen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMapFullscreen]);

  useEffect(() => {
    const loadLivePositions = () => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      getLiveVehiclePositions()
        .then((rows) => {
          if (!Array.isArray(rows)) return;
          const nextMap: Record<string, LiveVehiclePosition> = {};
          for (const r of rows) {
            const k = r.id || r.vehicleId;
            if (k) nextMap[k] = r;
          }
          setLivePositions(nextMap);
        })
        .catch(() => {});
    };

    const loadAll = () => {
      dispatch(fetchFuelStatuses());
      getFleetAlarms().then(setHardwareAlarms).catch(() => {});
      getFleetIncidents().then(setSafetyIncidents).catch(() => {});
      getSecurityOverview()
        .then((res) => setCcGeofences((res.geofences || []).filter((g) => g.isActive)))
        .catch(() => {});
    };
    loadAll();
    loadLivePositions();

    // Heavy summary + alerts refresh every 30 seconds; lightweight Jimi GPS positions poll every 10 seconds
    const heavyInterval = setInterval(loadAll, 30000);
    const liveInterval = setInterval(loadLivePositions, 10000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        loadLivePositions();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      clearInterval(heavyInterval);
      clearInterval(liveInterval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [dispatch]);

  const isTamperSignal = (label?: string, typeId?: string | number) => {
    if (typeId != null && ['2', '4', '9', '14', '22', '23', '24', '50', '99', '100', '191'].includes(String(typeId))) {
      return true;
    }
    const text = (label || '').toLowerCase();
    return (
      text.includes('tamper') ||
      text.includes('power cut') ||
      text.includes('power off') ||
      text.includes('power disconnect') ||
      text.includes('unplug') ||
      text.includes('plug-out') ||
      text.includes('plug out') ||
      text.includes('pull out') ||
      text.includes('pull-out') ||
      text.includes('removal') ||
      text.includes('disassembl') ||
      text.includes('cover open') ||
      text.includes('light sensor') ||
      text.includes('antenna') ||
      text.includes('jamming') ||
      text.includes('sim change')
    );
  };

  // Track the latest tamper alarm/incident timestamp per vehicle within the last 24h
  const latestTamperByVehicle = useMemo(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    const map = new Map<string, number>();
    const bump = (vid: string, ts: number) => {
      if (!vid || ts < cutoff) return;
      const prev = map.get(vid) || 0;
      if (ts > prev) map.set(vid, ts);
    };
    for (const a of hardwareAlarms) {
      const ts = new Date(a.alarmTime || a.createdAt || 0).getTime();
      if (isTamperSignal(a.alertTypeName || a.alarmType, (a as any).alertTypeId)) {
        bump(a.vehicleId, ts);
      }
    }
    for (const inc of safetyIncidents) {
      const ts = new Date(inc.timestamp || 0).getTime();
      if (isTamperSignal(inc.type)) {
        bump(inc.vehicleId, ts);
      }
    }
    return map;
  }, [hardwareAlarms, safetyIncidents]);

  // Process vehicle data
  const vehicleStatusData = useMemo(() => {
    if (!vehicles) return [];

    return vehicles.map((v) => {
      let status: 'Good' | 'Idling' | 'Alert' | 'Offline' = 'Good';
      let flag = '—';

      const vehKey = v.id || v.vehicleId;
      const live = livePositions[vehKey];

      const actualSpeed = live?.currentSpeed ?? (v as any).currentSpeed ?? (v as any).speed ?? 0;
      const actualIgnition = live?.ignitionStatus ?? v.ignitionStatus;
      const actualOnline = live?.isOnline ?? v.isOnline;
      const actualHeartbeat = live?.lastHeartbeat ?? v.lastHeartbeat;

      let speed = `${Math.round(actualSpeed)} km/h`;
      let driverScore = (v as any).driverScore ?? 'N/A';

      const nowMs = Date.now();
      const hbMs = actualHeartbeat ? new Date(actualHeartbeat).getTime() : 0;
      const hbRecent = hbMs > 0 && (nowMs - hbMs) <= 30 * 60 * 1000;
      const isConsideredOnline = Boolean(actualOnline) && (hbMs === 0 || hbRecent);

      // A tamper alert only keeps the vehicle in active 'Alert' state if it occurred within the last 15 mins
      // OR the tracker has not yet reconnected with a newer live heartbeat after the tamper event.
      const latestTamperMs = latestTamperByVehicle.get(vehKey) || 0;
      const hasRecoveredAfterTamper =
        latestTamperMs > 0 &&
        isConsideredOnline &&
        hbMs > latestTamperMs + 2 * 60 * 1000 &&
        nowMs - latestTamperMs > 15 * 60 * 1000;
      const isActiveTamper = latestTamperMs > 0 && !hasRecoveredAfterTamper;

      // Determine Status & Flags based on available telemetry
      if (isActiveTamper) {
        status = 'Alert';
        flag = 'Tamper Alert';
      } else if (!isConsideredOnline) {
        status = 'Offline';
        const serviceExpiry = (v as any).serviceExpiry ? new Date((v as any).serviceExpiry).getTime() : 0;
        if (serviceExpiry > 0 && serviceExpiry < nowMs) {
          flag = 'Service expired';
        } else if (hbMs > 0) {
          const minsAgo = Math.floor((nowMs - hbMs) / 60000);
          if (minsAgo >= 1440) {
            const d = Math.floor(minsAgo / 1440);
            const h = Math.floor((minsAgo % 1440) / 60);
            flag = h > 0 ? `Disconnected (${d}d ${h}h ago)` : `Disconnected (${d}d ago)`;
          } else if (minsAgo >= 60) {
            const h = Math.floor(minsAgo / 60);
            const m = minsAgo % 60;
            flag = m > 0 ? `Disconnected (${h}h ${m}m ago)` : `Disconnected (${h}h ago)`;
          } else if (minsAgo > 0) {
            flag = `Disconnected (${minsAgo}m ago)`;
          } else {
            flag = 'Disconnected';
          }
        } else {
          flag = (v as any).imei ? 'Disconnected' : 'No tracker';
        }
      } else if (v.fuelLevel != null && v.fuelLevel > 0 && v.fuelLevel <= 20) {
        status = 'Alert';
        flag = 'Low fuel';
      } else if (actualIgnition && actualSpeed === 0) {
        status = 'Idling';
        flag = 'Engine idling';
        speed = '0 km/h';
      } else if (actualSpeed > 0) {
        status = 'Good';
        flag = 'In transit';
      } else if (!actualIgnition) {
        status = 'Good';
        flag = 'Parked';
        speed = '0 km/h';
      }

      // Use real Jimi IoT locations strictly (10s live overlay falls back to fleet-summary DB cache)
      const rawLat = live?.lat ?? (v as any).lat ?? (v as any).lastLatitude ?? null;
      const rawLng = live?.lng ?? (v as any).lng ?? (v as any).lastLongitude ?? null;
      const lat = rawLat != null && !isNaN(Number(rawLat)) && Number(rawLat) !== 0 ? Number(rawLat) : null;
      const lng = rawLng != null && !isNaN(Number(rawLng)) && Number(rawLng) !== 0 ? Number(rawLng) : null;
      const heading = live?.heading ?? (v as any).heading ?? null;

      const consumption = v.currentFuelConsumption;
      const consumptionMethod = v.currentConsumptionMethod || 'L/h';
      const consumptionLabel = formatConsumption(consumption, consumptionMethod);

      return {
        id: vehKey,
        plate: v.plateNumber || 'Unknown',
        make: v.make || '',
        model: v.model || '',
        speed,
        usedToday: (() => {
          const iotLitres = Number((v as any).fuelUsedToday || 0);
          const metaLitres = Number(v.litres || 0);
          const cardSpend = Number((v as any).usedToday || 0);
          const fuelVal = iotLitres > 0 ? iotLitres : (metaLitres > 0 ? metaLitres : (cardSpend > 0 ? cardSpend / 1350 : 0));
          return fuelVal > 0 ? `${fuelVal.toFixed(1)} L` : '0 L';
        })(),
        driverScore,
        flag,
        status,
        lat,
        lng,
        heading,
        address: ((v as any).lastAddress as string | null) || null,
        lastHeartbeat: actualHeartbeat,
        consumptionLabel,
      };
    });
  }, [vehicles, latestTamperByVehicle, livePositions]);

  // Vehicles with valid GPS coordinates for the map (with small spider offset when parked together)
  const mappedVehicles = useMemo(() => {
    const valid = vehicleStatusData.filter((v) => v.lat !== null && v.lng !== null);
    const placed: Array<typeof valid[number] & { displayLat: number; displayLng: number }> = [];
    for (const v of valid) {
      const baseLat = v.lat!;
      const baseLng = v.lng!;
      // Count how many already-placed vehicles are within ~35m of this coordinate
      const clusterIndex = placed.filter(
        (p) => Math.abs(p.lat! - baseLat) < 0.00035 && Math.abs(p.lng! - baseLng) < 0.00035
      ).length;
      if (clusterIndex === 0) {
        placed.push({ ...v, displayLat: baseLat, displayLng: baseLng });
      } else {
        const angle = ((clusterIndex - 1) * (2 * Math.PI)) / 6 + Math.PI / 6;
        const offset = 0.00045; // ~50m visual separation at depot zoom without pushing pins off-block
        placed.push({
          ...v,
          displayLat: baseLat + Math.sin(angle) * offset,
          displayLng: baseLng + Math.cos(angle) * offset,
        });
      }
    }
    return placed;
  }, [vehicleStatusData]);

  // Selected vehicle object (prefer mappedVehicles entry so displayLat/displayLng are included)
  const selectedVehicle = useMemo(() => {
    if (!selectedVehicleId) return null;
    return (
      mappedVehicles.find((v) => v.id === selectedVehicleId) ||
      vehicleStatusData.find((v) => v.id === selectedVehicleId) ||
      null
    );
  }, [mappedVehicles, vehicleStatusData, selectedVehicleId]);

  // Calculate aggregates
  const activeCount = vehicleStatusData.filter((v) => v.status === 'Good').length;
  const idlingCount = vehicleStatusData.filter((v) => v.status === 'Idling').length;
  const alertCount = vehicleStatusData.filter((v) => v.status === 'Alert' || v.status === 'Offline').length;
  const totalCount = vehicleStatusData.length || 1; // avoid div by 0
  const fleetHealth = Math.round(((activeCount + idlingCount) / totalCount) * 100);

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Alert':
        return 'text-[#EF4444] bg-[#2A181A] border-[#3E2124]';
      case 'Idling':
        return 'text-[#EAB308] bg-[#2B2314] border-[#3E311A]';
      case 'Offline':
        return 'text-gray-400 bg-gray-800 border-gray-700';
      case 'Good':
        return 'text-[#22C55E] bg-[#1B2721] border-[#273B2E]';
      default:
        return 'text-gray-400';
    }
  };

  const getStatusDot = (status: string) => {
    switch (status) {
      case 'Alert':
        return 'bg-[#EF4444]';
      case 'Idling':
        return 'bg-[#EAB308]';
      case 'Offline':
        return 'bg-gray-500';
      case 'Good':
        return 'bg-[#22C55E]';
      default:
        return 'bg-gray-500';
    }
  };

  // Sort: Alerts first, then Idling, Offline, Good, with optional search & status filter
  const sortedVehicles = useMemo(() => {
    const order: Record<string, number> = { Alert: 0, Idling: 1, Offline: 2, Good: 3 };
    const q = tableSearch.trim().toLowerCase();
    return [...vehicleStatusData]
      .filter((v) => {
        if (statusFilter !== 'All' && v.status !== statusFilter) return false;
        if (!q) return true;
        return (
          v.plate.toLowerCase().includes(q) ||
          (v.address || '').toLowerCase().includes(q) ||
          v.flag.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (order[a.status] ?? 4) - (order[b.status] ?? 4));
  }, [vehicleStatusData, tableSearch, statusFilter]);

  const alerts = useMemo(() => {
    const vehicleById = new Map(vehicleStatusData.map((v) => [v.id, v]));

    const JIMI_ALARM_LABELS: Record<string, string> = {
      '2': 'Power Cut Off Alert',
      '3': 'Vibration Alert',
      '4': 'Power Disconnect Alert',
      '9': 'Device Removal / Tamper Alert',
      '14': 'External Power Cut Alert',
      '22': 'OBD / Device Unplug Alert',
      '23': 'Disassembly / Light Sensor Tamper',
      '24': 'GPS Antenna Cut Alert',
      '25': 'Internal Low Battery Alert',
      '44': 'Collision Alert',
      '48': 'Harsh Cornering Alert',
      '50': 'Cover Open Tamper Alert',
      '99': 'Device Pull-Out Alert',
      '100': 'Device Disassembly Alert',
      '191': 'Device Plug-out Alert',
      '224': 'Device Plug-in Alert',
      'carFault': 'Vehicle Fault Alert',
    };

    const alarmItems = hardwareAlarms.slice(0, 10).map((a) => {
      const veh = vehicleById.get(a.vehicleId);
      const rawId = String((a as any).alertTypeId || a.alarmType || '');
      const rawLabel = a.alertTypeName || a.alarmType || 'Hardware Alert';
      const label = (rawLabel === rawId && JIMI_ALARM_LABELS[rawId]) ? JIMI_ALARM_LABELS[rawId] : rawLabel;
      return {
        id: a.vehicleId,
        plate: veh?.plate || a.imei,
        flag: label,
        status: 'Alert' as const,
        lat: a.latitude ?? veh?.lat ?? null,
        lng: a.longitude ?? veh?.lng ?? null,
        address: veh?.address || null,
        lastHeartbeat: a.alarmTime || a.createdAt,
        source: 'alarm' as const,
        isTamper: isTamperSignal(label, rawId),
      };
    });

    const incidentItems = safetyIncidents.slice(0, 10).map((inc) => {
      const veh = vehicleById.get(inc.vehicleId);
      return {
        id: inc.vehicleId,
        plate: veh?.plate || 'Vehicle',
        flag: `${inc.type.replace(/_/g, ' ')} (${inc.severity})`,
        status: 'Alert' as const,
        lat: veh?.lat ?? null,
        lng: veh?.lng ?? null,
        address: veh?.address || null,
        lastHeartbeat: inc.timestamp,
        source: 'incident' as const,
        isTamper: isTamperSignal(inc.type),
      };
    });

    const stateItems = vehicleStatusData
      .filter((v) => (v.status === 'Alert' && v.flag !== 'Tamper Alert') || v.status === 'Offline')
      .slice(0, 8)
      .map((v) => ({
        ...v,
        source: 'state' as const,
        isTamper: false,
      }));

    // Deduplicate tamper incident rows that mirror a hardware alarm for the same vehicle within 2 minutes
    const dedupedIncidents = incidentItems.filter((inc) => {
      if (!inc.isTamper) return true;
      const incMs = new Date(inc.lastHeartbeat || 0).getTime();
      return !alarmItems.some(
        (al) =>
          al.isTamper &&
          al.id === inc.id &&
          Math.abs(new Date(al.lastHeartbeat || 0).getTime() - incMs) <= 2 * 60 * 1000
      );
    });

    return [...alarmItems, ...dedupedIncidents, ...stateItems]
      .sort((a, b) => {
        if (a.isTamper !== b.isTamper) return a.isTamper ? -1 : 1;
        return new Date(b.lastHeartbeat || 0).getTime() - new Date(a.lastHeartbeat || 0).getTime();
      })
      .slice(0, 15);
  }, [vehicleStatusData, hardwareAlarms, safetyIncidents]);

  return (
    <DashboardLayout>
      <PageHeader />
      <div className='flex-1 flex flex-col min-h-0 bg-[#111318] overflow-hidden'>
        {/* Dark Header */}
        <div className='flex flex-col sm:flex-row sm:items-center justify-between py-5 px-6 border-b border-[#1A1D24] space-y-3 sm:space-y-0 shrink-0'>
          <div>
            <h1 className='text-xl font-bold text-white'>Enterprise Fleet Command Center</h1>
            <p className='text-xs text-gray-500 mt-1'>Live • auto-refreshes every 30 seconds</p>
          </div>
          <div className='flex items-center space-x-3'>
            <div className='flex items-center space-x-2 text-gray-400 text-xs font-medium bg-[#1A1D24] px-3 py-1.5 rounded-lg border border-[#2A2E39]'>
              <span className='w-2 h-2 rounded-full bg-[#22C55E] animate-pulse'></span>
              <span>Live - {new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit', second: '2-digit' })}</span>
            </div>
          </div>
        </div>

        <div className='flex-1 flex flex-col space-y-4 p-6 overflow-y-auto min-h-0'>
          {/* Top Stats Cards */}
          <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4'>
            {/* Active vehicles */}
            <div className='bg-[#1A1D24] rounded-xl p-4 flex items-center space-x-4 border border-[#2A2E39]/60 shadow-sm'>
              <div className='w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400/25 via-emerald-500/15 to-emerald-950/60 border border-emerald-400/35 flex items-center justify-center shadow-[0_6px_16px_rgba(16,185,129,0.2),inset_0_1px_1px_rgba(255,255,255,0.25)]'>
                <svg className="w-7 h-7 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]" viewBox="0 0 24 24" fill="none">
                  <path d="M4.5 13L6.1 8.5C6.4 7.6 7.2 7 8.2 7H15.8C16.8 7 17.6 7.6 17.9 8.5L19.5 13H4.5Z" fill="#6EE7B7"/>
                  <path d="M7 9H17L18 12H6L7 9Z" fill="#0F172A"/>
                  <rect x="2.5" y="12" width="19" height="5.5" rx="2.2" fill="#10B981"/>
                  <rect x="4" y="13.5" width="3" height="1.5" rx="0.7" fill="#FEF08A"/>
                  <rect x="17" y="13.5" width="3" height="1.5" rx="0.7" fill="#FEF08A"/>
                  <circle cx="7" cy="18" r="2.2" fill="#1E293B" stroke="#D1FAE5" strokeWidth="1"/>
                  <circle cx="17" cy="18" r="2.2" fill="#1E293B" stroke="#D1FAE5" strokeWidth="1"/>
                </svg>
              </div>
              <div>
                <div className='text-[26px] font-bold text-[#22C55E] leading-none mb-1'>{activeCount}</div>
                <div className='text-xs text-gray-400'>Active vehicles</div>
              </div>
            </div>

            {/* Idling */}
            <div className='bg-[#1A1D24] rounded-xl p-4 flex items-center space-x-4 border border-[#2A2E39]/60 shadow-sm'>
              <div className='w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400/25 via-amber-500/15 to-amber-950/60 border border-amber-400/35 flex items-center justify-center shadow-[0_6px_16px_rgba(245,158,11,0.2),inset_0_1px_1px_rgba(255,255,255,0.25)]'>
                <svg className="w-7 h-7 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="9.5" fill="#F59E0B"/>
                  <circle cx="12" cy="12" r="7.5" fill="#FFFBEB"/>
                  <path d="M12 7.5V12.2L15.2 14" stroke="#B45309" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                  <circle cx="12" cy="12" r="1.2" fill="#D97706"/>
                </svg>
              </div>
              <div>
                <div className='text-[26px] font-bold text-[#EAB308] leading-none mb-1'>{idlingCount}</div>
                <div className='text-xs text-gray-400'>Idling</div>
              </div>
            </div>

            {/* Active alerts */}
            <div className='bg-[#1A1D24] rounded-xl p-4 flex items-center space-x-4 border border-[#2A2E39]/60 shadow-sm'>
              <div className='w-12 h-12 rounded-2xl bg-gradient-to-br from-rose-400/25 via-rose-500/15 to-rose-950/60 border border-rose-400/35 flex items-center justify-center shadow-[0_6px_16px_rgba(239,68,68,0.22),inset_0_1px_1px_rgba(255,255,255,0.25)]'>
                <svg className="w-7 h-7 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]" viewBox="0 0 24 24" fill="none">
                  <path d="M10.4 3.6C11.1 2.4 12.9 2.4 13.6 3.6L21.3 17C22 18.2 21.1 19.8 19.7 19.8H4.3C2.9 19.8 2 18.2 2.7 17L10.4 3.6Z" fill="#EF4444"/>
                  <path d="M12 8.5V13.5" stroke="#FEF2F2" strokeWidth="2.2" strokeLinecap="round"/>
                  <circle cx="12" cy="16.5" r="1.2" fill="#FEF2F2"/>
                </svg>
              </div>
              <div>
                <div className='text-[26px] font-bold text-[#EF4444] leading-none mb-1'>{alertCount}</div>
                <div className='text-xs text-gray-400'>Active alerts</div>
              </div>
            </div>

            {/* Fleet health */}
            <div className='bg-[#1A1D24] rounded-xl p-4 flex items-center space-x-4 border border-[#2A2E39]/60 shadow-sm'>
              <div className='w-12 h-12 rounded-2xl bg-gradient-to-br from-violet-400/25 via-violet-500/15 to-violet-950/60 border border-violet-400/35 flex items-center justify-center shadow-[0_6px_16px_rgba(139,92,246,0.22),inset_0_1px_1px_rgba(255,255,255,0.25)]'>
                <svg className="w-7 h-7 drop-shadow-[0_2px_4px_rgba(0,0,0,0.45)]" viewBox="0 0 24 24" fill="none">
                  <path d="M12 2.5L4.5 5.8V11.4C4.5 16.3 7.7 20.6 12 22C16.3 20.6 19.5 16.3 19.5 11.4V5.8L12 2.5Z" fill="#8B5CF6"/>
                  <path d="M12 2.5L4.5 5.8V11.4C4.5 16.3 7.7 20.6 12 22V2.5Z" fill="#A78BFA"/>
                  <path d="M8.8 12.2L11 14.4L15.4 9.8" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"/>
                </svg>
              </div>
              <div>
                <div className='text-[26px] font-bold text-[#8B5CF6] leading-none mb-1'>{fleetHealth}%</div>
                <div className='text-xs text-gray-400'>Fleet health</div>
              </div>
            </div>
          </div>

          {/* Middle Section: Map and Alerts Sidebar */}
          <div className='flex flex-col lg:flex-row space-y-4 lg:space-y-0 lg:space-x-4 lg:h-[420px] shrink-0'>
            {/* Map */}
            <div
              className={
                isMapFullscreen
                  ? 'fixed inset-0 z-[9999] bg-[#1A1D24] overflow-hidden'
                  : 'h-[350px] lg:h-auto flex-1 bg-[#1A1D24] border border-[#2A2E39] rounded-xl overflow-hidden relative'
              }
            >
              {/* Floating map header overlay */}
              <div className='absolute top-3 left-3 z-[1100] flex items-center space-x-2 bg-[#111318]/95 backdrop-blur-sm border border-[#3A3F4D] px-3 py-1.5 rounded-lg text-xs text-gray-300 shadow-lg'>
                <svg className="w-4 h-4 text-emerald-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                </svg>
                <span className='font-medium text-white'>{mappedVehicles.length}</span>
                <span className='text-gray-400'>of {vehicleStatusData.length} vehicles mapped</span>
              </div>

              {/* Top-right Map Controls: Layer Switcher + Zones + Fit All + Fullscreen */}
              <div className='absolute top-3 right-3 z-[1100] flex flex-wrap items-center justify-end gap-1.5'>
                <div className='inline-flex bg-[#111318]/95 backdrop-blur-sm border border-[#3A3F4D] rounded-lg p-0.5 shadow-lg'>
                  {(['street', 'satellite', 'dark'] as CCMapStyle[]).map((st) => (
                    <button
                      key={st}
                      type='button'
                      onClick={() => setCcMapStyle(st)}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        ccMapStyle === st ? 'bg-orange-500 text-white' : 'text-gray-300 hover:text-white'
                      }`}
                    >
                      {CC_TILE_LAYERS[st].label}
                    </button>
                  ))}
                </div>

                <button
                  type='button'
                  onClick={() => setShowGeofences((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border shadow-lg transition-colors ${
                    showGeofences
                      ? 'bg-blue-600 text-white border-blue-500'
                      : 'bg-[#111318]/95 text-gray-300 border-[#3A3F4D] hover:text-white'
                  }`}
                  title='Overlay active company geofences'
                >
                  Zones ({ccGeofences.length})
                </button>

                <button
                  type='button'
                  onClick={() => {
                    setSelectedVehicleId(null);
                    setFitFleetTrigger((n) => n + 1);
                  }}
                  className='px-2.5 py-1.5 bg-[#111318]/95 hover:border-white border border-[#3A3F4D] text-gray-200 hover:text-white rounded-lg text-[11px] font-semibold shadow-lg transition-colors'
                  title='Fit all mapped vehicles in view'
                >
                  Fit All
                </button>

                <button
                  type='button'
                  onClick={() => setIsMapFullscreen((prev) => !prev)}
                  title={isMapFullscreen ? 'Exit full screen (Esc)' : 'Expand map to full screen'}
                  aria-label={isMapFullscreen ? 'Exit full screen' : 'Expand map to full screen'}
                  className='bg-[#111318]/95 backdrop-blur-sm border border-[#3A3F4D] hover:border-white text-white p-2 rounded-lg shadow-lg transition-colors cursor-pointer'
                >
                  {isMapFullscreen ? (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 9L4 4m0 0v5m0-5h5m6 5l5-5m0 0v5m0-5h-5m-6 6l-5 5m0 0v-5m0 5h5m6-5l5 5m0 0v-5m0 5h-5" />
                    </svg>
                  ) : (
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 8V4m0 0h4M4 4l5 5m11-1V4m0 0h-4m4 0l-5 5M4 16v4m0 0h4m-4 0l5-5m11 5v-4m0 4h-4m4 0l-5-5" />
                    </svg>
                  )}
                </button>
              </div>

              {/* Bottom-left Live Fleet Legend HUD */}
              <div className='absolute bottom-3 left-3 z-[1100] flex flex-wrap items-center gap-2.5 bg-[#111318]/90 backdrop-blur-sm border border-[#3A3F4D] px-3 py-1.5 rounded-lg text-[11px] text-gray-300 shadow-lg'>
                <span className='flex items-center gap-1.5'><span className='w-2 h-2 rounded-full bg-emerald-400' />Good: <strong className='text-white'>{vehicleStatusData.filter((v) => v.status === 'Good').length}</strong></span>
                <span className='flex items-center gap-1.5'><span className='w-2 h-2 rounded-full bg-amber-400' />Idling: <strong className='text-white'>{vehicleStatusData.filter((v) => v.status === 'Idling').length}</strong></span>
                <span className='flex items-center gap-1.5'><span className='w-2 h-2 rounded-full bg-rose-500' />Alert: <strong className='text-white'>{vehicleStatusData.filter((v) => v.status === 'Alert').length}</strong></span>
                <span className='flex items-center gap-1.5'><span className='w-2 h-2 rounded-full bg-gray-400' />Offline: <strong className='text-white'>{vehicleStatusData.filter((v) => v.status === 'Offline').length}</strong></span>
              </div>

              <CommandCenterMapbox
                vehicles={mappedVehicles}
                geofences={ccGeofences}
                showGeofences={showGeofences}
                mapStyle={ccMapStyle}
                selectedVehicleId={selectedVehicleId}
                onSelectVehicle={(id) => setSelectedVehicleId(id)}
                fitFleetTrigger={fitFleetTrigger}
                isFullscreen={isMapFullscreen}
              />
            </div>

            {/* Alerts Sidebar */}
            <div className='w-full lg:w-80 shrink-0 bg-[#1A1D24] border border-[#2A2E39] rounded-xl flex flex-col overflow-hidden h-[350px] lg:h-auto'>
              <div className='px-5 py-4 border-b border-[#2A2E39] flex justify-between items-center bg-[#1A1D24]'>
                <div className='flex items-center space-x-2 text-white font-semibold'>
                  <svg className="w-4 h-4 text-[#F59E0B]" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                  <span className='text-sm'>Live Alerts</span>
                </div>
                <span className='text-[10px] text-gray-500'>auto-refresh 30s</span>
              </div>

              <div className='flex-1 overflow-y-auto'>
                {alerts.length === 0 ? (
                  <div className='text-gray-500 text-sm text-center mt-10'>No active alerts</div>
                ) : (
                  alerts.map((alert, i) => {
                    const timeAgo = alert.lastHeartbeat
                      ? (() => {
                          const totalMins = Math.floor((new Date().getTime() - new Date(alert.lastHeartbeat).getTime()) / 60000);
                          if (totalMins <= 0) return 'Just now';
                          const days = Math.floor(totalMins / 1440);
                          const hours = Math.floor((totalMins % 1440) / 60);
                          const mins = totalMins % 60;
                          if (days > 0) {
                            return hours > 0 ? `${days}d ${hours}h ago` : `${days}d ago`;
                          }
                          if (hours > 0) {
                            return mins > 0 ? `${hours}h ${mins}m ago` : `${hours}h ago`;
                          }
                          return `${mins}m ago`;
                        })()
                      : 'Just now';

                    const isSelected = selectedVehicleId === alert.id;

                    return (
                      <div
                        key={i}
                        onClick={() => setSelectedVehicleId(alert.id)}
                        className={`px-5 py-3.5 border-b border-[#2A2E39] hover:bg-[#20242D] cursor-pointer transition-colors ${
                          alert.isTamper
                            ? 'bg-red-950/25 border-l-2 border-l-red-500'
                            : isSelected
                              ? 'bg-[#222733] border-l-2 border-l-blue-500'
                              : ''
                        }`}
                      >
                        <div className='flex justify-between items-start mb-1'>
                          <div className='flex items-center space-x-2'>
                            <span className={`w-2 h-2 rounded-full ${alert.isTamper ? 'bg-red-500 animate-ping' : getStatusDot(alert.status)}`}></span>
                            <span className='text-sm font-semibold text-gray-200'>{alert.plate}</span>
                            {alert.isTamper && (
                              <span className='px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider bg-red-600/90 text-white rounded'>
                                Tamper Alert
                              </span>
                            )}
                          </div>
                          <span className='text-xs text-gray-500'>{timeAgo}</span>
                        </div>
                        <div className='pl-4 flex items-center justify-between'>
                          <div>
                            <div className={`text-xs ${alert.isTamper ? 'text-red-300 font-semibold' : 'text-gray-400'}`}>{alert.flag}</div>
                            {alert.lat != null && alert.lng != null ? (
                              <div className='text-[11px] text-emerald-400 mt-0.5 flex items-start space-x-1'>
                                <svg className="w-3 h-3 shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /></svg>
                                <span className='leading-snug'>{alert.address || `${alert.lat.toFixed(4)}, ${alert.lng.toFixed(4)}`}</span>
                              </div>
                            ) : (
                              <div className='text-[10px] text-gray-600 mt-0.5'>No GPS lock</div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Inspect Vehicle Card / Placeholder */}
              {selectedVehicle ? (
                <div className='p-4 border-t border-[#2A2E39] bg-[#16181D] mt-auto'>
                  <div className='flex items-center justify-between mb-2'>
                    <div>
                      <div className='text-sm font-bold text-white flex items-center space-x-2'>
                        <span>{selectedVehicle.plate}</span>
                        <span className={`px-2 py-0.5 text-[10px] font-semibold rounded border ${getStatusColor(selectedVehicle.status)}`}>
                          {selectedVehicle.status}
                        </span>
                      </div>
                      <div className='text-[11px] text-gray-400'>
                        {selectedVehicle.make} {selectedVehicle.model}
                      </div>
                    </div>
                    <button
                      onClick={() => setSelectedVehicleId(null)}
                      className='text-gray-500 hover:text-gray-300 text-xs p-1'
                      title="Clear selection"
                    >
                      ✕
                    </button>
                  </div>

                  <div className='grid grid-cols-2 gap-2 text-[11px] py-2 border-t border-b border-[#2A2E39] text-gray-300'>
                    <div>
                      <span className='text-gray-500 block text-[10px]'>Speed</span>
                      <span className='font-medium'>{selectedVehicle.speed}</span>
                    </div>
                    <div>
                      <span className='text-gray-500 block text-[10px]'>Fuel Rate</span>
                      <span className='font-medium'>{selectedVehicle.consumptionLabel}</span>
                    </div>
                    <div>
                      <span className='text-gray-500 block text-[10px]'>Score</span>
                      <span className='font-medium'>{selectedVehicle.driverScore}</span>
                    </div>
                    <div>
                      <span className='text-gray-500 block text-[10px]'>Status</span>
                      <span className='font-medium'>{selectedVehicle.flag}</span>
                    </div>
                  </div>

                  {selectedVehicle.lat != null && selectedVehicle.lng != null ? (
                    <div className='mt-2 flex items-start justify-between gap-2 text-[11px] text-gray-400'>
                      <span className='text-gray-500 text-[10px] shrink-0'>Location:</span>
                      <span className='text-emerald-400 text-right leading-snug'>{selectedVehicle.address || `${selectedVehicle.lat.toFixed(4)}, ${selectedVehicle.lng.toFixed(4)}`}</span>
                    </div>
                  ) : (
                    <div className='mt-2 text-[11px] text-gray-500 text-center'>
                      No live GPS coordinates available
                    </div>
                  )}

                  <button
                    onClick={() => navigate(`/vehicles/${encodeURIComponent((selectedVehicle.plate || selectedVehicle.id).trim().replace(/\s+/g, '-'))}`)}
                    className='mt-3 w-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold py-1.5 px-3 rounded-lg transition-colors flex items-center justify-center space-x-1.5'
                  >
                    <span>View Vehicle Details</span>
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" /></svg>
                  </button>
                </div>
              ) : (
                <div className='p-6 border-t border-[#2A2E39] text-center bg-[#16181D] mt-auto'>
                  <svg className="w-7 h-7 text-gray-600 mx-auto mb-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M3 13.5l4.5-4.5 3 3 7.5-7.5m0 0v4.5m0-4.5h-4.5" /></svg>
                  <p className='text-xs text-gray-300 font-medium'>Select a vehicle to inspect</p>
                  <p className='text-[10px] text-gray-500 mt-0.5'>Click a marker on the map, alert, or table row</p>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Section: Fleet Status Table */}
          <div className='flex-1 min-h-[400px] max-h-[520px] bg-[#1A1D24] border border-[#2A2E39] rounded-xl flex flex-col overflow-hidden relative shrink-0'>
            <div className='px-5 py-4 border-b border-[#2A2E39] bg-[#1A1D24] flex flex-col sm:flex-row sm:items-center justify-between gap-3'>
              <div className='flex items-center space-x-2 text-white font-semibold'>
                <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg>
                <span className='text-sm'>Fleet Status</span>
                <span className='text-gray-500 text-xs font-normal ml-2'>— {sortedVehicles.length} of {vehicleStatusData.length} vehicles - alerts sorted first</span>
              </div>
              <div className='flex items-center space-x-2'>
                <input
                  type='text'
                  value={tableSearch}
                  onChange={(e) => setTableSearch(e.target.value)}
                  placeholder='Search plate or location...'
                  className='bg-[#111318] border border-[#2A2E39] rounded-lg px-3 py-1.5 text-xs text-gray-200 placeholder-gray-500 focus:outline-none focus:border-blue-500 w-48'
                />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as any)}
                  className='bg-[#111318] border border-[#2A2E39] rounded-lg px-2.5 py-1.5 text-xs text-gray-200 focus:outline-none focus:border-blue-500'
                >
                  <option value='All'>All Statuses</option>
                  <option value='Alert'>Alert</option>
                  <option value='Idling'>Idling</option>
                  <option value='Offline'>Offline</option>
                  <option value='Good'>Good</option>
                </select>
              </div>
            </div>

            <div className='flex-1 overflow-auto'>
              <table className='w-full min-w-[800px] text-left text-xs text-gray-400 whitespace-nowrap'>
                <thead className='uppercase bg-[#1A1D24] text-gray-500 sticky top-0 z-10'>
                  <tr>
                    <th className='px-6 py-4 font-medium border-b border-[#2A2E39]'></th>
                    <th className='px-6 py-4 font-medium border-b border-[#2A2E39]'>Plate</th>
                    <th className='px-6 py-4 font-medium border-b border-[#2A2E39]'>Speed</th>
                    <th className='px-6 py-4 font-medium border-b border-[#2A2E39]'>L used today</th>
                    <th className='px-6 py-4 font-medium border-b border-[#2A2E39]'>Driver score</th>
                    <th className='px-6 py-4 font-medium border-b border-[#2A2E39]'>Flag</th>
                    <th className='px-6 py-4 font-medium border-b border-[#2A2E39]'>GPS Location</th>
                    <th className='px-6 py-4 font-medium border-b border-[#2A2E39]'>Status</th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-[#2A2E39]'>
                  {isLoading && vehicleStatusData.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-6 py-8 text-center text-gray-500">Loading fleet data...</td>
                    </tr>
                  ) : sortedVehicles.map((v) => {
                    const isSelected = selectedVehicleId === v.id;
                    return (
                      <tr
                        key={v.id}
                        onClick={() => setSelectedVehicleId(v.id)}
                        className={`hover:bg-[#20242D] cursor-pointer transition-colors ${isSelected ? 'bg-[#222733]' : ''}`}
                      >
                        <td className='px-6 py-4 w-10'>
                          <span className={`block w-2.5 h-2.5 rounded-full ${getStatusDot(v.status)}`}></span>
                        </td>
                        <td className='px-6 py-4 font-semibold text-gray-200'>{v.plate}</td>
                        <td className='px-6 py-4 font-medium text-gray-300'>{v.speed === '0 km/h' ? '—' : v.speed}</td>
                        <td className='px-6 py-4 font-medium text-gray-300'>
                          <div className='flex items-center space-x-2'>
                            <svg className="w-4 h-4 shrink-0 drop-shadow-[0_1px_2px_rgba(14,165,233,0.4)]" viewBox="0 0 24 24" fill="none">
                              <path d="M12 2.5L17.8 8.7C20.9 12 20.9 17.2 17.6 20.3C14.5 23.2 9.5 23.2 6.4 20.3C3.1 17.2 3.1 12 6.2 8.7L12 2.5Z" fill="#0EA5E9"/>
                              <path d="M12 2.5L6.2 8.7C3.1 12 3.1 17.2 6.4 20.3C8 21.8 10 22.5 12 22.5V2.5Z" fill="#38BDF8"/>
                              <ellipse cx="9.2" cy="14" rx="1.4" ry="2.6" transform="rotate(-15 9.2 14)" fill="#E0F2FE" fillOpacity="0.65"/>
                            </svg>
                            <span>{v.usedToday}</span>
                          </div>
                          <div className='text-[10px] text-gray-400 mt-0.5'>
                            {v.consumptionLabel}
                          </div>
                        </td>
                        <td className='px-6 py-4'>
                          <div className='flex items-center space-x-3'>
                            <div className='w-16 h-[5px] bg-[#2A2E39] rounded-full overflow-hidden'>
                              <div
                                className={`h-full rounded-full ${typeof v.driverScore === 'number' ? (v.driverScore > 70 ? 'bg-[#22C55E]' : v.driverScore > 40 ? 'bg-[#EAB308]' : 'bg-[#EF4444]') : 'bg-gray-600'}`}
                                style={{ width: `${typeof v.driverScore === 'number' ? v.driverScore : 0}%` }}
                              ></div>
                            </div>
                            <span className={`text-xs font-semibold ${typeof v.driverScore === 'number' ? (v.driverScore > 70 ? 'text-[#22C55E]' : v.driverScore > 40 ? 'text-[#EAB308]' : 'text-[#EF4444]') : 'text-gray-500'}`}>{v.driverScore}</span>
                          </div>
                        </td>
                        <td className={`px-6 py-4 font-medium ${v.status === 'Alert' ? 'text-[#EF4444]' : v.status === 'Idling' ? 'text-[#EAB308]' : 'text-gray-500'}`}>
                          {v.flag !== '—' ? v.flag : '—'}
                        </td>
                        <td className='px-6 py-4 text-xs'>
                          {v.lat != null && v.lng != null ? (
                            <span className='text-emerald-400 flex items-center space-x-1.5'>
                              <svg className="w-3.5 h-3.5 text-emerald-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                              </svg>
                              <span className='max-w-[240px] truncate' title={v.address || `${v.lat.toFixed(4)}, ${v.lng.toFixed(4)}`}>
                                {v.address || `${v.lat.toFixed(4)}, ${v.lng.toFixed(4)}`}
                              </span>
                            </span>
                          ) : (
                            <span className='text-gray-600 font-sans'>No GPS signal</span>
                          )}
                        </td>
                        <td className='px-6 py-4'>
                          <span className={`px-2.5 py-1 text-[10px] font-semibold rounded border ${getStatusColor(v.status)}`}>
                            {v.status}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default CommandCenterPage;
