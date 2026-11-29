import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchVehicleDashboard, fetchVehicleIncidents } from '@/store/slices/vehiclesSlice';
import { fetchDriverIntelligence } from '@/store/slices/driverIntelligenceSlice';
import DashboardLayout from '@/layouts/DashboardLayout';
import DriverEnrollmentModal from '@/components/modals/DriverEnrollmentModal';
import FleetFuelChart from '@/components/FleetFuelChart';
import FuelClusterGauge from '@/components/FuelClusterGauge';
import { format } from 'date-fns';
import evCarImage from '@/assets/ev-car.png';
import { resolveFuelConsumption, formatConsumption } from '@/utils/fuelConsumptionTracker';
import { controlVehicleEngine } from '@/services/vehicleService';

const VehicleDetailsPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { vehicleDashboard: data, dashboardLoading: isLoading, error, incidents } = useAppSelector((state) => state.vehicles);
  const { data: driverIntelData } = useAppSelector((state) => state.driverIntelligence);
  const [fuelDisplayMode, setFuelDisplayMode] = React.useState<'bar' | 'gauge'>(() => {
    try {
      const saved = localStorage.getItem('vehicle_details_fuel_view');
      return saved === 'bar' || saved === 'gauge' ? saved : 'gauge';
    } catch {
      return 'gauge';
    }
  });
  const handleFuelDisplayModeChange = (mode: 'bar' | 'gauge') => {
    setFuelDisplayMode(mode);
    try {
      localStorage.setItem('vehicle_details_fuel_view', mode);
    } catch {
      // ignore storage errors
    }
  };

  const [showTrainModal, setShowTrainModal] = useState(false);
  const [showShutdownModal, setShowShutdownModal] = useState(false);
  const [isEngineShutDown, setIsEngineShutDown] = useState(false);
  const [engineActionLoading, setEngineActionLoading] = useState(false);
  const [engineFeedback, setEngineFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleEngineControlConfirm = async () => {
    if (!data?.vehicle?.id) return;
    const action: 'cutoff' | 'restore' = isEngineShutDown ? 'restore' : 'cutoff';
    setEngineActionLoading(true);
    setEngineFeedback(null);
    try {
      const res = await controlVehicleEngine(data.vehicle.id, action);
      setIsEngineShutDown(action === 'cutoff');
      setEngineFeedback({ type: 'success', text: res.message });
      setShowShutdownModal(false);
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Failed to send remote command to tracker.';
      setEngineFeedback({ type: 'error', text: String(msg) });
      setShowShutdownModal(false);
    } finally {
      setEngineActionLoading(false);
    }
  };

  useEffect(() => {
    if (!id) return;
    dispatch(fetchVehicleDashboard(id));
    dispatch(fetchDriverIntelligence());

    // Poll live odometer and telemetry every 30 seconds while viewing vehicle details
    const interval = setInterval(() => {
      dispatch(fetchVehicleDashboard(id));
    }, 30000);
    return () => clearInterval(interval);
  }, [dispatch, id]);

  useEffect(() => {
    if (data?.vehicle?.id) {
      dispatch(fetchVehicleIncidents(data.vehicle.id));
    }
  }, [dispatch, data?.vehicle?.id]);

  const driverIntel = driverIntelData?.drivers?.find(d => d.vehiclePlate === data?.vehicle?.plateNumber);
  const hasWastedFuel = driverIntel && (driverIntel.harshBraking > 0 || driverIntel.idlingMin > 0 || (driverIntel.consumption ?? 0) > 0);
  const canTrain = hasWastedFuel && driverIntel?.trainingStatus !== 'Enrolled';


  const currency = (n: number | undefined) => `₦${(n ?? 0).toLocaleString()}`;

  const getConsumptionDisplay = (vehicle: any) => {
    const method = vehicle?.currentConsumptionMethod || 'L/h';
    const baseline = Number(vehicle?.fuelBaseline || 0);
    if (vehicle?.ignitionStatus === false) {
      return {
        value: '0.0 L/h',
        badge: 'Engine Off',
        subtitle: baseline > 0 ? `Baseline: ${baseline.toFixed(1)} L/100km` : 'Parked • No fuel burn',
        isLive: false,
      };
    }
    const apiRate = Number(vehicle?.currentFuelConsumption || 0);
    if (apiRate > 0) {
      return {
        value: formatConsumption(apiRate, method),
        badge: 'Live',
        subtitle: '🔥 Active telemetry rate',
        isLive: true,
      };
    }
    const resolved = resolveFuelConsumption(
      vehicle?.id ?? vehicle?.vehicleId ?? '',
      vehicle?.fuelLevel ?? vehicle?.remainingFuelPercentage ?? 0,
      vehicle?.remainingFuel,
      vehicle?.tankCapacity ?? vehicle?.fuelBaseline,
      vehicle?.currentFuelConsumption,
      vehicle?.fuelBaseline,
    );
    if (resolved != null && resolved > 0) {
      return {
        value: formatConsumption(resolved, method),
        badge: 'Est.',
        subtitle: baseline > 0 ? `Est. from ${baseline.toFixed(1)} L/100km baseline` : 'Est. fleet baseline rate',
        isLive: false,
      };
    }
    return {
      value: '0.0 L/h',
      badge: 'Idle',
      subtitle: 'No active fuel burn detected',
      isLive: false,
    };
  };

  const tankCapacity = data?.vehicle?.tankCapacity || 70;
  const fuelPct = data?.vehicle?.fuelLevel ?? data?.vehicle?.remainingFuelPercentage ?? 0;
  const remainingLitres = (data?.vehicle?.remainingFuel != null && data?.vehicle?.remainingFuel > 0)
    ? data.vehicle.remainingFuel
    : (fuelPct / 100) * tankCapacity;
  const totalFuelUsedDisplay = (data?.vehicle as any)?.totalFuelUsed && (data?.vehicle as any).totalFuelUsed > 0
    ? (data?.vehicle as any).totalFuelUsed
    : Math.max(0, tankCapacity - remainingLitres);

  const fuelStatus: 'critical' | 'low' | 'good' =
    fuelPct <= 20 ? 'critical' : fuelPct <= 50 ? 'low' : 'good';

  const themeContainerBg =
    fuelStatus === 'critical' ? 'bg-red-50' :
    fuelStatus === 'low'      ? 'bg-amber-50' :
                                'bg-[#eafcf1]';
  const themeContainerBorder =
    fuelStatus === 'critical' ? 'border-red-200' :
    fuelStatus === 'low'      ? 'border-amber-300' :
                                'border-[#6ae499]';
  const themeTextColor =
    fuelStatus === 'critical' ? 'text-red-500' :
    fuelStatus === 'low'      ? 'text-amber-500' :
                                'text-[#04a84d]';
  const themeBarBg =
    fuelStatus === 'critical' ? 'bg-red-500' :
    fuelStatus === 'low'      ? 'bg-amber-400' :
                                'bg-[#04a84d]';
  // CSS filter to tint the car image (base image has green ~120° energy visualization):
  //   green(120°) + 240° = 360°/0° = RED   (critical)
  //   green(120°) + 300° = 420°/60° = AMBER (low)
  //   no rotation = GREEN                   (good)
  const carImageFilter =
    fuelStatus === 'critical'
      ? 'hue-rotate(240deg) saturate(3) brightness(0.9)'
      : fuelStatus === 'low'
      ? 'hue-rotate(300deg) saturate(2.5) brightness(0.95)'
      : 'saturate(2) brightness(1.05)';
  const fuelStatusLabel =
    fuelStatus === 'critical' ? 'Critical' :
    fuelStatus === 'low'      ? 'Low' :
                                'Good';
  const fuelStatusDot =
    fuelStatus === 'critical' ? 'bg-red-500' :
    fuelStatus === 'low'      ? 'bg-amber-400' :
                                'bg-green-500';

  return (
    <DashboardLayout>
      <main className="flex-1 overflow-auto bg-[#F9FAFB]">
        <div className="p-8 w-full">
          {/* Header */}
          <div className="flex items-center justify-between mb-6">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => navigate('/vehicles')}
                className="flex items-center space-x-2 text-sm font-semibold bg-white border border-gray-200 px-4 py-2 rounded-xl text-gray-700 hover:bg-gray-50 transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                </svg>
                <span>Back to Vehicles</span>
              </button>
              <div>
                <h1 className="text-2xl font-bold text-gray-900">
                  Vehicle Details - {data?.vehicle?.plateNumber || '...'}
                </h1>
                <p className="text-sm text-gray-500 font-medium">Real-time telemetry and fuel system monitoring</p>
              </div>
            </div>

            {canTrain && (
              <button
                onClick={() => setShowTrainModal(true)}
                className="bg-orange-500 text-white px-5 py-2.5 rounded-xl text-sm font-bold shadow-sm hover:bg-orange-600 transition-colors flex items-center space-x-2"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                <span>Train Driver</span>
              </button>
            )}
          </div>

          {isLoading && !data ? (
            <div className="flex flex-col items-center justify-center py-20">
              <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-gray-500 mt-4 text-sm font-medium">Fetching telemetry...</p>
            </div>
          ) : error && !data ? (
            <div className="bg-red-50 text-red-500 p-4 rounded-xl text-sm font-medium border border-red-100">
              {error}
            </div>
          ) : data ? (
            <div className="grid grid-cols-1 md:grid-cols-12 xl:gap-8 gap-6">
              
              {/* Left Column: Fuel System Visualization */}
              <div className={`md:col-span-5 ${themeContainerBg} border ${themeContainerBorder} rounded-[24px] overflow-hidden flex flex-col`}>
                <div className="p-6 pb-4 h-full">
                  <div className="flex items-center justify-between mb-6">
                    <h3 className="text-lg font-bold text-gray-900">Fuel System Visualization</h3>
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                      fuelStatus === 'critical' ? 'bg-red-100 text-red-600' :
                      fuelStatus === 'low'      ? 'bg-amber-100 text-amber-600' :
                                                 'bg-green-100 text-green-700'
                    }`}>
                      <span className={`w-2 h-2 rounded-full ${fuelStatusDot}`} />
                      {fuelStatusLabel}
                    </span>
                  </div>
                  <div className="bg-white rounded-3xl p-6 flex justify-center items-center shadow-sm h-64 lg:h-72 mb-6 w-full">
                    {/* Car image tinted based on fuel level */}
                    <img
                      src={evCarImage}
                      alt="3D Vehicle"
                      className="w-full h-full object-contain mix-blend-multiply transition-all duration-700"
                      style={{ filter: carImageFilter }}
                    />
                  </div>
                  
                  {/* Fuel Level */}
                  <div className="bg-white rounded-2xl p-5 mb-4 shadow-sm border border-gray-100">
                    <div className="flex items-center justify-between gap-2 mb-3">
                      <div className="flex items-center gap-2.5">
                        <span className="text-sm font-medium text-gray-500">Fuel Level</span>
                        <span className={`text-xl font-bold ${themeTextColor}`}>{fuelPct.toFixed(1)}%</span>
                      </div>
                      {/* Toggle Switch: Bar vs Dashboard Cluster Fuel Gauge */}
                      <div className="inline-flex items-center bg-gray-100 p-0.5 rounded-lg border border-gray-200">
                        <button
                          type="button"
                          onClick={() => handleFuelDisplayModeChange('bar')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                            fuelDisplayMode === 'bar'
                              ? 'bg-white text-gray-900 shadow-sm'
                              : 'text-gray-500 hover:text-gray-800'
                          }`}
                        >
                          Bar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFuelDisplayModeChange('gauge')}
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${
                            fuelDisplayMode === 'gauge'
                              ? 'bg-white text-orange-600 shadow-sm'
                              : 'text-gray-500 hover:text-gray-800'
                          }`}
                        >
                          Gauge
                        </button>
                      </div>
                    </div>

                    {fuelDisplayMode === 'gauge' ? (
                      <FuelClusterGauge
                        percentage={fuelPct}
                        litres={remainingLitres}
                        capacity={tankCapacity}
                      />
                    ) : (
                      <>
                        <div className="h-3 bg-gray-100 rounded-full overflow-hidden mb-2">
                          <div
                            className={`h-full ${themeBarBg} rounded-full transition-all duration-500`}
                            style={{ width: `${Math.max(0, Math.min(100, fuelPct))}%` }}
                          ></div>
                        </div>
                        <div className="flex items-center justify-between text-[11px] font-bold text-gray-400">
                          <span>{remainingLitres.toFixed(1)} L remaining</span>
                          <span>{tankCapacity} L capacity</span>
                        </div>
                      </>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    {(() => {
                      const cons = getConsumptionDisplay(data.vehicle);
                      return (
                        <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
                          <div className="flex items-center space-x-2 text-blue-500 mb-1">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                            <span className="text-xs font-bold text-gray-400">Consumption Rate</span>
                          </div>
                          <div className="flex items-baseline space-x-2">
                            <p className="text-lg font-bold text-gray-900">{cons.value}</p>
                            <span className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                              cons.isLive ? 'text-green-700 bg-green-50' : 'text-gray-500 bg-gray-100'
                            }`}>
                              {cons.badge}
                            </span>
                          </div>
                          <p className="text-[10px] text-gray-400 mt-0.5">{cons.subtitle}</p>
                        </div>
                      );
                    })()}
                    {(() => {
                      const locObj = data.location as any;
                      const rawLat = locObj?.latitude ?? locObj?.lat ?? data.vehicle.lastLatitude;
                      const rawLng = locObj?.longitude ?? locObj?.lng ?? data.vehicle.lastLongitude;
                      const lat = rawLat != null && !isNaN(Number(rawLat)) && Number(rawLat) !== 0 ? Number(rawLat) : null;
                      const lng = rawLng != null && !isNaN(Number(rawLng)) && Number(rawLng) !== 0 ? Number(rawLng) : null;
                      const addressText =
                        locObj?.address ||
                        data.vehicle.lastAddress ||
                        (data.vehicle as any).lastLocation ||
                        (lat != null && lng != null ? `${lat.toFixed(5)}, ${lng.toFixed(5)}` : 'No GPS signal');
                      return (
                        <div className="bg-white rounded-2xl p-4 shadow-sm border border-gray-100">
                          <div className="flex items-center space-x-2 text-red-500 mb-1">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                            <span className="text-xs font-bold text-gray-400">Location</span>
                          </div>
                          <p className="text-sm font-bold text-gray-900 line-clamp-2 leading-snug" title={addressText}>
                            {addressText}
                          </p>
                          {lat != null && lng != null && (
                            <a
                              href={`https://www.google.com/maps?q=${lat},${lng}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-orange-600 hover:text-orange-700 mt-1"
                            >
                              <span>Open in Maps</span>
                              <span>↗</span>
                            </a>
                          )}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Remote Engine Shutdown / Restore Control */}
                  <div className="mt-4">
                    <button
                      type="button"
                      onClick={() => {
                        setEngineFeedback(null);
                        setShowShutdownModal(true);
                      }}
                      disabled={engineActionLoading}
                      className={`w-full py-3.5 px-5 rounded-2xl text-sm font-bold shadow-sm transition-all flex items-center justify-center gap-2.5 active:scale-[0.99] disabled:opacity-60 ${
                        isEngineShutDown
                          ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/20'
                          : 'bg-red-600 hover:bg-red-700 text-white shadow-red-600/20'
                      }`}
                    >
                      {/* Power On/Off Icon */}
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 3v9m6.364-5.364a9 9 0 11-12.728 0" />
                      </svg>
                      <span>
                        {engineActionLoading
                          ? 'Sending Command...'
                          : isEngineShutDown
                            ? 'Restore Vehicle Power'
                            : 'Shut Down Vehicle'}
                      </span>
                    </button>

                    {engineFeedback && (
                      <div
                        className={`mt-2.5 px-3.5 py-2.5 rounded-xl text-xs font-medium border ${
                          engineFeedback.type === 'success'
                            ? 'bg-green-50 text-green-800 border-green-200'
                            : 'bg-red-50 text-red-700 border-red-200'
                        }`}
                      >
                        {engineFeedback.text}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Right Column */}
              <div className="md:col-span-7 space-y-6">
                {/* Vehicle Identification */}
                <div className="bg-white p-6 border border-gray-100 rounded-[24px] shadow-sm">
                  <h3 className="text-lg font-bold text-gray-900 mb-6">Vehicle Identification</h3>
                  <div className="grid grid-cols-2 gap-y-6">
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Plate Number</p>
                      <p className="text-sm font-bold text-gray-900">{data.vehicle.plateNumber}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Card ID (CID)</p>
                      <p className="text-sm font-bold text-gray-900">{data.card?.cardReference || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">VIN</p>
                      <p className="text-sm font-bold text-gray-900">{data.vehicle.vin || 'N/A'}</p>
                    </div>
                    <div>
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Contract ID</p>
                      <p className="text-sm font-bold text-gray-900">{data.vehicle.contractId || 'N/A'}</p>
                    </div>
                  </div>
                </div>

                {/* Mileage & Fuel Metrics */}
                <div className="bg-white p-6 border border-gray-100 rounded-[24px] shadow-sm">
                  <h3 className="text-lg font-bold text-gray-900 mb-6">Mileage & Fuel Metrics</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div className="bg-[#F8F9FF] rounded-2xl p-5 border border-blue-100/70">
                      <div className="flex items-center space-x-2 text-blue-600 mb-2">
                        <span className="w-7 h-7 rounded-lg bg-blue-100/80 flex items-center justify-center shrink-0">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <circle cx="6" cy="19" r="2.5" strokeWidth={2} />
                            <circle cx="18" cy="5" r="2.5" strokeWidth={2} />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.5 19H14a3 3 0 000-6h-4a3 3 0 010-6h5.5" />
                          </svg>
                        </span>
                        <span className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Today&apos;s Mileage</span>
                      </div>
                      <p className="text-2xl font-bold text-blue-600">{((data.vehicle as any).todayMileage || 0).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} <span className="text-sm font-semibold">km</span></p>
                    </div>
                    <div className="bg-[#F4F6FF] rounded-2xl p-5 border border-indigo-100/80">
                      <div className="flex items-center space-x-2 text-indigo-600 mb-2">
                        <span className="w-7 h-7 rounded-lg bg-indigo-100/80 flex items-center justify-center shrink-0">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                        </span>
                        <span className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Weekly Mileage</span>
                      </div>
                      <p className="text-2xl font-bold text-indigo-600">{((data.vehicle as any).weeklyMileage || 0).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} <span className="text-sm font-semibold">km</span></p>
                      <p className="text-[10px] font-semibold text-indigo-400 mt-1">Last 7 days</p>
                    </div>
                    <div className="bg-[#F6F5FF] rounded-2xl p-5 border border-violet-100/80">
                      <div className="flex items-center space-x-2 text-violet-600 mb-2">
                        <span className="w-7 h-7 rounded-lg bg-violet-100/80 flex items-center justify-center shrink-0">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                          </svg>
                        </span>
                        <span className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Monthly Mileage</span>
                      </div>
                      <p className="text-2xl font-bold text-violet-600">{((data.vehicle as any).monthlyMileage || 0).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} <span className="text-sm font-semibold">km</span></p>
                      <p className="text-[10px] font-semibold text-violet-400 mt-1">This month</p>
                    </div>
                    <div className="bg-[#FCF5FF] rounded-2xl p-5 border border-purple-100/70">
                      <div className="flex items-center space-x-2 text-purple-600 mb-2">
                        <span className="w-7 h-7 rounded-lg bg-purple-100/80 flex items-center justify-center shrink-0">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l3.5-3.5M4.93 19.07a10 10 0 1114.14 0M12 6v2M6.34 8.34l1.42 1.42M17.66 8.34l-1.42 1.42" />
                            <circle cx="12" cy="14" r="1.5" fill="currentColor" />
                          </svg>
                        </span>
                        <span className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Total Mileage</span>
                      </div>
                      <p className="text-2xl font-bold text-purple-600">{((data.vehicle as any).currentMileage || data.vehicle.deviceAccumulatedMileage || 0).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} <span className="text-sm font-semibold">km</span></p>
                      <p className="text-[10px] font-semibold text-purple-400 mt-1 flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-pulse" />
                        Live Dashboard Odometer
                        {data.vehicle.lastHeartbeat ? ` • ${format(new Date(data.vehicle.lastHeartbeat), 'h:mm:ss a')}` : ''}
                      </p>
                    </div>
                    <div className="bg-[#FFF8F3] rounded-2xl p-5 border border-orange-100/70">
                      <div className="flex items-center space-x-2 text-orange-600 mb-2">
                        <span className="w-7 h-7 rounded-lg bg-orange-100/80 flex items-center justify-center shrink-0">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 20h11M5 20V5a2 2 0 012-2h5a2 2 0 012 2v15M5 10h9" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h2a2 2 0 012 2v4a2 2 0 002 2h0a1 1 0 001-1V9.5a2 2 0 00-.586-1.414L18 5.5" />
                          </svg>
                        </span>
                        <span className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Total Fuel Used</span>
                      </div>
                      <p className="text-2xl font-bold text-orange-500">{totalFuelUsedDisplay.toFixed(1)} <span className="text-sm font-semibold">L</span></p>
                    </div>
                    <div className="bg-[#F0FFF4] rounded-2xl p-5 border border-green-100/70">
                      <div className="flex items-center space-x-2 text-green-600 mb-2">
                        <span className="w-7 h-7 rounded-lg bg-green-100/80 flex items-center justify-center shrink-0">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 6h10a2 2 0 012 2v10a2 2 0 01-2 2H7a2 2 0 01-2-2V8a2 2 0 012-2zM9 6V4h4v2M9 11h6M9 15h6" />
                          </svg>
                        </span>
                        <span className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Tank Capacity</span>
                      </div>
                      <p className="text-2xl font-bold text-green-600">{tankCapacity} <span className="text-sm font-semibold">L</span></p>
                    </div>
                    <div className="bg-teal-50 rounded-2xl p-5 border border-teal-100/70">
                      <div className="flex items-center space-x-2 text-teal-600 mb-2">
                        <span className="w-7 h-7 rounded-lg bg-teal-100/80 flex items-center justify-center shrink-0">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 2.69l5.66 5.66a8 8 0 11-11.31 0L12 2.69z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.5 14.5a3 3 0 003 3" />
                          </svg>
                        </span>
                        <span className="text-[11px] font-bold text-gray-500 uppercase tracking-widest">Fuel Level</span>
                      </div>
                      <div className="flex items-end space-x-2">
                        <p className="text-2xl font-bold text-teal-700">{remainingLitres.toFixed(1)} <span className="text-sm font-semibold">L</span></p>
                        <p className="text-sm font-semibold text-teal-600 mb-1">({fuelPct.toFixed(1)}%)</p>
                      </div>
                    </div>
                  </div>

                  {/* Fuel Consumption Breakdown: Per Day / Week / Month */}
                  {(() => {
                    const fc = (data.vehicle as any).fuelConsumption;
                    const periods = [
                      { key: 'daily', label: 'Daily', sub: 'Today', item: fc?.daily },
                      { key: 'weekly', label: 'Weekly', sub: 'Last 7d', item: fc?.weekly },
                      { key: 'monthly', label: 'Monthly', sub: 'This month', item: fc?.monthly },
                    ];
                    return (
                      <div className="mt-6 pt-5 border-t border-gray-100">
                        <div className="flex items-center justify-between mb-3.5">
                          <div>
                            <h4 className="text-sm font-bold text-gray-900">Fuel Consumption Breakdown</h4>
                            <p className="text-xs text-gray-500">Estimated &amp; telemetry fuel burn across Day, Week, and Month</p>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                          {periods.map(({ key, label, sub, item }) => {
                            const litres = Number(item?.litres || 0);
                            const spend = Number(item?.spend || 0);
                            const rate = Number(item?.lPer100Km || 0);
                            const isEst = Boolean(item?.isEstimated);
                            return (
                              <div key={key} className="rounded-2xl bg-gray-50/90 border border-gray-200/80 p-4 overflow-hidden min-w-0">
                                <div className="flex items-center justify-between gap-2 mb-2">
                                  <span className="text-[11px] font-bold text-gray-500 uppercase tracking-wider truncate">{label}</span>
                                  <span className={`shrink-0 whitespace-nowrap text-[10px] font-semibold px-2 py-0.5 rounded-full ${isEst ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>
                                    {isEst ? 'Est.' : 'Telemetry'}
                                  </span>
                                </div>
                                <div className="text-2xl font-bold text-gray-900">
                                  {litres.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}{' '}
                                  <span className="text-sm font-semibold text-gray-500">L</span>
                                </div>
                                <div className="mt-2.5 pt-2 border-t border-gray-200/60 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-gray-500">
                                  <span className="whitespace-nowrap">{sub}</span>
                                  <span className="font-semibold text-gray-700 whitespace-nowrap">
                                    {spend > 0 ? currency(spend) : rate > 0 ? `${rate.toFixed(1)} L/100km` : '—'}
                                  </span>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Maintenance Target & Next Service Card */}
                {(() => {
                  const veh = data.vehicle as any;
                  const curOdo = Number(veh.currentMileage) || (Number(veh.baseOdometer) || 0) + (Number(veh.deviceAccumulatedMileage) || 0);
                  const lastSvcOdo = Number(veh.lastServiceOdometer) || Number(veh.baseOdometer) || 0;
                  const rawInt = Number(veh.serviceInterval);
                  const intervalKm = rawInt > 0 && rawInt !== 15000 ? rawInt : 5000;
                  const nextServiceOdo = lastSvcOdo + intervalKm;
                  const distanceSince = Math.max(0, curOdo - lastSvcOdo);
                  const kmLeft = nextServiceOdo - curOdo;
                  const pct = Math.min(100, Math.max(0, Math.round((distanceSince / intervalKm) * 100)));
                  const isOverdue = kmLeft <= 0;
                  const isApproaching = !isOverdue && kmLeft <= Math.max(500, intervalKm * 0.1);
                  const lastSvcDateStr = veh.lastServiceDate
                    ? format(new Date(veh.lastServiceDate), 'MMM d, yyyy')
                    : 'Not recorded';

                  return (
                    <div className="bg-white p-6 border border-gray-100 rounded-[24px] shadow-sm">
                      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                        <div>
                          <h3 className="text-lg font-bold text-gray-900">Maintenance Schedule</h3>
                          <p className="text-xs text-gray-500 mt-0.5">
                            {isOverdue ? (
                              <>
                                This vehicle is <span className="font-bold text-red-600">overdue for maintenance</span> — passed its{' '}
                                <span className="font-bold text-gray-900">{Math.round(nextServiceOdo).toLocaleString()} km</span> odometer target by{' '}
                                <span className="font-bold text-red-600">{Math.abs(Math.round(kmLeft)).toLocaleString()} km</span>.
                              </>
                            ) : (
                              <>
                                This vehicle is due for maintenance when it hits{' '}
                                <span className="font-bold text-gray-900">{Math.round(nextServiceOdo).toLocaleString()} km</span> odometer
                                {' '}({Math.round(kmLeft).toLocaleString()} km remaining).
                              </>
                            )}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-3 py-1 rounded-full text-xs font-bold border ${
                              isOverdue
                                ? 'bg-red-50 text-red-700 border-red-200'
                                : isApproaching
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {isOverdue ? 'Due / Overdue' : isApproaching ? 'Approaching Maintenance' : 'On Track'}
                          </span>
                          <button
                            type="button"
                            onClick={() => navigate('/vehicle-maintenance')}
                            className="px-3.5 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold transition-colors"
                          >
                            Schedule Service →
                          </button>
                        </div>
                      </div>

                      <div className="mb-4">
                        <div className="flex items-center justify-between text-xs mb-1.5">
                          <span className="text-gray-500 font-medium">
                            {Math.round(distanceSince).toLocaleString()} km driven since last service
                          </span>
                          <span className="font-bold text-gray-900">{pct}% of {intervalKm.toLocaleString()} km interval</span>
                        </div>
                        <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isOverdue ? 'bg-red-500' : isApproaching ? 'bg-amber-500' : 'bg-emerald-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-gray-100">
                        <div>
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Next Service At</p>
                          <p className="text-sm font-bold text-orange-600 mt-0.5">{Math.round(nextServiceOdo).toLocaleString()} km</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Last Serviced Odo</p>
                          <p className="text-sm font-bold text-gray-900 mt-0.5">{Math.round(lastSvcOdo).toLocaleString()} km</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Last Serviced Date</p>
                          <p className="text-sm font-bold text-gray-900 mt-0.5">{lastSvcDateStr}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest">Service Interval</p>
                          <p className="text-sm font-bold text-gray-900 mt-0.5">{intervalKm.toLocaleString()} km / 90d</p>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* Engine & System Telemetry */}
                <div className="bg-white p-6 border border-gray-100 rounded-[24px] shadow-sm">
                  <div className="flex items-center justify-between mb-5">
                    <h3 className="text-lg font-bold text-gray-900">Engine &amp; System Telemetry</h3>
                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      data.vehicle.isOnline ? 'bg-green-50 text-green-700' : 'bg-gray-100 text-gray-500'
                    }`}>
                      <span className={`w-2 h-2 rounded-full ${data.vehicle.isOnline ? 'bg-green-500 animate-pulse' : 'bg-gray-400'}`} />
                      {data.vehicle.isOnline ? 'Tracker Online' : 'Tracker Offline'}
                    </span>
                  </div>

                  {(() => {
                    const isEngineOff = data.vehicle.ignitionStatus === false;
                    const rawBatt = data.vehicle.batteryVoltage != null ? Number(data.vehicle.batteryVoltage) : null;
                    const hasBatt = rawBatt != null && !isNaN(rawBatt) && rawBatt > 0;
                    const battStyle = !hasBatt
                      ? { bg: 'bg-gray-50/70', border: 'border-gray-100', text: 'text-gray-500', label: 'No OBD reading' }
                      : rawBatt >= 12.4
                        ? { bg: 'bg-green-50/70', border: 'border-green-200/70', text: 'text-green-700', label: rawBatt >= 13.5 ? 'Charging • Healthy' : 'Healthy' }
                        : rawBatt >= 11.8
                          ? { bg: 'bg-amber-50/70', border: 'border-amber-200/70', text: 'text-amber-700', label: 'Low voltage' }
                          : { bg: 'bg-red-50/70', border: 'border-red-200/70', text: 'text-red-600', label: 'Critical voltage' };

                    const rawRpm = data.vehicle.currentRPM != null ? Number(data.vehicle.currentRPM) : null;
                    const rpmValue = isEngineOff
                      ? '0'
                      : (rawRpm != null && !isNaN(rawRpm) ? Math.round(rawRpm).toLocaleString() : 'N/A');
                    const rpmSub = isEngineOff
                      ? 'Engine off'
                      : (rawRpm != null ? (rawRpm > 3000 ? 'High load' : rawRpm > 0 ? 'Running' : 'Idle') : 'No OBD reading');

                    const rawCoolant = data.vehicle.coolantTemp != null ? Number(data.vehicle.coolantTemp) : null;
                    const hasCoolant = rawCoolant != null && !isNaN(rawCoolant) && rawCoolant > -40;
                    const coolantStyle = !hasCoolant
                      ? { bg: 'bg-gray-50/70', border: 'border-gray-100', text: 'text-gray-500', label: 'No OBD reading' }
                      : rawCoolant > 105
                        ? { bg: 'bg-red-50/70', border: 'border-red-200/70', text: 'text-red-600', label: 'Overheating' }
                        : rawCoolant >= 95
                          ? { bg: 'bg-amber-50/70', border: 'border-amber-200/70', text: 'text-amber-700', label: 'Running warm' }
                          : { bg: 'bg-green-50/70', border: 'border-green-200/70', text: 'text-green-700', label: 'Normal temp' };

                    const rawAir = data.vehicle.airFlow != null ? Number(data.vehicle.airFlow) : null;
                    const airValue = isEngineOff
                      ? '0.0 g/s'
                      : (rawAir != null && !isNaN(rawAir) ? `${rawAir.toFixed(1)} g/s` : 'N/A');
                    const airSub = isEngineOff
                      ? 'Engine off'
                      : (rawAir != null ? 'MAF sensor' : 'No OBD reading');

                    const rawRunSec = (data.vehicle as any).timeSinceEngineStart != null
                      ? Number((data.vehicle as any).timeSinceEngineStart)
                      : null;
                    const formatRuntime = (secs: number) => {
                      const totalMins = Math.max(0, Math.floor(secs / 60));
                      const h = Math.floor(totalMins / 60);
                      const m = totalMins % 60;
                      if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
                      return `${m}m`;
                    };
                    const runtimeValue = isEngineOff
                      ? '0m'
                      : (rawRunSec != null && !isNaN(rawRunSec) && rawRunSec >= 0 ? formatRuntime(rawRunSec) : 'N/A');
                    const runtimeSub = isEngineOff
                      ? 'Engine off'
                      : (rawRunSec != null ? 'Since engine start' : 'No OBD reading');

                    return (
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                        {/* Battery Voltage */}
                        <div className={`p-4 rounded-xl border flex flex-col justify-center ${battStyle.bg} ${battStyle.border}`}>
                          <div className={`flex items-center space-x-2 mb-1.5 ${battStyle.text}`}>
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <rect x="2" y="7" width="18" height="10" rx="2" strokeWidth={2} />
                              <path strokeLinecap="round" strokeWidth={2} d="M22 11v2M6 12h4m-2-2v4M14 12h2" />
                            </svg>
                            <span className="text-[11px] font-bold uppercase tracking-widest">Battery</span>
                          </div>
                          <p className={`text-xl font-bold ${battStyle.text}`}>
                            {hasBatt ? `${rawBatt.toFixed(1)}V` : 'N/A'}
                          </p>
                          <p className="text-[10px] font-semibold text-gray-500 mt-0.5">{battStyle.label}</p>
                        </div>

                        {/* Engine RPM */}
                        <div className="p-4 rounded-xl border border-gray-100 bg-gray-50/70 flex flex-col justify-center">
                          <div className="flex items-center space-x-2 text-gray-500 mb-1.5">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
                            <span className="text-[11px] font-bold uppercase tracking-widest">RPM</span>
                          </div>
                          <p className="text-xl font-bold text-gray-900">
                            {rpmValue}
                            {rpmValue !== 'N/A' && <span className="text-xs font-semibold text-gray-400 ml-1">RPM</span>}
                          </p>
                          <p className="text-[10px] font-semibold text-gray-400 mt-0.5">{rpmSub}</p>
                        </div>

                        {/* Coolant Temperature */}
                        <div className={`p-4 rounded-xl border flex flex-col justify-center ${coolantStyle.bg} ${coolantStyle.border}`}>
                          <div className={`flex items-center space-x-2 mb-1.5 ${coolantStyle.text}`}>
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 14.76V3.5a2.5 2.5 0 00-5 0v11.26a4.5 4.5 0 105 0z" />
                            </svg>
                            <span className="text-[11px] font-bold uppercase tracking-widest">Coolant</span>
                          </div>
                          <p className={`text-xl font-bold ${coolantStyle.text}`}>
                            {hasCoolant ? `${Math.round(rawCoolant)}°C` : 'N/A'}
                          </p>
                          <p className="text-[10px] font-semibold text-gray-500 mt-0.5">{coolantStyle.label}</p>
                        </div>

                        {/* Airflow (MAF) */}
                        <div className="p-4 rounded-xl border border-gray-100 bg-gray-50/70 flex flex-col justify-center">
                          <div className="flex items-center space-x-2 text-gray-500 mb-1.5">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 15a4 4 0 004 4h9a5 5 0 10-.1-9.999 5.002 5.002 0 10-9.78 2.096A4.001 4.001 0 003 15z" /></svg>
                            <span className="text-[11px] font-bold uppercase tracking-widest">Airflow</span>
                          </div>
                          <p className="text-xl font-bold text-gray-900">{airValue}</p>
                          <p className="text-[10px] font-semibold text-gray-400 mt-0.5">{airSub}</p>
                        </div>

                        {/* Ignition Status */}
                        <div className={`p-4 rounded-xl border flex flex-col justify-center ${
                          data.vehicle.ignitionStatus ? 'bg-blue-50/60 border-blue-100' : 'bg-gray-50/70 border-gray-100'
                        }`}>
                          <div className={`flex items-center space-x-2 mb-1.5 ${data.vehicle.ignitionStatus ? 'text-blue-600' : 'text-gray-500'}`}>
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3v9m6.364-5.364a9 9 0 11-12.728 0" />
                            </svg>
                            <span className="text-[11px] font-bold uppercase tracking-widest">Ignition</span>
                          </div>
                          <p className={`text-xl font-bold ${data.vehicle.ignitionStatus ? 'text-blue-700' : 'text-gray-700'}`}>
                            {data.vehicle.ignitionStatus ? 'Engine ON' : 'Engine OFF'}
                          </p>
                          <p className="text-[10px] font-semibold text-gray-400 mt-0.5">
                            {data.vehicle.ignitionStatus ? 'ACC active' : 'Parked / ACC off'}
                          </p>
                        </div>

                        {/* Engine Runtime */}
                        <div className="p-4 rounded-xl border border-gray-100 bg-gray-50/70 flex flex-col justify-center">
                          <div className="flex items-center space-x-2 text-gray-500 mb-1.5">
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <span className="text-[11px] font-bold uppercase tracking-widest">Runtime</span>
                          </div>
                          <p className="text-xl font-bold text-gray-900">{runtimeValue}</p>
                          <p className="text-[10px] font-semibold text-gray-400 mt-0.5">{runtimeSub}</p>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* Wallet Balance */}
                <div className="bg-[#FFF4E5] p-6 border border-orange-100 rounded-[24px] shadow-sm relative overflow-hidden">
                  <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-gradient-to-l from-orange-100/50 to-transparent pointer-events-none"></div>
                  <h3 className="text-lg font-bold text-gray-900 mb-6">Wallet Balance</h3>
                  <div className="flex justify-between items-end">
                    <div>
                      <p className="text-[11px] font-bold text-orange-500 uppercase tracking-widest mb-1">Running Balance</p>
                      <p className="text-3xl font-black text-orange-600">{currency(data.balance?.balance)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-[11px] font-bold text-gray-500 uppercase tracking-widest mb-1">Available Litres</p>
                      <p className="text-xl font-bold text-gray-900">
                        {(
                          Number((data.balance as any)?.litres) > 0
                            ? Number((data.balance as any).litres)
                            : Number(data.balance?.balance || 0) > 0
                              ? Number(data.balance?.balance) / 1350
                              : 0
                        ).toFixed(1)} L
                      </p>
                      <p className="text-[10px] text-gray-500 font-medium mt-0.5">Est. @ ₦1,350/L</p>
                    </div>
                  </div>
                </div>

              </div>
            </div>
          ) : null}

          {/* Fleet Fuel Visualization Chart */}
          {data && (
            <FleetFuelChart
              vehicleId={data.vehicle.id}
              vehicleName={data.vehicle.plateNumber}
              currentFuelLevel={data.vehicle.fuelLevel || 0}
            />
          )}

          {/* Hardware Alarms & Safety Incidents */}
          {data && (
            <div className="bg-white p-6 rounded-[24px] border border-gray-100 shadow-sm mt-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-gray-900">Alarms &amp; Safety Incidents</h3>
                <span className="text-xs text-gray-500 font-medium">
                  {(data.recentAlarms?.length || 0) + (incidents?.length || 0)} recent event(s)
                </span>
              </div>

              {(data.recentAlarms?.length || 0) === 0 && (!incidents || incidents.length === 0) ? (
                <p className="text-sm text-gray-500">No hardware alarms or safety incidents recorded for this vehicle.</p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Safety Incidents */}
                  <div className="space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Safety Incidents</p>
                    {incidents && incidents.length > 0 ? (
                      incidents.slice(0, 6).map((inc) => (
                        <div key={inc.id} className="p-3 rounded-xl bg-rose-50/70 border border-rose-100 flex items-start justify-between gap-3">
                          <div>
                            <div className="text-sm font-semibold text-gray-900 capitalize">
                              {inc.type.replace(/_/g, ' ')}
                            </div>
                            <div className="text-xs text-gray-600 mt-0.5">{inc.description}</div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-rose-100 text-rose-700">
                              {inc.severity}
                            </span>
                            <div className="text-[11px] text-gray-400 mt-1">
                              {format(new Date(inc.timestamp), 'MMM d, HH:mm')}
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-gray-400">No safety incidents recorded.</p>
                    )}
                  </div>

                  {/* Hardware Alarms */}
                  <div className="space-y-2.5">
                    <p className="text-xs font-bold uppercase tracking-wider text-gray-400">Hardware Alarms</p>
                    {data.recentAlarms && data.recentAlarms.length > 0 ? (
                      data.recentAlarms.slice(0, 6).map((alarm: any) => (
                        <div key={alarm.id} className="p-3 rounded-xl bg-amber-50/70 border border-amber-100 flex items-start justify-between gap-3">
                          <div>
                            <div className="text-sm font-semibold text-gray-900">
                              {alarm.alertTypeName || alarm.alarmType || 'Device Alarm'}
                            </div>
                            <div className="text-xs text-gray-600 mt-0.5">
                              {alarm.speed != null ? `${alarm.speed} km/h` : 'Telemetry alert'}
                              {alarm.address ? ` · ${alarm.address}` : ''}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase rounded bg-amber-100 text-amber-800">
                              {alarm.status || 'active'}
                            </span>
                            <div className="text-[11px] text-gray-400 mt-1">
                              {alarm.alarmTime ? format(new Date(alarm.alarmTime), 'MMM d, HH:mm') : '—'}
                            </div>
                          </div>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-gray-400">No hardware alarms recorded.</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Footer Last Update */}
          {data && (
            <div className="flex items-center mt-6 text-xs font-semibold text-gray-500">
              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              <span>Last Update: {data.vehicle.lastHeartbeat ? format(new Date(data.vehicle.lastHeartbeat), 'M/d/yyyy, h:mm:ss a') : 'N/A'}</span>
            </div>
          )}
        </div>
      </main>

      <DriverEnrollmentModal
        isOpen={showTrainModal}
        onClose={() => setShowTrainModal(false)}
        recommendedDrivers={driverIntelData?.drivers || []}
        preSelectedDriverId={driverIntel?.id}
      />

      {/* Remote Engine Shutdown / Restore Confirmation Modal */}
      {showShutdownModal && data?.vehicle && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-gray-100">
            <div className="flex items-center gap-3 mb-4">
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                isEngineShutDown ? 'bg-emerald-100 text-emerald-600' : 'bg-red-100 text-red-600'
              }`}>
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.2} d="M12 3v9m6.364-5.364a9 9 0 11-12.728 0" />
                </svg>
              </div>
              <div>
                <h3 className="text-lg font-bold text-gray-900">
                  {isEngineShutDown ? 'Restore Vehicle Power?' : 'Shut Down Vehicle?'}
                </h3>
                <p className="text-xs text-gray-500">
                  {data.vehicle.plateNumber} • {data.vehicle.make} {data.vehicle.model}
                </p>
              </div>
            </div>

            <p className="text-sm text-gray-600 leading-relaxed mb-5">
              {isEngineShutDown ? (
                <>
                  This will send a remote <strong>RESTORE (RELAY,0#)</strong> instruction to the GPS tracker, re-enabling the fuel/ignition relay so the vehicle can start normally.
                </>
              ) : (
                <>
                  This will send a remote <strong>CUT-OFF (RELAY,1#)</strong> instruction to immobilize <strong>{data.vehicle.plateNumber}</strong>. For safety, the tracker will only cut power once the vehicle speed drops below <strong>20 km/h</strong> with a valid GPS lock (requires an installed cut-off relay).
                </>
              )}
            </p>

            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowShutdownModal(false)}
                disabled={engineActionLoading}
                className="px-4 py-2 text-sm font-semibold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleEngineControlConfirm}
                disabled={engineActionLoading}
                className={`px-4 py-2 text-sm font-bold text-white rounded-xl transition-colors disabled:opacity-50 ${
                  isEngineShutDown
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {engineActionLoading
                  ? 'Sending...'
                  : isEngineShutDown
                    ? 'Confirm Restore'
                    : 'Confirm Shut Down'}
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default VehicleDetailsPage;
