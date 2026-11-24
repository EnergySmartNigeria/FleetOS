import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useAppSelector, useAppDispatch } from '@/store';
import { fetchVehiclePlayback, fetchVehicleIncidents, updateVehicle } from '@/store/slices/vehiclesSlice';
import { format } from 'date-fns';
import MapPlayback from './MapPlayback';
import { resolveFuelConsumption, formatConsumption } from '@/utils/fuelConsumptionTracker';

interface VehicleDashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const VehicleDashboardModal: React.FC<VehicleDashboardModalProps> = ({ isOpen, onClose }) => {
  const dispatch = useAppDispatch();
  const { vehicleDashboard: data, dashboardLoading: isLoading, playbackData, playbackLoading, incidents } = useAppSelector((state) => state.vehicles);
  const [activeTab, setActiveTab] = useState<'status' | 'activities' | 'alerts' | 'playback'>('status');
  const [editingBaseline, setEditingBaseline] = useState<string>('');
  const [isUpdatingBaseline, setIsUpdatingBaseline] = useState(false);
  const [isUpdatingVirtualFuel, setIsUpdatingVirtualFuel] = useState(false);

  React.useEffect(() => {
    if (data?.vehicle?.fuelBaseline != null) {
      setEditingBaseline(data.vehicle.fuelBaseline.toString());
    }
  }, [data?.vehicle?.fuelBaseline]);

  const handleSaveBaseline = async () => {
    if (!data?.vehicle.id) return;
    const value = parseFloat(editingBaseline);
    if (isNaN(value) || value <= 0) {
      alert('Please enter a valid fuel efficiency baseline greater than 0.');
      return;
    }

    setIsUpdatingBaseline(true);
    try {
      await dispatch(updateVehicle({
        id: data.vehicle.id,
        data: { fuelBaseline: value }
      })).unwrap();
      alert('Fuel consumption baseline (oilWear) updated successfully! Baseline synced over-the-air to Jimi device.');
    } catch (err) {
      alert(typeof err === 'string' ? err : 'Failed to update baseline');
    } finally {
      setIsUpdatingBaseline(false);
    }
  };

  const handleToggleVirtualFuelTracking = async () => {
    if (!data?.vehicle.id) return;
    setIsUpdatingVirtualFuel(true);
    try {
      await dispatch(updateVehicle({
        id: data.vehicle.id,
        data: { useVirtualFuelTracking: !data.vehicle.useVirtualFuelTracking }
      })).unwrap();
    } catch (err) {
      alert(typeof err === 'string' ? err : 'Failed to update tracking mode');
    } finally {
      setIsUpdatingVirtualFuel(false);
    }
  };

  React.useEffect(() => {
    if (activeTab === 'alerts' && data?.vehicle.id) {
       dispatch(fetchVehicleIncidents(data.vehicle.id));
    }
  }, [activeTab, data?.vehicle.id, dispatch]);

  if (!isOpen) return null;

  const fmt = (n: number | undefined) => (n ?? 0).toLocaleString();
  const currency = (n: number | undefined) => `₦${(n ?? 0).toLocaleString()}`;

  const renderConsumption = (vehicle: any) => {
    const resolved = resolveFuelConsumption(
      vehicle?.vehicleId ?? vehicle?.id ?? '',
      vehicle?.fuelLevel ?? vehicle?.remainingFuelPercentage ?? 0,
      vehicle?.remainingFuel,
      vehicle?.tankCapacity,
      vehicle?.currentFuelConsumption,
      vehicle?.fuelBaseline,
    );
    return formatConsumption(resolved, vehicle?.currentConsumptionMethod || 'L/h');
  };

  const StatCard = ({ label, value, unit, icon, color = 'orange' }: any) => (
    <div className='bg-white p-4 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow'>
      <div className='flex items-center justify-between mb-2'>
        <p className='text-[10px] font-bold text-gray-400 uppercase tracking-widest'>{label}</p>
        <div className={`w-8 h-8 rounded-lg bg-${color}-50 flex items-center justify-center text-${color}-500`}>
          {icon}
        </div>
      </div>
      <p className='text-xl font-bold text-gray-900'>
        {value} <span className='text-xs font-medium text-gray-400'>{unit}</span>
      </p>
    </div>
  );

