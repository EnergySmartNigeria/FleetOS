import React, { useEffect, useState } from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchFuelStatuses } from '@/store/slices/fuelStatusSlice';
import { formatConsumption } from '@/utils/fuelConsumptionTracker';

const FuelStatusPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const { data, vehicles, isLoading, error } = useAppSelector((state) => state.fuelStatus);

  const [activeTab, setActiveTab] = useState('live-dashboard');
  const tabs = [
    { id: 'live-dashboard', label: 'Live Dashboard' },
    { id: 'vehicle-status', label: 'Vehicle Status' }
  ];

  useEffect(() => {
    dispatch(fetchFuelStatuses());
  }, [dispatch]);

  const stats = [
    { label: "Today's Spend", data: data?.todaySpend, icon: "M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z", color: "orange" },
    { label: "Weekly Spend", data: data?.weeklySpend, icon: "M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z", color: "blue" },
    { label: "Total Balance", data: data?.totalBalance, icon: "M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z", color: "green" },
    { label: "Active Vehicles", data: data?.activeVehicles, icon: "M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z", color: "purple" },
    { label: "Fleet Utilization", data: data?.fleetUtilization, icon: "M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z", color: "pink" },
  ];

  const vehicleStatusData = React.useMemo(() => {
    if (!vehicles) return [];
    return vehicles.map(vehicle => {
      const hasFuel =
        vehicle.fuelLevel != null ||
        vehicle.remainingFuelPercentage != null ||
        vehicle.remainingFuel != null ||
        Boolean((vehicle as any).useVirtualFuelTracking) ||
        Boolean((vehicle as any).isVirtualFuelTracking);
      const fuelLevel = hasFuel ? (vehicle.fuelLevel ?? vehicle.remainingFuelPercentage ?? 0) : null;
      let status = 'not calibrated';
      if (fuelLevel != null) {
        status = 'active';
        if (fuelLevel <= 25) status = 'critical fuel';
        else if (fuelLevel <= 50) status = 'low fuel';
      }
      
      const lastFueled = vehicle.lastHeartbeat ? new Date(vehicle.lastHeartbeat).toLocaleString() : 'N/A';
      const lastAmount = vehicle.cardStatus === 'ACTIVE' && vehicle.runningBalance != null ? `₦${vehicle.runningBalance.toLocaleString()}` : 'N/A';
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
      const location = vehicle.isOnline ? 'Online' : 'Offline';
      const todaysUsage = vehicle.litres != null ? `${vehicle.litres}L` : '0L';
      const consumption = vehicle.currentFuelConsumption;
      const consumptionMethod = vehicle.currentConsumptionMethod || 'L/h';
      const consumptionLabel = formatConsumption(consumption, consumptionMethod);

      return {
        plate: vehicle.plateNumber || 'N/A',
        status,
        fuelLevel,
        lastFueled,
        lastAmount,
        tankVolume,
        odometerKm,
        todaysSpend,
        location,
        todaysUsage,
        consumption,
        consumptionLabel,
      };
    });
  }, [vehicles]);

  return (
    <DashboardLayout>
      <PageHeader />

      <main className='flex-1 overflow-auto py-6 px-10 bg-gray-50'>
        <div className='space-y-6'>
          
          {/* Page Header */}
          <div className='flex items-center justify-between'>
            <div>
              <h2 className='text-2xl font-semibold text-gray-900'>Fuel Status</h2>
              <p className='text-sm text-gray-500 mt-1'>Real-time monitoring and control of your fuel operations</p>
            </div>
            <div className='flex items-center space-x-3'>
              <button
                onClick={() => dispatch(fetchFuelStatuses())}
                disabled={isLoading}
                className='px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center space-x-2 disabled:opacity-50'
              >
                <svg className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                <span>{isLoading ? 'Refreshing...' : 'Refresh Data'}</span>
              </button>
              <button className='px-4 py-2 bg-orange-500 text-white rounded-lg text-sm font-semibold hover:bg-orange-600 transition-colors flex items-center space-x-2'>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                </svg>
                <span>View All Alerts</span>
              </button>
            </div>
          </div>

          {/* Error State */}
          {error && (
            <div className='bg-red-50 border border-red-200 rounded-lg p-4 text-sm text-red-700 font-medium'>
              Failed to load fuel status: {error}
            </div>
          )}

          {/* Alert Banners */}
          <div className='space-y-3'>
            {isLoading ? (
              <div className='h-20 bg-gray-200 animate-pulse rounded-lg' />
            ) : (
              data?.alerts.map((alert, i) => (
                <div key={i} className={`rounded-lg p-4 border ${alert.type === 'critical' ? 'bg-red-50 border-red-200' :
                  alert.type === 'warning' ? 'bg-yellow-50 border-yellow-200' :
                    'bg-blue-50 border-blue-200'
                  }`}>
                  <div className='flex items-start space-x-3'>
                    <svg className={`w-5 h-5 mt-0.5 ${alert.type === 'critical' ? 'text-red-600' :
                      alert.type === 'warning' ? 'text-yellow-600' :
                        'text-blue-600'
                      }`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                    </svg>
                    <div>
                      <p className={`text-sm font-semibold ${alert.type === 'critical' ? 'text-red-900' :
                        alert.type === 'warning' ? 'text-yellow-900' :
                          'text-blue-900'
                        }`}>{alert.title}</p>
                      <p className={`text-sm mt-1 ${alert.type === 'critical' ? 'text-red-700' :
                        alert.type === 'warning' ? 'text-yellow-700' :
                          'text-blue-700'
                        }`}>{alert.message}</p>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Stats Cards */}
          <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4'>
            {stats.map((s, i) => (
              <div key={i} className='bg-white rounded-lg p-5 border border-gray-200 shadow-sm min-w-0'>
                <div className='flex items-center justify-between gap-2 mb-2'>
                  <p className='text-xs text-gray-500 truncate'>{s.label}</p>
                  <div className={`w-8 h-8 shrink-0 bg-${s.color}-100 rounded-lg flex items-center justify-center`}>
                    <svg className={`w-4 h-4 text-${s.color}-600`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={s.icon} />
                    </svg>
                  </div>
                </div>
                {isLoading ? (
                  <div className='space-y-2'>
                    <div className='h-8 bg-gray-200 animate-pulse rounded' />
                    <div className='h-4 w-3/4 bg-gray-100 animate-pulse rounded' />
                  </div>
                ) : (
                  <>
                    <p className='text-xl xl:text-2xl font-bold text-gray-900 truncate' title={s.data?.value || '—'}>
                      {s.data?.value || '—'}
                    </p>
                    <p className={`text-xs mt-2 ${s.data?.isPositive ? 'text-green-600' : 'text-red-600'}`}>
                      {s.data?.trend}
                    </p>
                  </>
                )}
              </div>
            ))}
          </div>

          {/* Tabs Navigation */}
          <div className="border-b border-gray-200 mb-8 mt-8">
            <nav className="flex -mb-px">
              {tabs.map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-6 py-3 text-sm font-medium border-b-2 transition-colors ${activeTab === tab.id
                    ? 'border-orange-500 text-orange-600'
                    : 'border-transparent text-gray-600 hover:text-gray-900 hover:border-gray-300'
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </nav>
          </div>

          {activeTab === 'live-dashboard' && (
            <div className='space-y-6'>
              {/* Real-time Activity */}
              <div className='bg-white rounded-lg shadow-sm border border-gray-200 p-6'>
                <h3 className='text-lg font-semibold text-gray-900 mb-4'>Real-time Activity</h3>
                <div className='space-y-4'>
                  {isLoading ? (
                    Array(3).fill(0).map((_, i) => (
                      <div key={i} className='h-20 bg-gray-100 animate-pulse rounded-lg' />
                    ))
                  ) : (
                    data?.activityFeed?.map((activity, i) => (
                      <div key={i} className='flex items-start justify-between p-4 bg-gray-50 rounded-lg hover:bg-gray-100 transition-colors'>
                        <div className='flex items-start space-x-3'>
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0 ${activity.type === 'fueling' ? 'bg-orange-100' :
                            activity.type === 'location' ? 'bg-blue-100' : 'bg-yellow-100'
                            }`}>
                            <svg className={`w-5 h-5 ${activity.type === 'fueling' ? 'text-orange-600' :
                              activity.type === 'location' ? 'text-blue-600' : 'text-yellow-600'
                              }`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              {activity.type === 'fueling' ? (
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
                              ) : activity.type === 'location' ? (
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                              ) : (
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                              )}
                            </svg>
                          </div>
                          <div>
                            <p className='text-sm font-semibold text-gray-900'>{activity.title}</p>
                            <p className='text-xs text-gray-600 mt-1'>{activity.description} • {activity.time}</p>
                          </div>
                        </div>
                        {activity.badge && (
                          <span className={`px-3 py-1 text-xs font-semibold rounded-full ${activity.badge === 'Live' ? 'bg-blue-100 text-blue-800' :
                            activity.badge === 'Alert' ? 'bg-red-500 text-white' :
                              'bg-gray-200 text-gray-800'
                            }`}>{activity.badge}</span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {activeTab === 'vehicle-status' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {vehicleStatusData.map((vehicle, idx) => {
                const isCritical = vehicle.status === 'critical fuel';
                const isLow = vehicle.status === 'low fuel';
                const isUncalibrated = vehicle.status === 'not calibrated';
                const dotColor = isUncalibrated ? 'bg-gray-300' : isCritical ? 'bg-red-500' : isLow ? 'bg-yellow-500' : 'bg-green-500';
                const badgeColor = isUncalibrated ? 'bg-gray-100 text-gray-500' : isCritical ? 'bg-red-600 text-white' : isLow ? 'bg-[#c62828] text-white' : 'bg-gray-100 text-gray-700';

                return (
                  <div key={idx} className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm">
                    <div className="flex justify-between items-center mb-6">
                       <div className="flex items-center space-x-2">
                         <span className={`w-2.5 h-2.5 rounded-full ${dotColor}`}></span>
                         <h3 className="font-semibold text-gray-900 text-base">{vehicle.plate}</h3>
                       </div>
                       <span className={`px-2.5 py-0.5 rounded text-xs font-semibold ${badgeColor} uppercase tracking-wider`}>
                         {vehicle.status}
                       </span>
                    </div>

                    <div className="mb-5">
                      <div className="flex justify-between items-center mb-2">
                        <span className="text-xs text-gray-500 font-medium">Fuel Level</span>
                        <span className="text-xs font-bold text-gray-900">
                          {vehicle.fuelLevel != null ? `${vehicle.fuelLevel}%` : 'Not Calibrated'}
                        </span>
                      </div>
                      <div className="w-full bg-gray-200 rounded-full h-1.5">
                        <div className="bg-gray-900 h-1.5 rounded-full" style={{ width: `${vehicle.fuelLevel ?? 0}%` }}></div>
                      </div>
                    </div>

                    <div className="flex items-center text-xs text-gray-500 mb-6">
                      <svg className="w-4 h-4 mr-2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                      <span>Last fueled: <span className="font-medium text-gray-900 ml-1">{vehicle.lastFueled}</span></span>
                    </div>

                    <div className="grid grid-cols-2 gap-4 mb-4">
                      <div>
                        <p className="text-xs text-gray-500 font-medium mb-1">Card Balance</p>
                        <p className="text-sm font-bold text-gray-900">{vehicle.lastAmount}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 font-medium mb-1">Tank Volume</p>
                        <p className="text-sm font-bold text-gray-900">{vehicle.tankVolume}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 font-medium mb-1">Odometer</p>
                        <p className="text-sm font-bold text-gray-900">{vehicle.odometerKm}</p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500 font-medium mb-1">Today&apos;s Spend</p>
                        <p className="text-sm font-bold text-gray-900">{vehicle.todaysSpend}</p>
                      </div>
                    </div>

                    <div className="flex items-center text-xs text-gray-500 mb-6">
                       <svg className="w-4 h-4 mr-2 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
                       {vehicle.location}
                    </div>

                    <div className="border-t border-gray-100 pt-4 grid grid-cols-2 gap-4">
                       <div>
                         <p className="text-xs text-gray-500 font-medium mb-1">Today's Usage</p>
                         <p className="text-sm font-bold text-gray-900">{vehicle.todaysUsage}</p>
                       </div>
                       <div>
                         <p className="text-xs text-gray-500 font-medium mb-1">Live Consumption</p>
                         <p className={`text-sm font-bold ${vehicle.consumption != null && vehicle.consumption > 0 ? 'text-orange-500' : 'text-gray-900'}`}>
                           {vehicle.consumptionLabel}
                         </p>
                       </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Placeholder for other tabs */}
          {!['live-dashboard', 'vehicle-status'].includes(activeTab) && (
            <div className="bg-white rounded-xl border border-gray-200 p-12 text-center shadow-sm">
              <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 002-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></svg>
              <h3 className="mt-2 text-sm font-semibold text-gray-900">No content</h3>
              <p className="mt-1 text-sm text-gray-500">The {activeTab} view is currently under development.</p>
            </div>
          )}

        </div>
      </main>
    </DashboardLayout>
  );
};

export default FuelStatusPage;
