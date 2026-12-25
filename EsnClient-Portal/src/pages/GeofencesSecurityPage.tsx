import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MapContainer,
  TileLayer,
  Circle,
  Polygon,
  Marker,
  Popup,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MAP_TILE_LAYERS } from '@/config/mapTiles';

const RLMapContainer = MapContainer as any;
const RLTileLayer = TileLayer as any;
const RLCircle = Circle as any;
const RLPolygon = Polygon as any;
const RLMarker = Marker as any;
const RLPopup = Popup as any;
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import {
  isGeofenceSoundEnabled,
  setGeofenceSoundEnabled,
  playGeofenceExitSound,
} from '@/utils/geofenceAlertSound';
import {
  getSecurityOverview,
  createGeofence,
  updateGeofence,
  deleteGeofence,
  updateSecurityPolicy,
  executeEnginePlaybook,
  executeCardLockPlaybook,
  sendBreachNotification,
  type SecurityOverviewResponse,
  type GeofenceRecord,
  type SecurityPolicy,
  type ZoneCategory,
} from '@/services/securityApi';
import { ENGINE_CONTROL_MODES, type EngineControlMode } from '@/services/vehicleService';

const CATEGORY_META: Record<ZoneCategory, { label: string; color: string; pill: string; desc: string }> = {
  OPERATING: {
    label: 'Operating Zone',
    color: '#10b981',
    pill: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    desc: 'Alerts when a vehicle leaves this authorized operating area',
  },
  RESTRICTED: {
    label: 'Restricted / No-Go',
    color: '#ef4444',
    pill: 'bg-red-50 text-red-700 border-red-200',
    desc: 'High-severity alert when any vehicle enters this prohibited zone',
  },
  DEPOT: {
    label: 'Depot / Yard',
    color: '#2563eb',
    pill: 'bg-blue-50 text-blue-700 border-blue-200',
    desc: 'Tracks yard dwell time & overnight parking departures',
  },
};

const DAYS_OF_WEEK = [
  { id: 0, label: 'Sun' },
  { id: 1, label: 'Mon' },
  { id: 2, label: 'Tue' },
  { id: 3, label: 'Wed' },
  { id: 4, label: 'Thu' },
  { id: 5, label: 'Fri' },
  { id: 6, label: 'Sat' },
];

