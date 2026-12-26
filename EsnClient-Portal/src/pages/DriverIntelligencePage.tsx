import React, { useEffect, useState } from 'react';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchDriverIntelligence } from '@/store/slices/driverIntelligenceSlice';
import { getFleetIncidents, getFleetAlarms } from '@/services/vehicleService';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import DriverEnrollmentModal from '@/components/modals/DriverEnrollmentModal';
import DriverEfficiencyQuadrantCard from '@/components/analytics/DriverEfficiencyQuadrantCard';

const DriverIntelligencePage: React.FC = () => {
  const dispatch = useAppDispatch();
  const { data, isLoading } = useAppSelector((state) => state.driverIntelligence);

  const [activeTab, setActiveTab] = useState<'performance' | 'alerts'>('performance');
  const [scoreTierFilter, setScoreTierFilter] = useState('All');
  const [trainingStatusFilter, setTrainingStatusFilter] = useState('All');

  const [alertEvents, setAlertEvents] = useState<any[]>([]);
  const [alertsLoading, setAlertsLoading] = useState(false);
  const [alertTypeFilter, setAlertTypeFilter] = useState('All');
  const [alertDriverFilter, setAlertDriverFilter] = useState('All');

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [preSelectedDriverId, setPreSelectedDriverId] = useState<string | undefined>();

  const handleOpenModal = (driverId?: string) => {
    setPreSelectedDriverId(driverId);
    setIsModalOpen(true);
  };

  useEffect(() => {
    dispatch(fetchDriverIntelligence());
  }, [dispatch]);

  useEffect(() => {
    let mounted = true;
    const loadAlerts = async () => {
      setAlertsLoading(true);
      try {
        const [incidentsRes, alarmsRes] = await Promise.all([
          getFleetIncidents().catch(() => ({ data: [] })),
          getFleetAlarms().catch(() => ({ data: [] })),
        ]);
        if (!mounted) return;
        const incList = Array.isArray((incidentsRes as any)?.data)
          ? (incidentsRes as any).data
          : Array.isArray(incidentsRes)
          ? incidentsRes
          : [];
        const almList = Array.isArray((alarmsRes as any)?.data)
          ? (alarmsRes as any).data
          : Array.isArray(alarmsRes)
          ? alarmsRes
          : [];

        const isTamperAlarm = (name?: string, typeId?: string | number) => {
          if (typeId != null && ['2', '4', '9', '14', '22', '23', '24', '50', '99', '100', '191'].includes(String(typeId))) {
            return true;
          }
          const t = (name || '').toLowerCase();
          return (
            t.includes('tamper') || t.includes('power cut') || t.includes('power off') ||
            t.includes('power disconnect') || t.includes('unplug') || t.includes('plug-out') ||
            t.includes('plug out') || t.includes('pull out') ||
            t.includes('pull-out') || t.includes('removal') || t.includes('disassembl') ||
            t.includes('cover open') || t.includes('light sensor') || t.includes('antenna') ||
            t.includes('jamming') || t.includes('sim change')
          );
        };

        const normalizedIncidents = incList.map((inc: any) => ({
          id: `inc-${inc.id}`,
          type: inc.type || inc.incidentType || 'Safety Incident',
          severity: inc.severity || 'Medium',
          driverName: inc.driver?.fullName || (inc.driver ? `${inc.driver.firstName || ''} ${inc.driver.lastName === '-' ? '' : (inc.driver.lastName || '')}`.trim() : '') || inc.vehicle?.assignedDriver || 'Unassigned',
          vehiclePlate: inc.vehicle?.plateNumber || inc.vehicle?.name || 'Fleet Vehicle',
          description: inc.description || inc.type || inc.incidentType || 'Driver safety violation',
          location: inc.location || 'En route',
          timestamp: inc.timestamp || inc.createdAt,
          source: 'Safety Incident',
        }));

        const JIMI_ALARM_NAMES: Record<string, string> = {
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
          '45': 'Harsh Acceleration Alert',
          '46': 'Harsh Braking Alert',
          '47': 'Harsh Cornering Alert',
          '48': 'Harsh Cornering Alert',
          '134': 'Harsh Acceleration Alert',
          '135': 'Harsh Braking Alert',
          '50': 'Cover Open Tamper Alert',
          '99': 'Device Pull-Out Alert',
          '100': 'Device Disassembly Alert',
          '191': 'Device Plug-out Alert',
          '224': 'Device Plug-in Alert',
          'carFault': 'Vehicle Fault Alert',
        };

        const normalizedAlarms = almList.map((alm: any) => {
          const rawId = String(alm.alertTypeId || alm.alarmType || '');
          const rawLabel = alm.alertTypeName || alm.alarmName || alm.alarmType || 'Hardware Alarm';
          const alarmLabel = (rawLabel === rawId && JIMI_ALARM_NAMES[rawId]) ? JIMI_ALARM_NAMES[rawId] : rawLabel;
          const tamper = isTamperAlarm(alarmLabel, rawId);
          return {
            id: `alm-${alm.id}`,
            type: tamper ? `Device Tamper (${alarmLabel})` : alarmLabel,
            severity: tamper
              ? 'Critical'
              : ['1', '6', '44', '128', '129', '130', '14', '22', '83'].includes(rawId)
                ? 'High'
                : 'Medium',
            driverName: alm.vehicle?.assignedDriver || 'Unassigned',
            vehiclePlate: alm.vehicle?.plateNumber || alm.deviceName || alm.imei || 'Fleet Vehicle',
            description: `${alarmLabel}${alm.speed ? ` (${Math.round(Number(alm.speed))} km/h)` : ''}`,
            location: alm.address || (alm.latitude && alm.longitude ? `${Number(alm.latitude).toFixed(4)}, ${Number(alm.longitude).toFixed(4)}` : 'Live GPS'),
            timestamp: alm.alarmTime || alm.createdAt,
            source: 'Hardware Telemetry',
          };
        });

        const combined = [...normalizedIncidents, ...normalizedAlarms].sort(
          (a, b) => new Date(b.timestamp || 0).getTime() - new Date(a.timestamp || 0).getTime()
        );
        setAlertEvents(combined);
      } finally {
        if (mounted) setAlertsLoading(false);
      }
    };
    loadAlerts();
    return () => {
      mounted = false;
    };
  }, []);

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      minimumFractionDigits: 0,
    }).format(amount);
  };

  const filteredDrivers = data?.drivers?.filter(driver => {
    if (scoreTierFilter !== 'All') {
      if (scoreTierFilter === 'Poor' && driver.score >= 50) return false;
      if (scoreTierFilter === 'Fair' && (driver.score < 50 || driver.score >= 75)) return false;
      if (scoreTierFilter === 'Good' && driver.score < 75) return false;
    }
    if (trainingStatusFilter !== 'All' && driver.trainingStatus !== trainingStatusFilter) {
      return false;
    }
    return true;
  }) || [];

  const filteredAlerts = alertEvents.filter(ev => {
    if (alertTypeFilter !== 'All') {
      const t = (ev.type || '').toLowerCase();
      if (alertTypeFilter === 'Speeding' && !t.includes('speed')) return false;
      if (alertTypeFilter === 'Harsh Braking' && !t.includes('brak')) return false;
      if (alertTypeFilter === 'Harsh Acceleration' && !t.includes('accel')) return false;
      if (alertTypeFilter === 'Harsh Cornering' && !t.includes('corner') && !t.includes('sharp turn')) return false;
      if (alertTypeFilter === 'Idling' && !t.includes('idl')) return false;
      if (
        alertTypeFilter === 'Tamper' &&
        !(
          t.includes('tamper') || t.includes('power cut') || t.includes('power off') ||
          t.includes('unplug') || t.includes('removal') || t.includes('disassembl') ||
          t.includes('antenna') || t.includes('jamming')
        )
      ) {
        return false;
      }
    }
    if (alertDriverFilter !== 'All' && ev.driverName !== alertDriverFilter) {
      return false;
    }
    return true;
  });

  const uniqueAlertDrivers = Array.from(new Set(alertEvents.map(e => e.driverName).filter(Boolean)));

  const getScoreColor = (score: number) => {
    if (score >= 75) return 'bg-green-500';
    if (score >= 50) return 'bg-orange-500';
    return 'bg-red-500';
  };

  const getScoreLabel = (score: number) => {
    if (score >= 75) return 'Good';
    if (score >= 50) return 'Fair';
    return 'Poor';
  };

  const getScoreBadgeColor = (score: number) => {
    if (score >= 75) return 'bg-green-100 text-green-700';
    if (score >= 50) return 'bg-orange-100 text-orange-700';
    return 'bg-red-100 text-red-700';
  };

  return (
    <DashboardLayout>
      <div className="flex-1 flex flex-col h-full bg-gray-50 overflow-hidden">
        <PageHeader />
        <div className="p-8 w-full flex-1 overflow-y-auto space-y-8 font-sans">
        
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Driver Intelligence</h1>
            <p className="text-sm text-gray-500 mt-1">Track driver safety alerts (overspeeding, harsh braking, harsh acceleration, harsh cornering) and fuel efficiency</p>
          </div>
          <div className="inline-flex bg-gray-200/80 p-1 rounded-lg self-start">
            <button
              onClick={() => setActiveTab('performance')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors ${
                activeTab === 'performance'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              Driver Performance
            </button>
            <button
              onClick={() => setActiveTab('alerts')}
              className={`px-4 py-2 rounded-md text-sm font-medium transition-colors flex items-center gap-2 ${
                activeTab === 'alerts'
                  ? 'bg-white text-gray-900 shadow-sm'
                  : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              <span>Driver Alerts & Alarms</span>
              {alertEvents.length > 0 && (
                <span className="px-2 py-0.5 text-xs rounded-full bg-red-100 text-red-700 font-semibold">
                  {alertEvents.length}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Top Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white rounded-xl p-6 border border-gray-100 shadow-sm flex flex-col justify-between">
            <h3 className="text-sm font-medium text-gray-500">Average Driver Score</h3>
            <div className="mt-4 flex items-baseline">
              <span className="text-4xl font-bold text-gray-900">{data?.averageDriverScore || 0}</span>
              <span className="text-sm text-gray-500 ml-1">/100</span>
            </div>
          </div>
          <div className="bg-white rounded-xl p-6 border border-gray-100 shadow-sm flex flex-col justify-between">
            <h3 className="text-sm font-medium text-gray-500">Flagged Drivers</h3>
            <div className="mt-4 flex items-baseline">
              <span className="text-4xl font-bold text-orange-500">{data?.flaggedDriversCount || 0}</span>
              <span className="text-sm text-gray-500 ml-2">of {data?.totalDriversCount || 0} total</span>
            </div>
          </div>
          <div className="bg-white rounded-xl p-6 border border-gray-100 shadow-sm flex flex-col justify-between">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-gray-500">Estimated Monthly Waste</h3>
              <div className="relative group">
                <button
                  type="button"
                  aria-label="How Estimated Monthly Waste is calculated"
                  className="w-5 h-5 rounded-full border border-gray-300 text-gray-500 hover:text-gray-800 hover:border-gray-500 flex items-center justify-center text-[11px] font-bold"
                >
                  i
                </button>
                <div className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity absolute right-0 top-7 z-30 w-72 p-3 rounded-lg bg-gray-900 text-white text-xs leading-relaxed shadow-xl">
                  <div className="font-semibold text-orange-300 mb-1">What is Estimated Monthly Waste?</div>
                  Estimates fuel &amp; wear cost lost to poor driving habits across your fleet: excessive engine idling (₦100/min) plus harsh braking, acceleration &amp; cornering events (₦500/event).
                </div>
              </div>
            </div>
            <div className="mt-4 flex items-baseline">
              <span className="text-4xl font-bold text-gray-900">{formatCurrency(data?.estimatedMonthlyWaste || 0)}</span>
            </div>
          </div>
        </div>

        {activeTab === 'performance' ? (
          <>
            <DriverEfficiencyQuadrantCard drivers={data?.drivers || []} />
            {/* Filters and Table Container */}
            <div className="bg-white border border-gray-100 rounded-xl shadow-sm">
            {/* Filters */}
            <div className="p-4 border-b border-gray-100 flex gap-6">
              <div className="flex-1 max-w-xs">
                <label className="block text-xs font-medium text-gray-500 mb-1">Score Tier</label>
                <div className="relative">
                  <select 
                    className="w-full appearance-none bg-gray-50 border border-transparent text-gray-700 py-2 px-3 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    value={scoreTierFilter}
                    onChange={(e) => setScoreTierFilter(e.target.value)}
                  >
                    <option value="All">All</option>
                    <option value="Good">Good (75-100)</option>
                    <option value="Fair">Fair (50-74)</option>
                    <option value="Poor">Poor (0-49)</option>
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                  </div>
                </div>
              </div>
              <div className="flex-1 max-w-xs">
                <label className="block text-xs font-medium text-gray-500 mb-1">Training Status</label>
                <div className="relative">
                  <select 
                    className="w-full appearance-none bg-gray-50 border border-transparent text-gray-700 py-2 px-3 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                    value={trainingStatusFilter}
                    onChange={(e) => setTrainingStatusFilter(e.target.value)}
                  >
                    <option value="All">All</option>
                    <option value="Recommended">Recommended</option>
                    <option value="Clear">Clear</option>
                  </select>
                  <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2 text-gray-500">
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                  </div>
                </div>
              </div>
            </div>

            {/* Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    <th className="py-3 px-6 font-medium">Driver</th>
                    <th className="py-3 px-6 font-medium">Vehicle</th>
                    <th className="py-3 px-6 font-medium">
                      <div className="inline-flex items-center gap-1.5">
                        <span>Efficiency</span>
                        <div className="relative group normal-case tracking-normal font-normal">
                          <button
                            type="button"
                            aria-label="How Efficiency is calculated"
                            className="w-4 h-4 rounded-full border border-gray-300 text-gray-500 hover:text-gray-800 hover:border-gray-500 flex items-center justify-center text-[10px] font-bold"
                          >
                            i
                          </button>
                          <div className="pointer-events-none opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 transition-opacity absolute left-0 top-6 z-30 w-72 p-3 rounded-lg bg-gray-900 text-white text-xs leading-relaxed shadow-xl text-left">
                            <div className="font-semibold text-orange-300 mb-1">How Efficiency is Calculated</div>
                            Based on IoT fuel economy (km/L benchmarked against 10 km/L = 100%), minus 3% per harsh braking event and 2% per excessive idling violation. Shows &ldquo;—&rdquo; for vehicles without IoT telemetry.
                          </div>
                        </div>
                      </div>
                    </th>
                    <th className="py-3 px-6 font-medium">Overspeeding</th>
                    <th className="py-3 px-6 font-medium">Harsh Braking</th>
                    <th className="py-3 px-6 font-medium">Harsh Accel</th>
                    <th className="py-3 px-6 font-medium">Harsh Cornering</th>
                    <th className="py-3 px-6 font-medium">Idling (Min)</th>
                    <th className="py-3 px-6 font-medium">Consumption</th>
                    <th className="py-3 px-6 font-medium">Score</th>
                    <th className="py-3 px-6 font-medium">Training Status</th>
                    <th className="py-3 px-6 font-medium">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {isLoading ? (
                    <tr>
                      <td colSpan={12} className="py-8 text-center text-gray-500">Loading driver data...</td>
                    </tr>
                  ) : filteredDrivers.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-8 text-center text-gray-500">No drivers found matching criteria.</td>
                    </tr>
                  ) : (
                    filteredDrivers.map((driver, index) => {
                      const initialsBgColor = index % 3 === 0 ? 'bg-orange-100 text-orange-600' : index % 2 === 0 ? 'bg-amber-100 text-amber-600' : 'bg-red-100 text-red-600';
                      const speedingCount = (driver as any).speeding ?? 0;
                      const harshAccelCount = (driver as any).harshAcceleration ?? 0;
                      const harshCorneringCount = (driver as any).harshCornering ?? 0;
                      return (
                        <tr key={driver.id} className="hover:bg-gray-50/50 transition-colors">
                          <td className="py-4 px-6 flex items-center space-x-3">
                            <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${initialsBgColor}`}>
                              {driver.initials}
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-gray-900">{driver.name}</p>
                              <p className="text-xs text-gray-500">D{driver.id.substring(0, 3)}</p>
                            </div>
                          </td>
                          <td className="py-4 px-6 text-sm text-gray-700">{driver.vehiclePlate}</td>
                          <td className="py-4 px-6 text-sm text-gray-700">
                            {driver.efficiency != null ? `${driver.efficiency}%` : '—'}
                          </td>
                          <td className="py-4 px-6 text-sm">
                            <span className={speedingCount > 0 ? 'px-2 py-0.5 rounded-full bg-red-50 text-red-700 font-semibold' : 'text-gray-700'}>
                              {speedingCount}
                            </span>
                          </td>
                          <td className="py-4 px-6 text-sm">
                            <span className={driver.harshBraking > 0 ? 'px-2 py-0.5 rounded-full bg-orange-50 text-orange-700 font-semibold' : 'text-gray-700'}>
                              {driver.harshBraking}
                            </span>
                          </td>
                          <td className="py-4 px-6 text-sm">
                            <span className={harshAccelCount > 0 ? 'text-amber-700 font-bold' : 'text-gray-700'}>
                              {harshAccelCount}
                            </span>
                          </td>
                          <td className="py-4 px-6 text-sm">
                            <span className={harshCorneringCount > 0 ? 'text-purple-700 font-bold' : 'text-gray-700'}>
                              {harshCorneringCount}
                            </span>
                          </td>
                          <td className="py-4 px-6 text-sm text-gray-700">{driver.idlingMin}</td>
                          <td className="py-4 px-6 text-sm text-gray-700">
                            {driver.consumption != null ? `${driver.consumption} L/100km` : '—'}
                          </td>
                          <td className="py-4 px-6">
                            <div className="flex items-center space-x-2.5">
                              <span className="text-sm font-bold text-gray-900 min-w-[38px]">
                                {driver.score ?? 0}<span className="text-[11px] font-normal text-gray-400">/100</span>
                              </span>
                              <div className="w-12 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                                <div 
                                  className={`h-full ${getScoreColor(driver.score ?? 0)}`} 
                                  style={{ width: `${Math.max(10, driver.score ?? 0)}%` }}
                                ></div>
                              </div>
                              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${getScoreBadgeColor(driver.score ?? 0)}`}>
                                {getScoreLabel(driver.score ?? 0)}
                              </span>
                            </div>
                          </td>
                          <td className="py-4 px-6">
                            {driver.trainingStatus === 'Recommended' ? (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-orange-100 text-orange-800">
                                Recommended
                              </span>
                            ) : (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-600">
                                Clear
                              </span>
                            )}
                          </td>
                          <td className="py-4 px-6">
                            <div className="flex items-center space-x-2">
                              {driver.trainingStatus !== 'Enrolled' && (
                                <button 
                                  onClick={() => handleOpenModal(driver.id)}
                                  className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white text-xs font-medium rounded-md shadow-sm transition-colors"
                                >
                                  Enrol
                                </button>
                              )}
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
          </>
        ) : (
          /* Driver Alerts & Alarms Tab */
          <div className="bg-white border border-gray-100 rounded-xl shadow-sm">
            <div className="p-4 border-b border-gray-100 flex flex-wrap gap-6">
              <div className="flex-1 min-w-[200px] max-w-xs">
                <label className="block text-xs font-medium text-gray-500 mb-1">Alert Type</label>
                <select
                  className="w-full bg-gray-50 border border-transparent text-gray-700 py-2 px-3 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                  value={alertTypeFilter}
                  onChange={(e) => setAlertTypeFilter(e.target.value)}
                >
                  <option value="All">All Alerts & Alarms</option>
                  <option value="Speeding">Overspeeding</option>
                  <option value="Harsh Braking">Harsh Braking</option>
                  <option value="Harsh Acceleration">Harsh Acceleration</option>
                  <option value="Harsh Cornering">Harsh Cornering</option>
                  <option value="Idling">Excessive Idling</option>
                  <option value="Tamper">Device Tamper / Unplug</option>
                </select>
              </div>
              <div className="flex-1 min-w-[200px] max-w-xs">
                <label className="block text-xs font-medium text-gray-500 mb-1">Driver</label>
                <select
                  className="w-full bg-gray-50 border border-transparent text-gray-700 py-2 px-3 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                  value={alertDriverFilter}
                  onChange={(e) => setAlertDriverFilter(e.target.value)}
                >
                  <option value="All">All Drivers</option>
                  {uniqueAlertDrivers.map(dName => (
                    <option key={dName} value={dName}>{dName}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-100 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    <th className="py-3 px-6 font-medium">Alert / Alarm</th>
                    <th className="py-3 px-6 font-medium">Driver</th>
                    <th className="py-3 px-6 font-medium">Vehicle</th>
                    <th className="py-3 px-6 font-medium">Details</th>
                    <th className="py-3 px-6 font-medium">Location</th>
                    <th className="py-3 px-6 font-medium">Severity</th>
                    <th className="py-3 px-6 font-medium">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 bg-white">
                  {alertsLoading ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-gray-500">Loading driver alerts and alarms...</td>
                    </tr>
                  ) : filteredAlerts.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-gray-500">No driver alerts or alarms recorded for this filter.</td>
                    </tr>
                  ) : (
                    filteredAlerts.map((ev) => (
                      <tr key={ev.id} className="hover:bg-gray-50/50 transition-colors">
                        <td className="py-4 px-6">
                          <span className="text-sm font-semibold text-gray-900">{ev.type}</span>
                          <p className="text-xs text-gray-400">{ev.source}</p>
                        </td>
                        <td className="py-4 px-6 text-sm font-medium text-gray-800">{ev.driverName}</td>
                        <td className="py-4 px-6 text-sm text-gray-700">{ev.vehiclePlate}</td>
                        <td className="py-4 px-6 text-sm text-gray-600">{ev.description}</td>
                        <td className="py-4 px-6 text-xs text-gray-500 max-w-xs truncate" title={ev.location}>{ev.location}</td>
                        <td className="py-4 px-6">
                          <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                            String(ev.severity).toLowerCase() === 'critical'
                              ? 'bg-red-600 text-white'
                              : String(ev.severity).toLowerCase() === 'high'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-orange-100 text-orange-700'
                          }`}>
                            {ev.severity}
                          </span>
                        </td>
                        <td className="py-4 px-6 text-xs text-gray-500">
                          {ev.timestamp ? new Date(ev.timestamp).toLocaleString() : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
        </div>
      </div>
      <DriverEnrollmentModal 
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        recommendedDrivers={data?.drivers?.filter(d => d.trainingStatus === 'Recommended' || d.trainingStatus === 'Poor') || []}
        preSelectedDriverId={preSelectedDriverId || undefined}
      />
    </DashboardLayout>
  );
};

export default DriverIntelligencePage;
