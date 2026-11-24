import React, { useState, useEffect } from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchVehicles, fetchFleetSummary } from '@/store/slices/vehiclesSlice';
import { fetchVehiclePerformance, fetchAnalyticsSummary, fetchRefuelingHistory, fetchVehicleMaintenance, fetchVehicleAlarms, fetchPredictiveAnalytics, fetchDriverScorecard, fetchVehicleEfficiencies, fetchRawOdometerReadings, fetchVehicleIncidents } from '@/store/slices/odometerSlice';
import { formatConsumption } from '@/utils/fuelConsumptionTracker';

const OdometerPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const vehiclesState = useAppSelector((state) => state.vehicles);
  const vehicles = vehiclesState.vehicles;
  const fleetSummary = vehiclesState.fleetSummary;
  const odometerState = useAppSelector((state) => state.odometer);
  const { performance, isPerformanceLoading, analyticsSummary, isAnalyticsSummaryLoading, refuelingHistory, isRefuelingHistoryLoading, maintenance, isMaintenanceLoading, alarms, isAlarmsLoading, predictiveAnalytics, isPredictiveLoading, driverScorecard, isDriverScorecardLoading, vehicleEfficiencies, incidents, isIncidentsLoading } = odometerState;
  const [activeTab, setActiveTab] = useState('refueling-history');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');

  useEffect(() => {
    dispatch(fetchVehicles({ limit: 100 }));
    dispatch(fetchFleetSummary());
    dispatch(fetchAnalyticsSummary());
    dispatch(fetchDriverScorecard());
    dispatch(fetchVehicleEfficiencies());
    dispatch(fetchRawOdometerReadings());
  }, [dispatch]);

  useEffect(() => {
    if (selectedVehicleId) {
      dispatch(fetchVehiclePerformance(selectedVehicleId));
      dispatch(fetchRefuelingHistory(selectedVehicleId));
      dispatch(fetchVehicleMaintenance(selectedVehicleId));
      dispatch(fetchVehicleAlarms(selectedVehicleId));
      dispatch(fetchPredictiveAnalytics(selectedVehicleId));
      dispatch(fetchVehicleIncidents(selectedVehicleId));
    }
  }, [dispatch, selectedVehicleId]);

  // Set initial selected vehicle if available
  useEffect(() => {
    if (vehicles.length > 0 && !selectedVehicleId) {
      setSelectedVehicleId(vehicles[0].id);
    }
  }, [vehicles, selectedVehicleId]);

  // Dynamic Efficiency Calculation
  const selectedVehicle = vehicles.find((v: any) => v.id === selectedVehicleId);
  const hasIot = Boolean(selectedVehicle?.imei && selectedVehicle.imei.trim() !== '');
  const selectedEfficiency = vehicleEfficiencies?.find(e => e.vehicleId === selectedVehicleId);
  const fleetAvg = analyticsSummary?.averageEfficiency || 0;
  let efficiencyDiffPct = 0;
  let savingsPotential = 0;
  let vehicleAvg = 0;
  let vehiclePercent = 0;

  if (hasIot && performance && performance.fuelEfficiency > 0) {
    vehicleAvg = performance.fuelEfficiency;
    if (fleetAvg > 0) {
      efficiencyDiffPct = ((fleetAvg - vehicleAvg) / fleetAvg) * 100;
      vehiclePercent = Math.min(100, (vehicleAvg / fleetAvg) * 100);

      const expectedFuelConsumed = (performance.totalDistance ?? 0) / fleetAvg;
      const fuelSavedLiters = performance.totalFuelConsumed - expectedFuelConsumed;

      if (fuelSavedLiters > 0 && performance.averageFuelPrice) {
        savingsPotential = fuelSavedLiters * performance.averageFuelPrice;
      }
    }
  }

  // Live Status Calculation
  const selectedFleetVehicle = fleetSummary.find(f => f.vehicleId === selectedVehicleId || f.id === selectedVehicleId);
  const vStatus = selectedFleetVehicle?.status?.toLowerCase() || 'offline';
  let liveStatusText = 'Offline';
  let liveButtonColor = 'bg-gray-500 hover:bg-gray-600';
  
  if (vStatus === 'moving') {
    liveStatusText = 'Moving';
    liveButtonColor = 'bg-green-500 hover:bg-green-600';
  } else if (vStatus === 'idling') {
    liveStatusText = 'Idling';
    liveButtonColor = 'bg-yellow-500 hover:bg-yellow-600';
  } else if (vStatus === 'stopped') {
    liveStatusText = 'Stopped';
    liveButtonColor = 'bg-red-500 hover:bg-red-600';
  }

  return (
    <DashboardLayout>
      <PageHeader />

      {/* Main Content */}
      <main className='flex-1 overflow-auto py-6 px-10 bg-gray-50'>
        <div className='space-y-6'>
          {/* Page Header */}
          <div className='flex items-center justify-between'>
            <div>
              <h2 className='text-2xl font-semibold text-gray-900'>Odometer & Fuel Efficiency Tracking</h2>
              <p className='text-sm text-gray-500 mt-1'>Monitor fuel consumption, detect anomalies, and optimize fleet efficiency</p>
            </div>
            <div className='flex items-center space-x-3'>
              <select
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className='px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors'
              >
                <option value="">Select Vehicle</option>
                {vehicles.map((v: any) => (
                  <option key={v.id} value={v.id}>{v.plateNumber}</option>
                ))}
              </select>
              <select className='px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors'>
                {vehicles.find((v: any) => v.id === selectedVehicleId) ? (
                  <option>{vehicles.find((v: any) => v.id === selectedVehicleId)?.make} {vehicles.find((v: any) => v.id === selectedVehicleId)?.model}</option>
                ) : (
                  <option>Select Vehicle first</option>
                )}
              </select>
              <select className='px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors'>
                <option>CID: {vehicles.find((v: any) => v.id === selectedVehicleId)?.id.substring(0, 5) || '---'}</option>
              </select>
            </div>
          </div>

          {/* Live Fleet Dashboard - Odometer Intelligence Section */}
          <div className='bg-orange-50 rounded-lg p-6 border border-orange-200'>
            <div className='flex items-center justify-between mb-6'>
              <div className='flex items-center space-x-3'>
                <div className='w-10 h-10 bg-orange-500 rounded-lg flex items-center justify-center'>
                  <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                </div>
                <div>
                  <h3 className='text-base font-semibold text-gray-900'>Live Fleet Dashboard - Odometer Intelligence</h3>
                  <p className='text-xs text-gray-600'>Real-time monitoring and analytics</p>
                </div>
              </div>
              <button className={`px-4 py-2 text-white rounded-lg text-sm font-semibold transition-colors flex items-center space-x-2 ${liveButtonColor}`}>
                <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 20 20">
                  <circle cx="10" cy="10" r="4" />
                </svg>
                <span>{liveStatusText}</span>
              </button>
            </div>

            {/* Stats Row */}
            <div className='grid grid-cols-1 md:grid-cols-4 gap-4 mb-6'>
              <div className='bg-white rounded-lg p-4 border border-gray-200'>
                <p className='text-xs text-gray-500 mb-1'>Today's Distance</p>
                <p className='text-xl font-bold text-gray-900'>
                  {isAnalyticsSummaryLoading ? '...' : analyticsSummary ? `${(analyticsSummary.todaysDistance ?? 0).toLocaleString()} km` : '---'}
                </p>
                <p className='text-xs text-blue-600 mt-1'>Real-time calculation</p>
              </div>
              <div className='bg-white rounded-lg p-4 border border-gray-200'>
                <p className='text-xs text-gray-500 mb-1'>Vehicles Active</p>
                <p className='text-xl font-bold text-gray-900'>
                  {isAnalyticsSummaryLoading ? '...' : analyticsSummary?.vehiclesActive || '---'}
                </p>
                <div className='mt-2'>
                  <div className='w-full bg-gray-200 rounded-full h-2'>
                    <div className='bg-orange-500 h-2 rounded-full' style={{ width: analyticsSummary?.vehiclesActive ? `${(parseInt(analyticsSummary.vehiclesActive.split('/')[0]) / parseInt(analyticsSummary.vehiclesActive.split('/')[1])) * 100}%` : '0%' }}></div>
                  </div>
                  <p className='text-xs text-gray-500 mt-1'>Live fleet status</p>
                </div>
              </div>
              <div className='bg-white rounded-lg p-4 border border-gray-200'>
                <p className='text-xs text-gray-500 mb-1'>Avg Efficiency</p>
                <p className='text-xl font-bold text-gray-900'>
                  {isAnalyticsSummaryLoading ? '...' : (analyticsSummary && analyticsSummary.averageEfficiency > 0) ? `${analyticsSummary.averageEfficiency} km/L` : '---'}
                </p>
                <p className='text-xs text-blue-600 mt-1'>Historical fleet average</p>
              </div>
              <div className='bg-white rounded-lg p-4 border border-gray-200'>
                <p className='text-xs text-gray-500 mb-1'>High Mileage Alert</p>
                <p className='text-xl font-bold text-red-600'>
                  {isAnalyticsSummaryLoading ? '...' : analyticsSummary ? `${analyticsSummary.highMileageAlertCount} vehicles` : '---'}
                </p>
                <p className='text-xs text-red-600 mt-1'>Approaching service</p>
              </div>
            </div>

            {/* Alerts and This Month Section */}
            <div className='grid grid-cols-1 md:grid-cols-2 gap-4'>
              {/* Alerts */}
              <div className='bg-red-50 rounded-lg p-4 border border-red-200'>
                <div className='flex items-center space-x-2 mb-3'>
                  <svg className="w-4 h-4 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  <h4 className='text-sm font-semibold text-gray-900'>Alerts ({alarms.length})</h4>
                </div>
                <div className='space-y-2 max-h-48 overflow-y-auto pr-1'>
                  {isAlarmsLoading ? (
                    <div className='text-xs text-gray-400 py-2'>Loading alerts...</div>
                  ) : alarms.length === 0 ? (
                    <div className='text-xs text-gray-400 py-2'>No active alerts</div>
                  ) : (
                    alarms.map((alarm) => (
                      <div key={alarm.id} className='bg-white rounded-lg p-3 border border-red-300'>
                        <div className='flex items-start justify-between'>
                          <p className='text-xs font-medium text-gray-900 mb-1'>{alarm.alertTypeName}</p>
                          <span className='text-[10px] text-gray-500'>{new Date(alarm.alarmTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                        </div>
                        <div className='flex items-center justify-between mt-1'>
                          <span className='text-[10px] text-gray-500 uppercase'>{alarm.alarmType}</span>
                          <button className='px-2 py-0.5 bg-red-500 text-white rounded-[4px] text-[10px] font-semibold'>
                            {alarm.status.toUpperCase()}
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* This Month vs Last Month */}
              <div className='bg-blue-50 rounded-lg p-4 border border-blue-200'>
                <div className='flex items-center space-x-2 mb-3'>
                  <svg className="w-4 h-4 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                  <h4 className='text-sm font-semibold text-gray-900'>This Month vs Last Month</h4>
                </div>
                <div className='space-y-2'>
                  <div className='flex items-center justify-between'>
                    <span className='text-xs text-gray-700'>Total Distance</span>
                    <div className='flex items-center space-x-2'>
                      <span className='text-sm font-semibold text-gray-900'>
                        {isAnalyticsSummaryLoading ? '...' : analyticsSummary ? `${(analyticsSummary.monthlyTotalDistance ?? 0).toLocaleString()} km` : '---'}
                      </span>
                      <span className='text-xs text-gray-500'>
                        vs {analyticsSummary ? `${(analyticsSummary.lastMonthTotalDistance ?? 0).toLocaleString()} km` : '---'}
                      </span>
                      {analyticsSummary && (() => {
                        const pct = (((analyticsSummary.monthlyTotalDistance - analyticsSummary.lastMonthTotalDistance) / analyticsSummary.lastMonthTotalDistance) * 100).toFixed(1);
                        const isPos = parseFloat(pct) >= 0;
                        return <span className={`text-xs font-semibold ${isPos ? 'text-green-600' : 'text-red-600'}`}>{isPos ? '+' : ''}{pct}%</span>;
                      })()}
                    </div>
                  </div>
                  <div className='flex items-center justify-between'>
                    <span className='text-xs text-gray-700'>Fuel Cost</span>
                    <div className='flex items-center space-x-2'>
                      <span className='text-sm font-semibold text-gray-900'>
                        {isAnalyticsSummaryLoading ? '...' : analyticsSummary ? `₦${(analyticsSummary.monthlyFuelCost / 1000000).toFixed(1)}M` : '---'}
                      </span>
                      <span className='text-xs text-gray-500'>
                        vs {analyticsSummary ? `₦${(analyticsSummary.lastMonthFuelCost / 1000000).toFixed(1)}M` : '---'}
                      </span>
                      {analyticsSummary && (() => {
                        const pct = (((analyticsSummary.monthlyFuelCost - analyticsSummary.lastMonthFuelCost) / analyticsSummary.lastMonthFuelCost) * 100).toFixed(1);
                        const isPos = parseFloat(pct) >= 0;
                        return <span className={`text-xs font-semibold ${isPos ? 'text-orange-600' : 'text-green-600'}`}>{isPos ? '+' : ''}{pct}%</span>;
                      })()}
                    </div>
                  </div>
                  <div className='flex items-center justify-between'>
                    <span className='text-xs text-gray-700'>Efficiency Improvement</span>
                    <div className='flex items-center space-x-2'>
                      <span className='text-xs text-green-600 font-semibold'>
                        {isAnalyticsSummaryLoading ? '...' : analyticsSummary ? `+${analyticsSummary.efficiencyImprovement}% (excellent)` : '---'}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>



          {/* Summary Cards */}
          <div className='grid grid-cols-1 md:grid-cols-4 gap-4'>
            <div className='bg-white rounded-lg p-5 border border-gray-200 shadow-sm'>
              <div className='flex items-center space-x-3 mb-2'>
                <div className='w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center'>
                  <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                  </svg>
                </div>
                <div>
                  <p className='text-xs text-gray-500'>Current Odometer</p>
                  <p className='text-lg font-bold text-gray-900'>
                    {selectedEfficiency
                      ? `${(selectedEfficiency.currentOdometer ?? 0).toLocaleString(undefined, { maximumFractionDigits: 0 })} km`
                      : (() => {
                          const sv = vehicles.find((v: any) => v.id === selectedVehicleId) as any;
                          const odo = sv?.currentMileage ?? sv?.deviceAccumulatedMileage;
                          if (odo != null && odo > 0) return `${Number(odo).toLocaleString(undefined, { maximumFractionDigits: 0 })} km`;
                          if (isPerformanceLoading) return 'Loading...';
                          if (performance && (performance as any).currentOdometer > 0) return `${Number((performance as any).currentOdometer).toLocaleString(undefined, { maximumFractionDigits: 0 })} km`;
                          return 'No Telemetry Data';
                        })()
                    }
                  </p>
                  <p className='text-xs text-gray-500'>
                    {selectedEfficiency ? 'Efficiency API data' : 'Telemetry live reading'}
                  </p>
                </div>
              </div>
            </div>

            <div className='bg-white rounded-lg p-5 border border-gray-200 shadow-sm'>
              <div className='flex items-center space-x-3 mb-2'>
                <div className='w-10 h-10 bg-orange-100 rounded-full flex items-center justify-center'>
                  <svg className="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" />
                  </svg>
                </div>
                <div>
                  <p className='text-xs text-gray-500'>Fuel Efficiency</p>
                  <p className='text-lg font-bold text-gray-900'>
                    {!hasIot
                      ? 'No IoT'
                      : selectedEfficiency && selectedEfficiency.fuelEconomy !== 'Calculating...' && selectedEfficiency.fuelEconomy !== 'N/A' && selectedEfficiency.fuelEconomy !== 'No IoT'
                        ? selectedEfficiency.fuelEconomy
                        : (isPerformanceLoading ? 'Loading...' : performance && performance.fuelEfficiency > 0 ? `${performance.fuelEfficiency} km/L` : '---')}
                  </p>
                  <p className='text-xs text-gray-500'>
                    {!hasIot
                      ? 'No tracker connected'
                      : selectedEfficiency && selectedEfficiency.efficiencyScore > 0
                        ? `Score: ${selectedEfficiency.efficiencyScore}%`
                        : (performance && performance.fuelConsumptionRate > 0 ? `${performance.fuelConsumptionRate} L/100km` : 'No data')}
                  </p>
                </div>
              </div>
            </div>

            <div className='bg-white rounded-lg p-5 border border-gray-200 shadow-sm'>
              <div className='flex items-center space-x-3 mb-2'>
                <div className='w-10 h-10 bg-purple-100 rounded-full flex items-center justify-center'>
                  <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div>
                  <p className='text-xs text-gray-500'>Total Distance (30d)</p>
                  <p className='text-lg font-bold text-gray-900'>
                    {selectedEfficiency ? `${(selectedEfficiency.totalDistance30Days ?? 0).toLocaleString()} km` : (isPerformanceLoading ? 'Loading...' : performance ? `${(performance.totalDistance ?? 0).toLocaleString()} km` : 'No Telemetry Data')}
                  </p>
                  <p className='text-xs text-gray-500'>
                    {selectedEfficiency ? 'Calculated from trip history' : (performance ? `Usage Rate: ${performance.utilizationRate}%` : '---')}
                  </p>
                </div>
              </div>
            </div>

            <div className='bg-white rounded-lg p-5 border border-gray-200 shadow-sm'>
              <div className='flex items-center space-x-3 mb-2'>
                <div className='w-10 h-10 bg-yellow-100 rounded-full flex items-center justify-center'>
                  <svg className="w-5 h-5 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <div>
                  <p className='text-xs text-gray-500'>Total Fuel Cost</p>
                  <p className='text-lg font-bold text-gray-900'>
                    {isPerformanceLoading ? 'Loading...' : performance ? `₦${Number(performance.totalFuelCost || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : 'No Telemetry Data'}
                  </p>
                  <p className='text-xs text-gray-500'>Avg: {performance ? `₦${Number(performance.averageFuelPrice || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/L` : '---'}</p>
                </div>
              </div>
            </div>
          </div>


          {/* Vehicle Information */}
          <div className='bg-white rounded-lg p-6 border border-gray-200 shadow-sm'>
            <h3 className='text-lg font-semibold text-gray-900 mb-4'>Vehicle Information</h3>
            <div className='grid grid-cols-1 md:grid-cols-4 gap-6'>
              <div>
                <p className='text-xs text-gray-500 mb-1'>Plate Number</p>
                <p className='text-sm font-medium text-gray-900'>{vehicles.find((v: any) => v.id === selectedVehicleId)?.plateNumber || '---'}</p>
              </div>
              <div>
                <p className='text-xs text-gray-500 mb-1'>Card Identity Number</p>
                <p className='text-sm font-medium text-gray-900'>{(() => {
                    const fv = fleetSummary.find(f => f.vehicleId === selectedVehicleId || f.id === selectedVehicleId);
                    return fv?.cardReference || fv?.cardId || '---';
                  })()}</p>
              </div>
              <div>
                <p className='text-xs text-gray-500 mb-1'>Vehicle Type</p>
                <p className='text-sm font-medium text-gray-900'>
                  {vehicles.find((v: any) => v.id === selectedVehicleId)?.make} {vehicles.find((v: any) => v.id === selectedVehicleId)?.model}
                </p>
              </div>
              <div>
                <p className='text-xs text-gray-500 mb-1'>Assigned Driver</p>
                <p className='text-sm font-medium text-gray-900'>{vehicles.find((v: any) => v.id === selectedVehicleId)?.driver?.name || 'No Driver Assigned'}</p>
              </div>
              <div>
                <p className='text-xs text-gray-500 mb-1'>Tank Capacity</p>
                <p className='text-sm font-medium text-gray-900'>{vehicles.find((v: any) => v.id === selectedVehicleId)?.tankCapacity ? `${vehicles.find((v: any) => v.id === selectedVehicleId)?.tankCapacity} L` : 'N/A'}</p>
              </div>
              <div>
                <p className='text-xs text-gray-500 mb-1'>Fuel Average</p>
                <p className='text-sm font-medium text-gray-900'>
                  {!hasIot
                    ? 'No IoT'
                    : selectedEfficiency && selectedEfficiency.fuelEconomy !== 'Calculating...' && selectedEfficiency.fuelEconomy !== 'N/A' && selectedEfficiency.fuelEconomy !== 'No IoT'
                      ? selectedEfficiency.fuelEconomy
                      : (isPerformanceLoading ? '...' : performance && performance.fuelEfficiency > 0 ? `${performance.fuelEfficiency} km/L` : '---')}
                </p>
              </div>
              <div>
                <p className='text-xs text-gray-500 mb-1'>Efficiency Score</p>
                <p className={`text-sm font-bold ${!hasIot ? 'text-gray-400' : selectedEfficiency && selectedEfficiency.efficiencyScore >= 80 ? 'text-green-600' : 'text-orange-600'}`}>
                  {!hasIot
                    ? 'No IoT'
                    : selectedEfficiency && selectedEfficiency.efficiencyScore > 0
                      ? `${selectedEfficiency.efficiencyScore}%`
                      : '---'}
                </p>
              </div>
              <div>
                <p className='text-xs text-gray-500 mb-1'>Status</p>
                <p className={`text-sm font-semibold ${!hasIot ? 'text-gray-500' : performance && performance.fuelEfficiency >= fleetAvg ? 'text-green-600' : 'text-orange-600'}`}>
                  {!hasIot
                    ? 'No IoT Tracker'
                    : performance && performance.fuelEfficiency > 0
                      ? (performance.fuelEfficiency >= fleetAvg ? 'Excellent Performance' : 'Fueling Average')
                      : '---'}
                </p>
              </div>
              <div>
                <p className='text-xs text-gray-500 mb-1'>Current Odometer</p>
                <p className='text-sm font-medium text-gray-900'>
                  {selectedEfficiency
                    ? `${(selectedEfficiency.currentOdometer ?? 0).toLocaleString(undefined, { maximumFractionDigits: 0 })} km`
                    : (() => {
                        const sv = vehicles.find((v: any) => v.id === selectedVehicleId) as any;
                        const odo = sv?.currentMileage ?? sv?.deviceAccumulatedMileage;
                        if (odo != null && odo > 0) return `${Number(odo).toLocaleString(undefined, { maximumFractionDigits: 0 })} km`;
                        if (isPerformanceLoading) return '...';
                        if (performance && (performance as any).currentOdometer > 0) return `${Number((performance as any).currentOdometer).toLocaleString(undefined, { maximumFractionDigits: 0 })} km`;
                        return '---';
                      })()
                  }
                </p>
              </div>
              <div>
                <p className='text-xs text-gray-500 mb-1'>Total Distance (30d)</p>
                <p className='text-sm font-medium text-gray-900'>
                  {selectedEfficiency ? `${(selectedEfficiency.totalDistance30Days ?? 0).toLocaleString()} km` : (isPerformanceLoading ? '...' : performance ? `${(performance.totalDistance ?? 0).toLocaleString()} km` : '---')}
                </p>
              </div>
              {/* <div>
                <p className='text-xs text-gray-500 mb-1'>Current RPM</p>
                <p className='text-sm font-medium text-gray-900'>{vehicles.find((v: any) => v.id === selectedVehicleId)?.currentRPM ?? '---'} RPM</p>
              </div>
              <div>
                <p className='text-xs text-gray-500 mb-1'>Coolant Temp</p>
                <p className='text-sm font-medium text-gray-900'>{vehicles.find((v: any) => v.id === selectedVehicleId)?.coolantTemp ?? '---'} °C</p>
              </div> */}
              <div>
                <p className='text-xs text-gray-500 mb-1'>Tracker Model</p>
                <p className='text-sm font-medium text-gray-900'>{vehicles.find((v: any) => v.id === selectedVehicleId)?.trackerModel ?? '---'}</p>
              </div>
          
            
            </div>
          </div>

          {/* Tabs */}
          <div className='bg-white rounded-lg border border-gray-200 shadow-sm'>
            <div className='border-b border-gray-200'>
              <div className='flex space-x-8 px-6'>
                <button
                  onClick={() => setActiveTab('refueling-history')}
                  className={`px-4 py-4 text-sm font-semibold ${activeTab === 'refueling-history'
                    ? 'text-orange-500 border-b-2 border-orange-500'
                    : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                  Refueling History
                </button>
                <button
                  onClick={() => setActiveTab('efficiency-analysis')}
                  className={`px-4 py-4 text-sm font-medium ${activeTab === 'efficiency-analysis'
                    ? 'text-orange-500 border-b-2 border-orange-500'
                    : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                  Efficiency Analysis
                </button>
                <button
                  onClick={() => setActiveTab('maintenance')}
                  className={`px-4 py-4 text-sm font-medium ${activeTab === 'maintenance'
                    ? 'text-orange-500 border-b-2 border-orange-500'
                    : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                  Maintenance
                </button>
                <button
                  onClick={() => setActiveTab('performance-metrics')}
                  className={`px-4 py-4 text-sm font-medium ${activeTab === 'performance-metrics'
                    ? 'text-orange-500 border-b-2 border-orange-500'
                    : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                  Performance Metrics
                </button>
                <button
                  onClick={() => setActiveTab('predictive-analytics')}
                  className={`px-4 py-4 text-sm font-medium ${activeTab === 'predictive-analytics'
                    ? 'text-orange-500 border-b-2 border-orange-500'
                    : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                  Predictive Analytics
                </button>
                <button
                  onClick={() => setActiveTab('driver-performance')}
                  className={`px-4 py-4 text-sm font-medium ${activeTab === 'driver-performance'
                    ? 'text-orange-500 border-b-2 border-orange-500'
                    : 'text-gray-500 hover:text-gray-700'
                    }`}
                >
                  Driver Performance
                </button>
              </div>
            </div>

            {/* Tab Content */}
            <div className='p-6'>
              {/* Refueling History Tab */}
              {activeTab === 'refueling-history' && (
                <div>
                  <div className='flex items-center justify-between mb-4'>
                    <h4 className='text-sm font-semibold text-gray-900'>Refueling Events &amp; Calculations</h4>
                    {(() => {
                      const sv = vehicles.find((v: any) => v.id === selectedVehicleId);
                      if (!sv) return null;
                      return (
                        <div className='px-4 py-2 bg-orange-50 border border-orange-200 rounded-lg flex items-center gap-3'>
                          <div className='w-8 h-8 bg-orange-100 text-orange-600 rounded-full flex items-center justify-center'>
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                            </svg>
                          </div>
                          <div>
                            <p className='text-[10px] font-bold text-gray-500 uppercase tracking-widest leading-none mb-1'>Live Consumption</p>
                            <p className='text-sm font-black text-gray-900 leading-none'>
                              {sv.currentFuelConsumption == null
                                ? 'Engine Off'
                                : formatConsumption(sv.currentFuelConsumption, sv.currentConsumptionMethod || 'L/h')}
                            </p>
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {isRefuelingHistoryLoading && (
                    <div className='text-center py-10 text-gray-400 text-sm'>Loading refueling history...</div>
                  )}

                  {!isRefuelingHistoryLoading && refuelingHistory.length === 0 && (
                    <div className='text-center py-10 border border-dashed border-gray-200 rounded-lg'>
                      <p className='text-sm font-medium text-gray-500'>No Refueling History Available</p>
                      <p className='text-xs text-gray-400 mt-1'>Select a vehicle or check back later.</p>
                    </div>
                  )}

                  {!isRefuelingHistoryLoading && refuelingHistory.length > 0 && (
                    <div className='space-y-4'>
                      {refuelingHistory.map((event: any, index: number) => {
                        const dt = new Date(event.timestamp);
                        const dateStr = dt.toLocaleDateString('en-NG', { year: 'numeric', month: '2-digit', day: '2-digit' });
                        const timeStr = dt.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' });
                        return (
                          <div key={index} className='border border-gray-200 rounded-lg p-5'>
                            <div className='flex items-center space-x-3 mb-4'>
                              <div className='w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center'>
                                <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                </svg>
                              </div>
                              <div>
                                <p className='text-sm font-semibold text-gray-900'>Refueling Event - {dateStr}</p>
                                <p className='text-xs text-gray-500'>{timeStr} • {event.location}</p>
                              </div>
                            </div>

                            <div className='grid grid-cols-1 md:grid-cols-5 gap-4'>
                              <div>
                                <p className='text-xs text-gray-500 mb-1'>Previous Odometer</p>
                                <p className='text-sm font-medium text-gray-900'>{(event.previousOdometer ?? 0).toLocaleString()} km</p>
                              </div>
                              <div>
                                <p className='text-xs text-gray-500 mb-1'>Current Odometer</p>
                                <p className='text-sm font-medium text-gray-900'>{(event.currentOdometer ?? 0).toLocaleString()} km</p>
                              </div>
                              <div>
                                <p className='text-xs text-gray-500 mb-1'>Distance Traveled</p>
                                <p className='text-sm font-medium text-gray-900'>{event.distanceTraveled} km</p>
                              </div>
                              <div>
                                <p className='text-xs text-gray-500 mb-1'>Fuel Consumed</p>
                                <p className='text-sm font-medium text-gray-900'>{event.fuelConsumed} L</p>
                              </div>
                              <div>
                                <p className='text-xs text-gray-500 mb-1'>Cost</p>
                                <p className='text-sm font-medium text-gray-900'>₦{(event.cost ?? 0).toLocaleString()}</p>
                              </div>
                            </div>

                            <div className='mt-4 pt-4 border-t border-gray-200'>
                              <p className='text-xs font-semibold text-gray-700 mb-2'>Consumption</p>
                              <div className='grid grid-cols-1 md:grid-cols-3 gap-4'>
                                <div>
                                  <p className='text-xs text-gray-500'>Fuel Efficiency</p>
                                  <p className='text-xs text-gray-700 font-medium mt-1'>{event.kmPerLitre} km/L</p>
                                </div>
                                <div>
                                  <p className='text-xs text-gray-500'>Cost per km</p>
                                  <p className='text-xs text-gray-700 font-medium mt-1'>₦{event.costPerKm}/km</p>
                                </div>
                                <div>
                                  <p className='text-xs text-gray-500'>Consumption rate</p>
                                  <p className='text-xs text-gray-700 font-medium mt-1'>{event.litresPer100Km} L/100km</p>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}


              {/* Maintenance Tab */}
              {activeTab === 'maintenance' && (
                <div className='space-y-6'>
                  {/* Header */}
                  <h4 className='text-base font-semibold text-gray-900'>Maintenance Scheduling Based on Usage</h4>

                  {/* Maintenance Info Grid */}
                  <div className='grid grid-cols-1 md:grid-cols-2 gap-6'>
                    {/* Left Column */}
                    <div className='space-y-4'>
                      {/* Last Service Odometer */}
                      <div className='bg-white border border-gray-200 rounded-lg p-5 flex items-center justify-between'>
                        <div className='flex items-center space-x-3'>
                          <div className='w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center'>
                            <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                          </div>
                          <span className='text-sm font-medium text-gray-700'>Last Service Odometer</span>
                        </div>
                        <span className='text-base font-bold text-gray-900'>{isMaintenanceLoading ? 'Loading...' : maintenance ? `${(maintenance.lastServiceOdometer ?? 0).toLocaleString()} km` : '---'}</span>
                      </div>

                      {/* Current Odometer */}
                      <div className='bg-white border border-gray-200 rounded-lg p-5 flex items-center justify-between'>
                        <div className='flex items-center space-x-3'>
                          <div className='w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center'>
                            <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                            </svg>
                          </div>
                          <span className='text-sm font-medium text-gray-700'>Current Odometer</span>
                        </div>
                        <span className='text-base font-bold text-gray-900'>{isMaintenanceLoading ? 'Loading...' : maintenance ? `${(maintenance.currentOdometer ?? 0).toLocaleString()} km` : '---'}</span>
                      </div>

                      {/* Distance Since Service */}
                      <div className='bg-blue-50 border border-blue-200 rounded-lg p-5 flex items-center justify-between'>
                        <div className='flex items-center space-x-3'>
                          <div className='w-10 h-10 bg-blue-100 rounded-lg flex items-center justify-center'>
                            <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                            </svg>
                          </div>
                          <span className='text-sm font-medium text-blue-700'>Distance Since Service</span>
                        </div>
                        <span className='text-base font-bold text-blue-900'>{isMaintenanceLoading ? 'Loading...' : maintenance ? `${(maintenance.distanceSinceService ?? 0).toLocaleString()} km` : '---'}</span>
                      </div>
                    </div>

                    {/* Right Column */}
                    <div className='space-y-4'>
                      {/* Service Interval */}
                      <div className='bg-white border border-gray-200 rounded-lg p-5 flex items-center justify-between'>
                        <div className='flex items-center space-x-3'>
                          <div className='w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center'>
                            <svg className="w-5 h-5 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                          </div>
                          <span className='text-sm font-medium text-gray-700'>Service Interval</span>
                        </div>
                        <span className='text-base font-bold text-gray-900'>{isMaintenanceLoading ? 'Loading...' : maintenance ? `${(maintenance.serviceInterval ?? 0).toLocaleString()} km` : '---'}</span>
                      </div>

                      {/* Kilometers Until Service */}
                      <div className='bg-orange-50 border border-orange-200 rounded-lg p-5 flex items-center justify-between'>
                        <div className='flex items-center space-x-3'>
                          <div className='w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center'>
                            <svg className="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                          </div>
                          <span className='text-sm font-medium text-orange-700'>Kilometers Until Service</span>
                        </div>
                        <span className='text-base font-bold text-orange-900'>{isMaintenanceLoading ? 'Loading...' : maintenance ? `${(maintenance.kilometersUntilService ?? 0).toLocaleString()} km` : '---'}</span>
                      </div>

                      {/* Estimated Days */}
                      <div className='bg-orange-50 border border-orange-200 rounded-lg p-5 flex items-center justify-between'>
                        <div className='flex items-center space-x-3'>
                          <div className='w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center'>
                            <svg className="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                          </div>
                          <span className='text-sm font-medium text-orange-700'>Estimated Days</span>
                        </div>
                        <span className='text-base font-bold text-orange-900'>{isMaintenanceLoading ? 'Loading...' : maintenance ? `${maintenance.estimatedDaysUntilService} days` : '---'}</span>
                      </div>
                    </div>
                  </div>

                  {/* Usage Pattern */}
                  <div className='bg-white border border-gray-200 rounded-lg p-6'>
                    <h5 className='text-sm font-semibold text-gray-900 mb-4'>Usage Pattern</h5>
                    <div className='flex items-center justify-between'>
                      <span className='text-sm text-gray-600'>Average Daily Mileage</span>
                      <span className='text-base font-bold text-gray-900'>{isMaintenanceLoading ? 'Loading...' : maintenance ? `${maintenance.averageDailyMileage} km/day` : '---'}</span>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  {/* <div className='flex items-center space-x-3'>
                    <button className='px-6 py-3 bg-orange-500 text-white rounded-lg text-sm font-semibold hover:bg-orange-600 transition-colors'>
                      Schedule Maintenance
                    </button>
                    <button className='px-6 py-3 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-semibold hover:bg-gray-50 transition-colors'>
                      View Service History
                    </button>
                    <button className='px-6 py-3 bg-white border border-gray-300 text-gray-700 rounded-lg text-sm font-semibold hover:bg-gray-50 transition-colors'>
                      Assign Backup Vehicle
                    </button>
                  </div> */}
                </div>
              )}

              {/* Performance Metrics Tab */}
              {activeTab === 'performance-metrics' && (
                <div className='space-y-8'>
                  {/* Vehicle Performance Metrics */}
                  <div>
                    <h4 className='text-base font-semibold text-gray-900 mb-4'>Vehicle Performance Metrics</h4>

                    {/* Metrics Table */}
                    <div className='bg-white border border-gray-200 rounded-lg overflow-hidden'>
                      <table className='w-full'>
                        <thead className='bg-gray-50 border-b border-gray-200'>
                          <tr>
                            <th className='px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase'>Metric</th>
                            <th className='px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase'>Formula</th>
                            <th className='px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase'>Current Value</th>
                            <th className='px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase'>Purpose</th>
                            <th className='px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase'>Client Benefit</th>
                          </tr>
                        </thead>
                        <tbody className='divide-y divide-gray-200'>
                          {/* Current Odometer */}
                          <tr className='hover:bg-gray-50'>
                            <td className='px-6 py-4 text-sm font-medium text-gray-900'>Current Odometer</td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Live telemetry or calculated mileage</td>
                            <td className='px-6 py-4'>
                              <span className='inline-flex px-3 py-1 bg-indigo-100 text-indigo-800 text-sm font-semibold rounded'>
                                {selectedEfficiency ? `${(selectedEfficiency.currentOdometer ?? 0).toLocaleString()} km` : (isPerformanceLoading ? 'Loading...' : performance ? `${(performance.currentOdometer ?? 0).toLocaleString()} km` : '---')}
                              </span>
                            </td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Track overall vehicle usage</td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Accurate resale and service planning</td>
                          </tr>

                          {/* Total Distance (30d) */}
                          <tr className='hover:bg-gray-50'>
                            <td className='px-6 py-4 text-sm font-medium text-gray-900'>Total Distance (30d)</td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Sum of distance traveled in last 30 days</td>
                            <td className='px-6 py-4'>
                              <span className='inline-flex px-3 py-1 bg-purple-100 text-purple-800 text-sm font-semibold rounded'>
                                {selectedEfficiency ? `${(selectedEfficiency.totalDistance30Days ?? 0).toLocaleString()} km` : (isPerformanceLoading ? 'Loading...' : performance ? `${(performance.totalDistance ?? 0).toLocaleString()} km` : '---')}
                              </span>
                            </td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Measure monthly activity intensity</td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Optimize fleet deployment</td>
                          </tr>

                          {/* Fuel Efficiency */}
                          <tr className='hover:bg-gray-50'>
                            <td className='px-6 py-4 text-sm font-medium text-gray-900'>Fuel Efficiency</td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Distance ÷ Fuel Consumed</td>
                            <td className='px-6 py-4'>
                              <span className={`inline-flex px-3 py-1 ${!hasIot ? 'bg-gray-100 text-gray-600' : 'bg-blue-100 text-blue-800'} text-sm font-semibold rounded`}>
                                {!hasIot ? 'No IoT' : isPerformanceLoading ? 'Loading...' : performance && performance.fuelEfficiency > 0 ? `${(performance.fuelEfficiency ?? 0).toFixed(1)} km/L` : '---'}
                              </span>
                            </td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Identify efficient/inefficient vehicles</td>
                            <td className='px-6 py-4 text-sm text-gray-600'>10-15% fuel savings through optimization</td>
                          </tr>

                          {/* Cost per Kilometer */}
                          <tr className='hover:bg-gray-50'>
                            <td className='px-6 py-4 text-sm font-medium text-gray-900'>Cost per Kilometer</td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Total Fuel Cost ÷ Distance</td>
                            <td className='px-6 py-4'>
                              <span className='inline-flex px-3 py-1 bg-green-100 text-green-800 text-sm font-semibold rounded'>
                                {isPerformanceLoading ? 'Loading...' : performance ? `₦${(performance.costPerKm ?? 0).toLocaleString()}/km` : '---'}
                              </span>
                            </td>
                            <td className='px-6 py-4 text-sm text-gray-600'>True operating cost per vehicle</td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Accurate job costing and pricing</td>
                          </tr>

                          {/* Average Daily Mileage */}
                          <tr className='hover:bg-gray-50'>
                            <td className='px-6 py-4 text-sm font-medium text-gray-900'>Average Daily Mileage</td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Monthly Distance ÷ Working Days</td>
                            <td className='px-6 py-4'>
                              <span className='inline-flex px-3 py-1 bg-purple-100 text-purple-800 text-sm font-semibold rounded'>
                                {isPerformanceLoading ? 'Loading...' : performance ? `${(performance.averageDailyMileage ?? 0).toLocaleString()} km/day` : '---'}
                              </span>
                            </td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Understand vehicle utilization</td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Optimize fleet size</td>
                          </tr>

                          {/* Fuel Consumption Rate */}
                          <tr className='hover:bg-gray-50'>
                            <td className='px-6 py-4 text-sm font-medium text-gray-900'>Fuel Consumption Rate</td>
                            <td className='px-6 py-4 text-sm text-gray-600'>(Fuel ÷ Distance) × 100</td>
                            <td className='px-6 py-4'>
                              <span className={`inline-flex px-3 py-1 ${!hasIot ? 'bg-gray-100 text-gray-600' : 'bg-orange-100 text-orange-800'} text-sm font-semibold rounded`}>
                                {!hasIot ? 'No IoT' : isPerformanceLoading ? 'Loading...' : performance && performance.fuelConsumptionRate > 0 ? `${(performance.fuelConsumptionRate ?? 0).toFixed(1)} L/100km` : '---'}
                              </span>
                            </td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Industry-standard efficiency metric</td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Benchmark against fleet averages</td>
                          </tr>

                          {/* Vehicle Utilization Rate */}
                          <tr className='hover:bg-gray-50'>
                            <td className='px-6 py-4 text-sm font-medium text-gray-900'>Vehicle Utilization Rate</td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Actual Distance ÷ Expected Distance</td>
                            <td className='px-6 py-4'>
                              <span className='inline-flex px-3 py-1 bg-red-100 text-red-800 text-sm font-semibold rounded'>
                                {isPerformanceLoading ? 'Loading...' : performance ? `${(performance.utilizationRate ?? 0).toFixed(1)}%` : '---'}
                              </span>
                            </td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Identify underutilized vehicles</td>
                            <td className='px-6 py-4 text-sm text-gray-600'>Reduce fleet size or reassign vehicles</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Fraud Detection Metrics */}
                  <div>
                    <h4 className='text-base font-semibold text-gray-900 mb-4'>Fraud Detection Metrics (Selected Vehicle)</h4>

                    {/* Fraud Detection Table */}
                    <div className='bg-white border border-gray-200 rounded-lg overflow-hidden'>
                      <table className='w-full'>
                        <thead className='bg-gray-50 border-b border-gray-200'>
                          <tr>
                            <th className='px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase'>Red Flag</th>
                            <th className='px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase'>Detection Method</th>
                            <th className='px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase'>What It Indicates</th>
                            <th className='px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase'>Current Status</th>
                          </tr>
                        </thead>
                        <tbody className='divide-y divide-gray-200'>
                          {isIncidentsLoading ? (
                            <tr>
                              <td colSpan={4} className='px-6 py-10 text-center text-sm text-gray-400 animate-pulse'>
                                Loading safety metrics...
                              </td>
                            </tr>
                          ) : (incidents || []).length === 0 ? (
                            <tr>
                              <td colSpan={4} className='px-6 py-10 text-center text-sm text-green-600 bg-green-50 font-medium'>
                                <div className='flex flex-col items-center gap-2'>
                                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                  </svg>
                                  <span>No fraud or safety incidents detected for this vehicle.</span>
                                </div>
                              </td>
                            </tr>
                          ) : (
                            incidents.map((incident) => (
                              <tr key={incident.id} className='hover:bg-gray-50'>
                                <td className='px-6 py-4'>
                                  <div className='flex items-center space-x-2'>
                                    <svg className={`w-4 h-4 ${incident.severity === 'High' || incident.severity === 'Critical' ? 'text-red-600' : 'text-orange-600'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                    </svg>
                                    <span className='text-sm font-medium text-gray-900'>{incident.type}</span>
                                  </div>
                                </td>
                                <td className='px-6 py-4 text-xs text-gray-600'>
                                  Detected on {new Date(incident.timestamp).toLocaleDateString()}
                                </td>
                                <td className='px-6 py-4 text-xs text-gray-600'>
                                  {incident.description}
                                </td>
                                <td className='px-6 py-4'>
                                  <span className={`inline-flex px-3 py-1 text-[10px] font-bold rounded uppercase tracking-wider ${incident.severity === 'Low' ? 'bg-blue-100 text-blue-700' :
                                    incident.severity === 'Medium' ? 'bg-yellow-100 text-yellow-700' :
                                      'bg-red-600 text-white shadow-sm'
                                    }`}>
                                    {incident.severity} FLAG
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              {/* Efficiency Analysis Tab */}
              {activeTab === 'efficiency-analysis' && (
                <div className='grid grid-cols-1 md:grid-cols-2 gap-6'>
                  {/* Fleet Comparison */}
                  <div className='bg-white border border-gray-200 rounded-lg p-6'>
                    <h4 className='text-base font-semibold text-gray-900 mb-6'>Fleet Comparison</h4>

                    <div className='space-y-6'>
                      {/* This Vehicle */}
                      <div>
                        <div className='flex items-center justify-between mb-2'>
                          <span className='text-sm text-gray-700'>This Vehicle</span>
                          <span className='text-sm font-bold text-gray-900'>
                            {!hasIot
                              ? 'No IoT'
                              : (selectedEfficiency && selectedEfficiency.fuelEconomy !== 'No IoT'
                                  ? selectedEfficiency.fuelEconomy
                                  : (isPerformanceLoading ? 'Loading...' : performance && performance.fuelEfficiency > 0 ? `${performance.fuelEfficiency} km/L` : '---'))}
                          </span>
                        </div>
                        <div className='w-full bg-gray-200 rounded-full h-3'>
                          <div className={`h-3 rounded-full ${!hasIot ? 'bg-gray-300' : efficiencyDiffPct > 0 ? 'bg-orange-500' : 'bg-green-500'}`} style={{ width: `${!hasIot ? 0 : Math.max(5, vehiclePercent)}%` }}></div>
                        </div>
                      </div>

                      {/* Fleet Average */}
                      <div>
                        <div className='flex items-center justify-between mb-2'>
                          <span className='text-sm text-gray-700'>Fleet Average (IoT Vehicles)</span>
                          <span className='text-sm font-bold text-gray-900'>{isAnalyticsSummaryLoading ? '...' : fleetAvg > 0 ? `${fleetAvg.toFixed(1)} km/L` : '---'}</span>
                        </div>
                        <div className='w-full bg-gray-200 rounded-full h-3'>
                          <div className='bg-green-500 h-3 rounded-full' style={{ width: fleetAvg > 0 ? '100%' : '0%' }}></div>
                        </div>
                      </div>
                    </div>

                    {/* Warning/Success Alert */}
                    {!hasIot ? (
                      <div className='mt-6 bg-gray-50 border border-gray-200 rounded-lg p-4'>
                        <div className='flex items-start space-x-3'>
                          <svg className="w-5 h-5 text-gray-400 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <div>
                            <p className='text-sm font-semibold text-gray-800 mb-1'>No IoT Device Connected</p>
                            <p className='text-xs text-gray-500'>This vehicle does not have an active Jimi IoT tracker. Fuel consumption rates and fleet efficiency comparisons are only calculated for IoT-connected vehicles.</p>
                          </div>
                        </div>
                      </div>
                    ) : performance && efficiencyDiffPct > 0 ? (
                      <div className='mt-6 bg-orange-50 border border-orange-200 rounded-lg p-4'>
                        <div className='flex items-start space-x-3'>
                          <svg className="w-5 h-5 text-orange-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                          </svg>
                          <div>
                            <p className='text-sm font-semibold text-orange-900 mb-1'>Below Average - Investigate!</p>
                            <p className='text-xs text-orange-800'>This vehicle is performing {efficiencyDiffPct.toFixed(1)}% below the fleet average. Check for mechanical issues, driving patterns, or fuel quality concerns.</p>
                          </div>
                        </div>
                      </div>
                    ) : performance && efficiencyDiffPct <= 0 && performance.fuelEfficiency > 0 ? (
                      <div className='mt-6 bg-green-50 border border-green-200 rounded-lg p-4'>
                        <div className='flex items-start space-x-3'>
                          <svg className="w-5 h-5 text-green-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                          <div>
                            <p className='text-sm font-semibold text-green-900 mb-1'>Performing Well!</p>
                            <p className='text-xs text-green-800'>This vehicle is performing {Math.abs(efficiencyDiffPct).toFixed(1)}% better than the fleet average.</p>
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>

                  {/* Cost Analysis */}
                  <div className='bg-white border border-gray-200 rounded-lg p-6'>
                    <h4 className='text-base font-semibold text-gray-900 mb-6'>Cost Analysis</h4>

                    <div className='space-y-4'>
                      {/* Total Fuel Cost */}
                      <div className='flex items-center justify-between py-3 border-b border-gray-200'>
                        <span className='text-sm text-gray-600'>Total Fuel Cost</span>
                        <span className='text-base font-bold text-gray-900'>{isPerformanceLoading ? 'Loading...' : performance ? `₦${(performance.totalFuelCost ?? 0).toLocaleString()}` : '---'}</span>
                      </div>

                      {/* Average Cost/km */}
                      <div className='flex items-center justify-between py-3 border-b border-gray-200'>
                        <span className='text-sm text-gray-600'>Average Cost/km</span>
                        <span className='text-base font-bold text-gray-900'>{isPerformanceLoading ? 'Loading...' : performance ? `₦${(performance.costPerKm ?? 0).toLocaleString()}` : '---'}</span>
                      </div>

                      {/* Total Fuel Consumed */}
                      <div className='flex items-center justify-between py-3 border-b border-gray-200'>
                        <span className='text-sm text-gray-600'>Total Fuel Consumed</span>
                        <span className='text-base font-bold text-gray-900'>{isPerformanceLoading ? 'Loading...' : performance ? `${(performance.totalFuelConsumed ?? 0).toLocaleString()} L` : '---'}</span>
                      </div>

                      {/* Average Fuel Price */}
                      <div className='flex items-center justify-between py-3 border-b border-gray-200'>
                        <span className='text-sm text-gray-600'>Average Fuel Price</span>
                        <span className='text-base font-bold text-gray-900'>{isPerformanceLoading ? 'Loading...' : performance ? `₦${(performance.averageFuelPrice ?? 0).toLocaleString()}/L` : '---'}</span>
                      </div>
                    </div>

                    {/* Potential Savings */}
                    <div className='mt-6 bg-blue-50 border border-blue-200 rounded-lg p-4'>
                      <p className='text-sm font-semibold text-blue-900 mb-1'>Potential Savings</p>
                      <p className='text-2xl font-bold text-blue-600 mb-1'>
                        {isPerformanceLoading ? 'Loading...' : savingsPotential > 0 ? `₦${savingsPotential.toLocaleString(undefined, { maximumFractionDigits: 0 })}` : '₦0'}
                      </p>
                      <p className='text-xs text-blue-700'>
                        {savingsPotential > 0 ? 'If efficiency improved to fleet average' : 'Performing at or above fleet average'}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Predictive Analytics Tab */}
              {activeTab === 'predictive-analytics' && (
                <div className='space-y-6'>
                  {/* Header */}
                  <div className='flex items-start space-x-3 mb-6'>
                    <div className='w-10 h-10 bg-purple-100 rounded-lg flex items-center justify-center flex-shrink-0'>
                      <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                      </svg>
                    </div>
                    <div>
                      <h3 className='text-base font-semibold text-gray-900'>Predictive Analytics</h3>
                      <p className='text-xs text-gray-600 mt-1'>AI-powered forecasting and optimization insights</p>
                    </div>
                  </div>

                  {/* Grid of Cards */}
                  <div className='grid grid-cols-1 md:grid-cols-2 gap-6'>
                    {/* Maintenance Forecasting */}
                    <div className='bg-white border border-gray-200 rounded-lg p-5'>
                      <div className='flex items-start justify-between mb-4'>
                        <div className='flex items-center space-x-2'>
                          <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                          </svg>
                          <h4 className='text-sm font-semibold text-gray-900'>Maintenance Forecasting</h4>
                        </div>
                        <span className='px-2 py-1 bg-blue-100 text-blue-700 text-xs font-semibold rounded'>AI Powered</span>
                      </div>

                      <p className='text-xs text-gray-600 mb-4'>Predict service dates based on daily mileage trends</p>

                      <div className='space-y-3'>
                        <div>
                          <p className='text-xs text-gray-500 mb-1'>Next Service Date (Predicted)</p>
                          <p className='text-base font-bold text-gray-900'>
                            {isPredictiveLoading ? 'Loading...' : predictiveAnalytics?.maintenance?.nextServiceDate ?? '---'}
                          </p>
                          <p className='text-xs text-blue-600 mt-1'>
                            {predictiveAnalytics?.maintenance?.basis ?? '---'}
                          </p>
                        </div>

                        <div className='pt-3 border-t border-gray-200'>
                          <p className='text-xs text-gray-500 mb-1'>Recommended Action</p>
                          <p className='text-sm font-medium text-gray-900'>
                            {predictiveAnalytics?.maintenance?.recommendedAction ?? '---'}
                          </p>
                          <p className='text-xs text-blue-600 mt-1'>Proactive scheduling reduces breakdown risk by 45%</p>
                        </div>
                      </div>

                      <div className='mt-4 p-3 bg-blue-50 rounded-lg'>
                        <p className='text-xs font-medium text-blue-900'>Business Value: Proactive scheduling, reduced breakdowns</p>
                      </div>
                    </div>

                    {/* Fuel Budget Forecasting */}
                    <div className='bg-white border border-gray-200 rounded-lg p-5'>
                      <div className='flex items-start justify-between mb-4'>
                        <div className='flex items-center space-x-2'>
                          <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                          </svg>
                          <h4 className='text-sm font-semibold text-gray-900'>Fuel Budget Forecasting</h4>
                        </div>
                        <span className='px-2 py-1 bg-green-100 text-green-700 text-xs font-semibold rounded'>AI Powered</span>
                      </div>

                      <p className='text-xs text-gray-600 mb-4'>Project monthly fuel needs based on distance patterns</p>

                      <div className='space-y-3'>
                        <div>
                          <p className='text-xs text-gray-500 mb-1'>Projected Monthly Fuel Cost</p>
                          <p className='text-base font-bold text-gray-900'>
                            {isPredictiveLoading ? 'Loading...' : predictiveAnalytics ? `₦${(predictiveAnalytics.fuelBudget?.projectedMonthlyCost ?? 0).toLocaleString()}` : '---'}
                          </p>
                          <p className='text-xs text-green-600 mt-1'>
                            {predictiveAnalytics?.fuelBudget?.basis ?? '---'}
                          </p>
                        </div>

                        <div className='pt-3 border-t border-gray-200'>
                          <p className='text-xs text-gray-500 mb-1'>Recommended Budget</p>
                          <p className='text-sm font-medium text-gray-900'>
                            {isPredictiveLoading ? 'Loading...' : predictiveAnalytics ? `₦${(predictiveAnalytics.fuelBudget?.recommendedBudget ?? 0).toLocaleString()}` : '---'}
                          </p>
                          <p className='text-xs text-green-600 mt-1'>Includes safety margin for price volatility</p>
                        </div>
                      </div>

                      <div className='mt-4 p-3 bg-green-50 rounded-lg'>
                        <p className='text-xs font-medium text-green-900'>Business Value: Accurate budgeting, prevent shortfalls</p>
                      </div>
                    </div>

                    {/* Vehicle Lifecycle Planning */}
                    <div className='bg-white border border-gray-200 rounded-lg p-5'>
                      <div className='flex items-start justify-between mb-4'>
                        <div className='flex items-center space-x-2'>
                          <svg className="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                          </svg>
                          <h4 className='text-sm font-semibold text-gray-900'>Vehicle Lifecycle Planning</h4>
                        </div>
                        <span className='px-2 py-1 bg-orange-100 text-orange-700 text-xs font-semibold rounded'>AI Powered</span>
                      </div>

                      <p className='text-xs text-gray-600 mb-4'>Estimate replacement timing based on usage rates</p>

                      <div className='space-y-3'>
                        <div>
                          <p className='text-xs text-gray-500 mb-1'>Optimal Replacement Date</p>
                          <p className='text-base font-bold text-gray-900'>
                            {isPredictiveLoading ? 'Loading...' : predictiveAnalytics?.lifecycle?.optimalReplacementDate ?? '---'}
                          </p>
                          <p className='text-xs text-orange-600 mt-1'>
                            {predictiveAnalytics?.lifecycle?.basis ?? '---'}
                          </p>
                        </div>

                        <div className='pt-3 border-t border-gray-200'>
                          <p className='text-xs text-gray-500 mb-1'>Time Remaining</p>
                          <p className='text-sm font-medium text-gray-900'>
                            {predictiveAnalytics?.lifecycle?.monthsRemaining ?? '---'} months
                          </p>
                          <p className='text-xs text-orange-600 mt-1'>Start planning replacement procurement</p>
                        </div>
                      </div>

                      <div className='mt-4 p-3 bg-orange-50 rounded-lg'>
                        <p className='text-xs font-medium text-orange-900'>Business Value: Optimal fleet renewal strategy</p>
                      </div>
                    </div>

                    {/* Route Efficiency Analysis */}
                    <div className='bg-white border border-gray-200 rounded-lg p-5'>
                      <div className='flex items-start justify-between mb-4'>
                        <div className='flex items-center space-x-2'>
                          <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                          </svg>
                          <h4 className='text-sm font-semibold text-gray-900'>Route Efficiency Analysis</h4>
                        </div>
                        <span className='px-2 py-1 bg-purple-100 text-purple-700 text-xs font-semibold rounded'>AI Powered</span>
                      </div>

                      <p className='text-xs text-gray-600 mb-4'>Compare planned vs actual distances for optimization</p>

                      <div className='space-y-3'>
                        <div className='flex items-center justify-between'>
                          <div className='flex-1'>
                            <p className='text-xs text-gray-500 mb-1'>Planned Distance</p>
                            <p className='text-base font-bold text-gray-900'>
                              {(predictiveAnalytics?.routeEfficiency?.plannedDistance ?? 0).toLocaleString()} km
                            </p>
                          </div>
                          <div className='flex-1 text-right'>
                            <p className='text-xs text-gray-500 mb-1'>Actual Distance</p>
                            <p className='text-base font-bold text-gray-900'>
                              {(predictiveAnalytics?.routeEfficiency?.actualDistance ?? 0).toLocaleString()} km
                            </p>
                          </div>
                        </div>

                        {/* Progress Bar */}
                        <div className='relative pt-1'>
                          <div className='flex mb-2 items-center justify-between'>
                            <div className='w-full bg-gray-200 rounded-full h-2'>
                              <div
                                className='bg-purple-600 h-2 rounded-full transition-all duration-500'
                                style={{
                                  width: `${predictiveAnalytics ? Math.min(100, (predictiveAnalytics.routeEfficiency.plannedDistance / predictiveAnalytics.routeEfficiency.actualDistance) * 100) : 0}%`
                                }}
                              ></div>
                            </div>
                          </div>
                        </div>

                        <div className='pt-3 border-t border-gray-200'>
                          <p className='text-xs text-gray-500 mb-1'>Optimization Potential</p>
                          <p className='text-sm font-medium text-gray-900'>
                            {(predictiveAnalytics?.routeEfficiency?.reductionPotentialKm ?? 0).toLocaleString()} km reduction possible
                          </p>
                          <p className='text-xs text-purple-600 mt-1'>
                            Savings: ₦{(predictiveAnalytics?.routeEfficiency?.potentialMonthlySavings ?? 0).toLocaleString()}/month in fuel costs
                          </p>
                        </div>
                      </div>

                      <div className='mt-4 p-3 bg-purple-50 rounded-lg'>
                        <p className='text-xs font-medium text-purple-900'>Business Value: 5-10% distance reduction</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Driver Performance Tab */}
              {activeTab === 'driver-performance' && (
                <div className='space-y-6'>
                  {/* Header */}
                  <div className='flex items-start space-x-3 mb-6'>
                    <div className='w-10 h-10 bg-orange-100 rounded-lg flex items-center justify-center flex-shrink-0'>
                      <svg className="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                      </svg>
                    </div>
                    <div>
                      <h3 className='text-base font-semibold text-gray-900'>Driver Performance Scorecard</h3>
                      <p className='text-xs text-gray-600 mt-1'>Based on odometer + fuel data analysis</p>
                    </div>
                  </div>

                  {/* Driver Cards */}
                  <div className='space-y-4'>
                    {isDriverScorecardLoading ? (
                      <div className="flex justify-center py-10">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-orange-500"></div>
                      </div>
                    ) : driverScorecard.length > 0 ? (
                      driverScorecard.map((driver, index) => {
                        const isTop = driver.score >= 90;
                        const isGood = driver.score >= 70 && driver.score < 90;
                        const isWarning = driver.score < 70;

                        const bgColor = isTop ? 'bg-green-50' : isGood ? 'bg-blue-50' : 'bg-orange-50';
                        const borderColor = isTop ? 'border-green-200' : isGood ? 'border-blue-200' : 'border-orange-200';
                        const scoreColor = isTop ? 'text-green-600' : isGood ? 'text-blue-600' : 'text-orange-600';
                        const bannerColor = isTop ? 'bg-green-600' : isGood ? 'bg-blue-600' : 'bg-orange-600';
                        const bannerTextColor = isTop ? 'text-green-100' : isGood ? 'text-blue-100' : 'text-orange-100';

                        return (
                          <div key={index} className={`${bgColor} border ${borderColor} rounded-lg p-5`}>
                            <div className='flex items-start justify-between mb-4'>
                              <div>
                                <div className='flex items-center space-x-2 mb-1'>
                                  <h4 className='text-base font-semibold text-gray-900'>{driver.name}</h4>
                                  {isTop && (
                                    <div className='flex items-center space-x-1'>
                                      {[1, 2, 3, 4, 5].map((star) => (
                                        <svg key={star} className="w-4 h-4 text-yellow-400 fill-current" viewBox="0 0 20 20">
                                          <path d="M10 15l-5.878 3.09 1.123-6.545L.489 6.91l6.572-.955L10 0l2.939 5.955 6.572.955-4.756 4.635 1.123 6.545z" />
                                        </svg>
                                      ))}
                                    </div>
                                  )}
                                </div>
                                <p className='text-xs text-gray-600'>Month: {new Date().toLocaleString('default', { month: 'long', year: 'numeric' })}</p>
                              </div>
                              <div className='text-right'>
                                <p className='text-xs text-gray-600 mb-1'>Performance Score:</p>
                                <p className={`text-2xl font-bold ${scoreColor}`}>{driver.score}/100</p>
                                <span className={`inline-flex px-2 py-1 ${bannerColor} text-white text-xs font-semibold rounded mt-1`}>
                                  {driver.rankLabel}
                                </span>
                              </div>
                            </div>

                            {/* Metrics Grid */}
                            <div className='grid grid-cols-5 gap-4 mb-4'>
                              <div className='bg-white rounded-lg p-3 border border-gray-100'>
                                <p className='text-xs text-gray-500 mb-1'>Total Distance</p>
                                <p className='text-sm font-bold text-gray-900'>{(driver.totalDistance).toLocaleString()} km</p>
                              </div>
                              <div className='bg-white rounded-lg p-3 border border-gray-100'>
                                <p className='text-xs text-gray-500 mb-1'>Fuel Efficiency</p>
                                <p className='text-sm font-bold text-gray-900'>{driver.fuelEfficiency} km/L</p>
                                <p className={`text-xs mt-1 ${isTop ? 'text-green-600' : isWarning ? 'text-red-600' : 'text-blue-600'}`}>
                                  vs fleet avg: {fleetAvg.toFixed(1)} km/L
                                </p>
                              </div>
                              <div className='bg-white rounded-lg p-3 border border-gray-100'>
                                <p className='text-xs text-gray-500 mb-1'>Cost per km</p>
                                <p className='text-sm font-bold text-gray-900'>₦{driver.costPerKm.toFixed(2)}</p>
                                <p className={`text-xs mt-1 ${isTop ? 'text-green-600' : isWarning ? 'text-red-600' : 'text-blue-600'}`}>
                                  vs fleet avg: ₦52.14
                                </p>
                              </div>
                              <div className='bg-white rounded-lg p-3 border border-gray-100'>
                                <p className='text-xs text-gray-500 mb-1'>Maint. Issues</p>
                                <p className={`text-sm font-bold ${driver.maintenanceIssues > 0 ? 'text-red-600' : 'text-gray-900'}`}>
                                  {driver.maintenanceIssues}
                                </p>
                              </div>
                              <div className='bg-white rounded-lg p-3 border border-gray-100'>
                                <p className='text-xs text-gray-500 mb-1'>Safety Incidents</p>
                                <p className={`text-sm font-bold ${driver.safetyIncidents > 0 ? 'text-red-600' : 'text-gray-900'}`}>
                                  {driver.safetyIncidents}
                                </p>
                              </div>
                            </div>

                            {/* Recognition/Action Banner */}
                            <div className={`${bannerColor} rounded-lg p-4 flex items-center justify-between`}>
                              <div className='flex items-center space-x-3'>
                                <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  {isTop ? (
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
                                  ) : isGood ? (
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" />
                                  ) : (
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                  )}
                                </svg>
                                <div>
                                  <p className='text-sm font-semibold text-white'>{driver.message}</p>
                                  {isTop && <p className={`text-xs ${bannerTextColor}`}>Reward Eligibility: ₦25,000 efficiency bonus</p>}
                                </div>
                              </div>
                              <button className='px-4 py-2 bg-white text-gray-900 rounded-lg text-sm font-semibold hover:bg-gray-50 transition-colors'>
                                {driver.actionLabel}
                              </button>
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div className="text-center py-10 text-gray-500">No driver performance data available.</div>
                    )}
                  </div>

                  {/* Warning Banner */}
                  <div className='bg-orange-100 border border-orange-300 rounded-lg p-4'>
                    <div className='flex items-start space-x-3 mb-3'>
                      <svg className="w-5 h-5 text-orange-600 flex-shrink-0 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                      </svg>
                      <div className='flex-1'>
                        <p className='text-sm font-semibold text-orange-900 mb-1'>Performance Improvement Required</p>
                        <p className='text-xs text-orange-800'>Multiple maintenance issues reported. Safety incidents require immediate attention. Focus on fuel efficiency and safe driving practices.</p>
                      </div>
                    </div>
                    <div className='flex items-center space-x-3'>
                      <button className='px-4 py-2 bg-orange-600 text-white rounded-lg text-sm font-semibold hover:bg-orange-700 transition-colors'>
                        Schedule Training
                      </button>
                      <button className='px-4 py-2 bg-white border border-orange-300 text-orange-700 rounded-lg text-sm font-semibold hover:bg-orange-50 transition-colors'>
                        Review Incidents
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </DashboardLayout>
  );
};

export default OdometerPage;