  return (
    <AnimatePresence>
      <div className='fixed inset-0 z-[60] flex justify-end'>
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className='absolute inset-0 bg-black/40 backdrop-blur-sm'
        />

        {/* Panel */}
        <motion.div
          initial={{ x: '100%' }}
          animate={{ x: 0 }}
          exit={{ x: '100%' }}
          transition={{ type: 'spring', damping: 25, stiffness: 200 }}
          className='relative w-full max-w-2xl bg-white shadow-2xl h-full flex flex-col'
        >
          {/* Header */}
          <div className='px-8 py-6 border-b border-gray-100 bg-gray-50/50'>
            <div className='flex items-center justify-between mb-4'>
              <button onClick={onClose} className='p-2 -ml-2 rounded-full hover:bg-gray-200 transition-colors text-gray-400'>
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
              <div className='flex items-center space-x-2'>
                {data?.vehicle.isOnline ? (
                  <span className='px-3 py-1 bg-green-100 text-green-700 text-[10px] font-bold rounded-full uppercase tracking-wider flex items-center gap-1.5'>
                    <span className='w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse' />
                    Live
                  </span>
                ) : (
                  <span className='px-3 py-1 bg-gray-100 text-gray-500 text-[10px] font-bold rounded-full uppercase tracking-wider'>
                    Offline
                  </span>
                )}
                <span className={`px-3 py-1 text-[10px] font-bold rounded-full uppercase tracking-wider ${data?.vehicle.ignitionStatus ? 'bg-orange-100 text-orange-700' : 'bg-blue-100 text-blue-700'}`}>
                  Ignition {data?.vehicle.ignitionStatus ? 'ON' : 'OFF'}
                </span>
              </div>
            </div>

            <div className='flex items-end justify-between'>
              <div>
                <h2 className='text-3xl font-black text-gray-900 tracking-tight'>
                  {data?.vehicle.plateNumber || '...'}
                </h2>
                <p className='text-sm text-gray-500 font-medium'>
                  {data?.vehicle.make} {data?.vehicle.model} ({data?.vehicle.year}) · {data?.vehicle.assignedDriver}
                </p>
              </div>
              <div className='text-right'>
                <p className='text-[10px] font-bold text-gray-400 uppercase tracking-widest'>Last Update</p>
                <p className='text-sm font-bold text-gray-900'>
                  {data?.vehicle.lastHeartbeat ? format(new Date(data.vehicle.lastHeartbeat), 'HH:mm:ss') : '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Navigation Tabs */}
          <div className='flex px-8 border-b border-gray-100'>
            {[
              { id: 'status', label: 'Intelligence' },
              { id: 'activities', label: 'History & Activity' },
              { id: 'alerts', label: 'Alarms' },
              { id: 'playback', label: 'Playback' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`py-4 px-4 text-xs font-bold uppercase tracking-widest transition-all relative ${activeTab === tab.id ? 'text-orange-500' : 'text-gray-400 hover:text-gray-600'
                  }`}
              >
                {tab.label}
                {activeTab === tab.id && (
                  <motion.div layoutId='tab-underline' className='absolute bottom-0 left-0 right-0 h-1 bg-orange-500 rounded-t-full' />
                )}
              </button>
            ))}
          </div>

          {/* Content Area */}
          <div className='flex-1 overflow-y-auto bg-gray-50/30 p-8'>
            {isLoading ? (
              <div className='h-full flex flex-col items-center justify-center space-y-4'>
                <div className='w-12 h-12 border-4 border-orange-500 border-t-transparent rounded-full animate-spin' />
                <p className='text-sm font-bold text-gray-400 uppercase tracking-widest animate-pulse'>Fetching Telemetry...</p>
              </div>
            ) : (
              <div className='space-y-8'>
                {activeTab === 'status' && (
                  <div className='space-y-6'>
                    {/* OBD Intelligence Grid */}
                    <div className='grid grid-cols-2 gap-4'>
                      <StatCard
                        label='Fuel Level'
                        value={data?.vehicle.fuelLevel?.toFixed(1)}
                        unit='%'
                        icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.022.547l-2.387.477a2 2 0 00-1.596 2.386l.6 3a2 2 0 001.986 1.6h12.8a2 2 0 001.986-1.6l.6-3a2 2 0 00-1.596-2.386l-2.387-.477z" /></svg>}
                      />
                      <StatCard
                        label='Current RPM'
                        value={fmt(data?.vehicle.currentRPM)}
                        unit='RPM'
                        icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>}
                        color='blue'
                      />
                      <StatCard
                        label='Engine Temp'
                        value={data?.vehicle.coolantTemp}
                        unit='°C'
                        icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>}
                        color='red'
                      />
                      <StatCard
                        label='Battery'
                        value={data?.vehicle.batteryVoltage?.toFixed(1)}
                        unit='V'
                        icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 2v2m0 16v2m10-10h-2M4 12H2m15.071-7.071l-1.414 1.414M6.343 17.657l-1.414 1.414m12.728 0l-1.414-1.414M6.343 6.343L4.929 4.929" /></svg>}
                        color='green'
                      />
                      <StatCard
                        label='Fuel Consumption'
                        value={renderConsumption(data?.vehicle)}
                        unit=''
                        icon={<svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>}
                        color='orange'
                      />
                    </div>

                    {/* Secondary Intelligence */}
                    <div className='bg-white p-6 rounded-3xl border border-gray-100 shadow-sm'>
                      <h4 className='text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-4'>Advanced Diagnostics</h4>
                      <div className='grid grid-cols-2 gap-y-4'>
                        <div className='flex items-center gap-3'>
                          <div className='w-2 h-2 rounded-full bg-orange-500' />
                          <div>
                            <p className='text-[9px] font-bold text-gray-400 uppercase tracking-tighter'>Intake Temp</p>
                            <p className='text-xs font-bold'>{data?.vehicle.intakeAirTemp ?? 0} °C</p>
                          </div>
                        </div>
                        <div className='flex items-center gap-3'>
                          <div className='w-2 h-2 rounded-full bg-blue-500' />
                          <div>
                            <p className='text-[9px] font-bold text-gray-400 uppercase tracking-tighter'>Mass Air Flow</p>
                            <p className='text-xs font-bold'>{data?.vehicle.airFlow ?? 0} g/s</p>
                          </div>
                        </div>
                        <div className='flex items-center gap-3'>
                          <div className='w-2 h-2 rounded-full bg-green-500' />
                          <div>
                            <p className='text-[9px] font-bold text-gray-400 uppercase tracking-tighter'>Throttle Position</p>
                            <p className='text-xs font-bold'>{data?.vehicle.absoluteThrottleOpening ?? 0} %</p>
                          </div>
                        </div>
                        <div className='flex items-center gap-3'>
                          <div className='w-2 h-2 rounded-full bg-red-500' />
                          <div>
                            <p className='text-[9px] font-bold text-gray-400 uppercase tracking-tighter'>Odometer</p>
                            <p className='text-xs font-bold'>{fmt(data?.vehicle.currentMileage)} KM</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Device Expiry Info Card */}
                    <div className='bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex items-center justify-between'>
                      <div className='flex items-center gap-3.5'>
                        <div className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                          data?.vehicle.serviceExpiry && new Date(data.vehicle.serviceExpiry).getTime() - Date.now() < 30 * 24 * 60 * 60 * 1000
                            ? 'bg-red-50 text-red-500'
                            : 'bg-orange-50 text-orange-500'
                        }`}>
                          <svg className="w-5.5 h-5.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                        </div>
                        <div>
                          <p className='text-[10px] font-bold text-gray-400 uppercase tracking-widest'>Device Service Life</p>
                          <h4 className='text-sm font-black text-gray-900 mt-0.5'>
                            {data?.vehicle.serviceExpiry 
                              ? format(new Date(data.vehicle.serviceExpiry), 'MMMM dd, yyyy')
                              : 'Syncing / Lifetime Plan'}
                          </h4>
                        </div>
                      </div>

                      {data?.vehicle.serviceExpiry && (
                        <span className={`px-3 py-1 text-[10px] font-black rounded-full uppercase tracking-wider ${
                          new Date(data.vehicle.serviceExpiry).getTime() - Date.now() < 30 * 24 * 60 * 60 * 1000
                            ? 'bg-red-100 text-red-700 border border-red-200'
                            : 'bg-green-100 text-green-700 border border-green-200'
                        }`}>
                          {new Date(data.vehicle.serviceExpiry).getTime() - Date.now() < 0 
                            ? 'Expired' 
                            : `${Math.ceil((new Date(data.vehicle.serviceExpiry).getTime() - Date.now()) / (1000 * 60 * 60 * 24))} Days Left`}
                        </span>
                      )}
                    </div>

                    {/* Virtual Fuel Tracking Settings */}
                    <div className='bg-white p-6 rounded-3xl border border-gray-100 shadow-sm'>
                      <div className='flex items-center justify-between mb-2'>
                        <div>
                          <h4 className='text-[10px] font-bold text-gray-400 uppercase tracking-widest'>Virtual Fuel Tracking</h4>
                          <p className='text-xs text-gray-500 mt-0.5'>Estimate fuel consumption based on GPS distance.</p>
                        </div>
                        <button
                          onClick={handleToggleVirtualFuelTracking}
                          disabled={isUpdatingVirtualFuel}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-2 disabled:opacity-50 ${data?.vehicle.useVirtualFuelTracking ? 'bg-orange-500' : 'bg-gray-200'}`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${data?.vehicle.useVirtualFuelTracking ? 'translate-x-6' : 'translate-x-1'}`}
                          />
                        </button>
                      </div>
                    </div>

                    {/* Fuel Calibration Settings */}
                    <div className='bg-white p-6 rounded-3xl border border-gray-100 shadow-sm'>
                      <div className='flex items-center justify-between mb-4'>
                        <div>
                          <h4 className='text-[10px] font-bold text-gray-400 uppercase tracking-widest'>Fuel Efficiency Calibration</h4>
                          <p className='text-xs text-gray-500 mt-0.5'>Adjust the engine's consumption baseline (oilWear) parameter.</p>
                        </div>
                        <span className='px-2.5 py-1 bg-orange-50 text-orange-600 text-[10px] font-bold rounded-full uppercase tracking-wider'>
                          OTA Sync Enabled
                        </span>
                      </div>
                      
                      <div className='flex items-center gap-4'>
                        <div className='relative flex-1'>
                          <input
                            type='number'
                            step='0.1'
                            min='0.1'
                            max='100'
                            value={editingBaseline}
                            onChange={(e) => setEditingBaseline(e.target.value)}
                            placeholder='Baseline L/100km'
                            className='w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:ring-2 focus:ring-orange-500 outline-none transition-all text-sm font-bold text-gray-900 placeholder:text-gray-300'
                          />
                          <span className='absolute right-4 top-1/2 transform -translate-y-1/2 text-xs font-bold text-gray-400'>
                            L/100km
                          </span>
                        </div>
                        
                        <button
                          onClick={handleSaveBaseline}
                          disabled={isUpdatingBaseline || !editingBaseline}
                          className='px-6 py-3 bg-orange-500 hover:bg-orange-600 disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-md shadow-orange-500/20 active:scale-95 flex items-center justify-center gap-2'
                        >
                          {isUpdatingBaseline ? (
                            <>
                              <span className='w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin' />
                              Saving...
                            </>
                          ) : (
                            'Save Calibration'
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Virtual Fuel Tracking Settings */}
                    <div className='bg-white p-6 rounded-3xl border border-gray-100 shadow-sm'>
                      <div className='flex items-center justify-between'>
                        <div>
                          <h4 className='text-[10px] font-bold text-gray-400 uppercase tracking-widest'>Smart Fuel Detection & Virtual Tracking</h4>
                          <p className='text-xs text-gray-500 mt-0.5'>Bypass frozen hardware sensors and calculate consumption mathematically via GPS.</p>
                        </div>
                        <label className='relative inline-flex items-center cursor-pointer'>
                          <input 
                            type='checkbox' 
                            className='sr-only peer'
                            checked={data?.vehicle?.useVirtualFuelTracking || false}
                            onChange={async (e) => {
                              const checked = e.target.checked;
                              try {
                                await dispatch(updateVehicle({
                                  id: data!.vehicle!.id,
                                  data: { useVirtualFuelTracking: checked }
                                })).unwrap();
                                alert(`Virtual Fuel Tracking ${checked ? 'enabled' : 'disabled'} successfully.`);
                              } catch (err) {
                                alert(typeof err === 'string' ? err : 'Failed to toggle virtual tracking');
                              }
                            }}
                          />
                          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-orange-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-orange-500"></div>
                        </label>
                      </div>
                    </div>

                    {/* Card & Wallet Info */}
                    <div className='bg-gray-900 p-8 rounded-[40px] text-white overflow-hidden relative group'>
                      <div className='absolute top-0 right-0 w-32 h-32 bg-orange-500/20 blur-3xl -translate-y-12 translate-x-12' />
                      <div className='relative z-10 flex items-start justify-between'>
                        <div>
                          <p className='text-[10px] font-black text-orange-500 uppercase tracking-[0.3em] mb-1'>Assigned Wallet</p>
                          <h3 className='text-3xl font-black tracking-tight'>{currency(data?.balance?.balance)}</h3>
                          <p className='text-[10px] text-gray-400 font-bold uppercase mt-2'>
                            CARD REF: {data?.card?.cardReference || 'CRD-UNAVAIL'}
                          </p>
                        </div>
                        <div className='w-14 h-14 bg-white/5 rounded-2xl flex items-center justify-center border border-white/10'>
                          <svg className="w-7 h-7 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                          </svg>
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'activities' && (
                  <div className='space-y-6'>
                    <div className='bg-white rounded-3xl border border-gray-100 p-6'>
                      <h3 className='text-xs font-black text-gray-900 uppercase tracking-widest mb-6'>Recent Card Transactions</h3>
                      <div className='space-y-4'>
                        {(data?.transactions || []).length === 0 ? (
                          <p className='text-sm text-gray-400 italic text-center py-8'>No recent transactions found.</p>
                        ) : (
                          data?.transactions.map((t) => (
                            <div key={t.id} className='flex items-center justify-between p-4 bg-gray-50 rounded-2xl'>
                              <div className='flex items-center gap-4'>
                                <div className='w-10 h-10 bg-white rounded-xl flex items-center justify-center text-orange-500 shadow-sm'>
                                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                  </svg>
                                </div>
                                <div>
                                  <p className='text-sm font-bold text-gray-900'>{t.merchantName || 'Gas Station'}</p>
                                  <p className='text-[10px] text-gray-400 font-bold'>{format(new Date(t.createdAt), 'MMM dd, HH:mm')}</p>
                                </div>
                              </div>
                              <p className='text-sm font-black text-gray-900'>-{currency(t.amount)}</p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div className='bg-white rounded-3xl border border-gray-100 p-6'>
                      <h3 className='text-xs font-black text-gray-900 uppercase tracking-widest mb-6'>Recently Completed Trips</h3>
                      <div className='space-y-4'>
                        {(data?.recentTrips || []).length === 0 ? (
                          <p className='text-sm text-gray-400 italic text-center py-8'>No recent trips recorded.</p>
                        ) : (
                          data?.recentTrips.map((trip) => (
                            <div key={trip.id} className='p-4 border border-gray-100 rounded-2xl space-y-3'>
                              <div className='flex items-center justify-between'>
                                <span className='text-[9px] font-black bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full uppercase'>Completed</span>
                                <div className='flex items-center gap-2'>
                                  <span className='text-[9px] font-bold text-gray-400'>{format(new Date(trip.startTime), 'MMM dd')}</span>
                                  <button
                                    onClick={() => {
                                      if (data?.vehicle.id) {
                                        dispatch(fetchVehiclePlayback({
                                          id: data.vehicle.id,
                                          startTime: format(new Date(trip.startTime), 'yyyy-MM-dd HH:mm:ss'),
                                          endTime: format(new Date(trip.endTime), 'yyyy-MM-dd HH:mm:ss')
                                        }));
                                        setActiveTab('playback');
                                      }
                                    }}
                                    className='text-[9px] font-bold text-orange-500 hover:text-orange-600 uppercase tracking-tighter'
                                  >
                                    Replay Route
                                  </button>
                                </div>
                              </div>
                              <div className='flex items-center gap-3'>
                                <div className='flex flex-col items-center gap-1'>
                                  <div className='w-1.5 h-1.5 rounded-full bg-orange-500' />
                                  <div className='w-0.5 h-4 bg-gray-100' />
                                  <div className='w-1.5 h-1.5 rounded-full bg-blue-500' />
                                </div>
                                <div className='space-y-1'>
                                  <p className='text-xs font-bold truncate max-w-[200px]'>{trip.startLocation}</p>
                                  <p className='text-xs font-bold truncate max-w-[200px]'>{trip.endLocation}</p>
                                </div>
                              </div>
                              <div className='flex border-t border-gray-50 pt-2 justify-between text-[10px] font-bold text-gray-400 uppercase'>
                                <span>{Number(trip.distance || 0).toFixed(1)} KM</span>
                                <span>{Number(trip.fuelConsumption || 0).toFixed(1)} L Used</span>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'alerts' && (
                  <div className='space-y-4'>
                    <div className='bg-white rounded-3xl border border-gray-100 p-6'>
                      <h3 className='text-xs font-black text-gray-900 uppercase tracking-widest mb-6'>Live Telemetry Alarms</h3>
                      <div className='space-y-4'>
                        {/* Safety Incidents (Priority) */}
                        {incidents.length > 0 && (
                          <div className='space-y-4 mb-8'>
                             <p className='text-[10px] font-black text-gray-400 uppercase tracking-widest'>Safety & Fraud Alerts</p>
                             {incidents.map((incident) => (
                               <div key={incident.id} className={`flex items-start gap-4 p-4 border rounded-2xl ${
                                 incident.type.includes('FUEL_FRAUD') 
                                   ? 'bg-orange-50 border-orange-200' 
                                   : 'bg-yellow-50 border-yellow-200'
                               }`}>
                                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                                    incident.type.includes('FUEL_FRAUD') ? 'bg-orange-100 text-orange-600' : 'bg-yellow-100 text-yellow-600'
                                  }`}>
                                    {incident.type.includes('FUEL_FRAUD') ? (
                                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                      </svg>
                                    ) : (
                                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                      </svg>
                                    )}
                                  </div>
                                  <div className='flex-1'>
                                     <div className='flex items-center justify-between'>
                                        <p className={`text-sm font-black uppercase tracking-tight ${
                                          incident.type.includes('FUEL_FRAUD') ? 'text-orange-900' : 'text-yellow-900'
                                        }`}>
                                          {incident.type.replace(/_/g, ' ')}
                                        </p>
                                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                                          incident.severity === 'CRITICAL' ? 'bg-red-500 text-white' : 'bg-gray-200 text-gray-700'
                                        }`}>
                                          {incident.severity}
                                        </span>
                                     </div>
                                     <p className='text-xs text-gray-700 font-medium mt-1'>{incident.description}</p>
                                     <p className='text-[10px] text-gray-400 font-bold mt-2 uppercase'>
                                        {format(new Date(incident.timestamp), 'MMM dd, HH:mm:ss')}
                                     </p>
                                  </div>
                               </div>
                             ))}
                          </div>
                        )}

                        {/* Telemetry Alarms */}
                        {(data?.recentAlarms || []).length === 0 && incidents.length === 0 ? (
                          <div className='flex flex-col items-center justify-center py-12 text-center space-y-4'>
                            <div className='w-16 h-16 bg-green-50 rounded-full flex items-center justify-center text-green-500'>
                              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                              </svg>
                            </div>
                            <p className='text-sm font-bold text-gray-400 uppercase tracking-widest leading-loose'>Vehicle is operating perfectly.<br/>No active alarms detected.</p>
                          </div>
                        ) : (
                          data?.recentAlarms.map((alarm) => (
                            <div key={alarm.id} className='flex items-start gap-4 p-4 bg-red-50/50 border border-red-100 rounded-2xl'>
                              <div className='w-10 h-10 rounded-xl bg-red-100 flex items-center justify-center text-red-600 flex-shrink-0'>
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                </svg>
                              </div>
                              <div className='flex-1'>
                                <p className='text-sm font-black text-red-900 uppercase tracking-tight'>{alarm.alertTypeName}</p>
                                <p className='text-xs text-red-700/70 font-medium mt-0.5'>{format(new Date(alarm.alarmTime), 'MMM dd, HH:mm:ss')}</p>
                                {alarm.speed > 0 && (
                                  <p className='mt-2 text-[10px] font-bold text-red-900 bg-red-100 px-2 py-0.5 rounded-full inline-block uppercase'>
                                    Speed Recorded: {alarm.speed} km/h
                                  </p>
                                )}
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}
                
                {activeTab === 'playback' && (
                  <div className='h-[500px] w-full'>
                    {playbackLoading ? (
                      <div className='h-full flex flex-col items-center justify-center space-y-4 bg-white rounded-3xl border border-gray-100'>
                        <div className='w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin' />
                        <p className='text-[10px] font-black text-gray-400 uppercase tracking-widest'>Reconstructing Route...</p>
                      </div>
                    ) : playbackData && playbackData.points.length > 0 ? (
                      <div className='h-full rounded-3xl overflow-hidden shadow-sm border border-gray-100'>
                         <MapPlayback points={playbackData.points as any} />
                      </div>
                    ) : (
                      <div className='h-full flex flex-col items-center justify-center space-y-4 bg-white rounded-3xl border border-gray-100 p-8 text-center'>
                         <div className='w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center text-gray-300'>
                            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                         </div>
                         <div>
                            <p className='text-sm font-bold text-gray-900'>No Playback Data</p>
                            <p className='text-xs text-gray-400 font-medium mt-1 uppercase tracking-tighter'>Select a trip from the activity tab to replay historical movement.</p>
                         </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer Action */}
          <div className='p-8 border-t border-gray-100 flex gap-4 bg-white'>
            <button className='flex-1 py-4 px-6 bg-gray-900 text-white rounded-2xl text-xs font-bold uppercase tracking-widest hover:bg-black transition-all active:scale-95'>
              Remote Instruction
            </button>
            <button className='py-4 px-6 border border-gray-200 text-gray-400 rounded-2xl hover:bg-gray-50 transition-all'>
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8.684 13.342C8.886 12.938 9 12.482 9 12c0-.482-.114-.938-.316-1.342m0 2.684a3 3 0 110-2.684m0 2.684l6.632 3.316m-6.632-6l6.632-3.316m0 0a3 3 0 105.367-2.684 3 3 0 00-5.367 2.684zm0 9.316a3 3 0 105.368 2.684 3 3 0 00-5.368-2.684z" />
              </svg>
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default VehicleDashboardModal;