const createVehicleIcon = (plate: string, isOnline: boolean, hasBreach: boolean) =>
  L.divIcon({
    className: 'custom-sec-veh-pin',
    html: `<div style="display:flex;flex-direction:column;align-items:center;transform:translate(-50%,-100%);">
      <div style="background:${hasBreach ? '#dc2626' : isOnline ? '#0f172a' : '#64748b'};color:#fff;font-size:10px;font-weight:700;padding:2px 7px;border-radius:999px;white-space:nowrap;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.25);">
        ${plate}
      </div>
      <div style="width:10px;height:10px;border-radius:999px;background:${hasBreach ? '#ef4444' : isOnline ? '#10b981' : '#94a3b8'};border:2px solid #fff;margin-top:2px;box-shadow:0 1px 4px rgba(0,0,0,0.3);"></div>
    </div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });

const MapClickHandler: React.FC<{
  drawing: boolean;
  shape: 'CIRCLE' | 'POLYGON';
  onPickCircleCenter: (lat: number, lng: number) => void;
  onAddPolygonPoint: (lat: number, lng: number) => void;
}> = ({ drawing, shape, onPickCircleCenter, onAddPolygonPoint }) => {
  useMapEvents({
    click(e: any) {
      if (!drawing) return;
      if (shape === 'CIRCLE') {
        onPickCircleCenter(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      } else {
        onAddPolygonPoint(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6)));
      }
    },
  });
  return null;
};

const MapFocusController: React.FC<{ target: [number, number] | null }> = ({ target }) => {
  const map = useMap();
  useEffect(() => {
    if (target) {
      map.flyTo(target, 13, { duration: 0.7 });
    }
  }, [target, map]);
  return null;
};

const parseCircle = (geom: string): [number, number] | null => {
  const parts = (geom || '').split(',').map((s) => parseFloat(s.trim()));
  if (parts.length !== 2 || Number.isNaN(parts[0]) || Number.isNaN(parts[1])) return null;
  return [parts[0] as number, parts[1] as number];
};

const parsePolygon = (geom: string): Array<[number, number]> =>
  (geom || '')
    .split('#')
    .map((p) => p.split(',').map((s) => parseFloat(s.trim())))
    .filter((p) => p.length === 2 && !Number.isNaN(p[0]) && !Number.isNaN(p[1])) as Array<[number, number]>;

const GeofencesSecurityPage: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<SecurityOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'geofences' | 'alerts' | 'policy' | 'audit'>('geofences');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isGeofenceSoundEnabled());
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Map & Zone Creation State
  const [mapFocus, setMapFocus] = useState<[number, number] | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [zoneName, setZoneName] = useState('');
  const [zoneCategory, setZoneCategory] = useState<ZoneCategory>('OPERATING');
  const [zoneShape, setZoneShape] = useState<'CIRCLE' | 'POLYGON'>('CIRCLE');
  const [circleCenter, setCircleCenter] = useState<[number, number]>([6.5244, 3.3792]);
  const [circleRadius, setCircleRadius] = useState(2000);
  const [polygonPts, setPolygonPts] = useState<Array<[number, number]>>([]);
  const [selectedVehicleIds, setSelectedVehicleIds] = useState<string[]>([]);
  const [zoneNotifyEmail, setZoneNotifyEmail] = useState(true);
  const [zoneNotifySms, setZoneNotifySms] = useState(true);
  const [zoneAutoLock, setZoneAutoLock] = useState(false);
  const [savingZone, setSavingZone] = useState(false);

  // Policy Form State
  const [policyForm, setPolicyForm] = useState<SecurityPolicy | null>(null);
  const [savingPolicy, setSavingPolicy] = useState(false);

  // Playbook Confirmation Modal
  const [engineConfirm, setEngineConfirm] = useState<{
    vehicleId: string;
    plateNumber: string;
    action: 'cutoff' | 'restore';
    immobilizationMode?: EngineControlMode | null;
  } | null>(null);
  const [engineMode, setEngineMode] = useState<EngineControlMode>('SAFE_STOP');
  const [engineReason, setEngineReason] = useState('');
  const [playbookBusyId, setPlaybookBusyId] = useState<string | null>(null);

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 4500);
  };

  const loadData = async () => {
    try {
      setLoading(true);
      const res = await getSecurityOverview();
      setData(res);
      setPolicyForm(res.policy);
      const firstGps = res.vehicles.find((v) => v.lat != null && v.lng != null && (v.lat !== 0 || v.lng !== 0));
      if (firstGps && firstGps.lat != null && firstGps.lng != null && !mapFocus) {
        setCircleCenter([firstGps.lat, firstGps.lng]);
      }
    } catch (err: any) {
      notify('error', err?.response?.data?.message || err?.message || 'Failed to load security overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const breachVehicleIds = useMemo(
    () => new Set((data?.liveBreaches || []).map((b) => b.vehicleId)),
    [data]
  );

  const defaultMapCenter: [number, number] = useMemo(() => {
    const firstGps = data?.vehicles.find((v) => v.lat != null && v.lng != null && (v.lat !== 0 || v.lng !== 0));
    if (firstGps && firstGps.lat != null && firstGps.lng != null) {
      return [firstGps.lat, firstGps.lng];
    }
    return [6.5244, 3.3792]; // Lagos default
  }, [data]);

  const handleSaveZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneName.trim()) {
      notify('error', 'Please enter a name for the geofence.');
      return;
    }
    if (zoneShape === 'POLYGON' && polygonPts.length < 3) {
      notify('error', 'Click at least 3 points on the map to form a polygon.');
      return;
    }

    const geom =
      zoneShape === 'CIRCLE'
        ? `${circleCenter[0]},${circleCenter[1]}`
        : polygonPts.map((p) => `${p[0]},${p[1]}`).join('#');

    try {
      setSavingZone(true);
      await createGeofence({
        name: zoneName.trim(),
        boundaryType: zoneShape,
        zoneCategory,
        geom,
        ...(zoneShape === 'CIRCLE' ? { radius: circleRadius } : {}),
        boundVehicleIds: selectedVehicleIds,
        color: CATEGORY_META[zoneCategory].color,
        notifyEmail: zoneNotifyEmail,
        notifySms: zoneNotifySms,
        autoLockCardOnBreach: zoneAutoLock,
      });
      notify('success', `Geofence "${zoneName.trim()}" created and active.`);
      setIsCreating(false);
      setZoneName('');
      setPolygonPts([]);
      setSelectedVehicleIds([]);
      await loadData();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || err?.message || 'Failed to create geofence');
    } finally {
      setSavingZone(false);
    }
  };

  const handleToggleZone = async (gf: GeofenceRecord) => {
    try {
      await updateGeofence(gf.id, { isActive: !gf.isActive });
      notify('success', `${gf.name} ${!gf.isActive ? 'activated' : 'paused'}.`);
      await loadData();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Failed to update geofence');
    }
  };

  const handleDeleteZone = async (gf: GeofenceRecord) => {
    if (!window.confirm(`Delete geofence "${gf.name}"?`)) return;
    try {
      await deleteGeofence(gf.id);
      notify('success', `Deleted geofence "${gf.name}".`);
      await loadData();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Failed to delete geofence');
    }
  };

  const handleFocusZone = (gf: GeofenceRecord) => {
    if (gf.boundaryType === 'CIRCLE') {
      const c = parseCircle(gf.geom);
      if (c) setMapFocus(c);
    } else {
      const pts = parsePolygon(gf.geom);
      if (pts.length > 0 && pts[0]) setMapFocus(pts[0]);
    }
  };

  const handleSavePolicy = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policyForm) return;
    try {
      setSavingPolicy(true);
      await updateSecurityPolicy(policyForm);
      notify('success', 'Curfew and automated security policy saved.');
      await loadData();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Failed to save policy');
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleCardLockAction = async (cardId: string, action: 'LOCK' | 'UNLOCK', plateNumber: string) => {
    if (!window.confirm(`${action === 'LOCK' ? 'Block' : 'Unblock'} fuel card for ${plateNumber}?`)) return;
    try {
      setPlaybookBusyId(cardId);
      const res = await executeCardLockPlaybook({
        cardId,
        action,
        reason: `Manual ${action.toLowerCase()} from Geofences & Security Playbook (${plateNumber})`,
      });
      notify('success', res.message);
      await loadData();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Card action failed');
    } finally {
      setPlaybookBusyId(null);
    }
  };

  const handleConfirmEngineAction = async () => {
    if (!engineConfirm) return;
    try {
      setPlaybookBusyId(engineConfirm.vehicleId);
      const resolvedMode =
        engineConfirm.action === 'cutoff' ? engineMode : engineConfirm.immobilizationMode || undefined;
      const res = await executeEnginePlaybook({
        vehicleId: engineConfirm.vehicleId,
        action: engineConfirm.action,
        ...(resolvedMode ? { mode: resolvedMode } : {}),
        ...(engineReason.trim() ? { reason: engineReason.trim() } : {}),
      });
      notify('success', res.message);
      setEngineConfirm(null);
      setEngineReason('');
      setEngineMode('SAFE_STOP');
      await loadData();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Engine command failed');
    } finally {
      setPlaybookBusyId(null);
    }
  };

  const handleSendBreachAlert = async (
    b: {
      id: string;
      vehicleId: string;
      plateNumber: string;
      zoneName: string;
      message: string;
      lat: number | null;
      lng: number | null;
    }
  ) => {
    try {
      setPlaybookBusyId(b.id);
      const res = await sendBreachNotification({
        plateNumber: b.plateNumber,
        title: b.zoneName,
        message: b.message,
        vehicleId: b.vehicleId,
        lat: b.lat,
        lng: b.lng,
      });
      const channels = [
        res.emailSent ? `Email sent (${(res.recipientEmails || []).join(', ')})` : 'Email skipped',
        ...(res.smsSent ? ['SMS sent'] : []),
      ].join(' • ');
      notify('success', `Security alert dispatched: ${channels}.`);
      await loadData();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Failed to send alert');
    } finally {
      setPlaybookBusyId(null);
    }
  };

  const kpis = data?.kpis;

  return (
    <DashboardLayout>
      <>
        <PageHeader />
        <main className="flex-1 overflow-y-auto bg-gray-50">
          <div className="px-4 sm:px-6 lg:px-8 py-8 max-w-7xl mx-auto">
            {/* Toast */}
            {toast && (
              <div
                className={`mb-5 px-4 py-3 rounded-xl border text-sm font-medium flex items-center justify-between ${
                  toast.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-800'
                }`}
              >
                <span>{toast.text}</span>
                <button type="button" onClick={() => setToast(null)} className="text-xs font-bold opacity-70 hover:opacity-100">
                  ✕
                </button>
              </div>
            )}

            {/* Header */}
            <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
              <div>
                <h1 className="text-xl font-bold text-gray-900">Geofences &amp; Fleet Security</h1>
                <p className="text-sm text-gray-600 mt-1">
                  Draw operating &amp; restricted zones, enforce after-hours curfew, cross-protect fuel cards, and execute one-click security responses.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const next = !soundEnabled;
                    setGeofenceSoundEnabled(next);
                    setSoundEnabled(next);
                    if (next) playGeofenceExitSound(true);
                  }}
                  title="Toggle audible chime when any vehicle leaves its geofenced zone"
                  className={`px-3 py-2 border rounded-lg text-sm font-medium ${
                    soundEnabled
                      ? 'bg-orange-50 border-orange-300 text-orange-700 hover:bg-orange-100'
                      : 'bg-white border-gray-300 text-gray-500 hover:bg-gray-50'
                  }`}
                >
                  {soundEnabled ? 'Alert Sound: On' : 'Alert Sound: Muted'}
                </button>
                <button
                  type="button"
                  onClick={() => playGeofenceExitSound(true)}
                  className="px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Test Sound
                </button>
                <button
                  type="button"
                  onClick={loadData}
                  disabled={loading}
                  className="px-3.5 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  {loading ? 'Refreshing...' : 'Refresh'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('geofences');
                    setIsCreating(true);
                  }}
                  className="px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-semibold flex items-center gap-1.5"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  New Geofence
                </button>
              </div>
            </div>

            {/* KPI Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
              <div className="bg-white border border-gray-200 rounded-xl p-5">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Active Geofences</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{kpis?.activeGeofences ?? 0}</p>
                <p className="text-xs text-gray-500 mt-1">
                  {kpis?.vehiclesInsideZones ?? 0} of {kpis?.totalVehicles ?? 0} vehicles inside zones
                </p>
              </div>

              <div className="bg-white border border-gray-200 rounded-xl p-5">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Active Breaches</p>
                <p className={`text-2xl font-bold mt-1 ${(kpis?.activeBreaches ?? 0) > 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                  {kpis?.activeBreaches ?? 0}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  {kpis?.curfewViolations ?? 0} curfew • {kpis?.fuelSecurityFlags ?? 0} fuel security flags
                </p>
              </div>

              <div className="bg-white border border-gray-200 rounded-xl p-5">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Hardware Alarms (24h)</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">{kpis?.tamperAlerts24h ?? 0}</p>
                <p className="text-xs text-gray-500 mt-1">Tamper, power-cut, vibration &amp; SOS</p>
              </div>

              <div className="bg-white border border-gray-200 rounded-xl p-5">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Curfew &amp; Card Shield</p>
                <p className="text-2xl font-bold text-gray-900 mt-1">
                  {policyForm?.curfewEnabled
                    ? `${String(policyForm.curfewStartHour).padStart(2, '0')}:00–${String(policyForm.curfewEndHour).padStart(2, '0')}:00`
                    : 'Off'}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  {kpis?.lockedCards ?? 0} card{(kpis?.lockedCards ?? 0) === 1 ? '' : 's'} locked • Fuel protection {policyForm?.fuelGeofenceProtection ? 'ON' : 'OFF'}
                </p>
              </div>
            </div>

            {/* Tabs */}
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
              <div className="border-b border-gray-200 px-4 flex overflow-x-auto gap-1">
                {[
                  { id: 'geofences', label: `Geofences & Live Map (${data?.geofences.length ?? 0})` },
                  { id: 'alerts', label: `Alerts & Playbook (${(data?.liveBreaches.length ?? 0) + (data?.fuelSecurityFlags.length ?? 0)})` },
                  { id: 'policy', label: 'Curfew & Protection Rules' },
                  { id: 'audit', label: `Security Audit Log (${data?.auditLogs.length ?? 0})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id as any)}
                    className={`px-4 py-3.5 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
                      activeTab === t.id
                        ? 'border-orange-600 text-orange-600'
                        : 'border-transparent text-gray-600 hover:text-gray-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* TAB 1: GEOFENCES & LIVE MAP */}
              {activeTab === 'geofences' && (
                <div className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
                  {/* Map Column */}
                  <div className="lg:col-span-8 space-y-3">
                    {isCreating && (
                      <div className="bg-orange-50 border border-orange-200 rounded-xl px-4 py-2.5 text-xs text-orange-900 flex items-center justify-between">
                        <span>
                          {zoneShape === 'CIRCLE'
                            ? 'Click anywhere on the map to set the circle center, then adjust the radius slider.'
                            : `Click on the map to drop polygon corners (${polygonPts.length} point${polygonPts.length === 1 ? '' : 's'} added — minimum 3).`}
                        </span>
                        {zoneShape === 'POLYGON' && polygonPts.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setPolygonPts([])}
                            className="font-bold text-orange-700 hover:underline ml-3"
                          >
                            Clear Points
                          </button>
                        )}
                      </div>
                    )}

                    <div className="h-[520px] rounded-xl overflow-hidden border border-gray-200 relative z-0">
                      <RLMapContainer
                        center={defaultMapCenter}
                        zoom={11}
                        style={{ height: '100%', width: '100%' }}
                      >
                        <RLTileLayer
                          attribution={MAP_TILE_LAYERS.street.attribution}
                          url={MAP_TILE_LAYERS.street.url}
                          tileSize={256}
                          maxZoom={20}
                        />
                        <MapFocusController target={mapFocus} />
                        <MapClickHandler
                          drawing={isCreating}
                          shape={zoneShape}
                          onPickCircleCenter={(lat, lng) => setCircleCenter([lat, lng])}
                          onAddPolygonPoint={(lat, lng) => setPolygonPts((prev) => [...prev, [lat, lng]])}
                        />

                        {/* Saved Geofences */}
                        {(data?.geofences || []).map((gf) => {
                          const stroke = gf.color || CATEGORY_META[gf.zoneCategory]?.color || '#10b981';
                          const opacity = gf.isActive ? 0.18 : 0.05;
                          if (gf.boundaryType === 'CIRCLE') {
                            const c = parseCircle(gf.geom);
                            if (!c) return null;
                            return (
                              <RLCircle
                                key={gf.id}
                                center={c}
                                radius={gf.radius || 500}
                                pathOptions={{
                                  color: stroke,
                                  fillColor: stroke,
                                  fillOpacity: opacity,
                                  dashArray: gf.isActive ? undefined : '6 6',
                                }}
                              >
                                <RLPopup>
                                  <div className="text-xs">
                                    <strong>{gf.name}</strong>
                                    <div>{CATEGORY_META[gf.zoneCategory]?.label || gf.zoneCategory}</div>
                                    <div>Radius: {(gf.radius || 500).toLocaleString()}m</div>
                                    <div>Vehicles inside: {gf.vehiclesInsideCount ?? 0}</div>
                                  </div>
                                </RLPopup>
                              </RLCircle>
                            );
                          }
                          const pts = parsePolygon(gf.geom);
                          if (pts.length < 3) return null;
                          return (
                            <RLPolygon
                              key={gf.id}
                              positions={pts}
                              pathOptions={{
                                color: stroke,
                                fillColor: stroke,
                                fillOpacity: opacity,
                                dashArray: gf.isActive ? undefined : '6 6',
                              }}
                            >
                              <RLPopup>
                                <div className="text-xs">
                                  <strong>{gf.name}</strong>
                                  <div>{CATEGORY_META[gf.zoneCategory]?.label || gf.zoneCategory}</div>
                                  <div>Vehicles inside: {gf.vehiclesInsideCount ?? 0}</div>
                                </div>
                              </RLPopup>
                            </RLPolygon>
                          );
                        })}

                        {/* Draft Preview */}
                        {isCreating && zoneShape === 'CIRCLE' && (
                          <RLCircle
                            center={circleCenter}
                            radius={circleRadius}
                            pathOptions={{
                              color: CATEGORY_META[zoneCategory].color,
                              fillColor: CATEGORY_META[zoneCategory].color,
                              fillOpacity: 0.25,
                              dashArray: '5 5',
                            }}
                          />
                        )}
                        {isCreating && zoneShape === 'POLYGON' && polygonPts.length >= 2 && (
                          <RLPolygon
                            positions={polygonPts}
                            pathOptions={{
                              color: CATEGORY_META[zoneCategory].color,
                              fillColor: CATEGORY_META[zoneCategory].color,
                              fillOpacity: 0.25,
                              dashArray: '5 5',
                            }}
                          />
                        )}

                        {/* Live Fleet Vehicles */}
                        {(data?.vehicles || [])
                          .filter((v) => v.lat != null && v.lng != null && (v.lat !== 0 || v.lng !== 0))
                          .map((v) => (
                            <RLMarker
                              key={v.id}
                              position={[v.lat as number, v.lng as number]}
                              icon={createVehicleIcon(v.plateNumber, v.isOnline, breachVehicleIds.has(v.id))}
                            >
                              <RLPopup>
                                <div className="text-xs space-y-1">
                                  <div className="font-bold text-gray-900">{v.plateNumber}</div>
                                  <div className="text-gray-600">{v.model}</div>
                                  <div>
                                    Status: <strong>{v.isOnline ? 'Online' : 'Offline'}</strong> • Ignition:{' '}
                                    <strong>{v.ignitionStatus ? 'ON' : 'OFF'}</strong>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => navigate(`/vehicles/${v.id}`)}
                                    className="text-orange-600 font-semibold hover:underline"
                                  >
                                    Open Vehicle Details →
                                  </button>
                                </div>
                              </RLPopup>
                            </RLMarker>
                          ))}
                      </RLMapContainer>
                    </div>
                  </div>

                  {/* Right Panel: Create Form OR Zones List */}
                  <div className="lg:col-span-4 space-y-4">
                    {isCreating ? (
                      <form onSubmit={handleSaveZone} className="bg-gray-50 border border-gray-200 rounded-xl p-4 space-y-3.5">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-gray-900">Create New Geofence</h3>
                          <button
                            type="button"
                            onClick={() => {
                              setIsCreating(false);
                              setPolygonPts([]);
                            }}
                            className="text-xs text-gray-500 hover:text-gray-800"
                          >
                            Cancel
                          </button>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">Zone Name *</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. Lagos Operating Zone, Apapa Depot"
                            value={zoneName}
                            onChange={(e) => setZoneName(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm"
                          />
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">Zone Role</label>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(['OPERATING', 'RESTRICTED', 'DEPOT'] as ZoneCategory[]).map((cat) => (
                              <button
                                key={cat}
                                type="button"
                                onClick={() => setZoneCategory(cat)}
                                className={`py-1.5 px-2 rounded-lg text-[11px] font-semibold border transition-colors ${
                                  zoneCategory === cat
                                    ? 'bg-gray-900 text-white border-gray-900'
                                    : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-100'
                                }`}
                              >
                                {cat === 'OPERATING' ? 'Operating' : cat === 'RESTRICTED' ? 'No-Go' : 'Depot'}
                              </button>
                            ))}
                          </div>
                          <p className="text-[11px] text-gray-500 mt-1">{CATEGORY_META[zoneCategory].desc}</p>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">Boundary Shape</label>
                          <div className="grid grid-cols-2 gap-1.5">
                            {(['CIRCLE', 'POLYGON'] as const).map((sh) => (
                              <button
                                key={sh}
                                type="button"
                                onClick={() => {
                                  setZoneShape(sh);
                                  setPolygonPts([]);
                                }}
                                className={`py-1.5 px-2 rounded-lg text-xs font-semibold border ${
                                  zoneShape === sh
                                    ? 'bg-orange-600 text-white border-orange-600'
                                    : 'bg-white text-gray-700 border-gray-300'
                                }`}
                              >
                                {sh === 'CIRCLE' ? 'Circle (Radius)' : 'Polygon (Custom)'}
                              </button>
                            ))}
                          </div>
                        </div>

                        {zoneShape === 'CIRCLE' && (
                          <div>
                            <div className="flex justify-between text-xs mb-1">
                              <span className="font-semibold text-gray-700">Radius</span>
                              <span className="font-bold text-orange-600">
                                {circleRadius >= 1000 ? `${(circleRadius / 1000).toFixed(1)} km` : `${circleRadius} m`}
                              </span>
                            </div>
                            <input
                              type="range"
                              min={200}
                              max={25000}
                              step={100}
                              value={circleRadius}
                              onChange={(e) => setCircleRadius(Number(e.target.value))}
                              className="w-full accent-orange-600"
                            />
                            <div className="text-[11px] text-gray-500 mt-0.5">
                              Center: {circleCenter[0].toFixed(4)}, {circleCenter[1].toFixed(4)}
                            </div>
                          </div>
                        )}

                        <div>
                          <label className="block text-xs font-semibold text-gray-700 mb-1">
                            Apply To Vehicles (leave unchecked = All Fleet)
                          </label>
                          <div className="max-h-28 overflow-y-auto bg-white border border-gray-200 rounded-lg p-2 space-y-1">
                            {(data?.vehicles || []).map((v) => (
                              <label key={v.id} className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={selectedVehicleIds.includes(v.id)}
                                  onChange={(e) =>
                                    setSelectedVehicleIds((prev) =>
                                      e.target.checked ? [...prev, v.id] : prev.filter((id) => id !== v.id)
                                    )
                                  }
                                />
                                <span className="font-medium">{v.plateNumber}</span>
                                <span className="text-gray-400 truncate">{v.model}</span>
                              </label>
                            ))}
                          </div>
                        </div>

                        <div className="space-y-1.5 pt-1">
                          <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                            <input type="checkbox" checked={zoneNotifyEmail} onChange={(e) => setZoneNotifyEmail(e.target.checked)} />
                            <span>Send Email alert on breach</span>
                          </label>
                          <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                            <input type="checkbox" checked={zoneNotifySms} onChange={(e) => setZoneNotifySms(e.target.checked)} />
                            <span>Send SMS alert on breach</span>
                          </label>
                          <label className="flex items-center gap-2 text-xs text-red-700 font-medium cursor-pointer">
                            <input type="checkbox" checked={zoneAutoLock} onChange={(e) => setZoneAutoLock(e.target.checked)} />
                            <span>Auto-block linked fuel card on breach</span>
                          </label>
                        </div>

                        <button
                          type="submit"
                          disabled={savingZone}
                          className="w-full py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-semibold disabled:opacity-50"
                        >
                          {savingZone ? 'Saving Geofence...' : 'Save Geofence'}
                        </button>
                      </form>
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-gray-900">Configured Zones</h3>
                          <button
                            type="button"
                            onClick={() => setIsCreating(true)}
                            className="text-xs font-semibold text-orange-600 hover:underline"
                          >
                            + Draw Zone
                          </button>
                        </div>

                        {(data?.geofences || []).length === 0 ? (
                          <div className="bg-gray-50 border border-gray-200 rounded-xl p-6 text-center space-y-2">
                            <p className="text-sm font-semibold text-gray-800">No geofences configured yet</p>
                            <p className="text-xs text-gray-500">
                              Create your first Operating Zone, Depot, or No-Go Zone directly on the map.
                            </p>
                            <button
                              type="button"
                              onClick={() => setIsCreating(true)}
                              className="mt-2 px-4 py-2 bg-orange-600 text-white text-xs font-semibold rounded-lg"
                            >
                              + Create First Geofence
                            </button>
                          </div>
                        ) : (
                          <div className="space-y-2.5 max-h-[470px] overflow-y-auto pr-1">
                            {(data?.geofences || []).map((gf) => {
                              const meta = CATEGORY_META[gf.zoneCategory] || CATEGORY_META.OPERATING;
                              return (
                                <div
                                  key={gf.id}
                                  className={`bg-white border border-gray-200 rounded-xl p-3.5 space-y-2 ${!gf.isActive ? 'opacity-65' : ''}`}
                                >
                                  <div className="flex items-start justify-between gap-2">
                                    <div>
                                      <button
                                        type="button"
                                        onClick={() => handleFocusZone(gf)}
                                        className="text-sm font-bold text-gray-900 hover:text-orange-600 text-left"
                                      >
                                        {gf.name}
                                      </button>
                                      <div className="flex items-center gap-1.5 mt-1">
                                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${meta.pill}`}>
                                          {meta.label}
                                        </span>
                                        <span className="text-[10px] text-gray-500">
                                          {gf.boundaryType === 'CIRCLE'
                                            ? `${((gf.radius || 500) / 1000).toFixed(1)} km radius`
                                            : 'Polygon'}
                                        </span>
                                      </div>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleToggleZone(gf)}
                                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border ${
                                        gf.isActive
                                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                          : 'bg-gray-100 text-gray-500 border-gray-300'
                                      }`}
                                    >
                                      {gf.isActive ? 'Active' : 'Paused'}
                                    </button>
                                  </div>

                                  <div className="text-xs text-gray-600 flex items-center justify-between">
                                    <span>
                                      Inside now: <strong>{gf.vehiclesInsideCount ?? 0}</strong> •{' '}
                                      {gf.boundVehicleIds?.length ? `${gf.boundVehicleIds.length} vehicle(s)` : 'All fleet'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteZone(gf)}
                                      className="text-red-600 hover:underline font-medium"
                                    >
                                      Delete
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: ALERTS & ONE-CLICK SECURITY PLAYBOOK */}
              {activeTab === 'alerts' && (
                <div className="p-6 space-y-6">
                  {/* Live Breaches */}
                  <div>
                    <h3 className="text-base font-bold text-gray-900 mb-3">
                      Live Geofence &amp; Curfew Breaches ({data?.liveBreaches.length ?? 0})
                    </h3>
                    {(data?.liveBreaches || []).length === 0 ? (
                      <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-5 text-sm text-emerald-800">
                        All vehicles are currently compliant with your active geofences and curfew schedule.
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {(data?.liveBreaches || []).map((b) => {
                          const isLocked = String(b.cardStatus || '').toLowerCase() === 'locked';
                          return (
                            <div
                              key={b.id}
                              className="bg-white border border-gray-200 rounded-xl p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                            >
                              <div>
                                <div className="flex items-center gap-2 mb-1">
                                  <span className="text-sm font-bold text-gray-900">{b.plateNumber}</span>
                                  <span
                                    className={`text-[11px] font-bold px-2 py-0.5 rounded-full border ${
                                      b.severity === 'HIGH'
                                        ? 'bg-red-50 text-red-700 border-red-200'
                                        : 'bg-amber-50 text-amber-700 border-amber-200'
                                    }`}
                                  >
                                    {b.type.replace(/_/g, ' ')}
                                  </span>
                                </div>
                                <p className="text-sm text-gray-700">{b.message}</p>
                                <p className="text-xs text-gray-400 mt-1">
                                  {b.model} • Updated {new Date(b.timestamp).toLocaleString()}
                                </p>
                              </div>

                              {/* Security Playbook Actions */}
                              <div className="flex flex-wrap gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => navigate(`/command-center?vehicleId=${encodeURIComponent(b.vehicleId)}`)}
                                  className="px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50"
                                  title="Open live GPS position on Command Center map"
                                >
                                  Track Live
                                </button>
                                {b.cardId ? (
                                  <button
                                    type="button"
                                    disabled={playbookBusyId === b.cardId}
                                    onClick={() => handleCardLockAction(b.cardId as string, isLocked ? 'UNLOCK' : 'LOCK', b.plateNumber)}
                                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border disabled:opacity-50 ${
                                      isLocked
                                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                                        : 'bg-amber-50 border-amber-200 text-amber-800 hover:bg-amber-100'
                                    }`}
                                  >
                                    {playbookBusyId === b.cardId
                                      ? isLocked
                                        ? 'Unblocking...'
                                        : 'Blocking...'
                                      : isLocked
                                        ? 'Unblock Card'
                                        : 'Block Card'}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    disabled
                                    title="No fuel card linked to this vehicle"
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed"
                                  >
                                    No Fuel Card
                                  </button>
                                )}
                                {b.hasIot ? (
                                  b.relaySupported === false ? (
                                    <button
                                      type="button"
                                      disabled
                                      title={`Remote engine cut-off is not supported on ${b.trackerModel || 'OBD-II'} plug-in trackers`}
                                      className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed"
                                    >
                                      {b.trackerModel || 'OBD-II'} (No Relay)
                                    </button>
                                  ) : (
                                  <>
                                    <button
                                      type="button"
                                      disabled={playbookBusyId === b.vehicleId}
                                      onClick={() =>
                                        setEngineConfirm({
                                          vehicleId: b.vehicleId,
                                          plateNumber: b.plateNumber,
                                          action: 'cutoff',
                                        })
                                      }
                                      className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                                    >
                                      {b.isImmobilized ? 'Immobilized' : 'Immobilize Engine'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={playbookBusyId === b.vehicleId}
                                      onClick={() =>
                                        setEngineConfirm({
                                          vehicleId: b.vehicleId,
                                          plateNumber: b.plateNumber,
                                          action: 'restore',
                                          immobilizationMode: b.immobilizationMode ?? null,
                                        })
                                      }
                                      className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 rounded-lg text-xs font-semibold disabled:opacity-50"
                                    >
                                      Restore Engine
                                    </button>
                                  </>
                                  )
                                ) : (
                                  <button
                                    type="button"
                                    disabled
                                    title="No GPS tracker IMEI configured on this vehicle"
                                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border bg-gray-50 border-gray-200 text-gray-400 cursor-not-allowed"
                                  >
                                    No Tracker IMEI
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={playbookBusyId === b.id}
                                  onClick={() => handleSendBreachAlert(b)}
                                  className="px-3 py-1.5 bg-gray-900 hover:bg-gray-800 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                                >
                                  {playbookBusyId === b.id ? 'Sending...' : 'Send Alert'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Fuel-Card + Geofence Cross-Protection Flags */}
                  <div>
                    <h3 className="text-base font-bold text-gray-900 mb-3">
                      Fuel-Card Cross-Protection Flags (Last 7 Days: {data?.fuelSecurityFlags.length ?? 0})
                    </h3>
                    {(data?.fuelSecurityFlags || []).length === 0 ? (
                      <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-xs text-gray-600">
                        No suspicious off-hours or out-of-zone fuel card transactions detected in the last 7 days.
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {(data?.fuelSecurityFlags || []).map((f) => {
                          const isLocked = String(f.cardStatus || '').toLowerCase() === 'locked';
                          return (
                            <div
                              key={f.id}
                              className="bg-white border border-gray-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
                            >
                              <div>
                                <div className="flex items-center gap-2">
                                  <span className="text-sm font-bold text-gray-900">{f.plateNumber}</span>
                                  <span className="text-xs font-bold text-red-600">₦{f.amount.toLocaleString()}</span>
                                  <span className="text-xs text-gray-500">at {f.merchant}</span>
                                </div>
                                <p className="text-xs text-amber-700 font-medium mt-0.5">{f.reason}</p>
                                <p className="text-[11px] text-gray-400 mt-0.5">{new Date(f.timestamp).toLocaleString()}</p>
                              </div>
                              {f.cardId && (
                                <button
                                  type="button"
                                  disabled={playbookBusyId === f.cardId}
                                  onClick={() => handleCardLockAction(f.cardId as string, isLocked ? 'UNLOCK' : 'LOCK', f.plateNumber)}
                                  className="px-3 py-1.5 bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 rounded-lg text-xs font-semibold"
                                >
                                  {isLocked ? 'Unblock Card' : 'Block Card'}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  {/* Hardware Tamper & Tracker Alarms */}
                  <div>
                    <h3 className="text-base font-bold text-gray-900 mb-3">
                      Recent Tracker Security Alarms ({data?.hardwareAlarms.length ?? 0})
                    </h3>
                    {(data?.hardwareAlarms || []).length === 0 ? (
                      <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 text-xs text-gray-600">
                        No hardware tamper, power-cut, or SOS alarms recorded.
                      </div>
                    ) : (
                      <div className="overflow-x-auto border border-gray-200 rounded-xl">
                        <table className="min-w-full text-xs">
                          <thead className="bg-gray-50 text-gray-600 uppercase">
                            <tr>
                              <th className="px-4 py-2.5 text-left">Vehicle</th>
                              <th className="px-4 py-2.5 text-left">Alarm</th>
                              <th className="px-4 py-2.5 text-left">Location</th>
                              <th className="px-4 py-2.5 text-left">Time</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {(data?.hardwareAlarms || []).slice(0, 12).map((a) => (
                              <tr key={a.id} className="hover:bg-gray-50">
                                <td className="px-4 py-2.5 font-bold text-gray-900">{a.plateNumber}</td>
                                <td className="px-4 py-2.5 text-red-700 font-semibold">{a.alarmType}</td>
                                <td className="px-4 py-2.5 text-gray-600">{a.address || (a.lat ? `${a.lat.toFixed(4)}, ${a.lng?.toFixed(4)}` : '—')}</td>
                                <td className="px-4 py-2.5 text-gray-500">{new Date(a.alarmTime).toLocaleString()}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 3: CURFEW & PROTECTION RULES */}
              {activeTab === 'policy' && policyForm && (
                <form onSubmit={handleSavePolicy} className="p-6 max-w-2xl space-y-6">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <h3 className="text-base font-bold text-gray-900">After-Hours Curfew Monitoring</h3>
                        <p className="text-xs text-gray-500">Flag ignition or vehicle movement outside authorized operating hours (WAT / UTC+1).</p>
                      </div>
                      <label className="inline-flex items-center gap-2 text-sm font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={policyForm.curfewEnabled}
                          onChange={(e) => setPolicyForm({ ...policyForm, curfewEnabled: e.target.checked })}
                        />
                        <span>{policyForm.curfewEnabled ? 'Enabled' : 'Disabled'}</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Curfew Starts (Hour)</label>
                        <select
                          value={policyForm.curfewStartHour}
                          onChange={(e) => setPolicyForm({ ...policyForm, curfewStartHour: Number(e.target.value) })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                        >
                          {Array.from({ length: 24 }, (_, h) => (
                            <option key={h} value={h}>
                              {String(h).padStart(2, '0')}:00 WAT
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Curfew Ends (Hour)</label>
                        <select
                          value={policyForm.curfewEndHour}
                          onChange={(e) => setPolicyForm({ ...policyForm, curfewEndHour: Number(e.target.value) })}
                          className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white"
                        >
                          {Array.from({ length: 24 }, (_, h) => (
                            <option key={h} value={h}>
                              {String(h).padStart(2, '0')}:00 WAT
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1.5">Active Curfew Days</label>
                      <div className="flex flex-wrap gap-2">
                        {DAYS_OF_WEEK.map((d) => {
                          const active = policyForm.curfewDays.includes(d.id);
                          return (
                            <button
                              key={d.id}
                              type="button"
                              onClick={() =>
                                setPolicyForm({
                                  ...policyForm,
                                  curfewDays: active
                                    ? policyForm.curfewDays.filter((x) => x !== d.id)
                                    : [...policyForm.curfewDays, d.id],
                                })
                              }
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border ${
                                active
                                  ? 'bg-orange-600 text-white border-orange-600'
                                  : 'bg-white text-gray-700 border-gray-300'
                              }`}
                            >
                              {d.label}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="border-t border-gray-200 pt-5 space-y-3">
                    <h3 className="text-base font-bold text-gray-900">Automated Alerts &amp; Fuel-Card Cross-Protection</h3>
                    <label className="flex items-start gap-3 text-sm text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={policyForm.fuelGeofenceProtection}
                        onChange={(e) => setPolicyForm({ ...policyForm, fuelGeofenceProtection: e.target.checked })}
                      />
                      <span>
                        <strong>Fuel-Card + Geofence Cross-Protection</strong> — Automatically flag fuel card spend occurring during curfew hours or while a vehicle is outside its operating zone.
                      </span>
                    </label>
                    <label className="flex items-start gap-3 text-sm text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={policyForm.notifyEmail}
                        onChange={(e) => setPolicyForm({ ...policyForm, notifyEmail: e.target.checked })}
                      />
                      <span>
                        <strong>Email Breach Notifications</strong> — Deliver real-time alerts to your company contact email.
                      </span>
                    </label>
                    <label className="flex items-start gap-3 text-sm text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={policyForm.notifySms}
                        onChange={(e) => setPolicyForm({ ...policyForm, notifySms: e.target.checked })}
                      />
                      <span>
                        <strong>SMS Breach Notifications</strong> — Send immediate SMS alerts for high-severity security events.
                      </span>
                    </label>
                    <label className="flex items-start gap-3 text-sm text-red-700 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={policyForm.autoLockCardOnRestrictedBreach}
                        onChange={(e) => setPolicyForm({ ...policyForm, autoLockCardOnRestrictedBreach: e.target.checked })}
                      />
                      <span>
                        <strong>Auto-Block Fuel Card on Restricted Zone Entry</strong> — Block the vehicle's linked fuel card automatically upon entering a No-Go zone.
                      </span>
                    </label>
                  </div>

                  <div>
                    <button
                      type="submit"
                      disabled={savingPolicy}
                      className="px-5 py-2.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-semibold disabled:opacity-50"
                    >
                      {savingPolicy ? 'Saving...' : 'Save Security Policy'}
                    </button>
                  </div>
                </form>
              )}

              {/* TAB 4: SECURITY AUDIT LOG */}
              {activeTab === 'audit' && (
                <div className="p-6">
                  <div className="mb-4">
                    <h3 className="text-base font-bold text-gray-900">Immutable Security Audit Trail</h3>
                    <p className="text-xs text-gray-500">
                      Every engine immobilization, fuel card lock/unlock, geofence change, and policy update is permanently logged.
                    </p>
                  </div>
                  {(data?.auditLogs || []).length === 0 ? (
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-8 text-center text-sm text-gray-500">
                      No security actions logged yet. Creating a geofence, updating curfew rules, or executing a playbook action will appear here.
                    </div>
                  ) : (
                    <div className="overflow-x-auto border border-gray-200 rounded-xl">
                      <table className="min-w-full text-xs">
                        <thead className="bg-gray-50 text-gray-600 uppercase">
                          <tr>
                            <th className="px-4 py-2.5 text-left">Timestamp</th>
                            <th className="px-4 py-2.5 text-left">Action</th>
                            <th className="px-4 py-2.5 text-left">Target</th>
                            <th className="px-4 py-2.5 text-left">Actor</th>
                            <th className="px-4 py-2.5 text-left">Reason / Details</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {(data?.auditLogs || []).map((log) => (
                            <tr key={log.id} className="hover:bg-gray-50">
                              <td className="px-4 py-2.5 text-gray-500 whitespace-nowrap">
                                {new Date(log.createdAt).toLocaleString()}
                              </td>
                              <td className="px-4 py-2.5">
                                <span
                                  className={`px-2 py-0.5 rounded-full font-bold text-[10px] border ${
                                    log.action.includes('CUTOFF') || log.action.includes('LOCK') || log.action.includes('DELETED')
                                      ? 'bg-red-50 text-red-700 border-red-200'
                                      : 'bg-blue-50 text-blue-700 border-blue-200'
                                  }`}
                                >
                                  {log.action.replace(/_/g, ' ')}
                                </span>
                              </td>
                              <td className="px-4 py-2.5 font-semibold text-gray-900">{log.targetLabel || '—'}</td>
                              <td className="px-4 py-2.5 text-gray-600">{log.userEmail || 'System'}</td>
                              <td className="px-4 py-2.5 text-gray-600">{log.reason || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </main>

        {/* Engine Immobilize / Restore Confirmation Modal */}
        {engineConfirm && (
          <div
            className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
            onClick={() => setEngineConfirm(null)}
          >
            <div
              className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden border border-gray-200"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-6 py-4 border-b border-gray-200">
                <h3 className="text-base font-bold text-gray-900">
                  {engineConfirm.action === 'cutoff'
                    ? `Are you sure you want to shut down ${engineConfirm.plateNumber}?`
                    : `Are you sure you want to restore power to ${engineConfirm.plateNumber}?`}
                </h3>
              </div>
              <div className="p-6 space-y-4">
                {engineConfirm.action === 'cutoff' ? (
                  <div className="space-y-1.5">
                    <label className="block text-xs font-semibold text-gray-700">Shutdown Method</label>
                    {ENGINE_CONTROL_MODES.map((opt) => (
                      <label
                        key={opt.value}
                        className={`flex items-start gap-2.5 p-2 rounded-lg border cursor-pointer transition-colors ${
                          engineMode === opt.value
                            ? opt.danger
                              ? 'border-red-300 bg-red-50/70'
                              : 'border-gray-900 bg-gray-50'
                            : 'border-gray-200 hover:bg-gray-50'
                        }`}
                      >
                        <input
                          type="radio"
                          name="playbook-shutdown-mode"
                          value={opt.value}
                          checked={engineMode === opt.value}
                          onChange={() => setEngineMode(opt.value)}
                          className="mt-0.5 accent-red-600"
                        />
                        <div className="min-w-0">
                          <p className={`text-xs font-bold ${opt.danger ? 'text-red-700' : 'text-gray-900'}`}>
                            {opt.label}
                          </p>
                          <p className="text-[11px] text-gray-500 leading-snug">{opt.hint}</p>
                        </div>
                      </label>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-600 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                    After power is restored, <strong>cycle the ignition OFF → ON</strong> before starting.
                  </p>
                )}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Reason (recorded in Security Audit Log)</label>
                  <input
                    type="text"
                    placeholder="e.g. Unauthorized movement outside operating zone"
                    value={engineReason}
                    onChange={(e) => setEngineReason(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEngineConfirm(null)}
                    className="px-4 py-2 border border-gray-300 rounded-lg text-xs font-semibold text-gray-700"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={playbookBusyId === engineConfirm.vehicleId}
                    onClick={handleConfirmEngineAction}
                    className={`px-4 py-2 text-white rounded-lg text-xs font-semibold disabled:opacity-50 ${
                      engineConfirm.action === 'cutoff'
                        ? 'bg-red-600 hover:bg-red-700'
                        : 'bg-emerald-600 hover:bg-emerald-700'
                    }`}
                  >
                    {playbookBusyId === engineConfirm.vehicleId
                      ? 'Sending Command...'
                      : engineConfirm.action === 'cutoff'
                        ? 'Confirm Cut-Off'
                        : 'Confirm Restore'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </>
    </DashboardLayout>
  );
};

export default GeofencesSecurityPage;
