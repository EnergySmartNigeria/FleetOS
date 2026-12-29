import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import DispatchTransportOptimizerPanel from '@/components/DispatchTransportOptimizerPanel';
import MapPlayback from '@/components/MapPlayback';
import FuelConsumptionCalculatorCard from '@/components/FuelConsumptionCalculatorCard';

import { useAppDispatch, useAppSelector } from '@/store';
import { fetchFuelForecasts } from '@/store/slices/fuelForecastSlice';
import { fetchVehiclePlayback, fetchFleetSummary } from '@/store/slices/vehiclesSlice';
import { fetchTrips, fetchActiveTrips, fetchTripSummary, createTrip, updateTripStatus, deleteTrip, calculateTripFuelPlan } from '@/store/slices/tripManagementSlice';
import { updateTripStopStatus, type TripStop } from '@/services/tripService';
import api from '@/services/api';
import { fetchDriverScorecard } from '@/store/slices/odometerSlice';
import { format, subDays, startOfWeek, endOfWeek } from 'date-fns';





const TripManagementPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const { fleetSummary, playbackData, playbackLoading } = useAppSelector((state) => state.vehicles);
  const { trips, activeTrips, summary, fuelPlanResult, isCalculatingFuel, isLoading } = useAppSelector((state) => state.tripManagement);
  const { driverScorecard, isDriverScorecardLoading } = useAppSelector((state) => state.odometer);

  const [activeTab, setActiveTab] = useState<'active-trips' | 'completed-trips' | 'trip-scheduling' | 'trip-playbacks' | 'fuel-planning' | 'driver-performance' | 'dispatch-or'>('active-trips');
  const [benchmarkFuelPrice, setBenchmarkFuelPrice] = useState<number>(1350);

  useEffect(() => {
    let mounted = true;
    api.get('/client/fuel-prices/effective')
      .then((res: any) => {
        const p = Number(res?.data?.pricePerLitre);
        if (mounted && Number.isFinite(p) && p > 200) {
          setBenchmarkFuelPrice(p);
        }
      })
      .catch(() => {});
    return () => { mounted = false; };
  }, []);

  // Trip Logs Tab Filters
  const [completedSearch, setCompletedSearch] = useState('');
  const [completedVehicleFilter, setCompletedVehicleFilter] = useState<string>('All');
  const [completedDriverFilter, setCompletedDriverFilter] = useState<string>('All');
  const [completedStatusFilter, setCompletedStatusFilter] = useState<string>('All');
  const [completedDateRange, setCompletedDateRange] = useState<'all' | 'today' | '7d' | '30d' | 'custom'>('all');
  const [completedStartDate, setCompletedStartDate] = useState<string>('');
  const [completedEndDate, setCompletedEndDate] = useState<string>('');
  const [tripLogsViewMode, setTripLogsViewMode] = useState<'table' | 'cards'>('table');
  const [completedSortBy, setCompletedSortBy] = useState<'newest' | 'distance' | 'fuel' | 'duration'>('newest');

  // Playback Modal State for Active Tracking
  const [isPlaybackOpen, setIsPlaybackOpen] = useState(false);
  const [playbackTitle, setPlaybackTitle] = useState('');

  // Inline Playback State for the Playbacks Tab
  const [selectedTripForPlayback, setSelectedTripForPlayback] = useState<any | null>(null);
  const [playbackVehicleFilter, setPlaybackVehicleFilter] = useState<string>('All');
  const [expandedWeeks, setExpandedWeeks] = useState<Record<string, boolean>>({});
  const [expandedMonths, setExpandedMonths] = useState<Record<string, boolean>>({});

  const toggleWeek = (weekKey: string) => {
    setExpandedWeeks(prev => ({
      ...prev,
      [weekKey]: !prev[weekKey]
    }));
  };

  const toggleMonth = (monthKey: string) => {
    setExpandedMonths(prev => ({
      ...prev,
      [monthKey]: !prev[monthKey]
    }));
  };

  const getTripDisplayPlate = (trip: any) =>
    trip.plateNumber || trip.vehicle?.plateNumber || fleetSummary.find(v => v.vehicleId === trip.vehicleId)?.plateNumber || 'Fleet Vehicle';

  const getTripDisplayDriver = (trip: any) =>
    trip.driverName || trip.vehicle?.assignedDriver || fleetSummary.find(v => v.vehicleId === trip.vehicleId)?.assignedDriver || 'Unassigned';

  const handleDeleteTrip = async (tripId: string, tripLabel?: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (!window.confirm(`Are you sure you want to delete "${tripLabel || 'this trip'}"?`)) return;
    try {
      await dispatch(deleteTrip(tripId)).unwrap();
      if (selectedTripForPlayback?.id === tripId) {
        setSelectedTripForPlayback(null);
      }
      dispatch(fetchActiveTrips());
      dispatch(fetchTrips());
      dispatch(fetchTripSummary());
    } catch (err) {
      alert('Failed to delete trip: ' + String(err));
    }
  };

  const getTripDisplayName = (trip: any) => {
    if (trip.tripName) return trip.tripName;
    const startLoc = trip.startLocation && trip.startLocation !== 'Unknown Start' ? trip.startLocation.split(',')[0] : '';
    const endLoc = trip.endLocation && trip.endLocation !== 'Unknown Destination' ? trip.endLocation.split(',')[0] : '';
    if (startLoc && endLoc) return `${startLoc} → ${endLoc}`;
    if (endLoc) return `Trip to ${endLoc}`;
    if (startLoc) return `Trip from ${startLoc}`;
    return 'Fleet Journey';
  };

  const getDepartureVariance = (trip: any) => {
    if (!trip?.scheduledStartTime || !trip?.startTime) return null;
    const schedMs = new Date(trip.scheduledStartTime).getTime();
    const actualMs = new Date(trip.startTime).getTime();
    if (isNaN(schedMs) || isNaN(actualMs)) return null;
    const diffMins = Math.round((actualMs - schedMs) / 60000);
    if (Math.abs(diffMins) <= 5) {
      return { label: 'Left On Time', badgeClass: 'bg-green-100 text-green-700', diffMins };
    }
    if (diffMins > 5) {
      const hrs = Math.floor(diffMins / 60);
      const mins = diffMins % 60;
      const text = hrs > 0 ? `${hrs}h ${mins}m Late` : `${diffMins}m Late`;
      return { label: `Left ${text}`, badgeClass: 'bg-red-100 text-red-700', diffMins };
    }
    const earlyMins = Math.abs(diffMins);
    const hrs = Math.floor(earlyMins / 60);
    const mins = earlyMins % 60;
    const text = hrs > 0 ? `${hrs}h ${mins}m Early` : `${earlyMins}m Early`;
    return { label: `Left ${text}`, badgeClass: 'bg-blue-100 text-blue-700', diffMins };
  };

  const formatDurationMins = (totalMinutes: number) => {
    const mins = Math.max(0, Math.round(totalMinutes));
    const d = Math.floor(mins / 1440);
    const h = Math.floor((mins % 1440) / 60);
    const m = mins % 60;
    if (d > 0) return h > 0 ? `${d}d ${h}h ${m}m` : `${d}d ${m}m`;
    if (h > 0) return m > 0 ? `${h}h ${m}m` : `${h}h`;
    return `${m}m`;
  };

  const formatTripCode = (trip: any) => {
    const startRaw = trip?.startTime || trip?.scheduledStartTime || trip?.createdAt;
    const endRaw = trip?.endTime;
    const startDate = startRaw ? new Date(startRaw) : null;
    const endDate = endRaw ? new Date(endRaw) : null;
    const validStart = startDate && !isNaN(startDate.getTime());
    const validEnd = endDate && !isNaN(endDate.getTime());
    if (!validStart) return trip?.id?.slice(0, 8) || 'N/A';
    const datePart = format(startDate, 'yyyyMMdd');
    const startPart = format(startDate, 'HHmm');
    const endPart = validEnd ? format(endDate, 'HHmm') : '0000';
    return `${datePart}${startPart}${endPart}`;
  };

  const getTripDurationMins = (trip: any) => {
    if (!trip?.startTime || !trip?.endTime) return 0;
    const diff = (new Date(trip.endTime).getTime() - new Date(trip.startTime).getTime()) / 60000;
    return isNaN(diff) || diff < 0 ? 0 : diff;
  };

  const completedFilterDrivers = React.useMemo(() => {
    const set = new Set<string>();
    trips.forEach(t => {
      const name = getTripDisplayDriver(t);
      if (name) set.add(name);
    });
    return Array.from(set).sort();
  }, [trips, fleetSummary]);

  const filteredCompletedTrips = React.useMemo(() => {
    const q = completedSearch.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const thirtyDaysAgo = now.getTime() - 30 * 24 * 60 * 60 * 1000;
    const customStartMs = completedStartDate ? new Date(`${completedStartDate}T00:00:00`).getTime() : null;
    const customEndMs = completedEndDate ? new Date(`${completedEndDate}T23:59:59`).getTime() : null;

    return [...trips]
      .filter(t => {
        if (completedStatusFilter !== 'All' && t.status !== completedStatusFilter) {
          return false;
        }
        if (completedVehicleFilter !== 'All' && t.vehicleId !== completedVehicleFilter && getTripDisplayPlate(t) !== completedVehicleFilter) {
          return false;
        }
        if (completedDriverFilter !== 'All' && getTripDisplayDriver(t) !== completedDriverFilter) {
          return false;
        }
        if (completedDateRange !== 'all') {
          const rawDate = t.startTime || t.endTime || t.scheduledStartTime || t.createdAt;
          const ts = rawDate ? new Date(rawDate).getTime() : 0;
          if (!ts || Number.isNaN(ts)) return false;
          if (completedDateRange === 'today' && ts < startOfToday) return false;
          if (completedDateRange === '7d' && ts < sevenDaysAgo) return false;
          if (completedDateRange === '30d' && ts < thirtyDaysAgo) return false;
          if (completedDateRange === 'custom') {
            if (customStartMs != null && ts < customStartMs) return false;
            if (customEndMs != null && ts > customEndMs) return false;
          }
        }
        if (q) {
          const hay = [
            formatTripCode(t),
            getTripDisplayName(t),
            getTripDisplayPlate(t),
            getTripDisplayDriver(t),
            t.startLocation || '',
            t.endLocation || '',
            t.status || '',
            t.id || '',
          ].join(' ').toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (completedSortBy === 'distance') return (Number(b.distance) || 0) - (Number(a.distance) || 0);
        if (completedSortBy === 'fuel') return (Number(b.fuelConsumption) || 0) - (Number(a.fuelConsumption) || 0);
        if (completedSortBy === 'duration') return getTripDurationMins(b) - getTripDurationMins(a);
        const dateA = a.endTime ? new Date(a.endTime).getTime() : (a.startTime ? new Date(a.startTime).getTime() : 0);
        const dateB = b.endTime ? new Date(b.endTime).getTime() : (b.startTime ? new Date(b.startTime).getTime() : 0);
        return dateB - dateA;
      });
  }, [
    trips,
    completedSearch,
    completedVehicleFilter,
    completedDriverFilter,
    completedStatusFilter,
    completedDateRange,
    completedStartDate,
    completedEndDate,
    completedSortBy,
    fleetSummary,
  ]);

  const completedTripsMetrics = React.useMemo(() => {
    const count = filteredCompletedTrips.length;
    const totalDist = filteredCompletedTrips.reduce((s, t) => s + (Number(t.distance) || 0), 0);
    const totalFuel = filteredCompletedTrips.reduce((s, t) => s + (Number(t.fuelConsumption) || 0), 0);
    const totalCost = filteredCompletedTrips.reduce((s, t) => {
      const est = Number(t.estimatedCost || 0);
      const fuel = Number(t.fuelConsumption || 0);
      return s + (est > 0 ? est : fuel * benchmarkFuelPrice);
    }, 0);
    const totalMins = filteredCompletedTrips.reduce((s, t) => s + getTripDurationMins(t), 0);
    const avgEff = totalFuel > 0 ? totalDist / totalFuel : 0;
    return {
      count,
      totalDist: Math.round(totalDist * 10) / 10,
      totalFuel: Math.round(totalFuel * 10) / 10,
      totalCost: Math.round(totalCost),
      avgDurationMins: count > 0 ? Math.round(totalMins / count) : 0,
      avgEff: Math.round(avgEff * 10) / 10,
    };
  }, [filteredCompletedTrips, benchmarkFuelPrice]);

  const handleExportCompletedCsv = () => {
    if (filteredCompletedTrips.length === 0) return;
    const headers = [
      'Trip ID', 'Trip Name', 'Vehicle Plate', 'Driver', 'Start Location', 'End Location',
      'Scheduled Start', 'Actual Departure', 'Arrival Time', 'Duration (mins)',
      'Distance (km)', 'Planned Distance (km)', 'Start Odometer (km)', 'End Odometer (km)',
      'Fuel Used (L)', 'Efficiency (km/L)', 'Est. Cost (NGN)', 'Avg Speed (km/h)', 'Max Speed (km/h)', 'Idling (mins)'
    ];
    const escapeCsv = (val: any) => `"${String(val ?? '').replace(/"/g, '""')}"`;
    const rows = filteredCompletedTrips.map(t => {
      const dist = Number(t.distance) || 0;
      const fuel = Number(t.fuelConsumption) || 0;
      const eff = fuel > 0 ? (dist / fuel).toFixed(1) : (t.fuelEfficiency ? (100 / Number(t.fuelEfficiency)).toFixed(1) : '0');
      const cost = Number(t.estimatedCost) > 0 ? Math.round(Number(t.estimatedCost)) : Math.round(fuel * benchmarkFuelPrice);
      return [
        formatTripCode(t),
        getTripDisplayName(t),
        getTripDisplayPlate(t),
        getTripDisplayDriver(t),
        t.startLocation || '',
        t.endLocation || '',
        t.scheduledStartTime ? format(new Date(t.scheduledStartTime), 'yyyy-MM-dd HH:mm') : '',
        t.startTime ? format(new Date(t.startTime), 'yyyy-MM-dd HH:mm') : '',
        t.endTime ? format(new Date(t.endTime), 'yyyy-MM-dd HH:mm') : '',
        Math.round(getTripDurationMins(t)),
        dist.toFixed(1),
        t.plannedDistance ? Number(t.plannedDistance).toFixed(1) : '',
        t.startMileage ? Number(t.startMileage).toFixed(1) : '',
        t.endMileage ? Number(t.endMileage).toFixed(1) : '',
        fuel.toFixed(1),
        eff,
        cost,
        t.avgSpeed ? Math.round(Number(t.avgSpeed)) : '',
        t.maxSpeed ? Math.round(Number(t.maxSpeed)) : '',
        t.idlingDuration ? Math.round(Number(t.idlingDuration)) : 0,
      ].map(escapeCsv).join(',');
    });
    const csv = [headers.map(escapeCsv).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `fleetos-trip-logs-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const groupedHistory = React.useMemo(() => {
    const completedTrips = [...trips]
      .filter(t => t.status === 'completed')
      .filter(t => playbackVehicleFilter === 'All' || t.vehicleId === playbackVehicleFilter || getTripDisplayPlate(t) === playbackVehicleFilter)
      .sort((a, b) => {
        const dateA = a.startTime ? new Date(a.startTime).getTime() : 0;
        const dateB = b.startTime ? new Date(b.startTime).getTime() : 0;
        return dateB - dateA;
      });

    const monthGroups: { [key: string]: { [key: string]: typeof trips } } = {};

    completedTrips.forEach(trip => {
      const date = trip.startTime ? new Date(trip.startTime) : new Date();
      const monthKey = format(date, 'MMMM yyyy');

      const start = startOfWeek(date, { weekStartsOn: 1 });
      const end = endOfWeek(date, { weekStartsOn: 1 });
      // Determine week of the month (approximate or just formatted range)
      const weekKey = `Week: ${format(start, 'MMM d')} — ${format(end, 'MMM d')}`;

      if (!monthGroups[monthKey]) monthGroups[monthKey] = {};
      if (!monthGroups[monthKey][weekKey]) monthGroups[monthKey][weekKey] = [];
      monthGroups[monthKey][weekKey].push(trip);
    });

    return Object.entries(monthGroups).map(([month, weeks]) => ({
      month,
      weeks: Object.entries(weeks).map(([week, items]) => ({ week, items }))
    }));
  }, [trips, playbackVehicleFilter, fleetSummary]);

  // Auto-expand the most recent month and week when trip history loads
  useEffect(() => {
    if (groupedHistory.length > 0) {
      const firstMonth = groupedHistory[0].month;
      const firstWeek = groupedHistory[0].weeks[0]?.week;
      setExpandedMonths(prev => (Object.keys(prev).length === 0 ? { [firstMonth]: true } : prev));
      if (firstWeek) {
        setExpandedWeeks(prev => (Object.keys(prev).length === 0 ? { [firstWeek]: true } : prev));
      }
    }
  }, [groupedHistory]);

  useEffect(() => {
    dispatch(fetchFuelForecasts());
    dispatch(fetchFleetSummary());
    dispatch(fetchTripSummary());
    dispatch(fetchActiveTrips());
    dispatch(fetchTrips());
    dispatch(fetchDriverScorecard());

    // Poll active trips & summary every 30 seconds for live progress bar updates
    const interval = setInterval(() => {
      dispatch(fetchActiveTrips());
      dispatch(fetchTripSummary());
    }, 30000);
    return () => clearInterval(interval);
  }, [dispatch]);

  const analyticsStats = React.useMemo(() => {
    const completedTrips = trips.filter(t => t.status === 'completed');
    const totalDistance = completedTrips.reduce((sum, t) => sum + (Number(t.distance) || 0), 0);
    const totalFuel = completedTrips.reduce((sum, t) => sum + (Number(t.fuelConsumption) || 0), 0);
    const avgEfficiency = totalFuel > 0 ? (totalDistance / totalFuel) : 0;

    // Evaluate real on-time / operational adherence across completed trips
    let scoreSum = 0;
    for (const t of completedTrips) {
      let s = 100;
      const idleMins = Number((t as any).idlingDuration || 0);
      if (idleMins > 0) s -= Math.min(25, Math.round((idleMins / 5) * 2));
      if (t.scheduledStartTime && t.startTime) {
        const delayMins = (new Date(t.startTime).getTime() - new Date(t.scheduledStartTime).getTime()) / 60000;
        if (delayMins > 15) s -= Math.min(25, Math.round((delayMins - 15) / 3));
      }
      if (t.eta && t.endTime && new Date(t.endTime) > new Date(t.eta)) {
        const lateMins = (new Date(t.endTime).getTime() - new Date(t.eta).getTime()) / 60000;
        if (lateMins > 10) s -= Math.min(20, Math.round(lateMins / 3));
      }
      scoreSum += Math.max(40, Math.min(100, s));
    }
    const computedOptRate = completedTrips.length > 0 ? Math.round(scoreSum / completedTrips.length) : 0;
    const onTimeRate = summary?.routeOptimizationScore ?? computedOptRate;

    return {
      totalTrips: trips.length,
      totalDistance: Math.round(totalDistance * 10) / 10,
      avgEfficiency: Math.round(avgEfficiency * 10) / 10,
      onTimeRate,
      fuelSaved: Math.round(totalDistance * 0.05), // Estimated based on 5% optimization
      costSavings: Math.round(totalDistance * 0.05 * benchmarkFuelPrice),
      recentHistory: completedTrips.slice(0, 5)
    };
  }, [trips, summary, benchmarkFuelPrice]);

  const authUser = useAppSelector((state) => state.auth.user) as any;
  const companyBaseSpeedLimit: number = Number(
    authUser?.companyPreferences?.baseSpeedLimit ||
    authUser?.companyPreferences?.onboarding?.baseSpeedLimit ||
    100
  );

  const [tripForm, setTripForm] = useState({
    title: '',
    startLocation: '',
    endLocation: '',
    scheduledStart: '',
    assignedVehicle: '',
    assignedDriver: '',
    useBaseSpeedLimit: true,
    speedLimit: String(companyBaseSpeedLimit),
  });

  const selectedVehicleObj = React.useMemo(
    () => (fleetSummary || []).find((v: any) => v.id === tripForm.assignedVehicle) || null,
    [fleetSummary, tripForm.assignedVehicle]
  );
  const selectedVehicleSpeedLimit = Number((selectedVehicleObj as any)?.speedLimit || 0);
  const resolvedBaseSpeedLimit = selectedVehicleSpeedLimit >= 20 ? selectedVehicleSpeedLimit : companyBaseSpeedLimit;
  const baseSpeedSourceLabel =
    selectedVehicleSpeedLimit >= 20
      ? `Vehicle limit (${selectedVehicleSpeedLimit} km/h)`
      : `Company base limit (${companyBaseSpeedLimit} km/h)`;

  const [tripStops, setTripStops] = useState<Array<{
    location: string;
    type: 'dropoff' | 'pickup' | 'fuel' | 'checkpoint';
    plannedDwellMins: string;
    notes: string;
  }>>([]);
  const [busyStopKey, setBusyStopKey] = useState<string | null>(null);

  const handleAddStop = () => {
    setTripStops(prev => [...prev, { location: '', type: 'dropoff', plannedDwellMins: '15', notes: '' }]);
  };

  const handleUpdateStopField = (index: number, field: 'location' | 'type' | 'plannedDwellMins' | 'notes', value: string) => {
    setTripStops(prev => prev.map((s, i) => (i === index ? { ...s, [field]: value } : s)));
  };

  const handleRemoveStop = (index: number) => {
    setTripStops(prev => prev.filter((_, i) => i !== index));
  };

  const handleMoveStop = (index: number, dir: -1 | 1) => {
    const next = index + dir;
    if (next < 0 || next >= tripStops.length) return;
    setTripStops(prev => {
      const copy = [...prev];
      const temp = copy[index];
      copy[index] = copy[next]!;
      copy[next] = temp!;
      return copy;
    });
  };

  const handleStopStatusChange = async (tripId: string, stopId: string, status: 'pending' | 'arrived' | 'completed' | 'skipped') => {
    setBusyStopKey(`${tripId}:${stopId}`);
    try {
      await updateTripStopStatus(tripId, stopId, status);
      dispatch(fetchActiveTrips());
      dispatch(fetchTrips());
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to update stop status');
    } finally {
      setBusyStopKey(null);
    }
  };

  // Available vehicles and drivers from live fleet
  const availableVehicles = fleetSummary.map(v => {
    const pct = v.remainingFuelPercentage ?? v.fuelLevel ?? 0;
    const consumption = v.currentFuelConsumption;
    const rateText = consumption && consumption > 0 ? ` • 🔥 ${consumption.toFixed(1)} ${v.currentConsumptionMethod || 'L/h'}` : '';
    return {
      id: v.vehicleId,
      plate: v.plateNumber,
      type: `${v.make} ${v.model}`,
      fuelLevel: `${pct}%${rateText}`,
      status: 'Available'
    };
  });

  const driverNameSet = new Set<string>([
    ...(driverScorecard?.map((d) => d.name).filter(Boolean) || []),
    ...fleetSummary.map((v) => v.assignedDriver).filter((n): n is string => Boolean(n)),
    ...trips.map((t) => t.driverName).filter((n): n is string => Boolean(n) && n !== 'Unassigned'),
  ]);

  const availableDrivers = Array.from(driverNameSet).map((name, idx) => {
    const driverStats = driverScorecard?.find(d => d.name === name);
    const tripCount = trips.filter(t => t.driverName === name).length;
    return {
      id: (idx + 1).toString(),
      name,
      rating: driverStats ? Number((driverStats.score / 20).toFixed(1)) : 0,
      trips: tripCount,
      status: 'Available'
    };
  });

  // Route planning form state and saved routes (reserved for future use)

  // Fuel planning form state
  const fuelPlanningTopRef = React.useRef<HTMLDivElement>(null);
  const [fuelPlanningMode, setFuelPlanningMode] = useState<'simple' | 'advanced'>('advanced');
  const [showFuelStations, setShowFuelStations] = useState(true);
  const [fuelPlanningError, setFuelPlanningError] = useState<string | null>(null);
  const [fuelPlanningForm, setFuelPlanningForm] = useState({
    fromLocation: '',
    toLocation: '',
    vehicle: '',
    departureTime: '',
    cargoWeight: '0',
    currentTankLevel: '50',
    includeReturn: false,
    safetyBuffer: '15',
  });

  const handleCalculateFuel = async () => {
    if (!fuelPlanningForm.fromLocation.trim() || !fuelPlanningForm.toLocation.trim() || !fuelPlanningForm.vehicle) {
      setFuelPlanningError('Please fill in From Location, To Location, and select a Vehicle.');
      return;
    }

    setFuelPlanningError(null);
    try {
      await dispatch(calculateTripFuelPlan({
        fromLocation: fuelPlanningForm.fromLocation.trim(),
        toLocation: fuelPlanningForm.toLocation.trim(),
        vehicle: fuelPlanningForm.vehicle,
        departureTime: fuelPlanningMode === 'advanced' ? fuelPlanningForm.departureTime : '',
        cargoWeight: fuelPlanningMode === 'advanced' ? (Number(fuelPlanningForm.cargoWeight) || 0) : 0,
        currentTankLevel: fuelPlanningMode === 'advanced' ? (Number(fuelPlanningForm.currentTankLevel) || 0) : 50,
        includeReturn: fuelPlanningForm.includeReturn,
        safetyBuffer: fuelPlanningMode === 'advanced' ? (Number(fuelPlanningForm.safetyBuffer) || 15) : 15,
      })).unwrap();
    } catch (err) {
      setFuelPlanningError('Failed to calculate fuel plan: ' + String(err));
    }
  };

  const handleAnalyzePopularRoute = async (from: string, to: string) => {
    const selectedPlate = fuelPlanningForm.vehicle || availableVehicles[0]?.plate || '';
    const matched = fleetSummary.find((v) => v.plateNumber === selectedPlate);
    const liveTank = matched?.remainingFuel ?? matched?.fuelLevel;
    const nextTank =
      !fuelPlanningForm.vehicle && liveTank != null
        ? String(Math.round(Number(liveTank)))
        : fuelPlanningForm.currentTankLevel;

    setFuelPlanningForm((prev) => ({
      ...prev,
      fromLocation: from,
      toLocation: to,
      vehicle: selectedPlate,
      currentTankLevel: nextTank,
    }));

    fuelPlanningTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    if (!selectedPlate) {
      setFuelPlanningError('Please select a Vehicle to analyze this route.');
      return;
    }

    setFuelPlanningError(null);
    try {
      await dispatch(calculateTripFuelPlan({
        fromLocation: from,
        toLocation: to,
        vehicle: selectedPlate,
        departureTime: fuelPlanningMode === 'advanced' ? fuelPlanningForm.departureTime : '',
        cargoWeight: fuelPlanningMode === 'advanced' ? (Number(fuelPlanningForm.cargoWeight) || 0) : 0,
        currentTankLevel: fuelPlanningMode === 'advanced' ? (Number(nextTank) || 0) : 50,
        includeReturn: fuelPlanningForm.includeReturn,
        safetyBuffer: fuelPlanningMode === 'advanced' ? (Number(fuelPlanningForm.safetyBuffer) || 15) : 15,
      })).unwrap();
    } catch (err) {
      setFuelPlanningError('Failed to calculate fuel plan: ' + String(err));
    }
  };



  const stats = [
    {
      label: 'Active Trips',
      value: (summary?.activeTrips ?? activeTrips.length ?? 0).toString(),
      change: `${summary?.scheduledToday ?? 0} scheduled today • ${summary?.scheduledUpcoming ?? 0} upcoming`,
      changeType: 'info',
      icon: (
        <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      ),
      bgColor: 'bg-green-50',
    },
    {
      label: 'Completed Today',
      value: (summary?.completedToday || 0).toString(),
      change: `${trips.filter(t => t.status === 'completed').length} total completed journeys`,
      changeType: 'info',
      icon: (
        <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
      bgColor: 'bg-blue-50',
    },
    {
      label: 'Efficiency',
      value: `${summary?.averageFuelEfficiency || 0}%`,
      change: analyticsStats.avgEfficiency > 0 ? `${analyticsStats.avgEfficiency} km/L fleet average` : 'Consumption optimization',
      changeType: 'positive',
      icon: (
        <svg className="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
        </svg>
      ),
      bgColor: 'bg-orange-50',
    },
    {
      label: 'Optimization',
      value: `${summary?.routeOptimizationScore ?? analyticsStats.onTimeRate ?? 0}%`,
      change: 'Route & schedule efficiency',
      changeType: 'positive',
      icon: (
        <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 11c0 3.517-1.009 6.799-2.753 9.571m-3.44-2.04l.054-.09A10.003 10.003 0 0012 11V5a2 2 0 10-4 0v2m4 4a2 2 0 104 0v-2.5a.5.5 0 01.8-.4l.9.7c.3.2.7.2 1.1 0l.9-.7a.5.5 0 01.8.4V11a10.003 10.003 0 00-6.133 9.441" />
        </svg>
      ),
      bgColor: 'bg-purple-50',
    },
  ];

  const handleScheduleTrip = async () => {
    if (!tripForm.assignedVehicle || !tripForm.scheduledStart) {
      alert('Please select a vehicle and start time.');
      return;
    }
    try {
      const validStops = tripStops
        .filter(s => s.location.trim().length > 0)
        .map(s => ({
          location: s.location.trim(),
          type: s.type,
          plannedDwellMins: Math.max(0, Number(s.plannedDwellMins) || 15),
          ...(s.notes.trim() ? { notes: s.notes.trim() } : {}),
        }));

      const effectiveTripSpeedLimit = tripForm.useBaseSpeedLimit
        ? resolvedBaseSpeedLimit
        : Number(tripForm.speedLimit);

      await dispatch(createTrip({
        tripName: tripForm.title || `Trip to ${tripForm.endLocation}`,
        vehicleId: tripForm.assignedVehicle,
        startTime: new Date(tripForm.scheduledStart).toISOString(),
        startLocation: tripForm.startLocation,
        endLocation: tripForm.endLocation,
        ...(tripForm.assignedDriver.trim() ? { driverName: tripForm.assignedDriver.trim() } : {}),
        ...(effectiveTripSpeedLimit > 0 ? { maxSpeed: effectiveTripSpeedLimit } : {}),
        ...(validStops.length > 0 ? { stops: validStops } : {}),
      })).unwrap();
      alert(validStops.length > 0 ? `Multi-stop trip (${validStops.length} intermediate stop${validStops.length > 1 ? 's' : ''}) scheduled successfully!` : 'Trip scheduled successfully!');
      setTripForm({
        title: '',
        startLocation: '',
        endLocation: '',
        scheduledStart: '',
        assignedVehicle: '',
        assignedDriver: '',
        useBaseSpeedLimit: true,
        speedLimit: String(companyBaseSpeedLimit),
      });
      setTripStops([]);
      dispatch(fetchTrips());
      dispatch(fetchTripSummary());
    } catch (err) {
      alert('Failed to schedule trip: ' + err);
    }
  };

  return (
    <DashboardLayout>
      <>
        <PageHeader />

        <main className='flex-1 overflow-auto py-6 px-10 bg-gray-50'>
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-2xl font-bold text-gray-900">Trip Management</h2>
                <p className="text-sm text-gray-600 mt-1">Plan, track, and optimize your fleet operations</p>
              </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {stats.map((stat, index) => (
                <div key={index} className={`${stat.bgColor} rounded-lg p-6 border border-gray-200`}>
                  <div className="flex items-center justify-between mb-4">
                    <div className={`w-10 h-10 ${stat.bgColor} rounded-lg flex items-center justify-center`}>
                      {stat.icon}
                    </div>
                  </div>
                  <h3 className="text-sm font-medium text-gray-600 mb-2">{stat.label}</h3>
                  <p className="text-2xl font-bold text-gray-900 mb-1">{stat.value}</p>
                  <p className={`text-xs ${stat.changeType === 'positive' ? 'text-green-600' : 'text-blue-600'}`}>
                    {stat.change}
                  </p>
                </div>
              ))}
            </div>

            {/* Tabs */}
            <div className="bg-white rounded-lg shadow-sm">
              <div className="border-b border-gray-200 overflow-x-auto">
                <div className="flex gap-8 px-6 whitespace-nowrap">
                  <button
                    onClick={() => setActiveTab('active-trips')}
                    className={`py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'active-trips'
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-600 hover:text-gray-900'
                      }`}
                  >
                    Active Trips
                  </button>
                  <button
                    onClick={() => setActiveTab('completed-trips')}
                    className={`py-4 text-sm font-medium border-b-2 transition-colors flex items-center gap-2 ${activeTab === 'completed-trips'
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-600 hover:text-gray-900'
                      }`}
                  >
                    <span>Trip Logs</span>
                    <span className={`px-2 py-0.5 text-[11px] font-bold rounded-full ${activeTab === 'completed-trips' ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-600'}`}>
                      {trips.length}
                    </span>
                  </button>
                  <button
                    onClick={() => setActiveTab('trip-scheduling')}
                    className={`py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'trip-scheduling'
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-600 hover:text-gray-900'
                      }`}
                  >
                    Trip Scheduling
                  </button>
                  <button
                    onClick={() => setActiveTab('trip-playbacks')}
                    className={`py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'trip-playbacks'
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-600 hover:text-gray-900'
                      }`}
                  >
                    Trip Playbacks
                  </button>
                  <button
                    onClick={() => setActiveTab('fuel-planning')}
                    className={`py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'fuel-planning'
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-600 hover:text-gray-900'
                      }`}
                  >
                    Fuel Planning
                  </button>
                  <button
                    onClick={() => setActiveTab('driver-performance')}
                    className={`py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'driver-performance'
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-600 hover:text-gray-900'
                      }`}
                  >
                    Driver Performance
                  </button>
                  <button
                    onClick={() => setActiveTab('dispatch-or')}
                    className={`py-4 text-sm font-medium border-b-2 transition-colors ${activeTab === 'dispatch-or'
                      ? 'border-orange-500 text-orange-600'
                      : 'border-transparent text-gray-600 hover:text-gray-900'
                      }`}
                  >
                    Dispatch &amp; Transport OR
                  </button>
                </div>
              </div>

              {/* Active Trips Tab */}
              {activeTab === 'active-trips' && (
                <div className="p-6">
                  {activeTrips.length === 0 && !isLoading && (
                    <div className="p-12 text-center bg-gray-50 rounded-xl border border-dashed border-gray-300">
                      <p className="text-gray-500 italic">No active trips currently in transit.</p>
                    </div>
                  )}
                  {activeTrips.map((trip) => (
                    <div key={trip.id} className="bg-white border border-gray-200 rounded-lg p-6 mb-6">
                      <div className="flex items-start justify-between mb-6">
                        <div className="flex items-start gap-3">
                          <div className="w-3 h-3 bg-green-500 rounded-full mt-1.5 animate-pulse"></div>
                          <div>
                            <h3 className="text-lg font-semibold text-gray-900 mb-1">{trip.tripName}</h3>
                            <p className="text-sm text-gray-600 truncate max-w-md font-mono">{formatTripCode(trip)} • <span className="font-sans">{trip.plateNumber} • {trip.driverName}</span></p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          {(trip as any).awaitingMovement ? (
                            <span className="px-3.5 py-2 bg-amber-100 text-amber-800 border border-amber-300 text-xs font-bold rounded-lg flex items-center gap-2 shadow-sm">
                              <span className="w-2 h-2 rounded-full bg-amber-500 animate-ping" />
                              Dispatched • Waiting for Driver to Move
                            </span>
                          ) : (
                            <button className="px-4 py-2 bg-green-500 text-white text-sm font-medium rounded-lg hover:bg-green-600 transition-colors flex items-center gap-2 shadow-sm">
                              Active (In Transit)
                            </button>
                          )}
                          <button
                            onClick={() => {
                              if (trip.vehicleId) {
                                dispatch(fetchVehiclePlayback({
                                  id: trip.vehicleId,
                                  startTime: format(subDays(new Date(), 1), 'yyyy-MM-dd HH:mm:ss'),
                                  endTime: format(new Date(), 'yyyy-MM-dd HH:mm:ss')
                                }));
                                setPlaybackTitle(`${trip.tripName} - ${trip.plateNumber}`);
                                setIsPlaybackOpen(true);
                              } else {
                                alert('Vehicle not found in live fleet tracking.');
                              }
                            }}
                            className="px-4 py-2 bg-white border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors"
                          >
                            Track Live
                          </button>
                          <button
                            onClick={(e) => handleDeleteTrip(trip.id, getTripDisplayName(trip), e)}
                            title="Delete Trip"
                            className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 border border-gray-200 rounded-lg transition-colors"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-6 mb-6">
                        <div>
                          <div className="flex items-start gap-2 mb-3">
                            <svg className="w-5 h-5 text-green-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                            <div>
                              <p className="text-xs text-gray-500">From:</p>
                              <p className="text-sm font-medium text-gray-900">{trip.startLocation || 'N/A'}</p>
                            </div>
                          </div>
                          <div className="flex items-start gap-2 mb-3">
                            <svg className="w-5 h-5 text-red-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                            <div>
                              <p className="text-xs text-gray-500">To:</p>
                              <p className="text-sm font-medium text-gray-900">{trip.endLocation || 'N/A'}</p>
                            </div>
                          </div>
                          {Array.isArray((trip as any).stops) && (trip as any).stops.length > 0 && (
                            <div className="mt-3 p-3 rounded-lg bg-orange-50/60 border border-orange-100 space-y-2">
                              <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-orange-900">
                                  Intermediate Stops ({(trip as any).stops.filter((s: TripStop) => s.status === 'completed' || s.status === 'arrived').length}/{(trip as any).stops.length})
                                </span>
                                <span className="text-[10px] text-orange-700 font-medium">GPS auto-arrival active (300m)</span>
                              </div>
                              <div className="space-y-1.5">
                                {(trip as any).stops.map((stop: TripStop) => {
                                  const isBusy = busyStopKey === `${trip.id}:${stop.id}`;
                                  return (
                                    <div key={stop.id} className="flex items-center justify-between gap-2 bg-white px-2.5 py-2 rounded-md border border-gray-200 text-xs">
                                      <div className="min-w-0">
                                        <div className="font-semibold text-gray-900 truncate">
                                          #{stop.order} · {stop.location}
                                          <span className="ml-1.5 text-[10px] font-medium uppercase px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">{stop.type}</span>
                                        </div>
                                        <div className="text-[11px] text-gray-500 flex flex-wrap gap-2">
                                          {stop.legDistanceKm != null && <span>{stop.legDistanceKm} km</span>}
                                          {stop.eta && <span>ETA {format(new Date(stop.eta), 'p')}</span>}
                                          {stop.autoDetected && <span className="text-emerald-700 font-semibold">GPS Auto-Arrived</span>}
                                          {stop.notes && <span className="truncate">· {stop.notes}</span>}
                                        </div>
                                      </div>
                                      <div className="flex items-center gap-1 shrink-0">
                                        <select
                                          disabled={isBusy}
                                          value={stop.status}
                                          onChange={(e) => handleStopStatusChange(trip.id, stop.id, e.target.value as any)}
                                          className={`text-[11px] font-semibold px-2 py-1 rounded border ${
                                            stop.status === 'completed'
                                              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                              : stop.status === 'arrived'
                                                ? 'bg-blue-50 border-blue-200 text-blue-800'
                                                : stop.status === 'skipped'
                                                  ? 'bg-gray-100 border-gray-200 text-gray-600'
                                                  : 'bg-amber-50 border-amber-200 text-amber-800'
                                          }`}
                                        >
                                          <option value="pending">Pending</option>
                                          <option value="arrived">Arrived</option>
                                          <option value="completed">Completed</option>
                                          <option value="skipped">Skipped</option>
                                        </select>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          )}
                        </div>
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <span className="text-xs text-gray-500">Trip Progress</span>
                            <span className="text-xs font-bold text-gray-900">{trip.progressPercent || 0}%</span>
                          </div>
                          <div className="w-full bg-gray-100 rounded-full h-2 mb-4">
                            <div
                              className="bg-green-500 h-2 rounded-full transition-all duration-1000"
                              style={{ width: `${trip.progressPercent || 0}%` }}
                            ></div>
                          </div>
                          <div className="flex justify-between text-[10px] text-gray-500 font-bold uppercase tracking-widest">
                            <span>{trip.distance || 0} KM covered</span>
                            <span>{trip.plannedDistance || 0} KM total</span>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-6 gap-4 p-4 bg-gray-50 rounded-xl border border-gray-100">
                        <div className="text-center border-r border-gray-200">
                          <p className="text-[10px] font-black text-gray-400 uppercase tracking-tighter mb-1">Scheduled</p>
                          <p className="text-xs font-bold text-gray-900">
                            {trip.scheduledStartTime
                              ? format(new Date(trip.scheduledStartTime), 'MMM d, p')
                              : (trip.startTime ? format(new Date(trip.startTime), 'MMM d, p') : 'N/A')}
                          </p>
                        </div>
                        <div className="text-center border-r border-gray-200">
                          <p className="text-[10px] font-black text-gray-400 uppercase tracking-tighter mb-1">Actually Left</p>
                          {(trip as any).awaitingMovement ? (
                            <div>
                              <p className="text-xs font-bold text-amber-700">Has Not Moved Yet</p>
                              <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-amber-100 text-amber-800">
                                Awaiting GPS Movement
                              </span>
                            </div>
                          ) : (
                            <>
                              <p className="text-xs font-bold text-gray-900">{trip.startTime ? format(new Date(trip.startTime), 'MMM d, p') : 'N/A'}</p>
                              {(() => {
                                const v = getDepartureVariance(trip);
                                return v ? (
                                  <span className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase ${v.badgeClass}`}>
                                    {v.label}
                                  </span>
                                ) : null;
                              })()}
                            </>
                          )}
                        </div>
                        <div className="text-center border-r border-gray-200">
                          <p className="text-[10px] font-black text-gray-400 uppercase tracking-tighter mb-1">Speed / Limit</p>
                          <p className={`text-xs font-bold ${(trip as any).isOverspeeding ? 'text-red-600' : 'text-gray-900'}`}>
                            {(trip as any).currentSpeed ?? 0} km/h
                            {(trip as any).maxSpeed ? ` / ${(trip as any).maxSpeed} km/h` : ''}
                          </p>
                          {(trip as any).isOverspeeding ? (
                            <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-red-100 text-red-700 animate-pulse">
                              Overspeeding ({(trip as any).peakSpeed || (trip as any).currentSpeed} km/h)
                            </span>
                          ) : (trip as any).maxSpeed ? (
                            <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] font-black uppercase bg-green-100 text-green-700">
                              Within Limit
                            </span>
                          ) : null}
                        </div>
                        <div className="text-center border-r border-gray-200">
                          <p className="text-[10px] font-black text-gray-400 uppercase tracking-tighter mb-1">ETA</p>
                          <p className="text-xs font-bold text-gray-900">{trip.eta ? format(new Date(trip.eta), 'MMM d, p') : 'N/A'}</p>
                        </div>
                        <div className="text-center border-r border-gray-200">
                          <p className="text-[10px] font-black text-gray-400 uppercase tracking-tighter mb-1">Fuel Used</p>
                          <p className="text-xs font-bold text-gray-900">{trip.fuelConsumption || 0}L</p>
                        </div>
                        <div className="text-center">
                          <p className="text-[10px] font-black text-gray-400 uppercase tracking-tighter mb-1">Est. Cost</p>
                          <p className="text-xs font-bold text-gray-900">₦{(trip.estimatedCost || 0).toLocaleString()}</p>
                        </div>
                      </div>
                    </div>
                  ))}

                  {/* Upcoming Scheduled Trips */}
                  <div className="mt-8">
                    <h3 className="text-lg font-semibold text-gray-900 mb-4">Upcoming Scheduled Trips</h3>
                    <div className="space-y-3">
                      {trips.filter(t => t.status === 'scheduled').length === 0 && (
                        <p className="text-xs text-gray-500 italic py-4 text-center border-2 border-dashed border-gray-100 rounded-xl">No scheduled trips found.</p>
                      )}
                      {trips.filter(t => t.status === 'scheduled').map((trip) => (
                        <div key={trip.id} className="bg-white border border-gray-200 rounded-lg p-6 flex items-center justify-between shadow-sm hover:shadow-md transition-shadow">
                          <div className="flex items-center gap-3">
                            <div className="w-3 h-3 bg-blue-500 rounded-full"></div>
                            <div>
                              <h4 className="text-sm font-semibold text-gray-900">{getTripDisplayName(trip)}</h4>
                              <p className="text-xs text-gray-600 font-medium">{getTripDisplayPlate(trip)} • {getTripDisplayDriver(trip)}</p>
                              <p className="text-xs text-gray-500 mt-1 font-bold">
                                Scheduled Departure: {(trip.scheduledStartTime || trip.startTime) ? format(new Date((trip.scheduledStartTime || trip.startTime)!), 'MMM d, p') : 'TBD'}
                                <span className="ml-2 text-[10px] font-medium text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full">
                                  Auto-detects actual GPS departure
                                </span>
                                {Number((trip as any).maxSpeed) > 0 && (
                                  <span className="ml-2 text-[10px] font-bold text-orange-700 bg-orange-50 px-2 py-0.5 rounded-full">
                                    Speed Limit: {Number((trip as any).maxSpeed)} km/h
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={async () => {
                                await dispatch(updateTripStatus({ id: trip.id, action: 'start' }));
                                dispatch(fetchActiveTrips());
                                dispatch(fetchTrips());
                                dispatch(fetchTripSummary());
                              }}
                              className="px-4 py-2 bg-blue-500 text-white text-xs font-bold uppercase tracking-wider rounded-lg hover:bg-blue-600 transition-colors shadow-sm"
                            >
                              Start Trip
                            </button>
                            <button
                              onClick={(e) => handleDeleteTrip(trip.id, getTripDisplayName(trip), e)}
                              title="Delete Trip"
                              className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 border border-gray-200 rounded-lg transition-colors"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                              </svg>
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Trip Logs Tab */}
              {activeTab === 'completed-trips' && (
                <div className="p-6 space-y-6">
                  {/* Top Summary Strip */}
                  <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Logged Trips</p>
                      <p className="text-2xl font-black text-gray-900 mt-1">{completedTripsMetrics.count.toLocaleString()}</p>
                      <p className="text-xs text-gray-500 mt-0.5">Avg duration: {formatDurationMins(completedTripsMetrics.avgDurationMins)}</p>
                    </div>
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Total Distance</p>
                      <p className="text-2xl font-black text-gray-900 mt-1">{completedTripsMetrics.totalDist.toLocaleString()} km</p>
                      <p className="text-xs text-gray-500 mt-0.5">Across filtered journeys</p>
                    </div>
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Fuel Consumed</p>
                      <p className="text-2xl font-black text-gray-900 mt-1">{completedTripsMetrics.totalFuel.toLocaleString()} L</p>
                      <p className="text-xs text-gray-500 mt-0.5">Avg efficiency: {completedTripsMetrics.avgEff > 0 ? `${completedTripsMetrics.avgEff} km/L` : 'N/A'}</p>
                    </div>
                    <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">Estimated Fuel Cost</p>
                      <p className="text-2xl font-black text-orange-600 mt-1">₦{completedTripsMetrics.totalCost.toLocaleString()}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        {completedTripsMetrics.totalDist > 0
                          ? `Avg ₦${Math.round(completedTripsMetrics.totalCost / completedTripsMetrics.totalDist).toLocaleString()}/km`
                          : 'Based on recorded fuel'}
                      </p>
                    </div>
                  </div>

                  {/* Trip Statistics & Cost Analysis */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Trip Statistics */}
                    <div className="bg-white border border-gray-200 rounded-xl p-5">
                      <h3 className="text-base font-semibold text-gray-900 mb-4">Trip Statistics</h3>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">Total Trips</span>
                          <span className="text-base font-bold text-gray-900">{analyticsStats.totalTrips}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">Total Distance</span>
                          <span className="text-base font-bold text-gray-900">{analyticsStats.totalDistance.toLocaleString()} km</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">Avg. Efficiency</span>
                          <span className="text-base font-bold text-gray-900">{analyticsStats.avgEfficiency} km/L</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">On-Time Rate</span>
                          <span className="text-base font-bold text-gray-900">{analyticsStats.onTimeRate}%</span>
                        </div>
                      </div>
                    </div>

                    {/* Cost Analysis */}
                    <div className="bg-white border border-gray-200 rounded-xl p-5">
                      <h3 className="text-base font-semibold text-gray-900 mb-4">Cost Analysis</h3>
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">Est. Fuel Saved</span>
                          <span className="text-base font-bold text-green-600">{analyticsStats.fuelSaved.toLocaleString()} L</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">Est. Cost Savings</span>
                          <span className="text-base font-bold text-green-600">₦{analyticsStats.costSavings.toLocaleString()}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-sm text-gray-600">Optimization Score</span>
                          <span className="text-base font-bold text-green-600">{analyticsStats.onTimeRate}%</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Filter & Export Controls */}
                  <div className="flex flex-wrap items-center gap-3 bg-gray-50/70 p-4 rounded-xl border border-gray-100">
                    <div className="relative flex-1 min-w-[220px]">
                      <svg className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                      </svg>
                      <input
                        type="text"
                        value={completedSearch}
                        onChange={(e) => setCompletedSearch(e.target.value)}
                        placeholder="Search trip name, route, driver, plate..."
                        className="w-full pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                    <select
                      value={completedVehicleFilter}
                      onChange={(e) => setCompletedVehicleFilter(e.target.value)}
                      className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="All">All Vehicles</option>
                      {fleetSummary.map((v) => (
                        <option key={v.vehicleId} value={v.vehicleId}>
                          {v.plateNumber} ({v.make} {v.model})
                        </option>
                      ))}
                    </select>
                    <select
                      value={completedDriverFilter}
                      onChange={(e) => setCompletedDriverFilter(e.target.value)}
                      className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="All">All Drivers</option>
                      {completedFilterDrivers.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                    <select
                      value={completedStatusFilter}
                      onChange={(e) => setCompletedStatusFilter(e.target.value)}
                      className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="All">All Statuses</option>
                      <option value="completed">Completed</option>
                      <option value="in-progress">In Progress</option>
                      <option value="scheduled">Scheduled</option>
                      <option value="paused">Paused</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                    <select
                      value={completedDateRange}
                      onChange={(e) => setCompletedDateRange(e.target.value as 'all' | 'today' | '7d' | '30d' | 'custom')}
                      className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="all">All Dates</option>
                      <option value="today">Today</option>
                      <option value="7d">Last 7 Days</option>
                      <option value="30d">Last 30 Days</option>
                      <option value="custom">Custom Range</option>
                    </select>
                    {completedDateRange === 'custom' && (
                      <>
                        <input
                          type="date"
                          value={completedStartDate}
                          onChange={(e) => setCompletedStartDate(e.target.value)}
                          className="px-2.5 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-700"
                        />
                        <input
                          type="date"
                          value={completedEndDate}
                          onChange={(e) => setCompletedEndDate(e.target.value)}
                          className="px-2.5 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-700"
                        />
                      </>
                    )}
                    <select
                      value={completedSortBy}
                      onChange={(e) => setCompletedSortBy(e.target.value as 'newest' | 'distance' | 'fuel' | 'duration')}
                      className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="newest">Sort: Most Recent</option>
                      <option value="distance">Sort: Longest Distance</option>
                      <option value="fuel">Sort: Highest Fuel Used</option>
                      <option value="duration">Sort: Longest Duration</option>
                    </select>
                    <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5">
                      <button
                        type="button"
                        onClick={() => setTripLogsViewMode('table')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                          tripLogsViewMode === 'table' ? 'bg-orange-500 text-white' : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        Table
                      </button>
                      <button
                        type="button"
                        onClick={() => setTripLogsViewMode('cards')}
                        className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                          tripLogsViewMode === 'cards' ? 'bg-orange-500 text-white' : 'text-gray-600 hover:text-gray-900'
                        }`}
                      >
                        Cards
                      </button>
                    </div>
                    <button
                      onClick={handleExportCompletedCsv}
                      disabled={filteredCompletedTrips.length === 0}
                      className="px-4 py-2 bg-white border border-gray-200 text-gray-700 text-xs font-bold uppercase tracking-wider rounded-lg hover:bg-gray-50 transition-colors disabled:opacity-40 flex items-center gap-1.5"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                      </svg>
                      Export CSV
                    </button>
                  </div>

                  {/* Trip Logs List (Table or Cards) */}
                  {filteredCompletedTrips.length === 0 ? (
                    <div className="p-12 text-center bg-gray-50 rounded-xl border border-dashed border-gray-300">
                      <p className="text-gray-500 font-medium">No trip logs match your current filters.</p>
                      {(completedSearch || completedVehicleFilter !== 'All' || completedDriverFilter !== 'All' || completedStatusFilter !== 'All' || completedDateRange !== 'all') && (
                        <button
                          onClick={() => {
                            setCompletedSearch('');
                            setCompletedVehicleFilter('All');
                            setCompletedDriverFilter('All');
                            setCompletedStatusFilter('All');
                            setCompletedDateRange('all');
                            setCompletedStartDate('');
                            setCompletedEndDate('');
                          }}
                          className="mt-3 text-xs font-bold text-orange-600 hover:underline"
                        >
                          Clear Filters
                        </button>
                      )}
                    </div>
                  ) : tripLogsViewMode === 'table' ? (
                    <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
                      <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-gray-200 text-xs">
                          <thead className="bg-gray-50 text-gray-500 uppercase text-[11px]">
                            <tr>
                              <th className="px-4 py-3 text-left font-semibold">Trip Code</th>
                              <th className="px-4 py-3 text-left font-semibold">Date &amp; Time</th>
                              <th className="px-4 py-3 text-left font-semibold">Vehicle &amp; Driver</th>
                              <th className="px-4 py-3 text-left font-semibold">Route</th>
                              <th className="px-4 py-3 text-left font-semibold">Status</th>
                              <th className="px-4 py-3 text-right font-semibold">Distance / Odo</th>
                              <th className="px-4 py-3 text-right font-semibold">Fuel / Est. Cost</th>
                              <th className="px-4 py-3 text-right font-semibold">Max Speed / Idle</th>
                              <th className="px-4 py-3 text-right font-semibold">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {filteredCompletedTrips.map((trip) => {
                              const displayName = getTripDisplayName(trip);
                              const displayPlate = getTripDisplayPlate(trip);
                              const displayDriver = getTripDisplayDriver(trip);
                              const durationMins = getTripDurationMins(trip);
                              const dist = Number(trip.distance) || 0;
                              const fuel = Number(trip.fuelConsumption) || 0;
                              const estCost = Number(trip.estimatedCost) > 0
                                ? Math.round(Number(trip.estimatedCost))
                                : Math.round(fuel * benchmarkFuelPrice);
                              const startOdo = Number(trip.startMileage) || 0;
                              const endOdo = Number(trip.endMileage) || 0;
                              const maxSpd = Number(trip.maxSpeed) || 0;
                              const idleMins = Number(trip.idlingDuration) || 0;
                              const stopsCount = Array.isArray((trip as any).stops) ? (trip as any).stops.length : 0;
                              const statusColor =
                                trip.status === 'completed'
                                  ? 'text-emerald-700'
                                  : trip.status === 'in-progress'
                                    ? 'text-blue-700'
                                    : trip.status === 'cancelled'
                                      ? 'text-red-700'
                                      : 'text-amber-700';

                              return (
                                <tr key={trip.id} className="hover:bg-gray-50/70 transition-colors">
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <span className="font-mono text-[11px] font-bold text-gray-800 bg-gray-100 border border-gray-200 px-2 py-0.5 rounded">
                                      {formatTripCode(trip)}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <div className="font-semibold text-gray-900">
                                      {trip.startTime
                                        ? format(new Date(trip.startTime), 'MMM d, yyyy · h:mm a')
                                        : trip.scheduledStartTime
                                          ? format(new Date(trip.scheduledStartTime), 'MMM d, yyyy · h:mm a')
                                          : '—'}
                                    </div>
                                    <div className="text-[11px] text-gray-500">
                                      {trip.endTime ? `Arrived ${format(new Date(trip.endTime), 'h:mm a')}` : 'Ongoing / Scheduled'}
                                      {durationMins > 0 ? ` · ${formatDurationMins(durationMins)}` : ''}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <div className="font-bold text-gray-900">{displayPlate}</div>
                                    <div className="text-[11px] text-gray-500">{displayDriver}</div>
                                  </td>
                                  <td className="px-4 py-3 max-w-[260px]">
                                    <div className="font-semibold text-gray-900 truncate" title={displayName}>
                                      {displayName}
                                    </div>
                                    <div className="text-[11px] text-gray-500 truncate" title={`${trip.startLocation || '—'} → ${trip.endLocation || '—'}`}>
                                      {(trip.startLocation || '—').split(',')[0]} → {(trip.endLocation || '—').split(',')[0]}
                                      {stopsCount > 0 ? ` · ${stopsCount} stop${stopsCount > 1 ? 's' : ''}` : ''}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 whitespace-nowrap">
                                    <span className={`font-semibold uppercase text-[11px] ${statusColor}`}>
                                      {String(trip.status || '').replace(/[-_]/g, ' ')}
                                    </span>
                                  </td>
                                  <td className="px-4 py-3 text-right whitespace-nowrap">
                                    <div className="font-bold text-gray-900">{dist > 0 ? `${dist.toFixed(1)} km` : '—'}</div>
                                    {startOdo > 0 && endOdo > 0 && (
                                      <div className="text-[10px] text-gray-400">
                                        {Math.round(startOdo).toLocaleString()} → {Math.round(endOdo).toLocaleString()}
                                      </div>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-right whitespace-nowrap">
                                    <div className="font-bold text-gray-900">{fuel > 0 ? `${fuel.toFixed(1)} L` : '—'}</div>
                                    {estCost > 0 && (
                                      <div className="text-[11px] text-orange-600 font-semibold">₦{estCost.toLocaleString()}</div>
                                    )}
                                  </td>
                                  <td className="px-4 py-3 text-right whitespace-nowrap">
                                    <div className={`font-semibold ${maxSpd >= 100 ? 'text-red-700' : 'text-gray-800'}`}>
                                      {maxSpd > 0 ? `${Math.round(maxSpd)} km/h` : '—'}
                                    </div>
                                    <div className="text-[11px] text-gray-500">
                                      Idle: {idleMins > 0 ? formatDurationMins(idleMins) : '0m'}
                                    </div>
                                  </td>
                                  <td className="px-4 py-3 text-right whitespace-nowrap">
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        onClick={() => {
                                          setSelectedTripForPlayback(trip);
                                          setActiveTab('trip-playbacks');
                                          if (trip.vehicleId) {
                                            dispatch(fetchVehiclePlayback({
                                              id: trip.vehicleId,
                                              ...(trip.startTime && { startTime: trip.startTime }),
                                              ...(trip.endTime && { endTime: trip.endTime }),
                                            }));
                                          }
                                        }}
                                        className="px-2.5 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-[11px] font-bold rounded-lg transition-colors"
                                      >
                                        Playback
                                      </button>
                                      <button
                                        onClick={(e) => handleDeleteTrip(trip.id, displayName, e)}
                                        title="Delete Trip"
                                        className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 border border-gray-200 rounded-lg transition-colors"
                                      >
                                        <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                        </svg>
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredCompletedTrips.map((trip) => {
                        const displayName = getTripDisplayName(trip);
                        const displayPlate = getTripDisplayPlate(trip);
                        const displayDriver = getTripDisplayDriver(trip);
                        const variance = getDepartureVariance(trip);
                        const durationMins = getTripDurationMins(trip);
                        const dist = Number(trip.distance) || 0;
                        const plannedDist = Number(trip.plannedDistance) || 0;
                        const fuel = Number(trip.fuelConsumption) || 0;
                        const effKmL = fuel > 0 && dist > 0
                          ? dist / fuel
                          : (Number(trip.fuelEfficiency) > 0 ? 100 / Number(trip.fuelEfficiency) : 0);
                        const estCost = Number(trip.estimatedCost) > 0
                          ? Math.round(Number(trip.estimatedCost))
                          : Math.round(fuel * benchmarkFuelPrice);
                        const costPerKm = dist > 0 && estCost > 0 ? Math.round(estCost / dist) : 0;
                        const startOdo = Number(trip.startMileage) || 0;
                        const endOdo = Number(trip.endMileage) || 0;
                        const avgSpd = Number(trip.avgSpeed) || 0;
                        const maxSpd = Number(trip.maxSpeed) || 0;
                        const idleMins = Number(trip.idlingDuration) || 0;

                        return (
                          <div key={trip.id} className="bg-white border border-gray-200 rounded-xl p-5 hover:border-orange-200 hover:shadow-sm transition-all">
                            {/* Card Header */}
                            <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-gray-100">
                              <div className="flex items-start gap-3 min-w-0">
                                <div className="w-2.5 h-2.5 bg-green-500 rounded-full mt-2 shrink-0" />
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <h3 className="text-base font-bold text-gray-900">{displayName}</h3>
                                    <span className="px-2 py-0.5 text-[10px] font-black uppercase bg-green-100 text-green-700 rounded-full">
                                      Completed
                                    </span>
                                    {variance && (
                                      <span className={`px-2 py-0.5 text-[10px] font-bold rounded-full ${variance.badgeClass}`}>
                                        {variance.label}
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500 mt-1">
                                    <span className="px-2 py-0.5 bg-orange-50 text-orange-700 font-bold rounded-md">{displayPlate}</span>
                                    <span>•</span>
                                    <span>Driver: <span className="font-semibold text-gray-800">{displayDriver}</span></span>
                                    <span>•</span>
                                    <span className="text-[11px] font-mono font-semibold text-gray-600 bg-gray-100 px-2 py-0.5 rounded" title={`Trip ID: ${formatTripCode(trip)}`}>ID: {formatTripCode(trip)}</span>
                                  </div>
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                <button
                                  onClick={() => {
                                    setSelectedTripForPlayback(trip);
                                    setActiveTab('trip-playbacks');
                                    if (trip.vehicleId) {
                                      dispatch(fetchVehiclePlayback({
                                        id: trip.vehicleId,
                                        ...(trip.startTime && { startTime: trip.startTime }),
                                        ...(trip.endTime && { endTime: trip.endTime }),
                                      }));
                                    }
                                  }}
                                  className="px-3.5 py-2 bg-orange-50 hover:bg-orange-100 text-orange-700 border border-orange-200 text-xs font-bold rounded-lg transition-colors flex items-center gap-1.5"
                                >
                                  <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                                  </svg>
                                  View Playback
                                </button>
                                <button
                                  onClick={(e) => handleDeleteTrip(trip.id, displayName, e)}
                                  title="Delete Trip"
                                  className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 border border-gray-200 rounded-lg transition-colors"
                                >
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                  </svg>
                                </button>
                              </div>
                            </div>

                            {/* Route & Schedule Row */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 py-4">
                              <div className="space-y-2">
                                <div className="flex items-start gap-2">
                                  <span className="w-2 h-2 rounded-full bg-green-500 mt-1.5 shrink-0" />
                                  <div className="text-xs">
                                    <span className="text-gray-400 font-semibold uppercase tracking-wider text-[10px] block">Origin</span>
                                    <span className="text-gray-900 font-medium">{trip.startLocation || 'Not recorded'}</span>
                                  </div>
                                </div>
                                {Array.isArray((trip as any).stops) && (trip as any).stops.length > 0 && (
                                  <div className="pl-3 ml-1 border-l-2 border-orange-200 space-y-1.5 my-1">
                                    {(trip as any).stops.map((stop: TripStop) => (
                                      <div key={stop.id} className="flex items-center justify-between gap-2 text-xs bg-orange-50/50 px-2.5 py-1.5 rounded-md border border-orange-100">
                                        <div className="min-w-0">
                                          <span className="font-semibold text-orange-900">Stop #{stop.order}:</span>{' '}
                                          <span className="text-gray-800">{stop.location}</span>
                                          <span className="ml-1.5 text-[10px] uppercase text-gray-500">({stop.type})</span>
                                        </div>
                                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                                          stop.status === 'completed'
                                            ? 'bg-emerald-100 text-emerald-800'
                                            : stop.status === 'arrived'
                                              ? 'bg-blue-100 text-blue-800'
                                              : stop.status === 'skipped'
                                                ? 'bg-gray-100 text-gray-600'
                                                : 'bg-amber-100 text-amber-800'
                                        }`}>
                                          {stop.status}{stop.autoDetected ? ' · GPS' : ''}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                <div className="flex items-start gap-2">
                                  <span className="w-2 h-2 rounded-full bg-red-500 mt-1.5 shrink-0" />
                                  <div className="text-xs">
                                    <span className="text-gray-400 font-semibold uppercase tracking-wider text-[10px] block">Destination</span>
                                    <span className="text-gray-900 font-medium">{trip.endLocation || 'Not recorded'}</span>
                                  </div>
                                </div>
                              </div>

                              <div className="grid grid-cols-3 gap-3 bg-gray-50 rounded-lg p-3 border border-gray-100 text-xs">
                                <div>
                                  <span className="text-[10px] font-bold text-gray-400 uppercase block">Scheduled</span>
                                  <span className="font-semibold text-gray-800 mt-0.5 block">
                                    {trip.scheduledStartTime ? format(new Date(trip.scheduledStartTime), 'MMM d, h:mm a') : 'Auto / Unscheduled'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[10px] font-bold text-gray-400 uppercase block">Departed</span>
                                  <span className="font-semibold text-gray-900 mt-0.5 block">
                                    {trip.startTime ? format(new Date(trip.startTime), 'MMM d, h:mm a') : 'N/A'}
                                  </span>
                                </div>
                                <div>
                                  <span className="text-[10px] font-bold text-gray-400 uppercase block">Arrived</span>
                                  <span className="font-semibold text-gray-900 mt-0.5 block">
                                    {trip.endTime ? format(new Date(trip.endTime), 'MMM d, h:mm a') : 'N/A'}
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Full Telemetry Metrics Grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 pt-3 border-t border-gray-100">
                              <div className="p-2.5 bg-gray-50/80 rounded-lg">
                                <span className="text-[10px] font-bold text-gray-400 uppercase block">Duration</span>
                                <span className="text-sm font-black text-gray-900">{durationMins > 0 ? formatDurationMins(durationMins) : 'N/A'}</span>
                              </div>
                              <div className="p-2.5 bg-gray-50/80 rounded-lg">
                                <span className="text-[10px] font-bold text-gray-400 uppercase block">Distance</span>
                                <span className="text-sm font-black text-gray-900">{dist.toFixed(1)} km</span>
                                {plannedDist > 0 && (
                                  <span className="text-[10px] text-gray-500 block">Plan: {plannedDist.toFixed(1)} km</span>
                                )}
                              </div>
                              <div className="p-2.5 bg-gray-50/80 rounded-lg">
                                <span className="text-[10px] font-bold text-gray-400 uppercase block">Odometer</span>
                                {startOdo > 0 || endOdo > 0 ? (
                                  <span className="text-xs font-bold text-gray-900 block mt-0.5">
                                    {startOdo > 0 ? `${Math.round(startOdo).toLocaleString()}` : '—'} → {endOdo > 0 ? `${Math.round(endOdo).toLocaleString()} km` : '—'}
                                  </span>
                                ) : (
                                  <span className="text-sm font-bold text-gray-400">N/A</span>
                                )}
                              </div>
                              <div className="p-2.5 bg-gray-50/80 rounded-lg">
                                <span className="text-[10px] font-bold text-gray-400 uppercase block">Fuel Used</span>
                                <span className="text-sm font-black text-gray-900">{fuel > 0 ? `${fuel.toFixed(1)} L` : 'N/A'}</span>
                                {effKmL > 0 && (
                                  <span className="text-[10px] text-green-700 font-semibold block">{effKmL.toFixed(1)} km/L</span>
                                )}
                              </div>
                              <div className="p-2.5 bg-gray-50/80 rounded-lg">
                                <span className="text-[10px] font-bold text-gray-400 uppercase block">Est. Cost</span>
                                <span className="text-sm font-black text-orange-600">{estCost > 0 ? `₦${estCost.toLocaleString()}` : 'N/A'}</span>
                                {costPerKm > 0 && (
                                  <span className="text-[10px] text-gray-500 block">₦{costPerKm.toLocaleString()}/km</span>
                                )}
                              </div>
                              <div className="p-2.5 bg-gray-50/80 rounded-lg">
                                <span className="text-[10px] font-bold text-gray-400 uppercase block">Speed (Avg / Max)</span>
                                {avgSpd > 0 || maxSpd > 0 ? (
                                  <span className="text-sm font-black text-gray-900">
                                    {avgSpd > 0 ? Math.round(avgSpd) : '—'} / {maxSpd > 0 ? Math.round(maxSpd) : '—'} <span className="text-[10px] font-semibold text-gray-500">km/h</span>
                                  </span>
                                ) : (
                                  <span className="text-sm font-bold text-gray-400">N/A</span>
                                )}
                              </div>
                              <div className="p-2.5 bg-gray-50/80 rounded-lg">
                                <span className="text-[10px] font-bold text-gray-400 uppercase block">Idling Time</span>
                                <span className={`text-sm font-black ${idleMins >= 15 ? 'text-amber-600' : 'text-gray-900'}`}>
                                  {idleMins > 0 ? formatDurationMins(idleMins) : '0m'}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Trip Scheduling Tab */}
              {activeTab === 'trip-scheduling' && (
                <div className="p-6">
                  <h3 className="text-lg font-semibold text-gray-900 mb-6">Schedule New Trip</h3>

                  {/* Form */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                    {/* Trip Title */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Trip Title</label>
                      <input
                        type="text"
                        placeholder="Enter trip description"
                        value={tripForm.title}
                        onChange={(e) => setTripForm({ ...tripForm, title: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      />
                    </div>

                    {/* Start Location */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Start Location</label>
                      <input
                        type="text"
                        placeholder="Pick-up location"
                        value={tripForm.startLocation}
                        onChange={(e) => setTripForm({ ...tripForm, startLocation: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      />
                    </div>

                    {/* End Location */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">End Location</label>
                      <input
                        type="text"
                        placeholder="Drop-off location"
                        value={tripForm.endLocation}
                        onChange={(e) => setTripForm({ ...tripForm, endLocation: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      />
                    </div>

                    {/* Scheduled Start */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Scheduled Start</label>
                      <input
                        type="datetime-local"
                        placeholder="mm/dd/yyyy, --:-- --"
                        value={tripForm.scheduledStart}
                        onChange={(e) => setTripForm({ ...tripForm, scheduledStart: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      />
                    </div>

                    {/* Assign Vehicle */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Assign Vehicle</label>
                      <select
                        value={tripForm.assignedVehicle}
                        onChange={(e) => setTripForm({ ...tripForm, assignedVehicle: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      >
                        <option value="">Select vehicle</option>
                        {availableVehicles.map((vehicle) => (
                          <option key={vehicle.id} value={vehicle.id}>
                            {vehicle.plate} ({vehicle.type})
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Assign Driver */}
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">Assign Driver</label>
                      <input
                        type="text"
                        list="trip-driver-list"
                        value={tripForm.assignedDriver}
                        onChange={(e) => setTripForm({ ...tripForm, assignedDriver: e.target.value })}
                        placeholder="Select or type driver name"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent"
                      />
                      <datalist id="trip-driver-list">
                        {availableDrivers.map((driver) => (
                          <option key={driver.id} value={driver.name} />
                        ))}
                      </datalist>
                    </div>

                    {/* Speed Limit (km/h) with Use Base Speed Limit toggle */}
                    <div>
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <label className="block text-sm font-medium text-gray-700">Speed Limit (km/h)</label>
                        <label className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-700 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={tripForm.useBaseSpeedLimit}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setTripForm({
                                ...tripForm,
                                useBaseSpeedLimit: checked,
                                speedLimit: checked ? String(resolvedBaseSpeedLimit) : (tripForm.speedLimit || String(resolvedBaseSpeedLimit)),
                              });
                            }}
                            className="rounded border-gray-300 accent-orange-500"
                          />
                          <span>Use Base Speed Limit ({resolvedBaseSpeedLimit} km/h)</span>
                        </label>
                      </div>
                      <input
                        type="number"
                        min="20"
                        max="200"
                        disabled={tripForm.useBaseSpeedLimit}
                        value={tripForm.useBaseSpeedLimit ? String(resolvedBaseSpeedLimit) : tripForm.speedLimit}
                        onChange={(e) => setTripForm({ ...tripForm, speedLimit: e.target.value })}
                        placeholder="e.g. 100"
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent disabled:bg-gray-100 disabled:text-gray-600"
                      />
                      <p className="text-xs text-gray-400 mt-1">
                        {tripForm.useBaseSpeedLimit
                          ? `Using ${baseSpeedSourceLabel} set at onboarding. Uncheck to set a custom limit for this trip.`
                          : 'Custom speed limit for this trip. Triggers an overspeeding alert if exceeded.'}
                      </p>
                    </div>
                  </div>

                  {/* Multi-Stop Route Builder */}
                  <div className="mb-6 bg-gray-50 rounded-xl border border-gray-200 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-semibold text-gray-900">
                          Intermediate Stops (Multi-Stop Route) {tripStops.length > 0 && <span className="text-orange-600">· {tripStops.length} Stop{tripStops.length > 1 ? 's' : ''}</span>}
                        </h4>
                        <p className="text-xs text-gray-500">
                          Add delivery hubs, pickups, or fuel stops between Start and End Location. FleetOS calculates leg-by-leg distance, fuel, ETAs, and GPS auto-arrival.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddStop}
                        className="px-3.5 py-1.5 rounded-lg bg-white border border-orange-300 text-orange-700 hover:bg-orange-50 text-xs font-semibold transition-colors"
                      >
                        + Add Stop
                      </button>
                    </div>

                    {tripStops.length > 0 && (
                      <div className="space-y-2.5 pt-1">
                        {tripStops.map((stop, idx) => (
                          <div key={idx} className="bg-white rounded-lg border border-gray-200 p-3 grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                            <div className="md:col-span-4">
                              <label className="block text-[11px] font-semibold text-gray-500 mb-1">Stop #{idx + 1} Location</label>
                              <input
                                type="text"
                                placeholder="e.g. Apapa Depot, Ikeja Hub"
                                value={stop.location}
                                onChange={(e) => handleUpdateStopField(idx, 'location', e.target.value)}
                                className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                              />
                            </div>
                            <div className="md:col-span-2">
                              <label className="block text-[11px] font-semibold text-gray-500 mb-1">Stop Type</label>
                              <select
                                value={stop.type}
                                onChange={(e) => handleUpdateStopField(idx, 'type', e.target.value)}
                                className="w-full px-2.5 py-1.5 border border-gray-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                              >
                                <option value="dropoff">Delivery / Drop-off</option>
                                <option value="pickup">Pickup</option>
                                <option value="fuel">Fuel Stop</option>
                                <option value="checkpoint">Checkpoint</option>
                              </select>
                            </div>
                            <div className="md:col-span-2">
                              <label className="block text-[11px] font-semibold text-gray-500 mb-1">Dwell (mins)</label>
                              <input
                                type="number"
                                min="0"
                                max="240"
                                value={stop.plannedDwellMins}
                                onChange={(e) => handleUpdateStopField(idx, 'plannedDwellMins', e.target.value)}
                                className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                              />
                            </div>
                            <div className="md:col-span-3">
                              <label className="block text-[11px] font-semibold text-gray-500 mb-1">Notes (Optional)</label>
                              <input
                                type="text"
                                placeholder="Gate / contact instructions"
                                value={stop.notes}
                                onChange={(e) => handleUpdateStopField(idx, 'notes', e.target.value)}
                                className="w-full px-3 py-1.5 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                              />
                            </div>
                            <div className="md:col-span-1 flex items-end justify-end gap-1 pt-4 md:pt-5">
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => handleMoveStop(idx, -1)}
                                title="Move Up"
                                className="px-1.5 py-1 rounded border border-gray-200 text-xs text-gray-600 hover:bg-gray-100 disabled:opacity-30"
                              >
                                ↑
                              </button>
                              <button
                                type="button"
                                disabled={idx === tripStops.length - 1}
                                onClick={() => handleMoveStop(idx, 1)}
                                title="Move Down"
                                className="px-1.5 py-1 rounded border border-gray-200 text-xs text-gray-600 hover:bg-gray-100 disabled:opacity-30"
                              >
                                ↓
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveStop(idx)}
                                title="Remove Stop"
                                className="px-2 py-1 rounded border border-red-200 text-xs text-red-600 hover:bg-red-50"
                              >
                                ✕
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex gap-3 mb-8">
                    <button
                      onClick={handleScheduleTrip}
                      disabled={isLoading}
                      className="px-6 py-2 bg-orange-500 text-white text-sm font-medium rounded-lg hover:bg-orange-600 transition-colors disabled:opacity-50"
                    >
                      {isLoading ? 'Scheduling...' : 'Schedule Trip'}
                    </button>
                    <button className="px-6 py-2 bg-white border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 transition-colors">
                      Save as Template
                    </button>
                  </div>

                  {/* Scheduled Trips List with Trip Codes */}
                  {(() => {
                    const scheduledList = [...(activeTrips || []), ...(trips || [])].filter(
                      (t: any, idx: number, arr: any[]) =>
                        String(t?.status || '').toLowerCase() === 'scheduled' &&
                        arr.findIndex((x) => x.id === t.id) === idx,
                    );
                    if (scheduledList.length === 0) return null;
                    return (
                      <div className="mb-8 bg-white border border-gray-200 rounded-xl overflow-hidden">
                        <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
                          <h4 className="text-sm font-semibold text-gray-900">
                            Scheduled Trips ({scheduledList.length})
                          </h4>
                          <span className="text-[11px] text-gray-500">Every scheduled trip is assigned a unique Trip Code</span>
                        </div>
                        <div className="overflow-x-auto">
                          <table className="min-w-full divide-y divide-gray-100 text-xs">
                            <thead className="bg-gray-50/60 text-gray-500 uppercase text-[10px]">
                              <tr>
                                <th className="px-4 py-2.5 text-left font-semibold">Trip Code</th>
                                <th className="px-4 py-2.5 text-left font-semibold">Trip &amp; Route</th>
                                <th className="px-4 py-2.5 text-left font-semibold">Vehicle &amp; Driver</th>
                                <th className="px-4 py-2.5 text-left font-semibold">Scheduled Start</th>
                                <th className="px-4 py-2.5 text-left font-semibold">Status</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                              {scheduledList.map((trip: any) => (
                                <tr key={trip.id} className="hover:bg-gray-50/70">
                                  <td className="px-4 py-2.5 whitespace-nowrap">
                                    <span className="font-mono text-[11px] font-bold text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded">
                                      {formatTripCode(trip)}
                                    </span>
                                  </td>
                                  <td className="px-4 py-2.5">
                                    <div className="font-semibold text-gray-900">{getTripDisplayName(trip)}</div>
                                    <div className="text-[11px] text-gray-500">
                                      {(trip.startLocation || '—').split(',')[0]} → {(trip.endLocation || '—').split(',')[0]}
                                    </div>
                                  </td>
                                  <td className="px-4 py-2.5 whitespace-nowrap">
                                    <div className="font-semibold text-gray-900">{getTripDisplayPlate(trip)}</div>
                                    <div className="text-[11px] text-gray-500">{getTripDisplayDriver(trip)}</div>
                                  </td>
                                  <td className="px-4 py-2.5 whitespace-nowrap text-gray-700">
                                    {trip.scheduledStartTime || trip.startTime
                                      ? format(new Date(trip.scheduledStartTime || trip.startTime), 'MMM d, yyyy · h:mm a')
                                      : '—'}
                                  </td>
                                  <td className="px-4 py-2.5 whitespace-nowrap">
                                    <span className="text-[11px] font-semibold uppercase text-amber-700">Scheduled</span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Available Resources */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {/* Available Vehicles */}
                    <div>
                      <h4 className="text-base font-semibold text-gray-900 mb-4">Available Vehicles</h4>
                      <div className="space-y-3">
                        {availableVehicles.map((vehicle) => (
                          <div key={vehicle.id} className="bg-gray-50 border border-gray-200 rounded-lg p-4 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              <div>
                                <p className="text-sm font-semibold text-gray-900">{vehicle.plate}</p>
                                <p className="text-xs text-gray-600">{vehicle.type} • Fuel: {vehicle.fuelLevel}</p>
                              </div>
                            </div>
                            <span className="px-3 py-1 bg-green-100 text-green-700 text-xs font-medium rounded-full">
                              {vehicle.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Available Drivers */}
                    <div>
                      <h4 className="text-base font-semibold text-gray-900 mb-4">Available Drivers</h4>
                      <div className="space-y-3">
                        {availableDrivers.map((driver) => (
                          <div key={driver.id} className="bg-gray-50 border border-gray-200 rounded-lg p-4 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                              </svg>
                              <div>
                                <p className="text-sm font-semibold text-gray-900">{driver.name}</p>
                                <p className="text-xs text-gray-600">Rating: {driver.rating} • {driver.trips} trips</p>
                              </div>
                            </div>
                            <span className="px-3 py-1 bg-green-100 text-green-700 text-xs font-medium rounded-full">
                              {driver.status}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Route Planning / Trip Playbacks Tab */}
              {activeTab === 'trip-playbacks' && (
                <div className="p-0 flex flex-col lg:flex-row lg:h-[calc(100vh-280px)] lg:min-h-[620px]">
                  {/* Left Sidebar - Trip List */}
                  <div className="w-full lg:w-[320px] xl:w-[360px] shrink-0 max-h-[320px] lg:max-h-none border-b lg:border-b-0 lg:border-r border-gray-100 overflow-y-auto p-5 bg-gray-50/30">
                    <div className="mb-5 space-y-3">
                      <div>
                        <h3 className="text-lg font-bold text-gray-900">Journey History</h3>
                        <p className="text-[10px] text-gray-500 font-bold uppercase tracking-widest mt-1">Select a trip to replay route</p>
                      </div>
                      <div>
                        <select
                          value={playbackVehicleFilter}
                          onChange={(e) => setPlaybackVehicleFilter(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-semibold bg-white border border-gray-200 rounded-xl text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
                        >
                          <option value="All">All Vehicles</option>
                          {availableVehicles.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.plate} ({v.type})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="space-y-10">
                      {groupedHistory.length === 0 && (
                        <div className="p-12 text-center bg-white rounded-2xl border border-dashed border-gray-200 shadow-sm">
                          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest leading-loose">No history found.</p>
                        </div>
                      )}
                      {groupedHistory.map((monthGroup) => {
                        const isMonthExpanded = expandedMonths[monthGroup.month] === true;

                        return (
                          <div key={monthGroup.month} className="space-y-6">
                            {/* Month Header (Foldable) */}
                            <button
                              onClick={() => toggleMonth(monthGroup.month)}
                              className="flex items-center gap-3 px-2 w-full group/month text-left"
                            >
                              <h3 className={`text-[11px] font-black uppercase tracking-[0.3em] transition-colors ${isMonthExpanded ? 'text-gray-900' : 'text-gray-400 group-hover/month:text-gray-600'}`}>
                                {monthGroup.month}
                              </h3>
                              <div className="h-px flex-1 bg-gradient-to-r from-gray-200 to-transparent" />
                              <svg
                                className={`w-3 h-3 text-gray-300 group-hover/month:text-gray-500 transition-transform duration-300 ${isMonthExpanded ? 'rotate-180' : ''}`}
                                fill="none"
                                stroke="currentColor"
                                viewBox="0 0 24 24"
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M19 9l-7 7-7-7" />
                              </svg>
                            </button>

                            <AnimatePresence initial={false}>
                              {isMonthExpanded && (
                                <motion.div
                                  initial={{ height: 0, opacity: 0 }}
                                  animate={{ height: 'auto', opacity: 1 }}
                                  exit={{ height: 0, opacity: 0 }}
                                  transition={{ duration: 0.4, ease: [0.33, 1, 0.68, 1] }}
                                  className="overflow-hidden"
                                >
                                  <div className="space-y-4">
                                    {monthGroup.weeks.map((weekGroup) => {
                                      const isExpanded = expandedWeeks[weekGroup.week] === true;

                                      return (
                                        <div key={weekGroup.week} className="space-y-2">
                                          {/* Week Header Card (Matches Reference Image) */}
                                          <button
                                            onClick={() => toggleWeek(weekGroup.week)}
                                            className={`flex items-center justify-between w-full px-6 py-5 bg-white rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-all group/week ${isExpanded ? 'ring-1 ring-orange-500/10' : ''}`}
                                          >
                                            <div className="flex items-center gap-4">
                                              <h4 className={`text-sm font-bold tracking-tight transition-colors ${isExpanded ? 'text-gray-900' : 'text-gray-700 group-hover/week:text-gray-900'}`}>
                                                {weekGroup.week}
                                              </h4>
                                              <span className="text-[10px] font-black text-gray-400 bg-gray-50/50 px-2.5 py-1 rounded-lg group-hover/week:bg-gray-100 transition-colors">
                                                {weekGroup.items.length} journeys
                                              </span>
                                            </div>
                                            <svg
                                              className={`w-4 h-4 text-gray-400 group-hover/week:text-gray-600 transition-transform duration-500 ${isExpanded ? 'rotate-180' : ''}`}
                                              fill="none"
                                              stroke="currentColor"
                                              viewBox="0 0 24 24"
                                            >
                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 9l-7 7-7-7" />
                                            </svg>
                                          </button>

                                          <AnimatePresence initial={false}>
                                            {isExpanded && (
                                              <motion.div
                                                initial={{ height: 0, opacity: 0, y: -10 }}
                                                animate={{ height: 'auto', opacity: 1, y: 0 }}
                                                exit={{ height: 0, opacity: 0, y: -10 }}
                                                transition={{ duration: 0.4, ease: [0.33, 1, 0.68, 1] }}
                                                className="overflow-hidden"
                                              >
                                                <div className="space-y-3 pt-2 pb-6 px-1">
                                                  {weekGroup.items.map((trip) => {
                                                    const displayTitle = getTripDisplayName(trip);
                                                    const displayPlate = getTripDisplayPlate(trip);
                                                    const displayDriver = getTripDisplayDriver(trip);
                                                    return (
                                                      <div
                                                        key={trip.id}
                                                        onClick={() => {
                                                          setSelectedTripForPlayback(trip);
                                                          if (trip.vehicleId) {
                                                            dispatch(fetchVehiclePlayback({
                                                              id: trip.vehicleId,
                                                              ...(trip.startTime && { startTime: trip.startTime }),
                                                              ...(trip.endTime && { endTime: trip.endTime }),
                                                            }));
                                                          }
                                                        }}
                                                        className={`cursor-pointer bg-white border rounded-2xl p-4 transition-all hover:shadow-lg active:scale-[0.98] group ${selectedTripForPlayback?.id === trip.id
                                                            ? 'border-orange-500 ring-1 ring-orange-500 shadow-md'
                                                            : 'border-gray-50 shadow-sm hover:border-gray-200'
                                                          }`}
                                                      >
                                                        <div className="flex items-center justify-between gap-2 mb-1.5">
                                                          <div className="flex items-center gap-3 min-w-0">
                                                            <div className={`w-2 h-2 rounded-full shrink-0 transition-all ${selectedTripForPlayback?.id === trip.id ? 'bg-orange-500 scale-125' : 'bg-gray-300 group-hover:bg-gray-400'}`} />
                                                            <h4 className="text-xs font-black text-gray-900 truncate" title={displayTitle}>{displayTitle}</h4>
                                                          </div>
                                                          <button
                                                            onClick={(e) => handleDeleteTrip(trip.id, displayTitle, e)}
                                                            title="Delete Trip"
                                                            className="p-1 text-gray-300 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors shrink-0"
                                                          >
                                                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                            </svg>
                                                          </button>
                                                        </div>
                                                        <p className="text-[10px] font-bold text-gray-500 uppercase truncate mb-2 pl-5">
                                                          {displayPlate} • <span className="text-gray-400">{displayDriver}</span>
                                                        </p>
                                                        {trip.scheduledStartTime && (
                                                          <div className="pl-5 mb-2 flex items-center gap-1.5 flex-wrap">
                                                            <span className="text-[9px] font-semibold text-gray-400">
                                                              Sched: {format(new Date(trip.scheduledStartTime), 'h:mm a')}
                                                            </span>
                                                            {(() => {
                                                              const v = getDepartureVariance(trip);
                                                              return v ? (
                                                                <span className={`px-1.5 py-0.5 rounded text-[8px] font-black uppercase ${v.badgeClass}`}>
                                                                  {v.label}
                                                                </span>
                                                              ) : null;
                                                            })()}
                                                          </div>
                                                        )}

                                                        <div className="flex items-center justify-between text-[9px] font-black uppercase tracking-widest pl-5">
                                                          <div className="flex items-center gap-2 text-gray-400">
                                                            <svg className="w-2.5 h-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                                            </svg>
                                                            <span>Left: {trip.startTime ? format(new Date(trip.startTime), 'MMM d, p') : 'N/A'}</span>
                                                          </div>
                                                          <div className="flex items-center gap-1.5 font-black text-orange-500 bg-orange-50 px-2.5 py-1 rounded-lg">
                                                            <svg className="w-2 h-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                                                            </svg>
                                                            <span>{Number(trip.distance || 0).toFixed(1)} KM</span>
                                                          </div>
                                                        </div>
                                                      </div>
                                                    );
                                                  })}
                                                </div>
                                              </motion.div>
                                            )}
                                          </AnimatePresence>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </motion.div>
                              )}
                            </AnimatePresence>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Right Pane - Map Playback */}
                  <div className="flex-1 min-w-0 min-h-[480px] bg-white relative flex flex-col">
                    {!selectedTripForPlayback ? (
                      <div className="h-full flex flex-col items-center justify-center text-center p-12">
                        <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center text-gray-300 mb-4">
                          <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                          </svg>
                        </div>
                        <p className="text-sm font-black text-gray-900 uppercase tracking-widest mb-1">Interactive Route Replay</p>
                        <p className="text-xs text-gray-500 max-w-xs">Select a journey from the left panel to reconstruct the route and analyze telemetry playback.</p>
                      </div>
                    ) : (
                      <>
                        {/* Selected Trip Telemetry Summary Header */}
                        <div className="px-6 py-3.5 border-b border-gray-100 bg-white flex flex-wrap items-center justify-between gap-4">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 text-[10px] font-black uppercase bg-orange-100 text-orange-700 rounded-md">
                                {getTripDisplayPlate(selectedTripForPlayback)}
                              </span>
                              <h4 className="text-sm font-bold text-gray-900">{getTripDisplayName(selectedTripForPlayback)}</h4>
                            </div>
                            <p className="text-xs text-gray-500 mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span>Driver: <span className="font-semibold text-gray-700">{getTripDisplayDriver(selectedTripForPlayback)}</span></span>
                              {selectedTripForPlayback.scheduledStartTime && (
                                <span>• Scheduled: <span className="font-semibold text-gray-700">{format(new Date(selectedTripForPlayback.scheduledStartTime), 'MMM d, h:mm a')}</span></span>
                              )}
                              {selectedTripForPlayback.startTime && (
                                <span>• Actually Left: <span className="font-semibold text-gray-900">{format(new Date(selectedTripForPlayback.startTime), 'MMM d, h:mm a')}</span></span>
                              )}
                              {selectedTripForPlayback.endTime && (
                                <span>→ Arrived: <span className="font-semibold text-gray-700">{format(new Date(selectedTripForPlayback.endTime), 'h:mm a')}</span></span>
                              )}
                              {(() => {
                                const v = getDepartureVariance(selectedTripForPlayback);
                                return v ? (
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${v.badgeClass}`}>
                                    {v.label}
                                  </span>
                                ) : null;
                              })()}
                            </p>
                          </div>
                          <div className="flex items-center gap-4 text-xs">
                            <div className="px-3 py-1.5 bg-gray-50 rounded-lg border border-gray-100">
                              <span className="text-gray-400 font-semibold uppercase text-[10px] block">Distance</span>
                              <span className="font-black text-gray-900">{Number(selectedTripForPlayback.distance || 0).toFixed(1)} km</span>
                            </div>
                            <div className="px-3 py-1.5 bg-gray-50 rounded-lg border border-gray-100">
                              <span className="text-gray-400 font-semibold uppercase text-[10px] block">Fuel Used</span>
                              <span className="font-black text-gray-900">{Number(selectedTripForPlayback.fuelConsumption || 0).toFixed(1)} L</span>
                            </div>
                            {Number((selectedTripForPlayback as any).maxSpeed) > 0 && (
                              <div className="px-3 py-1.5 bg-gray-50 rounded-lg border border-gray-100">
                                <span className="text-gray-400 font-semibold uppercase text-[10px] block">Peak / Limit</span>
                                <span className="font-black text-gray-900">{Math.round(Number((selectedTripForPlayback as any).maxSpeed))} km/h</span>
                              </div>
                            )}
                          </div>
                        </div>

                        {playbackLoading ? (
                          <div className="flex-1 flex flex-col items-center justify-center space-y-4">
                            <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
                            <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest animate-pulse">Retrieving GPS Track...</p>
                          </div>
                        ) : !playbackData || playbackData.points.length === 0 ? (
                          <div className="flex-1 flex flex-col items-center justify-center text-center p-12">
                            <p className="text-sm font-black text-gray-900 mb-2">No GPS Data Found</p>
                            <p className="text-xs text-gray-500">We couldn't reconstruct the track for {getTripDisplayPlate(selectedTripForPlayback)} within this timeframe.</p>
                            <button
                              onClick={() => setSelectedTripForPlayback(null)}
                              className="mt-6 text-[10px] font-black text-orange-500 uppercase border-b border-orange-500"
                            >
                              Back to Selection
                            </button>
                          </div>
                        ) : (
                          <div className="flex-1 flex flex-col overflow-hidden p-3">
                            <div className="flex-1">
                              <MapPlayback
                                key={selectedTripForPlayback.id}
                                points={playbackData.points as any}
                              />
                            </div>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Fuel Planning Tab */}
              {activeTab === 'fuel-planning' && (
                <div ref={fuelPlanningTopRef} className="p-6 space-y-8">
                  {/* Instant Fuel Consumption Calculator */}
                  <FuelConsumptionCalculatorCard
                    vehicles={availableVehicles.map((v) => {
                      const matched = fleetSummary.find((fs) => fs.plateNumber === v.plate || fs.vehicleId === v.id);
                      return {
                        id: v.id,
                        plate: v.plate,
                        type: v.type,
                        fuelBaseline: Number(matched?.fuelBaseline || 0) || undefined,
                        currentFuelConsumption: Number(matched?.currentFuelConsumption || 0) || undefined,
                      };
                    })}
                    benchmarkFuelPrice={benchmarkFuelPrice}
                  />

                  {/* Header */}
                  <div className="flex items-center gap-3">
                    <div className="p-3 bg-orange-100 rounded-lg text-orange-600">
                      <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                      </svg>
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-gray-900">Trip Planning & Fuel Estimation</h3>
                      <p className="text-sm text-gray-600">Calculate exact fuel requirements for planned trips</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Left Column - Advanced Trip Planning */}
                    <div className="space-y-4">
                      <div className="flex items-center justify-between mb-4">
                        <h4 className="text-base font-semibold text-gray-900">
                          {fuelPlanningMode === 'advanced' ? 'Advanced Trip Planning' : 'Simple Trip Planning'}
                        </h4>
                        <select
                          value={fuelPlanningMode}
                          onChange={(e) => setFuelPlanningMode(e.target.value as 'simple' | 'advanced')}
                          className="px-3 py-1 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                        >
                          <option value="simple">Simple</option>
                          <option value="advanced">Advanced</option>
                        </select>
                      </div>

                      {fuelPlanningError && (
                        <div className="mb-4 px-4 py-3 bg-red-50 border border-red-200 text-red-700 text-xs font-medium rounded-lg">
                          {fuelPlanningError}
                        </div>
                      )}

                      <div className="space-y-4">
                        {/* From and To Location */}
                        <div className="grid grid-cols-2 gap-4">
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">From Location</label>
                            <input
                              type="text"
                              placeholder="e.g., Ikoyi"
                              value={fuelPlanningForm.fromLocation}
                              onChange={(e) => setFuelPlanningForm({ ...fuelPlanningForm, fromLocation: e.target.value })}
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            />
                          </div>
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">To Location</label>
                            <input
                              type="text"
                              placeholder="e.g., Ikeja"
                              value={fuelPlanningForm.toLocation}
                              onChange={(e) => setFuelPlanningForm({ ...fuelPlanningForm, toLocation: e.target.value })}
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            />
                          </div>
                        </div>

                        {/* Select Vehicle */}
                        <div>
                          <label className="block text-sm font-medium text-gray-700 mb-2">Select Vehicle (Historical Data)</label>
                          <select
                            value={fuelPlanningForm.vehicle}
                            onChange={(e) => {
                              const selectedPlate = e.target.value;
                              const matched = fleetSummary.find(v => v.plateNumber === selectedPlate);
                              const liveTank = matched?.remainingFuel ?? matched?.fuelLevel;
                              setFuelPlanningForm({
                                ...fuelPlanningForm,
                                vehicle: selectedPlate,
                                currentTankLevel: liveTank != null ? String(Math.round(Number(liveTank))) : fuelPlanningForm.currentTankLevel,
                              });
                            }}
                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                          >
                            <option value="">Choose vehicle with history</option>
                            {availableVehicles.map(v => (
                              <option key={v.id} value={v.plate}>
                                {v.plate} - {v.type}
                              </option>
                            ))}
                          </select>
                        </div>

                        {fuelPlanningMode === 'advanced' && (
                          <>
                            {/* Departure Time */}
                            <div>
                              <label className="block text-sm font-medium text-gray-700 mb-2">Departure Time (Traffic Analysis)</label>
                              <input
                                type="datetime-local"
                                value={fuelPlanningForm.departureTime}
                                onChange={(e) => setFuelPlanningForm({ ...fuelPlanningForm, departureTime: e.target.value })}
                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                              />
                            </div>

                            {/* Cargo Weight and Current Tank Level */}
                            <div className="grid grid-cols-2 gap-4">
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Cargo Weight (kg)</label>
                                <input
                                  type="number"
                                  placeholder="0"
                                  value={fuelPlanningForm.cargoWeight}
                                  onChange={(e) => setFuelPlanningForm({ ...fuelPlanningForm, cargoWeight: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                                />
                                <p className="text-xs text-gray-500 mt-1">+8% fuel consumption per 100kg</p>
                              </div>
                              <div>
                                <label className="block text-sm font-medium text-gray-700 mb-2">Current Tank Level (L)</label>
                                <input
                                  type="number"
                                  placeholder="50"
                                  value={fuelPlanningForm.currentTankLevel}
                                  onChange={(e) => setFuelPlanningForm({ ...fuelPlanningForm, currentTankLevel: e.target.value })}
                                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                                />
                                <p className="text-xs text-gray-500 mt-1">For fuel stop recommendations</p>
                              </div>
                            </div>
                          </>
                        )}

                        {/* Include Return Trip */}
                        <div className="flex items-center gap-2">
                          <input
                            type="checkbox"
                            id="includeReturn"
                            checked={fuelPlanningForm.includeReturn}
                            onChange={(e) => setFuelPlanningForm({ ...fuelPlanningForm, includeReturn: e.target.checked })}
                            className="w-4 h-4 text-orange-500 border-gray-300 rounded focus:ring-orange-500"
                          />
                          <label htmlFor="includeReturn" className="text-sm text-gray-700">Include return trip</label>
                        </div>

                        {/* Safety Buffer */}
                        {fuelPlanningMode === 'advanced' && (
                          <div>
                            <label className="block text-sm font-medium text-gray-700 mb-2">Safety Buffer (%)</label>
                            <select
                              value={fuelPlanningForm.safetyBuffer}
                              onChange={(e) => setFuelPlanningForm({ ...fuelPlanningForm, safetyBuffer: e.target.value })}
                              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                            >
                              <option value="15">15% (Recommended)</option>
                              <option value="10">10%</option>
                              <option value="20">20%</option>
                              <option value="25">25%</option>
                            </select>
                          </div>
                        )}

                        {/* Calculate Button */}
                        <button 
                          onClick={handleCalculateFuel}
                          disabled={isCalculatingFuel}
                          className="w-full px-6 py-3 bg-orange-500 text-white text-sm font-medium rounded-lg hover:bg-orange-600 transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
                        >
                          {isCalculatingFuel ? (
                            <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                            </svg>
                          )}
                          {isCalculatingFuel ? 'Calculating Requirements...' : 'Calculate Enhanced Fuel Requirements'}
                        </button>
                      </div>
                    </div>

                    {/* Right Column - Advanced Fuel Analysis */}
                    <div className="space-y-4">
                      <h4 className="font-medium text-gray-900">Advanced Fuel Analysis</h4>
                      {fuelPlanResult ? (
                        <div className="space-y-4">
                          {/* Total Fuel Required Gradient Card */}
                          <div className="rounded-xl border p-4 bg-gradient-to-r from-orange-50 to-orange-100 border-orange-200 text-center">
                            <div className="flex items-center justify-center gap-2 mb-2">
                              <svg className="w-5 h-5 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 20h11M5 20V5a2 2 0 012-2h5a2 2 0 012 2v15M5 10h9" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h2a2 2 0 012 2v4a2 2 0 002 2h0a1 1 0 001-1V9.5a2 2 0 00-.586-1.414L18 5.5" />
                              </svg>
                              <span className="text-sm font-medium text-orange-800">
                                Total Fuel Required{fuelPlanResult.includeReturn ? ' (Round Trip)' : ''}
                              </span>
                            </div>
                            <div className="text-3xl font-bold text-orange-900 mb-1">
                              {fuelPlanResult.estimatedFuel}L
                            </div>
                            <p className="text-xs font-semibold text-orange-700">
                              Est. Cost: ₦{fuelPlanResult.estimatedCost.toLocaleString()}
                            </p>
                            <div className="mt-3 flex items-center justify-center">
                              {fuelPlanResult.sufficientFuel !== false ? (
                                <div className="flex items-center gap-1.5 text-green-700 text-sm font-medium">
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                  </svg>
                                  <span>Sufficient fuel in tank</span>
                                </div>
                              ) : (
                                <div className="flex items-center gap-1.5 text-red-700 text-sm font-medium">
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                                  </svg>
                                  <span>
                                    Refuel needed ({Math.max(0, fuelPlanResult.estimatedFuel - (fuelPlanResult.currentTankLevel ?? 0)).toFixed(1)}L short)
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Current Conditions */}
                          <div className="rounded-xl border border-gray-200 p-4 bg-white">
                            <h5 className="font-medium text-gray-800 mb-3 text-sm">Current Conditions</h5>
                            <div className="grid grid-cols-3 gap-3 text-sm">
                              <div className="text-center p-3 bg-blue-50 rounded-lg">
                                <svg className="w-6 h-6 mx-auto mb-1.5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                                </svg>
                                <div className="font-medium text-gray-900">{fuelPlanResult.optimalSpeed}</div>
                                <div className="text-xs text-gray-600">Optimal speed</div>
                              </div>
                              <div className="text-center p-3 bg-red-50 rounded-lg">
                                <svg className="w-6 h-6 mx-auto mb-1.5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 17H3v-5l2-5h11l3 5v5h-2m-2 0H9" />
                                  <circle cx="7" cy="17" r="2" strokeWidth={2} />
                                  <circle cx="17" cy="17" r="2" strokeWidth={2} />
                                </svg>
                                <div className="font-medium text-gray-900 capitalize">{fuelPlanResult.trafficCondition || 'moderate traffic'}</div>
                                <div className="text-xs text-gray-600">{(fuelPlanResult.trafficAdjustmentPercent ?? 0) > 0 ? 'Peak hours' : 'Off-peak'}</div>
                              </div>
                              <div className="text-center p-3 bg-green-50 rounded-lg">
                                <svg className="w-6 h-6 mx-auto mb-1.5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                <div className="font-medium text-gray-900">{fuelPlanResult.currentTankLevel ?? fuelPlanningForm.currentTankLevel}L</div>
                                <div className="text-xs text-gray-600">Current tank</div>
                              </div>
                            </div>
                          </div>

                          {/* Route Analysis */}
                          <div className="rounded-xl border border-gray-200 p-4 bg-white">
                            <h5 className="font-medium text-gray-800 mb-3 text-sm">Route Analysis</h5>
                            <div className="grid grid-cols-2 gap-3 text-sm">
                              <div className="space-y-2">
                                <div className="flex justify-between">
                                  <span className="text-gray-500">Distance:</span>
                                  <span className="font-medium text-gray-900">{fuelPlanResult.estimatedDistance} km</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-gray-500">Est. Duration:</span>
                                  <span className="font-medium text-gray-900">{fuelPlanResult.estimatedDurationMins ?? Math.round((fuelPlanResult.estimatedDistance / 45) * 60)} min</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-gray-500">Traffic Factor:</span>
                                  <span className="font-medium text-gray-900">{fuelPlanResult.trafficFactor ?? 1.0}x</span>
                                </div>
                              </div>
                              <div className="space-y-2">
                                <div className="flex justify-between">
                                  <span className="text-gray-500">Efficiency:</span>
                                  <span className="font-medium text-gray-900">{fuelPlanResult.efficiencyL100km ?? 12} L/100km</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-gray-500">Cargo Load:</span>
                                  <span className="font-medium text-gray-900">{Number(fuelPlanningForm.cargoWeight) || 0} kg</span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-gray-500">Safety Margin:</span>
                                  <span className="font-medium text-gray-900">{fuelPlanResult.safetyBufferPercent ?? 15}%</span>
                                </div>
                              </div>
                            </div>
                          </div>

                          {/* Detailed Fuel Calculation */}
                          <div className="space-y-2">
                            <h5 className="font-medium text-gray-800 text-sm">Detailed Fuel Calculation</h5>
                            <div className="space-y-2 text-sm">
                              <div className="flex justify-between items-center p-3 bg-gray-50 rounded-lg">
                                <div>
                                  <span className="text-gray-700 font-medium">Base Fuel Required</span>
                                  <p className="text-xs text-gray-500">
                                    {fuelPlanResult.estimatedDistance}km @ {fuelPlanResult.efficiencyL100km ?? 12} L/100km
                                  </p>
                                </div>
                                <span className="font-semibold text-gray-900">{fuelPlanResult.baseFuel ?? fuelPlanResult.estimatedFuel}L</span>
                              </div>

                              <div className="flex justify-between items-center p-3 bg-yellow-50 rounded-lg">
                                <div>
                                  <span className="text-gray-700 font-medium">Traffic Adjustment</span>
                                  <p className="text-xs text-gray-500">
                                    {(fuelPlanResult.trafficAdjustmentPercent ?? 0) > 0
                                      ? `${fuelPlanResult.trafficAdjustmentPercent}% peak-hour traffic adjustment`
                                      : 'Off-peak departure (no surcharge)'}
                                  </p>
                                </div>
                                <span className="font-semibold text-yellow-700">+{fuelPlanResult.trafficAdjustmentFuel ?? 0}L</span>
                              </div>

                              <div className="flex justify-between items-center p-3 bg-purple-50 rounded-lg">
                                <div>
                                  <span className="text-gray-700 font-medium">Cargo Weight Impact</span>
                                  <p className="text-xs text-gray-500">{Number(fuelPlanningForm.cargoWeight) || 0}kg cargo load (+8% per 100kg)</p>
                                </div>
                                <span className="font-semibold text-purple-700">+{fuelPlanResult.cargoImpactFuel ?? 0}L</span>
                              </div>

                              <div className="flex justify-between items-center p-3 bg-slate-50 rounded-lg">
                                <div>
                                  <span className="text-gray-700 font-medium">Safety Buffer</span>
                                  <p className="text-xs text-gray-500">{fuelPlanResult.safetyBufferPercent ?? 15}% safety margin</p>
                                </div>
                                <span className="font-semibold text-slate-700">+{fuelPlanResult.safetyBufferFuel ?? 0}L</span>
                              </div>
                            </div>
                          </div>

                          {/* Recommended Fuel Stations */}
                          {fuelPlanResult.recommendedStations && fuelPlanResult.recommendedStations.length > 0 && (
                            <div className="space-y-2 pt-1">
                              <div className="flex items-center justify-between">
                                <h6 className="font-medium text-gray-800 text-sm flex items-center gap-2">
                                  <svg className="w-4 h-4 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                  </svg>
                                  Recommended Fuel Stations
                                </h6>
                                <button
                                  type="button"
                                  onClick={() => setShowFuelStations(!showFuelStations)}
                                  className="px-3 py-1 text-xs font-medium border border-gray-300 rounded-md hover:bg-gray-50 text-gray-700"
                                >
                                  {showFuelStations ? `Hide ${fuelPlanResult.recommendedStations.length} stations` : `Show ${fuelPlanResult.recommendedStations.length} stations`}
                                </button>
                              </div>

                              {showFuelStations && (
                                <div className="space-y-2">
                                  {fuelPlanResult.recommendedStations.map((st, idx) => (
                                    <div key={idx} className="rounded-xl border border-gray-200 p-3 bg-white flex items-center justify-between">
                                      <div>
                                        <div className="flex items-center gap-2">
                                          <span className="text-sm font-semibold text-gray-900">{st.name}</span>
                                          <span className="px-2 py-0.5 rounded-md text-[11px] font-medium border border-gray-200 bg-gray-50 text-gray-700">
                                            {st.brand}
                                          </span>
                                        </div>
                                        <p className="text-xs text-gray-500 mt-1">
                                          {st.detourKm}km detour • {st.detourMins} min • {st.hours}
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-1 text-xs font-semibold text-gray-700">
                                        <svg className="w-3.5 h-3.5 text-yellow-500 fill-yellow-500" viewBox="0 0 24 24">
                                          <path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
                                        </svg>
                                        <span>{st.rating}/5</span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {/* Advanced Data Sources */}
                          <div className="p-3 bg-gray-100 rounded-lg">
                            <h6 className="font-medium text-gray-800 text-xs mb-1.5">Advanced Data Sources</h6>
                            <ul className="text-xs text-gray-600 space-y-1">
                              <li>• Historical Vehicle Data: {fuelPlanResult.efficiencyL100km ?? 12} L/100km baseline efficiency</li>
                              <li>• Real-time Route Data: OpenStreetMap &amp; OSRM driving distance</li>
                              <li>• Departure Traffic Factor: {fuelPlanResult.trafficFactor ?? 1.0}x</li>
                              <li>• Tank Reconciliation: Live vehicle fuel level &amp; safety buffer</li>
                            </ul>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-gray-50 border border-gray-200 rounded-xl p-6 text-center h-full flex flex-col justify-center min-h-[380px]">
                          <svg className="w-16 h-16 text-gray-300 mx-auto mb-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                          </svg>
                          <p className="text-sm font-bold text-gray-600 mb-2">Awaiting Trip Parameters</p>
                          <p className="text-xs text-gray-500">Configure your trip details and click calculate to view the advanced fuel analysis.</p>
                          <ul className="text-xs text-gray-500 space-y-1 text-left mt-6 mx-auto w-fit">
                            <li className="flex gap-2 items-center"><div className="w-1 h-1 bg-gray-400 rounded-full"></div> Real-time route optimization</li>
                            <li className="flex gap-2 items-center"><div className="w-1 h-1 bg-gray-400 rounded-full"></div> Expected fuel consumption</li>
                            <li className="flex gap-2 items-center"><div className="w-1 h-1 bg-gray-400 rounded-full"></div> Historical vehicle efficiency</li>
                            <li className="flex gap-2 items-center"><div className="w-1 h-1 bg-gray-400 rounded-full"></div> Station &amp; rest stop suggestions</li>
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Popular Routes - Enhanced Analysis */}
                  <div className="border-t border-gray-200 pt-6">
                    <h3 className="font-semibold text-gray-900 mb-4">Popular Routes - Enhanced Analysis</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {[
                        { from: 'Ikoyi', to: 'Ikeja', distance: '32.5 km', note: 'Lagos Mainland Corridor' },
                        { from: 'Victoria Island', to: 'Airport', distance: '28.0 km', note: 'MMIA Express Route' },
                        { from: 'Lagos', to: 'Ibadan', distance: '135.0 km', note: 'Interstate Expressway' },
                        { from: 'Abuja', to: 'Airport', distance: '42.0 km', note: 'Airport Road Corridor' },
                        { from: 'Port Harcourt', to: 'Aba', distance: '65.0 km', note: 'South-South Transit' },
                        { from: 'Kano', to: 'Kaduna', distance: '230.0 km', note: 'Northern Haulage Route' },
                      ].map((route) => (
                        <div key={`${route.from}-${route.to}`} className="rounded-xl border border-gray-200 p-4 bg-white hover:border-orange-300 transition-colors flex flex-col justify-between gap-3">
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-sm text-gray-900">{route.from} &rarr; {route.to}</span>
                              <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-orange-50 text-orange-700">{route.distance}</span>
                            </div>
                            <p className="text-xs text-gray-500 mt-1">{route.note}</p>
                          </div>
                          <button
                            type="button"
                            disabled={isCalculatingFuel}
                            onClick={() => handleAnalyzePopularRoute(route.from, route.to)}
                            className="w-full py-2 px-3 text-xs font-semibold text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-lg transition-colors disabled:opacity-50"
                          >
                            {isCalculatingFuel ? 'Analyzing...' : 'Analyze This Route'}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Driver Performance Tab */}
              {activeTab === 'driver-performance' && (
                <div className="p-6">
                  {/* Top Performers Scorecard */}
                  {isDriverScorecardLoading ? (
                    <div className="flex justify-center py-20">
                      <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-orange-500"></div>
                    </div>
                  ) : driverScorecard && driverScorecard.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                      {driverScorecard.map((driver, index) => {
                        const isTop = driver.score >= 90;
                        const isGood = driver.score >= 70 && driver.score < 90;
                        const badgeBg = isTop ? 'bg-green-50 text-green-700 border border-green-200' : isGood ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'bg-orange-50 text-orange-700 border border-orange-200';
                        
                        return (
                          <div key={index} className="bg-white border border-gray-200 rounded-3xl p-6 hover:shadow-md transition-shadow flex flex-col justify-between">
                            <div>
                              <div className="flex items-start justify-between mb-4 gap-2">
                                <div>
                                  <h3 className="text-sm font-bold text-gray-900">{driver.name}</h3>
                                  <p className="text-[11px] font-semibold text-gray-500 mt-0.5">
                                    {(driver as any).vehiclePlate || 'Unassigned Vehicle'}
                                  </p>
                                </div>
                                <span className={`px-2.5 py-1 text-[10px] font-bold rounded-full uppercase tracking-wider shrink-0 ${badgeBg}`}>
                                  {driver.rankLabel}
                                </span>
                              </div>

                              <div className="space-y-3 mb-5">
                                <div>
                                  <div className="flex items-center justify-between text-xs mb-1">
                                    <span className="text-gray-500 font-medium">Fuel Efficiency</span>
                                    <span className="font-bold text-gray-900">{driver.fuelEfficiency} km/L</span>
                                  </div>
                                  <div className="w-full bg-gray-100 rounded-full h-1.5">
                                    <div className="bg-orange-500 h-1.5 rounded-full" style={{ width: `${Math.min(100, (driver.fuelEfficiency / 15) * 100)}%` }}></div>
                                  </div>
                                </div>
                                <div>
                                  <div className="flex items-center justify-between text-xs mb-1">
                                    <span className="text-gray-500 font-medium">Overall Score</span>
                                    <span className="font-bold text-gray-900">{driver.score}%</span>
                                  </div>
                                  <div className="w-full bg-gray-100 rounded-full h-1.5">
                                    <div className={`h-1.5 rounded-full ${driver.score >= 80 ? 'bg-green-500' : driver.score >= 60 ? 'bg-amber-500' : 'bg-red-500'}`} style={{ width: `${driver.score}%` }}></div>
                                  </div>
                                </div>
                                <div>
                                  <div className="flex items-center justify-between text-xs mb-1.5">
                                    <span className="text-gray-500 font-medium">Safety Incidents</span>
                                    <span className={`font-bold ${driver.safetyIncidents > 0 ? 'text-red-500' : 'text-gray-900'}`}>
                                      {driver.safetyIncidents}
                                    </span>
                                  </div>
                                  <div className="flex flex-wrap gap-1.5 text-[10px] font-semibold">
                                    <span className={`px-2 py-0.5 rounded-md ${(driver as any).speeding > 0 ? 'bg-red-50 text-red-700' : 'bg-gray-50 text-gray-500'}`}>
                                      Speeding: {(driver as any).speeding ?? 0}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded-md ${(driver as any).harshBraking > 0 ? 'bg-orange-50 text-orange-700' : 'bg-gray-50 text-gray-500'}`}>
                                      Braking: {(driver as any).harshBraking ?? 0}
                                    </span>
                                    <span className={`px-2 py-0.5 rounded-md ${(driver as any).harshAcceleration > 0 ? 'bg-amber-50 text-amber-700' : 'bg-gray-50 text-gray-500'}`}>
                                      Accel: {(driver as any).harshAcceleration ?? 0}
                                    </span>
                                  </div>
                                </div>
                              </div>
                            </div>

                            <div className="border-t border-gray-100 pt-4">
                              <div className="grid grid-cols-2 gap-4 text-xs">
                                <div>
                                  <p className="text-gray-400 font-medium uppercase tracking-wider text-[10px]">Total Distance</p>
                                  <p className="font-bold text-gray-900 mt-0.5">{driver.totalDistance.toLocaleString()} km</p>
                                </div>
                                <div>
                                  <p className="text-gray-400 font-medium uppercase tracking-wider text-[10px]">Avg Cost/KM</p>
                                  <p className="font-bold text-gray-900 mt-0.5">₦{Number(driver.costPerKm || 0).toLocaleString()}/km</p>
                                </div>
                              </div>
                              <div className="flex gap-2 mt-5">
                                <button
                                  onClick={() => navigate('/driver-intelligence')}
                                  className="flex-1 px-3 py-2 bg-gray-50 hover:bg-gray-100 border border-gray-200 text-gray-700 text-xs font-bold uppercase tracking-wider rounded-xl transition-all active:scale-95"
                                >
                                  View Details
                                </button>
                                <button
                                  onClick={() => navigate('/driver-intelligence')}
                                  className="flex-1 px-3 py-2 bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold uppercase tracking-wider rounded-xl transition-all shadow-md shadow-orange-500/20 active:scale-95"
                                >
                                  {driver.actionLabel}
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="bg-white border border-gray-200 rounded-3xl p-12 text-center mb-6">
                      <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-300">
                        <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
                        </svg>
                      </div>
                      <p className="text-gray-900 font-bold uppercase tracking-wider text-xs">No driver performance records available</p>
                      <p className="text-xs text-gray-500 mt-1">Assign drivers to vehicles to begin tracking performance.</p>
                    </div>
                  )}

                  {/* Bottom Metrics */}
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-white border border-gray-200 rounded-lg p-4 text-center">
                      <p className="text-xs text-gray-600 mb-1">Avg Driver Score</p>
                      <p className="text-lg font-bold text-gray-900">
                        {driverScorecard && driverScorecard.length > 0
                          ? `${Math.round(driverScorecard.reduce((s, d) => s + d.score, 0) / driverScorecard.length)}%`
                          : '0%'}
                      </p>
                      <p className="text-xs text-green-600">{driverScorecard?.length || 0} tracked drivers</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-lg p-4 text-center">
                      <p className="text-xs text-gray-600 mb-1">Estimated Savings</p>
                      <p className="text-lg font-bold text-gray-900">₦{(analyticsStats.costSavings ?? 0).toLocaleString()}</p>
                      <p className="text-xs text-blue-600">Cost avoidance</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-lg p-4 text-center">
                      <p className="text-xs text-gray-600 mb-1">On-Time Rate</p>
                      <p className="text-lg font-bold text-gray-900">{analyticsStats.onTimeRate}%</p>
                      <p className="text-xs text-purple-600">SLA adherence</p>
                    </div>
                    <div className="bg-white border border-gray-200 rounded-lg p-4 text-center">
                      <p className="text-xs text-gray-600 mb-1">Avg Efficiency</p>
                      <p className="text-lg font-bold text-gray-900">{analyticsStats.avgEfficiency} km/L</p>
                      <p className="text-xs text-orange-600">Fleet average</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Dispatch & Transport Operations Research Tab */}
              {activeTab === 'dispatch-or' && <DispatchTransportOptimizerPanel />}
            </div>
          </div>
        </main>

        {/* Playback Slide-over */}
        <AnimatePresence>
          {isPlaybackOpen && (
            <div className="fixed inset-0 z-[100] flex justify-end">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setIsPlaybackOpen(false)}
                className="absolute inset-0 bg-black/40 backdrop-blur-sm"
              />
              <motion.div
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ type: 'spring', damping: 25, stiffness: 200 }}
                className="relative w-full max-w-lg bg-white shadow-2xl h-full flex flex-col"
              >
                <div className="p-6 border-b border-gray-100 flex items-center justify-between bg-gray-50">
                  <div>
                    <h3 className="text-lg font-black text-gray-900 tracking-tight">Route Playback</h3>
                    <p className="text-xs text-gray-500 font-medium">{playbackTitle}</p>
                  </div>
                  <button
                    onClick={() => setIsPlaybackOpen(false)}
                    className="p-2 rounded-full hover:bg-gray-200 text-gray-400 transition-colors"
                  >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>

                <div className="flex-1 overflow-hidden p-6 bg-gray-50/30">
                  {playbackLoading ? (
                    <div className="h-full flex flex-col items-center justify-center space-y-4">
                      <div className="w-10 h-10 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
                      <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest animate-pulse">Reconstructing Route...</p>
                    </div>
                  ) : !playbackData || playbackData.points.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-center space-y-4 px-12">
                      <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center text-gray-300">
                        <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                        </svg>
                      </div>
                      <div>
                        <p className="text-sm font-bold text-gray-900 mb-1">No playback data available</p>
                        <p className="text-xs text-gray-500">We couldn't find any GPS coordinates for this trip's time range.</p>
                      </div>
                    </div>
                  ) : (
                    <div className="h-full flex flex-col">
                      <div className="flex-1 min-h-[400px] mb-6 rounded-2xl overflow-hidden shadow-sm border border-gray-100">
                        <MapPlayback points={playbackData.points as any} />
                      </div>

                      <div className="bg-white rounded-2xl p-6 border border-gray-100 shadow-sm">
                        <h4 className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4">Detailed Route Logs</h4>
                        <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2 custom-scrollbar">
                          {playbackData.points.map((point, idx) => (
                            <div key={idx} className="flex items-center justify-between py-3 border-b border-gray-50 last:border-0 hover:bg-gray-50/50 transition-colors px-2 rounded-lg">
                              <div className="flex items-center gap-3">
                                <div className={`w-2 h-2 rounded-full ${point.ignition === 'ON' ? 'bg-green-500' : 'bg-red-500'}`} />
                                <div>
                                  <p className="text-sm font-black text-gray-900">{point.gpsSpeed} KM/H</p>
                                  <p className="text-[10px] font-bold text-gray-400 tabular-nums">
                                    {format(new Date(point.gpsTime), 'MMM d, HH:mm:ss')}
                                  </p>
                                </div>
                              </div>
                              <div className="text-right">
                                <span className={`text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase ${point.ignition === 'ON' ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-500'}`}>
                                  {point.ignition === 'ON' ? 'Running' : 'Engine Off'}
                                </span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </motion.div>
            </div>
          )}
        </AnimatePresence>
      </>
    </DashboardLayout>
  );
};

export default TripManagementPage;
