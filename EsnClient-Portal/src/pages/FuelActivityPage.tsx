import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchFuelStatuses } from '@/store/slices/fuelStatusSlice';
import { fetchFuelLogs, setParams, resetParams } from '@/store/slices/fuelLogsSlice';
import { fetchFleetSummary } from '@/store/slices/vehiclesSlice';
import { formatConsumption } from '@/utils/fuelConsumptionTracker';
import { getFuelHistory, type FuelHistoryLog } from '@/services/fuelService';
import {
  getSecurityOverview,
  executeCardLockPlaybook,
  type FuelSecurityFlagItem,
} from '@/services/securityApi';
import SensorPipelineAndCurveCard from '@/components/analytics/SensorPipelineAndCurveCard';

type FuelActivityTab = 'live' | 'logs' | 'fraud';
type VehicleFuelFilter = 'all' | 'low' | 'online';

function debounce<T extends (...args: any[]) => any>(func: T, wait: number): (...args: Parameters<T>) => void {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  return (...args: Parameters<T>) => {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
}

const escapeCsv = (val: unknown): string => {
  const s = String(val ?? '');
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
};

const FuelActivityPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const {
    data: statusData,
    vehicles: statusVehicles,
    isLoading: statusLoading,
    error: statusError,
  } = useAppSelector((state) => state.fuelStatus);
  const {
    logs,
    total,
    fraudAlertsCount,
    isLoading: logsLoading,
    error: logsError,
    params,
  } = useAppSelector((state) => state.fuelLogs);
  const { fleetSummary } = useAppSelector((state) => state.vehicles);

  const initialTab = ((): FuelActivityTab => {
    const t = searchParams.get('tab');
    if (t === 'logs' || t === 'fraud' || t === 'live') return t;
    return 'live';
  })();

  const [activeTab, setActiveTab] = useState<FuelActivityTab>(initialTab);
  const [vehicleFilter, setVehicleFilter] = useState<VehicleFuelFilter>('all');
  const [showAlertsDrawer, setShowAlertsDrawer] = useState(true);
  const [searchTerm, setSearchTerm] = useState(params.search || '');
  const [exportingCsv, setExportingCsv] = useState(false);

  // Cross-protection flags from Security Overview
  const [fuelSecurityFlags, setFuelSecurityFlags] = useState<FuelSecurityFlagItem[]>([]);
  const [flagsLoading, setFlagsLoading] = useState(false);
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 5000);
  };

  const switchTab = (tab: FuelActivityTab) => {
    setActiveTab(tab);
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    setSearchParams(next, { replace: true });
  };

  const loadSecurityFlags = useCallback(async () => {
    try {
      setFlagsLoading(true);
      const res = await getSecurityOverview();
      setFuelSecurityFlags(res.fuelSecurityFlags || []);
    } catch {
      // non-blocking
    } finally {
      setFlagsLoading(false);
    }
  }, []);

  useEffect(() => {
    dispatch(fetchFuelStatuses());
    loadSecurityFlags();
    if (fleetSummary.length === 0) {
      dispatch(fetchFleetSummary());
    }
  }, [dispatch, loadSecurityFlags, fleetSummary.length]);

  useEffect(() => {
    dispatch(fetchFuelLogs(params));
  }, [dispatch, params]);

  // Sync tab if URL changes externally (e.g. redirect from /fuel-logs or /fuel-status)
  useEffect(() => {
    const t = searchParams.get('tab');
    if ((t === 'live' || t === 'logs' || t === 'fraud') && t !== activeTab) {
      setActiveTab(t);
    }
  }, [searchParams, activeTab]);

  const handleRefreshAll = () => {
    dispatch(fetchFuelStatuses());
    dispatch(fetchFuelLogs(params));
    loadSecurityFlags();
  };

  const debouncedSearch = useCallback(
    debounce((value: string) => {
      dispatch(setParams({ search: value, page: 1 }));
    }, 450),
    [dispatch]
  );

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchTerm(value);
    debouncedSearch(value);
  };

  const handleParamChange = (newParams: any) => {
    dispatch(setParams({ ...newParams, page: 1 }));
  };

  const handlePageChange = (newPage: number) => {
    dispatch(setParams({ page: newPage }));
  };

  const handleViewVehicleLogs = (vehicleId: string, plateNumber: string) => {
    setSearchTerm('');
    dispatch(
      setParams({
        vehicleId,
        search: '',
        fraudOnly: false,
        page: 1,
      })
    );
    switchTab('logs');
    notify('success', `Showing fuel logs for ${plateNumber}`);
  };

  const handleExportCsv = async () => {
    try {
      setExportingCsv(true);
      const res = await getFuelHistory({
        ...params,
        page: 1,
        limit: 500,
      });
      const rows: FuelHistoryLog[] = res.data || logs || [];
      if (rows.length === 0) {
        notify('error', 'No fuel log records available to export.');
        return;
      }
      const headers = ['Date / Time', 'Vehicle Plate', 'Driver', 'Product', 'Cost (NGN)', 'Location', 'Status', 'Fraud Reason'];
      const csvLines = [
        headers.join(','),
        ...rows.map((r: FuelHistoryLog) =>
          [
            escapeCsv(r.dateTime),
            escapeCsv(r.plateNumber),
            escapeCsv(r.driverName),
            escapeCsv(r.productType),
            escapeCsv(r.cost),
            escapeCsv(r.location),
            escapeCsv(r.isFraud ? 'Flagged' : 'Verified'),
            escapeCsv(r.fraudReason || ''),
          ].join(',')
        ),
      ];
      const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fuel-activity-logs-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      notify('success', `Exported ${rows.length} fuel log record${rows.length === 1 ? '' : 's'} to CSV.`);
    } catch (err: any) {
      notify('error', err?.message || 'Failed to export fuel logs.');
    } finally {
      setExportingCsv(false);
    }
  };

  const handleCardLockAction = async (cardId: string, action: 'LOCK' | 'UNLOCK', plateNumber: string) => {
    if (!window.confirm(`${action === 'LOCK' ? 'Lock' : 'Unlock'} fuel card for ${plateNumber}?`)) return;
    try {
      setBusyCardId(cardId);
      const res = await executeCardLockPlaybook({
        cardId,
        action,
        reason: `Fuel card ${action.toLowerCase()}ed from Fuel Activity Anomaly tab (${plateNumber})`,
      });
      notify('success', res.message);
      await loadSecurityFlags();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Card lock action failed');
    } finally {
      setBusyCardId(null);
    }
  };

  const vehicleStatusData = useMemo(() => {
    if (!statusVehicles) return [];
    return statusVehicles.map((vehicle) => {
      const hasFuel =
        vehicle.fuelLevel != null ||
        vehicle.remainingFuelPercentage != null ||
        vehicle.remainingFuel != null ||
        Boolean((vehicle as any).useVirtualFuelTracking) ||
        Boolean((vehicle as any).isVirtualFuelTracking);
      const fuelLevel = hasFuel ? Math.max(0, Math.min(100, Math.round(vehicle.fuelLevel ?? vehicle.remainingFuelPercentage ?? 0))) : null;
      let status: 'active' | 'low fuel' | 'critical fuel' | 'not calibrated' = 'not calibrated';
      if (fuelLevel != null) {
        status = 'active';
        if (fuelLevel <= 25) status = 'critical fuel';
        else if (fuelLevel <= 50) status = 'low fuel';
      }

      const lastFueled = vehicle.lastHeartbeat ? new Date(vehicle.lastHeartbeat).toLocaleString() : 'N/A';
      const cardBalance =
        vehicle.runningBalance != null ? `₦${Math.abs(Number(vehicle.runningBalance)).toLocaleString()}` : 'N/A';
      const remL = vehicle.remainingFuel != null && !isNaN(Number(vehicle.remainingFuel)) ? Number(vehicle.remainingFuel) : null;
      const capL = vehicle.tankCapacity != null && Number(vehicle.tankCapacity) > 0 ? Number(vehicle.tankCapacity) : null;
      const tankVolume =
        remL != null
          ? capL != null
            ? `${remL.toFixed(1)} / ${Math.round(capL)} L`
            : `${remL.toFixed(1)} L`
          : '—';
      const odometerKm =
        vehicle.currentMileage != null && Number(vehicle.currentMileage) > 0
          ? `${Math.round(Number(vehicle.currentMileage)).toLocaleString()} km`
          : '—';
      const usedTodayNgn = Number((vehicle as any).usedToday || 0);
      const todaysSpend = usedTodayNgn > 0 ? `₦${Math.round(usedTodayNgn).toLocaleString()}` : '₦0';
      const todaysUsage = vehicle.litres != null ? `${vehicle.litres} L` : '0 L';
      const consumption = vehicle.currentFuelConsumption;
      const consumptionMethod = vehicle.currentConsumptionMethod || 'L/h';
      const consumptionLabel = formatConsumption(consumption, consumptionMethod);

      return {
        vehicleId: vehicle.vehicleId,
        plate: vehicle.plateNumber || 'N/A',
        status,
        fuelLevel,
        lastFueled,
        cardBalance,
        tankVolume,
        odometerKm,
        todaysSpend,
        isOnline: Boolean(vehicle.isOnline),
        todaysUsage,
        consumption,
        consumptionLabel,
      };
    });
  }, [statusVehicles]);

  const lowFuelCount = useMemo(
    () => vehicleStatusData.filter((v) => v.status === 'low fuel' || v.status === 'critical fuel').length,
    [vehicleStatusData]
  );

  const filteredVehicleStatus = useMemo(() => {
    if (vehicleFilter === 'low') {
      return vehicleStatusData.filter((v) => v.status === 'low fuel' || v.status === 'critical fuel');
    }
    if (vehicleFilter === 'online') {
      return vehicleStatusData.filter((v) => v.isOnline);
    }
    return vehicleStatusData;
  }, [vehicleStatusData, vehicleFilter]);

  const flaggedLogs = useMemo(() => logs.filter((l) => l.isFraud), [logs]);
  const totalAnomalies = fraudAlertsCount + fuelSecurityFlags.length;

  const pipelineVehicles = useMemo(() => {
    if (!statusVehicles) return [];
    return statusVehicles.map((v) => {
      const pct =
        v.fuelLevel != null
          ? Number(v.fuelLevel)
          : v.remainingFuelPercentage != null
            ? Number(v.remainingFuelPercentage)
            : null;
      return {
        plateNumber: v.plateNumber || 'N/A',
        isOnline: Boolean(v.isOnline),
        hasHardwareSensor:
          pct != null ||
          v.remainingFuel != null ||
          Boolean((v as any).useVirtualFuelTracking) ||
          Boolean((v as any).isVirtualFuelTracking),
        pct,
        tankCap: v.tankCapacity != null && Number(v.tankCapacity) > 0 ? Number(v.tankCapacity) : 65,
      };
    });
  }, [statusVehicles]);

  const pipelineEvents = useMemo(() => {
    return (logs || []).slice(0, 60).map((l, idx) => ({
      id: String(l.id || idx),
      plateNumber: l.plateNumber || '',
      type: (l.isFraud ? 'DRAIN' : 'REFUEL') as 'REFUEL' | 'DRAIN',
      deltaLiters: Number((l as any).liters ?? (l as any).litres ?? 0),
      timestamp: String(l.dateTime || ''),
    }));
  }, [logs]);
  const activeFilterVehicle = useMemo(
    () => fleetSummary.find((v) => v.vehicleId === params.vehicleId),
    [fleetSummary, params.vehicleId]
  );

  return (
    <DashboardLayout>
      <PageHeader />

      <main className="flex-1 overflow-auto py-6 px-4 sm:px-8 lg:px-10 bg-gray-50">
        <div className="max-w-7xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Fuel Activity</h2>
              <p className="text-sm text-gray-500 mt-1">
                Live tank levels, spend monitoring, fuel transaction logs, and anomaly protection
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleRefreshAll}
                disabled={statusLoading || logsLoading}
                className="px-3.5 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                <svg
                  className={`w-4 h-4 ${statusLoading || logsLoading ? 'animate-spin' : ''}`}
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
                <span>{statusLoading || logsLoading ? 'Refreshing...' : 'Refresh'}</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                disabled={exportingCsv}
                className="px-3.5 py-2 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-2 disabled:opacity-50"
              >
                <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                  />
                </svg>
                <span>{exportingCsv ? 'Exporting...' : 'Export CSV'}</span>
              </button>
            </div>
          </div>

          {/* Toast */}
          {toast && (
            <div
              className={`px-4 py-3 rounded-xl border text-sm font-medium flex items-center justify-between ${
                toast.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <span>{toast.text}</span>
              <button type="button" onClick={() => setToast(null)} className="text-xs font-bold opacity-70 hover:opacity-100">
                Dismiss
              </button>
            </div>
          )}

          {/* Errors */}
          {(statusError || logsError) && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700 font-medium">
              {statusError || logsError}
            </div>
          )}

          {/* Unified 5-Card KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-sm min-w-0">
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-xs font-medium text-gray-500 truncate">Today&apos;s Spend</p>
                <span className="w-8 h-8 shrink-0 bg-orange-50 text-orange-600 rounded-lg flex items-center justify-center">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </span>
              </div>
              <p className="text-xl xl:text-2xl font-bold text-gray-900 truncate">
                {statusLoading ? '...' : statusData?.todaySpend?.value || '₦0'}
              </p>
              <p className={`text-xs mt-1.5 truncate ${statusData?.todaySpend?.isPositive ? 'text-emerald-600' : 'text-gray-500'}`}>
                {statusData?.todaySpend?.trend || 'Live card spend'}
              </p>
            </div>

            <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-sm min-w-0">
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-xs font-medium text-gray-500 truncate">Weekly Spend</p>
                <span className="w-8 h-8 shrink-0 bg-blue-50 text-blue-600 rounded-lg flex items-center justify-center">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </span>
              </div>
              <p className="text-xl xl:text-2xl font-bold text-gray-900 truncate">
                {statusLoading ? '...' : statusData?.weeklySpend?.value || '₦0'}
              </p>
              <p className="text-xs mt-1.5 text-gray-500 truncate">
                {statusData?.weeklySpend?.trend || 'Mon – Today'}
              </p>
            </div>

            <div className="bg-white rounded-xl p-5 border border-gray-200 shadow-sm min-w-0">
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-xs font-medium text-gray-500 truncate">Total Card Balance</p>
                <span className="w-8 h-8 shrink-0 bg-emerald-50 text-emerald-600 rounded-lg flex items-center justify-center">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                  </svg>
                </span>
              </div>
              <p className="text-xl xl:text-2xl font-bold text-gray-900 truncate">
                {statusLoading ? '...' : statusData?.totalBalance?.value || '₦0'}
              </p>
              <p className="text-xs mt-1.5 text-gray-500 truncate">
                {statusData?.activeVehicles?.value ? `${statusData.activeVehicles.value} active vehicles` : 'Across fleet cards'}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setVehicleFilter('low');
                switchTab('live');
              }}
              className="text-left bg-white hover:border-amber-300 rounded-xl p-5 border border-gray-200 shadow-sm min-w-0 transition-colors"
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className="text-xs font-medium text-gray-500 truncate">Low / Critical Fuel</p>
                <span className="w-8 h-8 shrink-0 bg-amber-50 text-amber-600 rounded-lg flex items-center justify-center">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                  </svg>
                </span>
              </div>
              <p className={`text-xl xl:text-2xl font-bold ${lowFuelCount > 0 ? 'text-amber-600' : 'text-gray-900'}`}>
                {statusLoading ? '...' : lowFuelCount}
              </p>
              <p className="text-xs mt-1.5 text-gray-500 truncate">
                {lowFuelCount > 0 ? 'Click to filter low tanks →' : 'All tanks healthy'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => switchTab('fraud')}
              className={`text-left rounded-xl p-5 border shadow-sm min-w-0 transition-colors ${
                totalAnomalies > 0
                  ? 'bg-red-50/60 border-red-200 hover:border-red-300'
                  : 'bg-white border-gray-200 hover:border-gray-300'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <p className={`text-xs font-medium truncate ${totalAnomalies > 0 ? 'text-red-700' : 'text-gray-500'}`}>
                  Fraud &amp; Anomalies
                </p>
                <span
                  className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center ${
                    totalAnomalies > 0 ? 'bg-red-100 text-red-600' : 'bg-emerald-50 text-emerald-600'
                  }`}
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </span>
              </div>
              <p className={`text-xl xl:text-2xl font-bold ${totalAnomalies > 0 ? 'text-red-700' : 'text-gray-900'}`}>
                {logsLoading ? '...' : totalAnomalies}
              </p>
              <p className={`text-xs mt-1.5 truncate ${totalAnomalies > 0 ? 'text-red-600 font-medium' : 'text-gray-500'}`}>
                {totalAnomalies > 0 ? 'Click to review flags →' : 'No anomalies detected'}
              </p>
            </button>
          </div>

          {/* Main Tabbed Container */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            {/* Tab Bar */}
            <div className="border-b border-gray-200 px-6 flex flex-wrap items-center justify-between gap-3">
              <nav className="flex -mb-px space-x-6 overflow-x-auto">
                <button
                  type="button"
                  onClick={() => switchTab('live')}
                  className={`py-4 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
                    activeTab === 'live'
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-500 hover:text-gray-800'
                  }`}
                >
                  Live Fuel Status ({vehicleStatusData.length})
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('logs')}
                  className={`py-4 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors ${
                    activeTab === 'logs'
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-500 hover:text-gray-800'
                  }`}
                >
                  Fuel Logs ({total.toLocaleString()})
                </button>
                <button
                  type="button"
                  onClick={() => switchTab('fraud')}
                  className={`py-4 text-sm font-semibold border-b-2 whitespace-nowrap transition-colors flex items-center gap-2 ${
                    activeTab === 'fraud'
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-500 hover:text-gray-800'
                  }`}
                >
                  <span>Fraud &amp; Anomalies</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                      totalAnomalies > 0 ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-600'
                    }`}
                  >
                    {totalAnomalies}
                  </span>
                </button>
              </nav>
            </div>

            {/* TAB 1: LIVE FUEL STATUS */}
            {activeTab === 'live' && (
              <div className="p-6 space-y-6">
                {/* Collapsible Alert Banners */}
                {statusData?.alerts && statusData.alerts.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                        Active Fuel Alerts ({statusData.alerts.length})
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowAlertsDrawer((v) => !v)}
                        className="text-xs font-semibold text-orange-600 hover:text-orange-700"
                      >
                        {showAlertsDrawer ? 'Hide Alerts' : 'Show Alerts'}
                      </button>
                    </div>
                    {showAlertsDrawer &&
                      statusData.alerts.map((alert, i) => (
                        <div
                          key={i}
                          className={`rounded-xl p-3.5 border flex items-start gap-3 ${
                            alert.type === 'critical'
                              ? 'bg-red-50 border-red-200 text-red-900'
                              : alert.type === 'warning'
                                ? 'bg-amber-50 border-amber-200 text-amber-900'
                                : 'bg-blue-50 border-blue-200 text-blue-900'
                          }`}
                        >
                          <svg className="w-4 h-4 mt-0.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                          </svg>
                          <div className="text-xs">
                            <p className="font-bold">{alert.title}</p>
                            <p className="opacity-90 mt-0.5">{alert.message}</p>
                          </div>
                        </div>
                      ))}
                  </div>
                )}

                {/* Data Engineering & Data Science: Telemetry Pipeline Health + Smoothed Tank Curve */}
                <SensorPipelineAndCurveCard vehicles={pipelineVehicles} sensorEvents={pipelineEvents} />

                {/* Vehicle Tank Table Header & Quick Filters */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-bold text-gray-900">Live Vehicle Fuel Levels</h3>
                    <p className="text-xs text-gray-500">Click &ldquo;View Logs →&rdquo; on any vehicle to inspect its refuel history</p>
                  </div>
                  <div className="inline-flex bg-gray-100 rounded-lg p-1 text-xs font-semibold">
                    {([
                      { id: 'all', label: `All (${vehicleStatusData.length})` },
                      { id: 'low', label: `Low / Critical (${lowFuelCount})` },
                      { id: 'online', label: `Online (${vehicleStatusData.filter((v) => v.isOnline).length})` },
                    ] as const).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setVehicleFilter(f.id)}
                        className={`px-3 py-1.5 rounded-md transition-colors ${
                          vehicleFilter === f.id
                            ? 'bg-white text-gray-900 shadow-sm'
                            : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Vehicle Fuel Table */}
                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-sm">
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                          <th className="px-4 py-3.5">Vehicle</th>
                          <th className="px-4 py-3.5">Fuel Level</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">Tank Volume</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">Odometer</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">Burn Rate</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">Today&apos;s Usage</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">Today&apos;s Spend</th>
                          <th className="px-4 py-3.5 whitespace-nowrap">Card Balance</th>
                          <th className="px-4 py-3.5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {statusLoading ? (
                          Array(4)
                            .fill(0)
                            .map((_, i) => (
                              <tr key={i} className="animate-pulse">
                                <td className="px-4 py-4"><div className="h-4 bg-gray-100 rounded w-24" /></td>
                                <td className="px-4 py-4"><div className="h-4 bg-gray-100 rounded w-32" /></td>
                                <td className="px-4 py-4"><div className="h-4 bg-gray-100 rounded w-20" /></td>
                                <td className="px-4 py-4"><div className="h-4 bg-gray-100 rounded w-20" /></td>
                                <td className="px-4 py-4"><div className="h-4 bg-gray-100 rounded w-16" /></td>
                                <td className="px-4 py-4"><div className="h-4 bg-gray-100 rounded w-14" /></td>
                                <td className="px-4 py-4"><div className="h-4 bg-gray-100 rounded w-16" /></td>
                                <td className="px-4 py-4"><div className="h-4 bg-gray-100 rounded w-20" /></td>
                                <td className="px-4 py-4"><div className="h-6 bg-gray-100 rounded w-24 ml-auto" /></td>
                              </tr>
                            ))
                        ) : filteredVehicleStatus.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="px-5 py-10 text-center text-sm text-gray-500">
                              No vehicles match this filter.
                            </td>
                          </tr>
                        ) : (
                          filteredVehicleStatus.map((v) => {
                            const isCritical = v.status === 'critical fuel';
                            const isLow = v.status === 'low fuel';
                            const isUncalibrated = v.status === 'not calibrated';
                            const barColor = isUncalibrated ? 'bg-gray-200' : isCritical ? 'bg-red-500' : isLow ? 'bg-amber-500' : 'bg-emerald-500';
                            const statusPill = isUncalibrated
                              ? 'bg-gray-100 text-gray-500 border-gray-200'
                              : isCritical
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : isLow
                                  ? 'bg-amber-50 text-amber-800 border-amber-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200';
                            return (
                              <tr key={v.vehicleId} className="hover:bg-gray-50 transition-colors">
                                <td className="px-5 py-3.5">
                                  <div className="flex items-center gap-2">
                                    <span
                                      className={`w-2 h-2 rounded-full ${v.isOnline ? 'bg-emerald-500' : 'bg-gray-300'}`}
                                      title={v.isOnline ? 'Online' : 'Offline'}
                                    />
                                    <span className="font-bold text-gray-900">{v.plate}</span>
                                  </div>
                                  <p className="text-[11px] text-gray-400 mt-0.5">Updated {v.lastFueled}</p>
                                </td>
                                <td className="px-5 py-3.5 min-w-[160px]">
                                  <div className="flex items-center justify-between text-xs mb-1">
                                    <span className={`font-bold ${isUncalibrated ? 'text-gray-400 font-medium' : 'text-gray-900'}`}>
                                      {v.fuelLevel != null ? `${v.fuelLevel}%` : '—'}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${statusPill}`}>
                                      {v.status}
                                    </span>
                                  </div>
                                  <div className="w-full bg-gray-100 rounded-full h-1.5 overflow-hidden">
                                    <div className={`${barColor} h-1.5 rounded-full`} style={{ width: `${v.fuelLevel ?? 0}%` }} />
                                  </div>
                                </td>
                                <td className="px-4 py-3.5 text-xs font-semibold text-gray-700 whitespace-nowrap">{v.tankVolume}</td>
                                <td className="px-4 py-3.5 text-xs font-semibold text-gray-700 whitespace-nowrap">{v.odometerKm}</td>
                                <td className="px-4 py-3.5 text-xs font-semibold text-gray-700 whitespace-nowrap">
                                  <span className={v.consumption != null && v.consumption > 0 ? 'text-orange-600' : 'text-gray-600'}>
                                    {v.consumptionLabel}
                                  </span>
                                </td>
                                <td className="px-4 py-3.5 text-xs font-semibold text-gray-700 whitespace-nowrap">{v.todaysUsage}</td>
                                <td className="px-4 py-3.5 text-xs font-semibold text-gray-700 whitespace-nowrap">{v.todaysSpend}</td>
                                <td className="px-4 py-3.5 text-xs font-bold text-gray-900 whitespace-nowrap">{v.cardBalance}</td>
                                <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                  <div className="inline-flex items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => navigate(`/command-center?vehicleId=${encodeURIComponent(v.vehicleId)}`)}
                                      className="px-2.5 py-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-200 rounded-lg hover:bg-gray-50"
                                    >
                                      Track
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleViewVehicleLogs(v.vehicleId, v.plate)}
                                      className="px-2.5 py-1.5 text-xs font-semibold text-orange-700 bg-orange-50 border border-orange-200 rounded-lg hover:bg-orange-100"
                                    >
                                      View Logs →
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Real-time Activity Feed */}
                {statusData?.activityFeed && statusData.activityFeed.length > 0 && (
                  <div className="pt-2">
                    <h3 className="text-base font-bold text-gray-900 mb-3">Recent Live Fuel Events</h3>
                    <div className="space-y-2.5">
                      {statusData.activityFeed.slice(0, 6).map((activity, i) => (
                        <div
                          key={i}
                          className="flex items-start justify-between p-3.5 bg-gray-50 border border-gray-200/70 rounded-xl"
                        >
                          <div className="flex items-start gap-3">
                            <div
                              className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                                activity.type === 'fueling'
                                  ? 'bg-orange-100 text-orange-600'
                                  : activity.type === 'location'
                                    ? 'bg-blue-100 text-blue-600'
                                    : 'bg-amber-100 text-amber-600'
                              }`}
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                              </svg>
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-gray-900">{activity.title}</p>
                              <p className="text-xs text-gray-500 mt-0.5">
                                {activity.description} • {activity.time}
                              </p>
                            </div>
                          </div>
                          {activity.badge && (
                            <span
                              className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full ${
                                activity.badge === 'Live'
                                  ? 'bg-blue-100 text-blue-800'
                                  : activity.badge === 'Alert'
                                    ? 'bg-red-100 text-red-700'
                                    : 'bg-gray-200 text-gray-700'
                              }`}
                            >
                              {activity.badge}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: FUEL LOGS */}
            {activeTab === 'logs' && (
              <div className="p-6 space-y-5">
                {/* Active Cross-Filter Banner */}
                {activeFilterVehicle && (
                  <div className="flex items-center justify-between px-4 py-2.5 bg-orange-50 border border-orange-200 rounded-xl text-xs text-orange-900">
                    <span>
                      Filtered to vehicle <strong>{activeFilterVehicle.plateNumber}</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleParamChange({ vehicleId: '' })}
                      className="font-bold text-orange-700 hover:underline"
                    >
                      Clear vehicle filter ×
                    </button>
                  </div>
                )}

                {/* Filter Bar */}
                <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-6 gap-3 items-end">
                    <div className="lg:col-span-2">
                      <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                        Search Transactions
                      </label>
                      <div className="relative">
                        <input
                          type="text"
                          placeholder="Search plate or driver..."
                          value={searchTerm}
                          onChange={handleSearchChange}
                          className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm"
                        />
                        <svg className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                        </svg>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                        Vehicle
                      </label>
                      <select
                        value={params.vehicleId}
                        onChange={(e) => handleParamChange({ vehicleId: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm"
                      >
                        <option value="">All Vehicles</option>
                        {fleetSummary.map((v) => (
                          <option key={v.vehicleId} value={v.vehicleId}>
                            {v.plateNumber}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                        Product
                      </label>
                      <select
                        value={params.product}
                        onChange={(e) => handleParamChange({ product: e.target.value })}
                        className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm"
                      >
                        <option value="">All Products</option>
                        <option value="PMS">PMS (Petrol)</option>
                        <option value="AGO">AGO (Diesel)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
                        Flagged Only
                      </label>
                      <button
                        type="button"
                        onClick={() => handleParamChange({ fraudOnly: !params.fraudOnly })}
                        className={`w-full px-3 py-2 rounded-lg border text-sm font-semibold transition-colors ${
                          params.fraudOnly
                            ? 'bg-red-600 border-red-600 text-white'
                            : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'
                        }`}
                      >
                        {params.fraudOnly ? 'Flagged Only' : 'All Logs'}
                      </button>
                    </div>

                    <div>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchTerm('');
                          dispatch(resetParams());
                        }}
                        className="w-full px-3 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 bg-white border border-gray-200 rounded-lg hover:bg-gray-100"
                      >
                        Reset
                      </button>
                    </div>
                  </div>

                  <div className="pt-2 border-t border-gray-200/70 flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-gray-500 uppercase tracking-wider">Date Range:</span>
                    <input
                      type="date"
                      value={params.startDate}
                      onChange={(e) => handleParamChange({ startDate: e.target.value })}
                      className="px-2.5 py-1 bg-white border border-gray-200 rounded-md"
                    />
                    <span className="text-gray-400">to</span>
                    <input
                      type="date"
                      value={params.endDate}
                      onChange={(e) => handleParamChange({ endDate: e.target.value })}
                      className="px-2.5 py-1 bg-white border border-gray-200 rounded-md"
                    />
                  </div>
                </div>

                {/* Transactions Table */}
                <div className="border border-gray-200 rounded-xl overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-gray-50 border-b border-gray-200 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                          <th className="px-5 py-3.5">Date / Time</th>
                          <th className="px-5 py-3.5">Vehicle / Driver</th>
                          <th className="px-5 py-3.5">Product</th>
                          <th className="px-5 py-3.5 text-right">Cost</th>
                          <th className="px-5 py-3.5 text-right">KM Before Next Fill</th>
                          <th className="px-5 py-3.5">Location</th>
                          <th className="px-5 py-3.5 text-center">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {logsLoading ? (
                          Array(5)
                            .fill(0)
                            .map((_, i) => (
                              <tr key={i} className="animate-pulse">
                                <td className="px-5 py-4"><div className="h-4 bg-gray-100 rounded w-24" /></td>
                                <td className="px-5 py-4"><div className="h-4 bg-gray-100 rounded w-32" /></td>
                                <td className="px-5 py-4"><div className="h-5 bg-gray-100 rounded-full w-14" /></td>
                                <td className="px-5 py-4"><div className="h-4 bg-gray-100 rounded w-20 ml-auto" /></td>
                                <td className="px-5 py-4"><div className="h-4 bg-gray-100 rounded w-20 ml-auto" /></td>
                                <td className="px-5 py-4"><div className="h-4 bg-gray-100 rounded w-36" /></td>
                                <td className="px-5 py-4"><div className="h-5 bg-gray-100 rounded-full w-16 mx-auto" /></td>
                              </tr>
                            ))
                        ) : logs.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="px-5 py-12 text-center text-sm text-gray-500">
                              No fuel transactions found matching your filters.
                            </td>
                          </tr>
                        ) : (
                          logs.map((log) => (
                            <tr
                              key={log.id}
                              className={`hover:bg-gray-50 transition-colors ${log.isFraud ? 'bg-red-50/60 hover:bg-red-50' : ''}`}
                            >
                              <td className="px-5 py-3.5">
                                <p className="text-sm font-medium text-gray-900">
                                  {log.dateTime.split(' ').slice(0, 2).join(' ')}
                                </p>
                                <p className="text-xs text-gray-500">{log.dateTime.split(' ').slice(2).join(' ')}</p>
                              </td>
                              <td className="px-5 py-3.5">
                                <p className="text-sm font-bold text-gray-900">{log.plateNumber}</p>
                                <p className="text-xs text-gray-500">{log.driverName}</p>
                              </td>
                              <td className="px-5 py-3.5">
                                <span
                                  className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                                    log.productType === 'PMS'
                                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                                      : 'bg-purple-50 text-purple-700 border-purple-200'
                                  }`}
                                >
                                  {log.productType}
                                </span>
                              </td>
                              <td className="px-5 py-3.5 text-right text-sm font-bold text-gray-900">
                                ₦{Math.abs(Number(log.cost || 0)).toLocaleString()}
                              </td>
                              <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                {log.kmBeforeNextFill != null ? (
                                  <div>
                                    <p className="text-sm font-bold text-gray-900">
                                      {Number(log.kmBeforeNextFill).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}{' '}
                                      <span className="text-xs font-semibold text-gray-500">km</span>
                                    </p>
                                    <p className="text-[11px] text-gray-500">
                                      {log.isOngoingPeriod ? (
                                        <span className="text-emerald-600 font-semibold">Since fill</span>
                                      ) : log.hoursBeforeNextFill != null ? (
                                        log.hoursBeforeNextFill >= 24
                                          ? `over ${(log.hoursBeforeNextFill / 24).toFixed(1)}d`
                                          : `over ${Math.round(log.hoursBeforeNextFill)}h`
                                      ) : (
                                        'to next fill'
                                      )}
                                    </p>
                                  </div>
                                ) : (
                                  <span className="text-xs text-gray-400">—</span>
                                )}
                              </td>
                              <td className="px-5 py-3.5 text-xs text-gray-600 max-w-[200px] truncate" title={log.location}>
                                {log.location}
                              </td>
                              <td className="px-5 py-3.5 text-center">
                                {log.isFraud ? (
                                  <span
                                    title={log.fraudReason || 'Flagged anomaly'}
                                    className="inline-flex px-2.5 py-0.5 bg-red-600 text-white text-[11px] font-bold rounded-full cursor-help"
                                  >
                                    Flagged
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center justify-center px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold rounded-full">
                                    Verified
                                  </span>
                                )}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="px-5 py-3.5 border-t border-gray-200 bg-gray-50 flex items-center justify-between text-xs">
                    <span className="text-gray-600 font-medium">
                      Showing <strong>{total === 0 ? 0 : (params.page! - 1) * params.limit! + 1}</strong> to{' '}
                      <strong>{Math.min(params.page! * params.limit!, total)}</strong> of <strong>{total}</strong> records
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={params.page === 1 || logsLoading}
                        onClick={() => handlePageChange(params.page! - 1)}
                        className="px-3.5 py-1.5 font-semibold border border-gray-300 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-50"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={params.page! * params.limit! >= total || logsLoading}
                        onClick={() => handlePageChange(params.page! + 1)}
                        className="px-3.5 py-1.5 font-semibold border border-gray-300 rounded-lg bg-white hover:bg-gray-50 disabled:opacity-50"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: FRAUD & ANOMALIES */}
            {activeTab === 'fraud' && (
              <div className="p-6 space-y-6">
                {/* Cross-Protection Flags */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="text-base font-bold text-gray-900">
                        Fuel-Card + Geofence / Curfew Flags ({fuelSecurityFlags.length})
                      </h3>
                      <p className="text-xs text-gray-500">
                        Card spend occurring during curfew hours or while a vehicle is outside its operating zone
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => navigate('/geofences-security')}
                      className="text-xs font-semibold text-orange-600 hover:underline"
                    >
                      Configure Security Rules →
                    </button>
                  </div>

                  {flagsLoading ? (
                    <div className="h-24 bg-gray-100 animate-pulse rounded-xl" />
                  ) : fuelSecurityFlags.length === 0 ? (
                    <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-5 text-sm text-emerald-800">
                      No off-hours or out-of-zone fuel card anomalies detected in the last 7 days.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {fuelSecurityFlags.map((f) => {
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
                            <div className="flex items-center gap-2">
                              {f.vehicleId && (
                                <button
                                  type="button"
                                  onClick={() => navigate(`/command-center?vehicleId=${encodeURIComponent(f.vehicleId as string)}`)}
                                  className="px-3 py-1.5 bg-white border border-gray-300 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50"
                                >
                                  Track Live
                                </button>
                              )}
                              {f.cardId && (
                                <button
                                  type="button"
                                  disabled={busyCardId === f.cardId}
                                  onClick={() => handleCardLockAction(f.cardId as string, isLocked ? 'UNLOCK' : 'LOCK', f.plateNumber)}
                                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border disabled:opacity-50 ${
                                    isLocked
                                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                                      : 'bg-red-50 border-red-200 text-red-700 hover:bg-red-100'
                                  }`}
                                >
                                  {busyCardId === f.cardId ? 'Updating...' : isLocked ? 'Unlock Card' : 'Lock Fuel Card'}
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Flagged Fuel Log Transactions */}
                <div>
                  <div className="flex items-center justify-between mb-3">
                    <h3 className="text-base font-bold text-gray-900">
                      Flagged Fuel Transactions ({fraudAlertsCount})
                    </h3>
                    {fraudAlertsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          handleParamChange({ fraudOnly: true });
                          switchTab('logs');
                        }}
                        className="text-xs font-semibold text-orange-600 hover:underline"
                      >
                        Open all flagged in Fuel Logs →
                      </button>
                    )}
                  </div>

                  {flaggedLogs.length === 0 ? (
                    <div className="bg-gray-50 border border-gray-200 rounded-xl p-5 text-xs text-gray-600">
                      {fraudAlertsCount > 0
                        ? `${fraudAlertsCount} flagged transaction(s) exist outside the current page. Click "Open all flagged in Fuel Logs →" to review them.`
                        : 'No suspicious fuel transactions flagged.'}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {flaggedLogs.map((log) => (
                        <div
                          key={log.id}
                          className="bg-white border border-red-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-gray-900">{log.plateNumber}</span>
                              <span className="px-2 py-0.5 bg-red-100 text-red-700 text-[10px] font-bold rounded-full uppercase">
                                Flagged
                              </span>
                              <span className="text-xs font-bold text-gray-900">
                                ₦{Math.abs(Number(log.cost || 0)).toLocaleString()}
                              </span>
                            </div>
                            <p className="text-xs text-red-700 font-medium mt-1">
                              {log.fraudReason || 'Suspicious fuel transaction pattern detected'}
                            </p>
                            <p className="text-[11px] text-gray-400 mt-0.5">
                              {log.driverName} • {log.location} • {log.dateTime}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              handleParamChange({ fraudOnly: true, search: log.plateNumber });
                              setSearchTerm(log.plateNumber);
                              switchTab('logs');
                            }}
                            className="px-3 py-1.5 bg-gray-900 hover:bg-gray-800 text-white rounded-lg text-xs font-semibold"
                          >
                            Inspect in Logs →
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </main>
    </DashboardLayout>
  );
};

export default FuelActivityPage;
