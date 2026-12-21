import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchFuelForecasts } from '@/store/slices/fuelForecastSlice';
import { fetchWalletBalance } from '@/store/slices/walletSlice';
import { verifyPaystackTopUp } from '@/services/walletService';
import MaintenanceWalletTopUpModal from '@/components/MaintenanceWalletTopUpModal';
import { fetchMaintenanceOverview, fetchAnalyticsSummary, fetchPredictiveAnalytics, fetchWorkOrders, createWorkOrderThunk, updateWorkOrderThunk } from '@/store/slices/vehicleMaintenanceSlice';
import { fetchVehicles, fetchVehicleDashboard } from '@/store/slices/vehiclesSlice';
import VehicleDashboardModal from '@/components/VehicleDashboardModal';
import CreateWorkOrderModal from '@/components/CreateWorkOrderModal';
import ReportBreakdownModal from '@/components/ReportBreakdownModal';
import UpdateWorkOrderStatusModal from '@/components/UpdateWorkOrderStatusModal';
import WorkOrderDetailsModal from '@/components/WorkOrderDetailsModal';
import MaintenanceVendorsTab from '@/components/MaintenanceVendorsTab';
import PredictiveBreakdownRiskCard from '@/components/analytics/PredictiveBreakdownRiskCard';
import {
  getMaintenanceVendors,
  addMaintenanceVendor,
  updateMaintenanceVendor,
  deleteMaintenanceVendor,
  type MaintenanceVendor,
} from '@/services/settingsApi';
import {
  dispatchWorkOrderToVendor,
  type WorkOrder,
  type DispatchWorkOrderResponse,
} from '@/services/vehicleService';
import api from '@/services/api';
import { downloadWorkOrderPdf, exportWorkOrdersCsv } from '@/utils/workOrderExport';

const VehicleMaintenancePage: React.FC = () => {
  const dispatch = useAppDispatch();
  const [searchParams, setSearchParams] = useSearchParams();
  const { data: forecastData } = useAppSelector((state) => state.fuelForecast);
  const { overview, analyticsSummary, predictiveAnalytics, isPredictiveLoading, workOrders: realWorkOrders } = useAppSelector((state) => state.vehicleMaintenance);
  const { vehicles: fleetVehicles } = useAppSelector((state) => state.vehicles);
  const walletBalance = useAppSelector((state) => state.wallet.balance);
  const [showWalletTopUpModal, setShowWalletTopUpModal] = useState(false);
  const [walletNotice, setWalletNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const psRef = searchParams.get('paystack_ref') || searchParams.get('reference');
    if (!psRef) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await verifyPaystackTopUp(psRef);
        if (cancelled) return;
        dispatch(fetchWalletBalance());
        setWalletNotice({
          type: 'success',
          text: res.alreadyVerified
            ? `Payment ${psRef} was already verified and credited.`
            : `Payment ${psRef} verified! Maintenance wallet credited.`,
        });
      } catch (err: any) {
        if (cancelled) return;
        setWalletNotice({
          type: 'error',
          text: err?.response?.data?.message || err?.message || 'Unable to verify Paystack payment.',
        });
      } finally {
        if (!cancelled) {
          const next = new URLSearchParams(searchParams);
          next.delete('paystack_ref');
          next.delete('reference');
          next.delete('trxref');
          setSearchParams(next, { replace: true });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [searchParams, setSearchParams, dispatch]);
  const [activeTab, setActiveTab] = useState('overview');
  const [selectedVehicleId, setSelectedVehicleId] = useState<string | null>(null);
  const [showDashboardModal, setShowDashboardModal] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isBreakdownModalOpen, setIsBreakdownModalOpen] = useState(false);
  
  const [selectedWorkOrderForUpdate, setSelectedWorkOrderForUpdate] = useState<WorkOrder | null>(null);
  const [selectedWorkOrderForDetails, setSelectedWorkOrderForDetails] = useState<WorkOrder | null>(null);
  const [showCompletedOrders, setShowCompletedOrders] = useState(false);
  const [quoteBusyId, setQuoteBusyId] = useState<string | null>(null);

  const handleQuoteDecision = async (
    workOrderId: string,
    decision: 'APPROVE' | 'REQUEST_REVISION',
    settlementMode: 'DIRECT_CLIENT' | 'ESN_MANAGED' = 'DIRECT_CLIENT',
  ) => {
    let note: string | undefined;
    if (decision === 'REQUEST_REVISION') {
      const entered = window.prompt('Enter revision note for the workshop:');
      if (!entered) return;
      note = entered;
    }
    setQuoteBusyId(workOrderId);
    try {
      await api.post(`/client/vehicles/work-orders/${workOrderId}/quote-decision`, {
        decision,
        settlementMode,
        ...(note ? { note } : {}),
      });
      dispatch(fetchWorkOrders());
      dispatch(fetchWalletBalance());
    } catch (err: any) {
      alert(err?.response?.data?.message || 'Failed to update quote decision.');
    } finally {
      setQuoteBusyId(null);
    }
  };

  const pendingVendorQuotes = (realWorkOrders || []).filter((wo: any) => wo?.quoteStatus === 'PENDING_APPROVAL');
  const maintenanceEscrowTotal = (realWorkOrders || [])
    .filter((wo: any) => wo?.walletDebited && wo?.paymentStatus !== 'PAID')
    .reduce((sum: number, wo: any) => sum + Number(wo?.walletDebitedAmount || wo?.vendorQuotedCost || 0), 0);

  // Scheduling Form State
  const [scheduleVehicleId, setScheduleVehicleId] = useState('');
  const [scheduleServiceType, setScheduleServiceType] = useState('');
  const [scheduleBasis, setScheduleBasis] = useState('');
  const [scheduleVendor, setScheduleVendor] = useState('');

  // Maintenance Vendors State
  const [approvedVendors, setApprovedVendors] = useState<MaintenanceVendor[]>([]);
  const [recommendedVendors, setRecommendedVendors] = useState<MaintenanceVendor[]>([]);
  const [loadingVendors, setLoadingVendors] = useState(true);

  // Magic-Link Dispatch Modal State
  const [dispatchOrder, setDispatchOrder] = useState<WorkOrder | null>(null);
  const [dispatchEmail, setDispatchEmail] = useState('');
  const [dispatchPhone, setDispatchPhone] = useState('');
  const [dispatching, setDispatching] = useState(false);
  const [dispatchResult, setDispatchResult] = useState<DispatchWorkOrderResponse | null>(null);
  const [copiedMagicLink, setCopiedMagicLink] = useState(false);

  const openDispatchModal = (order: WorkOrder) => {
    setDispatchOrder(order);
    setDispatchResult(null);
    setCopiedMagicLink(false);
    const sc = (order.serviceCenter || '').trim().toLowerCase();
    const matchedVendor =
      approvedVendors.find((v) => v.name.trim().toLowerCase() === sc) ||
      recommendedVendors.find((v) => v.name.trim().toLowerCase() === sc);
    setDispatchEmail(order.vendorEmail || matchedVendor?.email || '');
    setDispatchPhone(order.vendorPhone || matchedVendor?.phone || '');
  };

  const handleDispatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dispatchOrder) return;
    try {
      setDispatching(true);
      const res = await dispatchWorkOrderToVendor(dispatchOrder.id, {
        ...(dispatchOrder.serviceCenter ? { vendorName: dispatchOrder.serviceCenter } : {}),
        ...(dispatchEmail.trim() ? { vendorEmail: dispatchEmail.trim() } : {}),
        ...(dispatchPhone.trim() ? { vendorPhone: dispatchPhone.trim() } : {}),
        sendEmail: Boolean(dispatchEmail.trim()),
      });
      setDispatchResult(res);
      dispatch(fetchWorkOrders());
    } catch (err: any) {
      alert(err?.response?.data?.message || err?.message || 'Failed to dispatch work order');
    } finally {
      setDispatching(false);
    }
  };
  const [preselectedWorkOrderVendor, setPreselectedWorkOrderVendor] = useState('');
  const [preselectedWorkOrderVehicleId, setPreselectedWorkOrderVehicleId] = useState('');

  const loadVendors = async () => {
    try {
      setLoadingVendors(true);
      const res = await getMaintenanceVendors();
      setApprovedVendors(res.vendors || []);
      setRecommendedVendors(res.recommendedCatalog || []);
    } catch (err) {
      console.error('Failed to load maintenance vendors:', err);
    } finally {
      setLoadingVendors(false);
    }
  };

  const handleAddVendor = async (payload: Partial<MaintenanceVendor> & { name: string }) => {
    const res = await addMaintenanceVendor(payload);
    setApprovedVendors(res.vendors || []);
  };

  const handleTogglePreferredVendor = async (vendor: MaintenanceVendor) => {
    const res = await updateMaintenanceVendor(vendor.id, { isPreferred: !vendor.isPreferred });
    setApprovedVendors(res.vendors || []);
  };

  const handleDeleteVendor = async (vendorId: string) => {
    if (!window.confirm('Remove this vendor from your approved maintenance vendors?')) return;
    const res = await deleteMaintenanceVendor(vendorId);
    setApprovedVendors(res.vendors || []);
  };

  const handleAssignWorkOrderToVendor = (vendorName: string) => {
    setPreselectedWorkOrderVendor(vendorName);
    setIsCreateModalOpen(true);
  };

  const handleCreateSchedule = () => {
    if (!scheduleVehicleId || !scheduleServiceType) {
      alert('Please select a vehicle and service type.');
      return;
    }
    
    let type: 'PREVENTIVE' | 'CORRECTIVE' | 'INSPECTION' = 'PREVENTIVE';
    if (scheduleServiceType.includes('Inspection') || scheduleServiceType.includes('Diagnostics')) type = 'INSPECTION';
    if (scheduleServiceType.includes('Repair')) type = 'CORRECTIVE';

    dispatch(createWorkOrderThunk({
      vehicleId: scheduleVehicleId,
      type,
      title: scheduleServiceType,
      description: `Automated maintenance schedule based on ${scheduleBasis || 'standard basis'}`,
      ...(scheduleVendor ? { serviceCenter: scheduleVendor } : {}),
      scheduledDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString() // Scheduled for 7 days from now
    })).unwrap().then(() => {
        setScheduleVehicleId('');
        setScheduleServiceType('');
        setScheduleBasis('');
        setScheduleVendor('');
        setActiveTab('work-orders'); // switch to work orders tab to see it
    }).catch((err) => {
        alert(err.message || 'Failed to create maintenance schedule');
    });
  };

  const handleOpenDashboard = (vehicleId: string) => {
    dispatch(fetchVehicleDashboard(vehicleId));
    setShowDashboardModal(true);
  };

  useEffect(() => {
    dispatch(fetchFuelForecasts());
    dispatch(fetchMaintenanceOverview());
    dispatch(fetchWorkOrders());
    dispatch(fetchAnalyticsSummary());
    dispatch(fetchVehicles({ page: 1, limit: 500 }));
    loadVendors();
  }, [dispatch]);

  const modelPerformance = forecastData?.performance || {
    accuracy: 94,
    precision: 92,
    recall: 89,
    trainingPoints: 12500,
    lastUpdate: new Date().toISOString()
  };

  // Real data for vehicle profiles (prefer authoritative backend evaluation from overview.upcomingVehicles)
  const upcomingByVehicleId = new Map<string, any>(
    (Array.isArray((overview as any)?.upcomingVehicles) ? (overview as any).upcomingVehicles : []).map((u: any) => [
      u.vehicleId,
      u,
    ])
  );

  const vehicleProfiles = fleetVehicles.map(vehicle => {
    const evalData = upcomingByVehicleId.get(vehicle.id);
    const mileage = evalData?.currentOdometer != null
      ? Number(evalData.currentOdometer)
      : Number((vehicle as any).currentMileage ?? (vehicle as any).deviceAccumulatedMileage ?? vehicle.mileage ?? 0);

    // Find last service from completed work orders OR Admin onboarding lastServiceDate
    const vehicleWorkOrders = realWorkOrders.filter(wo => wo.vehicleId === vehicle.id);
    const completedOrders = vehicleWorkOrders
      .filter(wo => wo.status === 'COMPLETED')
      .sort((a, b) => new Date(b.completedDate || 0).getTime() - new Date(a.completedDate || 0).getTime());

    const completedTime = completedOrders.length > 0 && completedOrders[0].completedDate
      ? new Date(completedOrders[0].completedDate).getTime()
      : 0;
    const onboardedTime = (evalData?.lastServiceDate || (vehicle as any).lastServiceDate)
      ? new Date(evalData?.lastServiceDate || (vehicle as any).lastServiceDate).getTime()
      : 0;
    const latestServiceTime = Math.max(completedTime, onboardedTime);
    const lastServiceDate = latestServiceTime > 0
      ? new Date(latestServiceTime).toLocaleDateString()
      : 'Not recorded';

    // Calculate monthly cost
    const oneMonthAgo = new Date();
    oneMonthAgo.setMonth(oneMonthAgo.getMonth() - 1);
    const monthlyCost = vehicleWorkOrders
      .filter(wo => new Date(wo.scheduledDate) >= oneMonthAgo)
      .reduce((sum, wo) => sum + (wo.cost || 0), 0);

    const rateVal = Number((vehicle as any).currentFuelConsumption || (vehicle as any).fuelBaseline || 0);
    const fuelEfficiency = rateVal > 0 ? `${rateVal.toFixed(1)} L/100km` : 'N/A';

    const inProgressOrders = vehicleWorkOrders.filter(wo => wo.status === 'IN_PROGRESS');
    const openCorrectiveCount = vehicleWorkOrders.filter(
      wo => wo.type === 'CORRECTIVE' && (wo.status === 'PENDING' || wo.status === 'IN_PROGRESS')
    ).length;
    const downtimeHours = inProgressOrders.reduce((sum, wo) => {
      const startMs = new Date(wo.createdAt || wo.scheduledDate).getTime();
      return sum + Math.max(1, Math.round((Date.now() - startMs) / (1000 * 60 * 60)));
    }, 0);

    const lastSvcOdo = evalData?.lastServiceOdometer != null
      ? Number(evalData.lastServiceOdometer)
      : Number((vehicle as any).lastServiceOdometer) || Number(vehicle.baseOdometer) || 0;
    const rawInt = Number(evalData?.serviceInterval ?? (vehicle as any).serviceInterval);
    const intervalKm = rawInt > 0 && rawInt !== 15000 ? rawInt : 5000;
    const nextServiceOdo = evalData?.nextServiceOdometer != null
      ? Number(evalData.nextServiceOdometer)
      : lastSvcOdo + intervalKm;
    const distanceSince = evalData?.distanceSinceService != null
      ? Number(evalData.distanceSinceService)
      : Math.max(0, mileage - lastSvcOdo);
    const kmLeft = nextServiceOdo - mileage;

    // Cycle-based health score (freshly serviced = ~100%, decays with service cycle progress & overdue/corrective flags)
    const cycleRatio = Math.min(1.5, distanceSince / intervalKm);
    const baseCycleHealth = 100 - Math.min(1, cycleRatio) * 28 - (kmLeft <= 0 ? 22 : 0) - openCorrectiveCount * 10;
    const healthScore = Math.max(35, Math.min(100, Math.round(baseCycleHealth)));
    const alertCount = (kmLeft <= 500 ? 1 : 0) + openCorrectiveCount;

    return {
      id: vehicle.id,
      plateNumber: vehicle.plateNumber,
      model: `${vehicle.year || ''} ${vehicle.make || ''} ${vehicle.model || ''}`.trim(),
      mileage: `${Math.round(mileage).toLocaleString()} km`,
      healthScore,
      healthColor: kmLeft <= 0 ? 'red' : kmLeft <= 500 || healthScore < 80 ? 'yellow' : 'green',
      lastService: lastServiceDate,
      lastServiceOdo: `${Math.round(lastSvcOdo).toLocaleString()} km`,
      remainingText: kmLeft <= 0 ? `Overdue by ${Math.abs(Math.round(kmLeft)).toLocaleString()} km` : `${Math.round(kmLeft).toLocaleString()} km left`,
      isOverdue: kmLeft <= 0,
      isApproaching: kmLeft > 0 && kmLeft <= 500,
      serviceDue: `${Math.round(nextServiceOdo).toLocaleString()} km`,
      fuelEfficiency,
      downtime: `${downtimeHours}h`,
      monthlyCost: monthlyCost,
      predictiveAlerts: alertCount,
      statusDot: kmLeft <= 0 ? 'red' : kmLeft <= 500 || healthScore < 80 ? 'yellow' : 'green',
      serviceExpiry: vehicle.serviceExpiry
    };
  });

  // Data for analytics
  const analytics = analyticsSummary || {
    todaysDistance: 0,
    vehiclesActive: "0 / 0",
    averageEfficiency: 0,
    highMileageAlertCount: 0,
    monthlyTotalDistance: 0,
    lastMonthTotalDistance: 0,
    monthlyFuelCost: 0,
    lastMonthFuelCost: 0,
    efficiencyImprovement: 0
  };

  // Derive service center / vendor stats from real work orders
  const vendors = Object.values(
    realWorkOrders.reduce((acc: Record<string, any>, wo) => {
      const name = (wo.serviceCenter || '').trim();
      if (!name) return acc;
      if (!acc[name]) {
        acc[name] = { id: name, name, count: 0, completed: 0, totalCost: 0, types: new Set<string>() };
      }
      acc[name].count += 1;
      if (wo.status === 'COMPLETED') acc[name].completed += 1;
      acc[name].totalCost += Number(wo.cost || 0);
      if (wo.type) acc[name].types.add(wo.type);
      return acc;
    }, {}),
  ).map((v: any) => ({
    id: v.id,
    name: v.name,
    services: Array.from(v.types).join(', ') || 'General Maintenance',
    location: `${v.count} work order(s) • ${v.completed} completed`,
    rating: v.count > 0 ? (4.0 + (v.completed / v.count)).toFixed(1) : '4.5',
    avgTime: `Avg ₦${Math.round(v.totalCost / Math.max(1, v.count)).toLocaleString()}`,
  }));

  // Maintenance activities from overview
  const maintenanceActivities = overview?.recentActivity.map(activity => ({
    id: activity.id,
    title: activity.title,
    vehicle: activity.vehiclePlate,
    serviceCenter: (activity as any).serviceCenter || 'Fleet Workshop',
    date: new Date(activity.date).toLocaleDateString(),
    status: activity.status.replace('_', ' '),
    cost: activity.cost || 0,
    statusColor: activity.status === 'COMPLETED' ? 'green' : 
                 activity.status === 'IN_PROGRESS' ? 'blue' : 'yellow'
  })) || [];

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'vehicle-profiles', label: 'Vehicle Profiles' },
    { id: 'scheduling', label: 'Scheduling' },
    { id: 'work-orders', label: 'Work Orders' },
    { id: 'vendors', label: `Maintenance Vendors (${approvedVendors.length})` },
    { id: 'predictive-ai', label: 'Predictive AI' },
    { id: 'analytics', label: 'Analytics' }
  ];

  return (
    <DashboardLayout>
      <>
        <PageHeader />
        <main className="flex-1 overflow-y-auto bg-gray-50">
        <div className="px-4 sm:px-6 lg:px-8 py-8">

          {/* Page Title */}
          <div className="mb-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900">Vehicle Maintenance</h2>
                <p className="text-sm text-gray-600 mt-1">Comprehensive fleet maintenance management and predictive analytics</p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('analytics')}
                  className="px-4 py-2 bg-white border border-gray-300 text-gray-700 text-sm font-medium rounded-lg hover:bg-gray-50 flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                  </svg>
                  Analytics
                </button>
                <button
                  type="button"
                  onClick={() => setIsBreakdownModalOpen(true)}
                  className="px-4 py-2 bg-red-600 text-white text-sm font-semibold rounded-lg hover:bg-red-700 flex items-center gap-2 shadow-sm"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                  Report Breakdown / Tow
                </button>
                <button 
                  onClick={() => setIsCreateModalOpen(true)}
                  className="px-4 py-2 bg-orange-500 text-white text-sm font-medium rounded-lg hover:bg-orange-600 flex items-center gap-2"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  New Work Order
                </button>
              </div>
            </div>
          </div>

          {/* Active Breakdowns & Tow Tracking Banner */}
          {(() => {
            const activeBreakdowns = (realWorkOrders || []).filter(
              (wo: any) => (wo?.type === 'BREAKDOWN' || wo?.isBreakdown) && wo?.status !== 'COMPLETED' && wo?.status !== 'CANCELLED'
            );
            if (activeBreakdowns.length === 0) return null;
            return (
              <div className="bg-red-50/80 border border-red-200 rounded-xl p-4 mb-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex h-2.5 w-2.5 rounded-full bg-red-600 animate-pulse" />
                    <h3 className="text-sm font-bold text-red-950">
                      Active Breakdowns &amp; Tow Dispatches ({activeBreakdowns.length})
                    </h3>
                  </div>
                </div>
                <div className="space-y-2">
                  {activeBreakdowns.map((wo: any) => {
                    const plate = wo?.vehicle?.plateNumber || wo?.vehiclePlate || 'Fleet Vehicle';
                    const mapsLink =
                      wo?.breakdownLat != null && wo?.breakdownLng != null
                        ? `https://www.google.com/maps/dir/?api=1&destination=${wo.breakdownLat},${wo.breakdownLng}`
                        : null;
                    const jobCardUrl = wo?.vendorToken
                      ? `${window.location.origin}/vendor-job/${wo.vendorToken}`
                      : null;
                    const elapsedMins = wo?.createdAt
                      ? Math.max(1, Math.round((Date.now() - new Date(wo.createdAt).getTime()) / 60000))
                      : null;
                    return (
                      <div
                        key={wo.id}
                        className="bg-white border border-red-200/80 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-gray-900">{plate}</span>
                            <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-semibold text-[10px]">
                              {wo.breakdownCategory || 'Breakdown'}
                            </span>
                            {wo.requiresTowing && (
                              <span className="px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 font-semibold text-[10px]">
                                Tow: {(wo.towStatus || 'DISPATCHED').replace('_', ' ')}
                              </span>
                            )}
                            {elapsedMins != null && (
                              <span className="text-[11px] text-gray-500">
                                Downtime: {elapsedMins >= 60 ? `${Math.floor(elapsedMins / 60)}h ${elapsedMins % 60}m` : `${elapsedMins}m`}
                              </span>
                            )}
                          </div>
                          <div className="text-gray-600">
                            {wo.serviceCenter ? `Tow / Vendor: ${wo.serviceCenter}` : 'Awaiting tow assignment'}
                            {wo.dropoffWorkshop ? ` → Drop-off: ${wo.dropoffWorkshop}` : ''}
                            {wo.breakdownAddress ? ` • ${wo.breakdownAddress}` : ''}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {mapsLink && (
                            <a
                              href={mapsLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white hover:bg-gray-50 text-gray-700 font-semibold"
                            >
                              GPS Pin ↗
                            </a>
                          )}
                          {jobCardUrl && (
                            <a
                              href={jobCardUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white font-semibold"
                            >
                              Tow Job Card ↗
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Alert Banner */}
          {overview && overview.overdueCount > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
              <div className="flex items-start gap-3">
                <svg className="w-5 h-5 text-red-600 mt-0.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <div>
                  <p className="text-sm font-semibold text-red-900">{overview.overdueCount} vehicle(s) have overdue maintenance.</p>
                  <p className="text-sm text-red-700 mt-1">Schedule immediately to prevent breakdowns.</p>
                </div>
              </div>
            </div>
          )}

          {/* Stats Grid */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
            {/* Fleet Health Score */}
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">Fleet Health Score</span>
                <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center">
                  <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
              </div>
              <p className="text-3xl font-bold text-gray-900 mb-2">{overview?.fleetHealthScore || 0}%</p>
              <div className="flex items-center gap-1 text-xs text-green-600">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                </svg>
                <span>{analytics.efficiencyImprovement > 0 ? `+${analytics.efficiencyImprovement}% efficiency` : 'Maintaining efficiency'}</span>
              </div>
            </div>

            {/* Maintenance Due */}
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">Maintenance Due</span>
                <div className="w-10 h-10 bg-yellow-100 rounded-full flex items-center justify-center">
                  <svg className="w-5 h-5 text-yellow-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                  </svg>
                </div>
              </div>
              <p className="text-3xl font-bold text-gray-900 mb-2">{overview?.maintenanceDue || 0}</p>
              <div className="flex items-center gap-1 text-xs text-yellow-600">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
                <span className="text-xs text-yellow-600">{overview?.overdueCount || 0} overdue</span>
              </div>
            </div>

            {/* Monthly Cost */}
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">Monthly Cost</span>
                <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center">
                  <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
              </div>
              <p className="text-3xl font-bold text-gray-900 mb-2">₦{(overview?.monthlyMaintenanceCost || 0).toLocaleString()}</p>
              <div className="flex items-center gap-1 text-xs text-blue-600">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" />
                </svg>
                <span>₦{Math.round(Math.abs(analytics.monthlyFuelCost || 0)).toLocaleString()} fuel cost</span>
              </div>
            </div>

            {/* Cost Savings */}
            <div className="bg-white border border-gray-200 rounded-lg p-6">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm text-gray-600">Cost Savings</span>
                <div className="w-10 h-10 bg-purple-100 rounded-full flex items-center justify-center">
                  <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z" />
                  </svg>
                </div>
              </div>
              <p className="text-3xl font-bold text-gray-900 mb-2">₦{(overview?.estimatedCostSavings || 0).toLocaleString()}</p>
              <div className="flex items-center gap-1 text-xs text-purple-600">
                <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                </svg>
                <span>Estimated potential</span>
              </div>
            </div>
          </div>

          {/* Maintenance Wallet Balance & Escrow Bar */}
          <div className="mb-6">
            <div className="bg-white border border-gray-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex flex-wrap items-center gap-6">
                <div>
                  <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">Maintenance Wallet Balance</div>
                  <div className="text-xl font-bold text-gray-900 mt-0.5">₦{Number(walletBalance || 0).toLocaleString()}</div>
                  <div className="text-[11px] text-gray-500">Available for ESN-Managed repairs</div>
                </div>
                <div className="sm:border-l sm:border-gray-200 sm:pl-6">
                  <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">Reserved in Escrow</div>
                  <div className="text-xl font-bold text-indigo-600 mt-0.5">₦{maintenanceEscrowTotal.toLocaleString()}</div>
                  <div className="text-[11px] text-gray-500">Active funded work orders</div>
                </div>
              </div>
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setWalletNotice(null);
                    setShowWalletTopUpModal(true);
                  }}
                  className="px-3.5 py-2 rounded-lg border border-orange-200 bg-orange-50 text-orange-700 text-xs font-semibold hover:bg-orange-100 transition-colors shrink-0 text-center"
                >
                  + Top Up Wallet
                </button>
                {walletNotice && (
                  <div className={`text-[11px] font-medium max-w-[260px] text-right ${walletNotice.type === 'success' ? 'text-emerald-700' : 'text-red-600'}`}>
                    {walletNotice.text}
                  </div>
                )}
              </div>
            </div>
          </div>

          {pendingVendorQuotes.length > 0 && (
            <div className="bg-white border border-amber-200 rounded-lg p-5 mb-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-gray-900">
                  Vendor Maintenance Quotes Awaiting Your Approval ({pendingVendorQuotes.length})
                </h2>
              </div>
              {pendingVendorQuotes.map((wo: any) => (
                <div key={wo.id} className="p-4 rounded-lg bg-amber-50/50 border border-amber-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-gray-900">
                      {wo.vehicle?.plateNumber || 'Vehicle'} — {wo.title}
                    </div>
                    <div className="text-xs text-gray-600">
                      Workshop: <strong>{wo.serviceCenter || wo.vendorEmail || 'Partner Workshop'}</strong> • Quoted Total:{' '}
                      <strong className="text-orange-700">₦{Number(wo.vendorQuotedCost || 0).toLocaleString()}</strong> • Settlement:{' '}
                      <strong>{wo.settlementMode === 'ESN_MANAGED' ? 'ESN Managed' : 'Direct Client'}</strong>
                    </div>
                    {Array.isArray(wo.quoteItems) && wo.quoteItems.length > 0 && (
                      <div className="text-xs text-gray-500">
                        {wo.quoteItems.map((it: any, idx: number) => (
                          <span key={idx} className="mr-3">
                            • {it.description} ({it.category}, ×{it.qty}: ₦{Number(it.qty * it.unitPrice).toLocaleString()})
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={quoteBusyId === wo.id}
                      onClick={() => handleQuoteDecision(wo.id, 'APPROVE', 'DIRECT_CLIENT')}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700"
                    >
                      Approve (Direct Pay)
                    </button>
                    <button
                      type="button"
                      disabled={quoteBusyId === wo.id}
                      onClick={() => handleQuoteDecision(wo.id, 'APPROVE', 'ESN_MANAGED')}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700"
                    >
                      Approve (ESN Managed)
                    </button>
                    <button
                      type="button"
                      disabled={quoteBusyId === wo.id}
                      onClick={() => handleQuoteDecision(wo.id, 'REQUEST_REVISION')}
                      className="px-3 py-1.5 rounded-lg border border-red-200 bg-white text-red-600 text-xs font-semibold hover:bg-red-50"
                    >
                      Request Revision
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Data Science: Predictive Breakdown Risk Chart */}
          <PredictiveBreakdownRiskCard
            vehicles={fleetVehicles}
            workOrders={realWorkOrders}
          />

          {/* Tabs */}
          <div className="bg-white border border-gray-200 rounded-lg mb-6">
            <div className="border-b border-gray-200">
              <nav className="flex -mb-px">
                {tabs.map((tab) => (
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

            {/* Tab Content */}
            <div className="p-6">
              {activeTab === 'overview' && (
                <div>
                  {/* Quick Stats */}
                  {(() => {
                    const fallbackActiveOrders = realWorkOrders.filter(
                      (o) => o.status === 'PENDING' || o.status === 'IN_PROGRESS'
                    ).length;
                    const fallbackPreventiveRatio =
                      realWorkOrders.length > 0
                        ? Math.round(
                            (realWorkOrders.filter((o) => o.type === 'PREVENTIVE').length / realWorkOrders.length) * 100
                          )
                        : 0;
                    const activeOrderCount = overview?.activeWorkOrders ?? fallbackActiveOrders;
                    const preventivePct = overview?.preventiveRatio ?? fallbackPreventiveRatio;
                    const overdueNum = overview?.overdueCount ?? 0;

                    const totalOrdersCount = realWorkOrders.length;
                    const upcomingList: any[] = Array.isArray((overview as any)?.upcomingVehicles)
                      ? (overview as any).upcomingVehicles
                      : [];
                    const closestKm = upcomingList.length > 0 ? upcomingList[0]?.kmRemaining : null;

                    return (
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-6">
                        {/* Overdue Maintenance */}
                        <button
                          type="button"
                          onClick={() => setActiveTab('vehicle-profiles')}
                          className="text-left bg-red-50 hover:bg-red-100/70 border border-red-200 rounded-lg p-4 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-red-100 rounded-full flex items-center justify-center shrink-0">
                              <svg className="w-5 h-5 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                              </svg>
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-red-900">Overdue Maintenance</p>
                              <p className="text-xs text-red-700">
                                {overdueNum > 0
                                  ? `${overdueNum} vehicle${overdueNum === 1 ? '' : 's'} need immediate attention`
                                  : closestKm != null
                                    ? `0 overdue • Next due in ${Number(closestKm).toLocaleString()} km`
                                    : '0 overdue • All vehicles on track'}
                              </p>
                            </div>
                          </div>
                        </button>

                        {/* Active Work Orders */}
                        <button
                          type="button"
                          onClick={() => {
                            setShowCompletedOrders(false);
                            setActiveTab('work-orders');
                          }}
                          className="text-left bg-blue-50 hover:bg-blue-100/70 border border-blue-200 rounded-lg p-4 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-blue-100 rounded-full flex items-center justify-center shrink-0">
                              <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                              </svg>
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-blue-900">Active Work Orders</p>
                              <p className="text-xs text-blue-700">
                                {activeOrderCount > 0
                                  ? `${activeOrderCount} pending / in progress`
                                  : '0 active • Click to view or create'}
                              </p>
                            </div>
                          </div>
                        </button>

                        {/* Preventive Ratio */}
                        <button
                          type="button"
                          onClick={() => setActiveTab('analytics')}
                          className="text-left bg-green-50 hover:bg-green-100/70 border border-green-200 rounded-lg p-4 transition-colors cursor-pointer"
                        >
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-green-100 rounded-full flex items-center justify-center shrink-0">
                              <svg className="w-5 h-5 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                            </div>
                            <div>
                              <p className="text-sm font-semibold text-green-900">Preventive Ratio</p>
                              <p className="text-xs text-green-700">
                                {totalOrdersCount > 0
                                  ? `${preventivePct}% preventive (${totalOrdersCount} work orders)`
                                  : 'No work orders logged yet'}
                              </p>
                            </div>
                          </div>
                        </button>
                      </div>
                    );
                  })()}

                  {/* Vehicles Due & Upcoming Maintenance (Always visible on Overview) */}
                  {(() => {
                    const backendList: any[] = Array.isArray((overview as any)?.upcomingVehicles) && (overview as any).upcomingVehicles.length > 0
                      ? (overview as any).upcomingVehicles
                      : Array.isArray((overview as any)?.approachingVehicles) && (overview as any).approachingVehicles.length > 0
                        ? (overview as any).approachingVehicles
                        : fleetVehicles.map((v) => {
                            const curOdo = Number(v.currentMileage) || (Number(v.baseOdometer) || 0) + (Number(v.deviceAccumulatedMileage) || 0);
                            const lastOdo = Number((v as any).lastServiceOdometer) || Number(v.baseOdometer) || 0;
                            const rawInt = Number((v as any).serviceInterval);
                            const interval = rawInt > 0 && rawInt !== 15000 ? rawInt : 5000;
                            const nextOdo = lastOdo + interval;
                            const kmLeft = Math.max(0, nextOdo - curOdo);
                            const status = curOdo >= nextOdo ? 'OVERDUE' : kmLeft <= 500 ? 'APPROACHING' : 'HEALTHY';
                            return {
                              vehicleId: v.id,
                              plateNumber: v.plateNumber,
                              model: `${v.year || ''} ${v.make || ''} ${v.model || ''}`.trim() || 'Fleet Vehicle',
                              currentOdometer: Math.round(curOdo),
                              nextServiceOdometer: Math.round(nextOdo),
                              kmRemaining: Math.round(kmLeft),
                              daysRemaining: 90,
                              status,
                            };
                          });

                    if (backendList.length === 0) return null;
                    const dueCount = backendList.filter((i) => i.status === 'OVERDUE' || i.status === 'APPROACHING').length;
                    const preferredVendor = approvedVendors.find((v) => v.isPreferred)?.name || '';

                    return (
                      <div className="mb-8">
                        <div className="flex items-center justify-between mb-3">
                          <div>
                            <h3 className="text-base font-semibold text-gray-900">
                              {dueCount > 0
                                ? `Vehicles Due & Approaching Maintenance (${dueCount} flagged)`
                                : `Upcoming Maintenance Schedule (${backendList.length} vehicles tracked)`}
                            </h3>
                            <p className="text-xs text-gray-500">
                              Predicted at Last Service / Base Odometer + 5,000 km (or 90 days) — flagged when within 500 km or 14 days.
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {backendList.slice(0, 8).map((item: any) => {
                            const isOverdue = item.status === 'OVERDUE';
                            const isApproaching = item.status === 'APPROACHING';
                            return (
                              <div
                                key={item.vehicleId}
                                className="bg-white border border-gray-200 rounded-xl p-4 flex items-center justify-between gap-4 hover:shadow-sm transition-shadow"
                              >
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2 mb-1">
                                    <span className="text-sm font-bold text-gray-900">{item.plateNumber}</span>
                                    <span
                                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                                        isOverdue
                                          ? 'bg-red-50 text-red-700 border-red-200'
                                          : isApproaching
                                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                                            : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      }`}
                                    >
                                      {isOverdue ? 'Overdue' : isApproaching ? 'Approaching' : 'On Track'}
                                    </span>
                                  </div>
                                  <p className="text-xs text-gray-500 truncate">{item.model}</p>
                                  <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-gray-600 mt-1.5">
                                    <span>Now: <strong>{Number(item.currentOdometer || 0).toLocaleString()} km</strong></span>
                                    <span>Due at: <strong className="text-gray-900">{Number(item.nextServiceOdometer || 0).toLocaleString()} km</strong></span>
                                    <span>
                                      {item.kmRemaining <= 0
                                        ? <strong className="text-red-600">Target reached</strong>
                                        : `${Number(item.kmRemaining).toLocaleString()} km left`}
                                    </span>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPreselectedWorkOrderVehicleId(item.vehicleId);
                                    setPreselectedWorkOrderVendor(preferredVendor);
                                    setIsCreateModalOpen(true);
                                  }}
                                  className="px-3 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold rounded-lg shrink-0 transition-colors"
                                >
                                  Schedule Service
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })()}

                  {/* Recent Maintenance Activity */}
                  <div>
                    <h3 className="text-base font-semibold text-gray-900 mb-4">Recent Maintenance Activity</h3>
                    <div className="space-y-4">
                      {maintenanceActivities.length === 0 ? (
                        <div className="bg-gray-50 border border-gray-200 rounded-lg p-6 text-center text-sm text-gray-500">
                          No recent maintenance activity recorded yet.
                        </div>
                      ) : maintenanceActivities.map((activity) => (
                        <div key={activity.id} className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-4">
                              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${activity.statusColor === 'blue' ? 'bg-blue-100' :
                                activity.statusColor === 'green' ? 'bg-green-100' :
                                  'bg-yellow-100'
                                }`}>
                                <svg className={`w-5 h-5 ${activity.statusColor === 'blue' ? 'text-blue-600' :
                                  activity.statusColor === 'green' ? 'text-green-600' :
                                    'text-yellow-600'
                                  }`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4" />
                                </svg>
                              </div>
                              <div>
                                <h4 className="text-sm font-semibold text-gray-900">{activity.title}</h4>
                                <p className="text-xs text-gray-600">{activity.vehicle} • {activity.serviceCenter}</p>
                                <p className="text-xs text-gray-500 mt-1">{activity.date}</p>
                              </div>
                            </div>
                            <div className="flex items-center gap-4">
                              <span className={`px-3 py-1 text-xs font-medium rounded-full ${activity.statusColor === 'blue' ? 'bg-blue-100 text-blue-700' :
                                activity.statusColor === 'green' ? 'bg-green-100 text-green-700' :
                                  'bg-yellow-100 text-yellow-700'
                                }`}>
                                {activity.status}
                              </span>
                              <p className="text-sm font-bold text-gray-900">₦{activity.cost.toLocaleString()}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* Vehicle Profiles Tab */}
              {activeTab === 'vehicle-profiles' && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {vehicleProfiles.map((vehicle) => (
                    <div key={vehicle.id} className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-lg transition-shadow">
                      {/* Vehicle Header */}
                      <div className="flex items-center justify-between mb-4">
                        <div className="flex items-center gap-2">
                          <svg className="w-5 h-5 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" />
                          </svg>
                          <span className="font-semibold text-gray-900">{vehicle.plateNumber}</span>
                        </div>
                        <div className={`w-3 h-3 rounded-full ${vehicle.statusDot === 'green' ? 'bg-green-500' :
                          vehicle.statusDot === 'yellow' ? 'bg-yellow-500' :
                            'bg-red-500'
                          }`}></div>
                      </div>

                      {/* Vehicle Model & Mileage */}
                      <div className="mb-4">
                        <p className="text-sm text-gray-900">{vehicle.model}</p>
                        <p className="text-sm text-gray-600">Mileage: {vehicle.mileage}</p>
                      </div>

                      {/* Health Score */}
                      <div className="mb-4">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-xs text-gray-600">Health Score</span>
                          <span className="text-xs font-semibold text-gray-900">{vehicle.healthScore}%</span>
                        </div>
                        <div className="w-full bg-gray-200 rounded-full h-2">
                          <div
                            className={`h-2 rounded-full ${vehicle.healthColor === 'green' ? 'bg-green-500' :
                              vehicle.healthColor === 'yellow' ? 'bg-yellow-500' :
                                'bg-red-500'
                              }`}
                            style={{ width: `${vehicle.healthScore}%` }}
                          ></div>
                        </div>
                      </div>

                      {/* Service Information */}
                      <div className="mb-4 space-y-1.5">
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-600">Last Service:</span>
                          <span className="text-gray-900 font-medium">{vehicle.lastService}</span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-600">Service Due At:</span>
                          <span className="text-gray-900 font-semibold">{vehicle.serviceDue}</span>
                        </div>
                        <div className="flex justify-between text-xs">
                          <span className="text-gray-600">Remaining:</span>
                          <span className={`font-semibold ${vehicle.isOverdue ? 'text-red-600' : vehicle.isApproaching ? 'text-amber-600' : 'text-emerald-700'}`}>
                            {vehicle.remainingText}
                          </span>
                        </div>
                        {vehicle.serviceExpiry && (
                          <div className="flex justify-between text-xs mt-1">
                            <span className="text-gray-600">Device Expiry:</span>
                            <span className={`font-semibold ${
                              new Date(vehicle.serviceExpiry).getTime() - Date.now() < 30 * 24 * 60 * 60 * 1000
                                ? 'text-red-500 font-bold'
                                : 'text-gray-900'
                            }`}>
                              {new Date(vehicle.serviceExpiry).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Metrics Grid (2x2) */}
                      <div className="grid grid-cols-2 gap-4 mb-4 pt-4 border-t border-gray-200">
                        <div>
                          <p className="text-xs text-gray-600 mb-1">Fuel Efficiency</p>
                          <p className="text-sm font-semibold text-gray-900">{vehicle.fuelEfficiency}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600 mb-1">Last Serviced Odo</p>
                          <p className="text-sm font-semibold text-gray-900">{vehicle.lastServiceOdo}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600 mb-1">Downtime</p>
                          <p className="text-sm font-semibold text-gray-900">{vehicle.downtime}</p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-600 mb-1">Monthly Cost</p>
                          <p className="text-sm font-semibold text-gray-900">₦{vehicle.monthlyCost.toLocaleString()}</p>
                        </div>
                      </div>

                      {/* Predictive Alerts */}
                      <div className="mb-4">
                        <p className="text-xs text-purple-600 flex items-center gap-1">
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                          </svg>
                          {vehicle.predictiveAlerts} predictive alert{vehicle.predictiveAlerts !== 1 ? 's' : ''}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button 
                          onClick={() => handleOpenDashboard(vehicle.id.toString())}
                          className="px-3 py-2 bg-white border border-gray-300 text-gray-700 text-xs font-medium rounded-lg hover:bg-gray-50 flex items-center justify-center gap-1"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                          </svg>
                          View Details
                        </button>
                        <button 
                          onClick={() => {
                            setSelectedVehicleId(vehicle.id.toString());
                            dispatch(fetchPredictiveAnalytics(vehicle.id.toString()));
                            setActiveTab('predictive-ai');
                          }}
                          className="px-3 py-2 bg-purple-50 border border-purple-200 text-purple-700 text-xs font-medium rounded-lg hover:bg-purple-100 flex items-center justify-center gap-1"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                          </svg>
                          AI Insights
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Scheduling Tab */}
              {activeTab === 'scheduling' && (
                <div className="space-y-6">
                  {/* Automated Maintenance Scheduling Form */}
                  <div>
                    <h3 className="text-base font-semibold text-gray-900 mb-4">Automated Maintenance Scheduling</h3>
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-6">
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
                        {/* Vehicle Selector */}
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-2">Vehicle</label>
                          <select 
                            value={scheduleVehicleId}
                            onChange={(e) => setScheduleVehicleId(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
                          >
                            <option value="">Select vehicle</option>
                            {fleetVehicles.map((vehicle) => (
                              <option key={vehicle.id} value={vehicle.id}>
                                {vehicle.plateNumber}
                              </option>
                            ))}
                          </select>
                        </div>

                        {/* Service Type Selector */}
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-2">Service Type</label>
                          <select 
                            value={scheduleServiceType}
                            onChange={(e) => setScheduleServiceType(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
                          >
                            <option value="">Select service</option>
                            <option value="Oil Change & Filter">Oil Change & Filter</option>
                            <option value="Brake Inspection">Brake Inspection</option>
                            <option value="Tire Rotation">Tire Rotation</option>
                            <option value="Engine Diagnostics">Engine Diagnostics</option>
                          </select>
                        </div>

                        {/* Maintenance Vendor Selector */}
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-2">Maintenance Vendor</label>
                          <select
                            value={scheduleVendor}
                            onChange={(e) => setScheduleVendor(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
                          >
                            <option value="">Select vendor (optional)</option>
                            {approvedVendors.length > 0 && (
                              <optgroup label="Your Approved Vendors">
                                {approvedVendors.map((v) => (
                                  <option key={v.id} value={v.name}>
                                    {v.isPreferred ? '★ ' : ''}{v.name}
                                  </option>
                                ))}
                              </optgroup>
                            )}
                            {recommendedVendors.length > 0 && (
                              <optgroup label="ESN Partner Network">
                                {recommendedVendors
                                  .filter((rv) => !approvedVendors.some((v) => v.name.toLowerCase() === rv.name.toLowerCase()))
                                  .map((rv) => (
                                    <option key={rv.id} value={rv.name}>
                                      {rv.name} ({rv.specialty})
                                    </option>
                                  ))}
                              </optgroup>
                            )}
                          </select>
                        </div>

                        {/* Scheduling Basis Selector */}
                        <div>
                          <label className="block text-xs font-medium text-gray-700 mb-2">Scheduling Basis</label>
                          <select 
                            value={scheduleBasis}
                            onChange={(e) => setScheduleBasis(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
                          >
                            <option value="">Schedule by</option>
                            <option value="Mileage">Mileage</option>
                            <option value="Time Interval">Time Interval</option>
                            <option value="Predictive AI">Predictive AI</option>
                          </select>
                        </div>
                      </div>

                      {/* Create Schedule Button */}
                      <button 
                        onClick={handleCreateSchedule}
                        className="w-full px-4 py-3 bg-orange-500 text-white text-sm font-medium rounded-lg hover:bg-orange-600 transition-colors"
                      >
                        Create Maintenance Schedule
                      </button>
                    </div>
                  </div>

                  {/* Upcoming Maintenance */}
                  <div>
                    <h3 className="text-base font-semibold text-gray-900 mb-4">Upcoming Maintenance</h3>
                    <div className="space-y-4">
                      {realWorkOrders.length === 0 ? (
                        <div className="bg-white border border-gray-200 rounded-lg p-12 text-center">
                          <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4">
                            <svg className="w-8 h-8 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                          </div>
                          <p className="text-gray-500 font-medium uppercase tracking-widest text-xs">No upcoming maintenance scheduled</p>
                        </div>
                      ) : (
                        realWorkOrders.map((maintenance) => {
                          const vehicle = fleetVehicles.find(v => v.id === maintenance.vehicleId);
                          const priority = maintenance.type === 'CORRECTIVE' ? 'critical' : 'medium';
                          const statusColor = maintenance.status === 'PENDING' ? 'orange' : 
                                             maintenance.status === 'IN_PROGRESS' ? 'blue' : 'green';

                          return (
                            <div key={maintenance.id} className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-md transition-shadow">
                              <div className="flex items-start justify-between mb-4">
                                <div className="flex items-center gap-3">
                                  <input type="checkbox" className="w-4 h-4 rounded border-gray-300" />
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <h4 className="text-sm font-semibold text-gray-900">{maintenance.title}</h4>
                                      <span className={`px-2 py-0.5 text-[10px] font-black uppercase rounded ${
                                        priority === 'critical' ? 'bg-red-100 text-red-700' :
                                        'bg-blue-100 text-blue-700'
                                      }`}>
                                        {priority}
                                      </span>
                                    </div>
                                  </div>
                                </div>

                                <span className={`px-3 py-1 text-[10px] font-black uppercase rounded-full ${
                                  statusColor === 'orange' ? 'bg-orange-100 text-orange-700' :
                                  statusColor === 'blue' ? 'bg-blue-100 text-blue-700' :
                                  'bg-green-100 text-green-700'
                                }`}>
                                  {maintenance.status}
                                </span>
                              </div>

                              <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-4">
                                <div>
                                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Vehicle</p>
                                  <p className="text-sm font-bold text-gray-900">{vehicle?.plateNumber || 'Unknown'}</p>
                                </div>
                                <div>
                                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Scheduled Date</p>
                                  <p className="text-sm font-bold text-gray-900">
                                    {new Date(maintenance.scheduledDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Estimated Cost</p>
                                  <p className="text-sm font-bold text-gray-900">₦{maintenance.cost?.toLocaleString() || '0'}</p>
                                </div>
                                <div>
                                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Target Mileage</p>
                                  <p className="text-sm font-bold text-gray-900">{maintenance.odometer?.toLocaleString() || 'N/A'} km</p>
                                </div>
                                <div>
                                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-1">Service Center</p>
                                  <p className="text-sm font-bold text-gray-900 truncate max-w-[150px]">{maintenance.serviceCenter}</p>
                                </div>
                              </div>

                              <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                                <div className="flex items-center gap-2 text-xs font-bold text-gray-400 uppercase">
                                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                                  </svg>
                                  <span>{maintenance.serviceCenter}</span>
                                </div>
                                <div className="flex items-center gap-3">
                                  <button onClick={() => setSelectedWorkOrderForDetails(maintenance)} className="text-[10px] font-black text-gray-500 hover:text-gray-900 uppercase tracking-widest">
                                    View Details
                                  </button>
                                  <button 
                                    onClick={() => setSelectedWorkOrderForUpdate(maintenance)}
                                    className="text-[10px] font-black text-orange-500 hover:text-orange-600 uppercase tracking-widest"
                                  >
                                    Update Status
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Work Orders Tab */}
              {activeTab === 'work-orders' && (() => {
                const activeOrders = realWorkOrders.filter(o => o.status !== 'COMPLETED' && o.status !== 'CANCELLED');
                const completedOrders = realWorkOrders.filter(o => o.status === 'COMPLETED' || o.status === 'CANCELLED');
                const displayedOrders = showCompletedOrders ? completedOrders : activeOrders;
                return (
                <div className="space-y-6">
                  {/* Header */}
                  <div className="flex items-center justify-between mb-2">
                    <div>
                      <h2 className="text-xl font-bold text-gray-900">{showCompletedOrders ? 'Completed Work Orders' : 'Active Work Orders'}</h2>
                      <p className="text-sm text-gray-500">
                        {showCompletedOrders ? `${completedOrders.length} completed work orders` : `${activeOrders.length} active work orders`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      {displayedOrders.length > 0 && (
                        <button
                          type="button"
                          onClick={() => exportWorkOrdersCsv(displayedOrders, fleetVehicles)}
                          className="flex items-center gap-2 px-4 py-2 border border-gray-300 bg-white rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                        >
                          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                          </svg>
                          Export CSV
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setShowCompletedOrders(prev => !prev)}
                        className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                      >
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        {showCompletedOrders ? `View Active Orders (${activeOrders.length})` : `View Completed Orders (${completedOrders.length})`}
                      </button>
                    </div>
                  </div>

                  {displayedOrders.length === 0 ? (
                    <div className="p-12 text-center bg-white border border-gray-200 rounded-lg">
                      <div className="text-gray-400 mb-4">
                        <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                        </svg>
                      </div>
                      <h3 className="text-lg font-semibold text-gray-900 mb-2">No Work Orders</h3>
                      <p className="text-gray-600">
                        {showCompletedOrders ? 'No completed work orders yet.' : 'There are currently no active work orders for this fleet.'}
                      </p>
                    </div>
                  ) : (
                    displayedOrders.map((order) => {
                      const vehicle = fleetVehicles.find(v => v.id === order.vehicleId);
                      const isPending = order.status === 'PENDING';
                      const priority = order.type === 'CORRECTIVE' ? 'high' : 'medium';

                      return (
                        <div key={order.id} className="bg-white border border-gray-200 rounded-lg p-6 hover:shadow-sm transition-shadow">
                          {/* Card Header */}
                          <div className="flex justify-between items-start mb-6">
                            <div>
                              <div className="flex items-center gap-3 mb-1">
                                <h3 className="text-base font-bold text-gray-900">{order.title}</h3>
                                {order.status === 'COMPLETED' ? (
                                  <span className="px-2.5 py-0.5 text-xs font-semibold bg-green-100 text-green-700 border border-green-200 rounded-full">Completed</span>
                                ) : order.status === 'IN_PROGRESS' ? (
                                  <span className="px-2.5 py-0.5 text-xs font-semibold bg-blue-500 text-white rounded-full">In Progress</span>
                                ) : order.status === 'CANCELLED' ? (
                                  <span className="px-2.5 py-0.5 text-xs font-semibold bg-red-100 text-red-700 border border-red-200 rounded-full">Cancelled</span>
                                ) : (
                                  <span className="px-2.5 py-0.5 text-xs font-semibold bg-gray-100 text-gray-600 border border-gray-200 rounded-full">Pending</span>
                                )}
                                <span className="px-2.5 py-0.5 text-xs font-semibold bg-gray-100 text-gray-600 border border-gray-200 rounded-full capitalize">{priority}</span>
                                {order.vendorStatus && (
                                  <span
                                    className={`px-2.5 py-0.5 text-xs font-semibold rounded-full border ${
                                      order.vendorStatus === 'COMPLETED'
                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                        : order.vendorStatus === 'ACCEPTED' || order.vendorStatus === 'IN_PROGRESS'
                                          ? 'bg-sky-50 text-sky-700 border-sky-200'
                                          : order.vendorStatus === 'DECLINED'
                                            ? 'bg-red-50 text-red-700 border-red-200'
                                            : 'bg-orange-50 text-orange-700 border-orange-200'
                                    }`}
                                  >
                                    Vendor: {order.vendorStatus.replace('_', ' ')}
                                  </span>
                                )}
                              </div>
                              <p className="text-sm text-gray-500 mb-1">Work Order: {order.id.substring(0, 8).toUpperCase()}</p>
                              <p className="text-sm text-gray-700">{order.description}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-lg font-bold text-gray-900">₦{(order.cost || 0).toLocaleString()}</p>
                              <p className="text-xs text-gray-500">{order.status === 'COMPLETED' ? 'Total Cost' : (isPending ? 'Estimated Cost' : 'Actual Cost')}</p>
                            </div>
                          </div>

                          {/* Details Grid */}
                          <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
                            <div>
                              <div className="flex items-center gap-2 text-gray-500 mb-1">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" /></svg>
                                <span className="text-xs font-medium">Vehicle</span>
                              </div>
                              <p className="text-sm font-semibold text-gray-900">{vehicle?.plateNumber || order.vehiclePlate || 'N/A'}</p>
                            </div>
                            <div>
                              <div className="flex items-center gap-2 text-gray-500 mb-1">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" /></svg>
                                <span className="text-xs font-medium">Service Center</span>
                              </div>
                              <p className="text-sm font-semibold text-gray-900">{order.serviceCenter || 'Internal Workshop'}</p>
                            </div>
                            <div>
                              <div className="flex items-center gap-2 text-gray-500 mb-1">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
                                <span className="text-xs font-medium">Timeline</span>
                              </div>
                              <p className="text-sm font-semibold text-gray-900">Created: {new Date(order.createdAt).toLocaleDateString()}</p>
                              <p className="text-xs text-gray-500">
                                {order.completedDate
                                  ? `Completed: ${new Date(order.completedDate).toLocaleDateString()}`
                                  : `Scheduled: ${new Date(order.scheduledDate).toLocaleDateString()}`}
                              </p>
                            </div>
                            <div>
                              <div className="flex items-center gap-2 text-gray-500 mb-1">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                                <span className="text-xs font-medium">Type</span>
                              </div>
                              <p className="text-sm font-semibold text-gray-900">{order.type}</p>
                            </div>
                          </div>

                          {/* Action Buttons */}
                          <div className="flex flex-wrap gap-3 pt-4 border-t border-gray-200">
                            <button onClick={() => setSelectedWorkOrderForDetails(order)} className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                              View Details
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadWorkOrderPdf(order, vehicle?.plateNumber || order.vehiclePlate)}
                              className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                            >
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                              </svg>
                              Download
                            </button>
                            <button onClick={() => setSelectedWorkOrderForUpdate(order)} className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>
                              Update Status
                            </button>
                            {order.status !== 'COMPLETED' && order.status !== 'CANCELLED' && (
                              <button
                                onClick={() => openDispatchModal(order)}
                                className="flex items-center gap-2 px-4 py-2 border border-orange-200 bg-orange-50 rounded-lg text-sm font-semibold text-orange-700 hover:bg-orange-100 transition-colors"
                              >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                                </svg>
                                {order.vendorToken ? 'Vendor Job Card Link' : 'Send Job Card'}
                              </button>
                            )}
                            {!isPending && order.status !== 'COMPLETED' && (
                              <button onClick={() => dispatch(updateWorkOrderThunk({ id: order.id, status: 'COMPLETED' }))} className="flex items-center gap-2 px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                                Mark Complete
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
                );
              })()}

              {/* Predictive AI Tab */}
              {activeTab === 'predictive-ai' && (
                <div className="space-y-6">
                  {/* Header */}
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <svg className="w-5 h-5 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                        </svg>
                        <h3 className="text-base font-semibold text-gray-900">AI-Powered Predictive Maintenance</h3>
                      </div>
                      <p className="text-sm text-gray-600">Real-time analysis of usage patterns, efficiency trends, and sensor data to forecast maintenance requirements.</p>
                    </div>
                    {selectedVehicleId && (
                      <button 
                        onClick={() => setSelectedVehicleId(null)}
                        className="text-xs text-gray-500 hover:text-gray-900 flex items-center gap-1"
                      >
                        <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                        </svg>
                        Clear Selection
                      </button>
                    )}
                  </div>

                  {isPredictiveLoading ? (
                    <div className="p-20 text-center">
                      <div className="w-12 h-12 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                      <p className="text-sm font-bold text-gray-400 uppercase tracking-widest animate-pulse">Analyzing Fleet Intelligence...</p>
                    </div>
                  ) : !predictiveAnalytics ? (
                    <div className="bg-purple-50 border border-purple-100 rounded-xl p-12 text-center">
                      <div className="w-16 h-16 bg-purple-100 rounded-full flex items-center justify-center mx-auto mb-4">
                        <svg className="w-8 h-8 text-purple-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 10V3L4 14h7v7l9-11h-7z" />
                        </svg>
                      </div>
                      <h4 className="text-lg font-bold text-gray-900 mb-2">Select a vehicle to view AI insights</h4>
                      <p className="text-sm text-gray-600 mb-6 max-w-md mx-auto">Go to the Vehicle Profiles tab and click "AI Insights" on any vehicle to see its specific predictive maintenance and budget forecasts.</p>
                      <button 
                        onClick={() => setActiveTab('vehicle-profiles')}
                        className="px-6 py-2 bg-purple-600 text-white text-sm font-bold rounded-lg hover:bg-purple-700"
                      >
                        Go to Vehicle Profiles
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {/* Maintenance Forecasting */}
                      <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
                        <div className="flex items-center gap-3 mb-6">
                          <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center text-orange-600">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                            </svg>
                          </div>
                          <div>
                            <h4 className="text-sm font-black uppercase tracking-widest text-gray-900">Maintenance Forecast</h4>
                            <p className="text-[10px] font-bold text-gray-500 uppercase tracking-tighter">{predictiveAnalytics.maintenance.basis}</p>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div className="flex items-end justify-between">
                            <div>
                              <p className="text-xs font-bold text-gray-400 uppercase mb-1">Next Service Date</p>
                              <p className="text-2xl font-black text-gray-900">{new Date(predictiveAnalytics.maintenance.nextServiceDate).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-[10px] font-black uppercase bg-orange-100 text-orange-700 px-2 py-1 rounded-full">{predictiveAnalytics.maintenance.recommendedAction}</p>
                            </div>
                          </div>
                          <div className="p-3 bg-gray-50 rounded-xl border border-gray-100">
                            <p className="text-xs text-gray-600 italic">"{predictiveAnalytics.maintenance.valueProp}"</p>
                          </div>
                        </div>
                      </div>

                      {/* Fuel Budget Projection */}
                      <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
                        <div className="flex items-center gap-3 mb-6">
                          <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center text-green-600">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                          </div>
                          <div>
                            <h4 className="text-sm font-black uppercase tracking-widest text-gray-900">Budget Projection</h4>
                            <p className="text-[10px] font-bold text-gray-500 uppercase tracking-tighter">{predictiveAnalytics.fuelBudget.basis}</p>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <p className="text-xs font-bold text-gray-400 uppercase mb-1">Projected Cost</p>
                              <p className="text-xl font-black text-gray-900">₦{(predictiveAnalytics.fuelBudget.projectedMonthlyCost || 0).toLocaleString()}</p>
                            </div>
                            <div>
                              <p className="text-xs font-bold text-gray-400 uppercase mb-1">Recommended Budget</p>
                              <p className="text-xl font-black text-green-600">₦{(predictiveAnalytics.fuelBudget.recommendedBudget || 0).toLocaleString()}</p>
                            </div>
                          </div>
                          <div className="p-3 bg-green-50 rounded-xl border border-green-100">
                            <p className="text-[10px] text-green-800 font-bold uppercase">{predictiveAnalytics.fuelBudget.bufferBasis}</p>
                          </div>
                        </div>
                      </div>

                      {/* Lifecycle Planning */}
                      <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
                        <div className="flex items-center gap-3 mb-6">
                          <div className="w-10 h-10 bg-blue-100 rounded-xl flex items-center justify-center text-blue-600">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                            </svg>
                          </div>
                          <div>
                            <h4 className="text-sm font-black uppercase tracking-widest text-gray-900">Lifecycle Planning</h4>
                            <p className="text-[10px] font-bold text-gray-500 uppercase tracking-tighter">{predictiveAnalytics.lifecycle.basis}</p>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div className="flex items-end justify-between">
                            <div>
                              <p className="text-xs font-bold text-gray-400 uppercase mb-1">Replacement Target</p>
                              <p className="text-2xl font-black text-gray-900">{predictiveAnalytics.lifecycle.optimalReplacementDate}</p>
                            </div>
                            <div className="text-right">
                              <p className="text-2xl font-black text-blue-600">{predictiveAnalytics.lifecycle.monthsRemaining}</p>
                              <p className="text-[10px] font-black text-gray-400 uppercase">Months Left</p>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Route Efficiency */}
                      <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-sm">
                        <div className="flex items-center gap-3 mb-6">
                          <div className="w-10 h-10 bg-purple-100 rounded-xl flex items-center justify-center text-purple-600">
                            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
                            </svg>
                          </div>
                          <div>
                            <h4 className="text-sm font-black uppercase tracking-widest text-gray-900">Route Efficiency</h4>
                            <p className="text-[10px] font-bold text-gray-500 uppercase tracking-tighter">Optimization Potential</p>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div className="grid grid-cols-2 gap-4">
                            <div>
                              <p className="text-xs font-bold text-gray-400 uppercase mb-1">Actual vs Planned</p>
                              <p className="text-xl font-black text-gray-900">{(predictiveAnalytics.routeEfficiency.actualDistance || 0).toLocaleString()} / {(predictiveAnalytics.routeEfficiency.plannedDistance || 0).toLocaleString()} km</p>
                            </div>
                            <div>
                              <p className="text-xs font-bold text-gray-400 uppercase mb-1">Monthly Savings</p>
                              <p className="text-xl font-black text-purple-600">₦{(predictiveAnalytics.routeEfficiency.potentialMonthlySavings || 0).toLocaleString()}</p>
                            </div>
                          </div>
                          <div className="p-3 bg-purple-50 rounded-xl border border-purple-100">
                            <p className="text-[10px] text-purple-800 font-bold uppercase">Potential reduction: {(predictiveAnalytics.routeEfficiency.reductionPotentialKm || 0).toLocaleString()} km / month</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Model Performance (Shared) */}
                  <div className="mt-8 border-t border-gray-100 pt-8">
                    <h3 className="text-base font-semibold text-gray-900 mb-4">Predictive Model Performance</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                      <div className="bg-white border border-gray-200 rounded-lg p-6 text-center">
                        <p className="text-5xl font-bold text-green-600 mb-2">{modelPerformance.accuracy}%</p>
                        <p className="text-sm font-medium text-gray-900 mb-1">Accuracy Rate</p>
                        <p className="text-xs text-gray-500">Last 6 months</p>
                      </div>
                      <div className="bg-white border border-gray-200 rounded-lg p-6 text-center">
                        <p className="text-5xl font-bold text-blue-600 mb-2">{modelPerformance.trainingPoints.toLocaleString()}</p>
                        <p className="text-sm font-medium text-gray-900 mb-1">Training Points</p>
                        <p className="text-xs text-gray-500">Model dataset size</p>
                      </div>
                      <div className="bg-white border border-gray-200 rounded-lg p-6 text-center">
                        <p className="text-5xl font-bold text-purple-600 mb-2">{modelPerformance.precision}%</p>
                        <p className="text-sm font-medium text-gray-900 mb-1">Model Precision</p>
                        <p className="text-xs text-gray-500">Target score</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Analytics Tab */}
              {activeTab === 'analytics' && (
                <div className="space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Downtime Analysis */}
                    <div className="bg-white border border-gray-200 rounded-lg p-6">
                      <h3 className="text-base font-semibold text-gray-900 mb-4">Fleet Activity Analysis</h3>
                      <div className="space-y-4">
                        <div className="flex items-center justify-between py-3 border-b border-gray-200">
                          <span className="text-sm text-gray-600">Today's Distance</span>
                          <span className="text-sm font-semibold text-gray-900">{(analytics.todaysDistance || 0).toLocaleString()} km</span>
                        </div>
                        <div className="flex items-center justify-between py-3 border-b border-gray-200">
                          <span className="text-sm text-gray-600">Vehicles Active</span>
                          <span className="text-sm font-semibold text-gray-900">{analytics.vehiclesActive}</span>
                        </div>
                        <div className="flex items-center justify-between py-3 border-b border-gray-200">
                          <span className="text-sm text-gray-600">Average Efficiency</span>
                          <span className="text-sm font-semibold text-gray-900">{analytics.averageEfficiency || 0} km/L</span>
                        </div>
                        <div className="flex items-center justify-between py-3">
                          <span className="text-sm text-gray-600">High Mileage Alerts</span>
                          <span className={`px-3 py-1 text-xs font-medium rounded-full ${(analytics.highMileageAlertCount || 0) > 0 ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                            {analytics.highMileageAlertCount || 0} alerts
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Cost Trends */}
                    <div className="bg-white border border-gray-200 rounded-lg p-6">
                      <h3 className="text-base font-semibold text-gray-900 mb-4">Maintenance & Fuel Costs</h3>
                      <div className="space-y-4">
                        <div className="flex items-center justify-between py-3 border-b border-gray-200">
                          <span className="text-sm text-gray-600">Monthly Fuel Cost</span>
                          <span className="text-sm font-semibold text-gray-900">₦{(analytics.monthlyFuelCost || 0).toLocaleString()}</span>
                        </div>
                        <div className="flex items-center justify-between py-3 border-b border-gray-200">
                          <span className="text-sm text-gray-600">Last Month Fuel</span>
                          <span className="text-sm font-semibold text-gray-900">₦{(analytics.lastMonthFuelCost || 0).toLocaleString()}</span>
                        </div>
                        <div className="flex items-center justify-between py-3 border-b border-gray-200">
                          <span className="text-sm text-gray-600">Monthly Distance</span>
                          <span className="text-sm font-semibold text-gray-900">{(analytics.monthlyTotalDistance || 0).toLocaleString()} km</span>
                        </div>
                        <div className="flex items-center justify-between py-3">
                          <span className="text-sm text-gray-600">Efficiency Trend</span>
                          <span className={`text-sm font-semibold ${(analytics.efficiencyImprovement || 0) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                            {(analytics.efficiencyImprovement || 0) >= 0 ? '+' : ''}{analytics.efficiencyImprovement || 0}% improvement
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Vendor Performance */}
                    <div className="bg-white border border-gray-200 rounded-lg p-6">
                    <h3 className="text-base font-semibold text-gray-900 mb-4">Vendor Performance</h3>
                    <div className="space-y-4">
                      {vendors.length === 0 ? (
                        <p className="text-sm text-gray-500">No service center work orders recorded yet.</p>
                      ) : vendors.map((vendor) => (
                        <div key={vendor.id} className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                          <div className="flex items-start justify-between mb-3">
                            <div className="flex-1">
                              <h4 className="text-sm font-semibold text-gray-900 mb-1">{vendor.name}</h4>
                              <p className="text-xs text-gray-600 mb-1">{vendor.services}</p>
                              <p className="text-xs text-gray-500">{vendor.location}</p>
                            </div>
                            <div className="text-right">
                              <div className="flex items-center gap-1 mb-1">
                                <span className="text-sm font-semibold text-gray-900">Rating: {vendor.rating}</span>
                                <span className="text-yellow-500">/5.0</span>
                              </div>
                              {/* <p className="text-xs text-gray-600">Avg: ₦{(vendor.avgCost || 0).toLocaleString()}</p> */}
                              <p className="text-xs text-gray-500">{vendor.avgTime}</p>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  </div>
                </div>
              )}

              {/* Maintenance Vendors Tab */}
              {activeTab === 'vendors' && (
                <MaintenanceVendorsTab
                  approvedVendors={approvedVendors}
                  recommendedCatalog={recommendedVendors}
                  workOrders={realWorkOrders}
                  loading={loadingVendors}
                  onAddVendor={handleAddVendor}
                  onTogglePreferred={handleTogglePreferredVendor}
                  onDeleteVendor={handleDeleteVendor}
                  onAssignWorkOrder={handleAssignWorkOrderToVendor}
                />
              )}

              {/* Other Tabs - Placeholder */}
              {activeTab !== 'overview' && activeTab !== 'vehicle-profiles' && activeTab !== 'scheduling' && activeTab !== 'work-orders' && activeTab !== 'vendors' && activeTab !== 'predictive-ai' && activeTab !== 'analytics' && (
                <div className="p-12 text-center">
                  <div className="text-gray-400 mb-4">
                    <svg className="w-16 h-16 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                    </svg>
                  </div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-2">
                    {tabs.find(t => t.id === activeTab)?.label}
                  </h3>
                  <p className="text-gray-600">This section is under development</p>
                </div>
              )}
            </div>
        </div>
      </div>
      </main>

      <VehicleDashboardModal 
        isOpen={showDashboardModal}
        onClose={() => {
          setShowDashboardModal(false);
          setSelectedVehicleId(null);
        }}
      />
      <ReportBreakdownModal
        isOpen={isBreakdownModalOpen}
        onClose={() => setIsBreakdownModalOpen(false)}
        vehicles={fleetVehicles}
        vendors={[...approvedVendors, ...recommendedVendors]}
        onCreated={() => {
          dispatch(fetchWorkOrders());
          dispatch(fetchMaintenanceOverview());
        }}
      />
      <CreateWorkOrderModal
        isOpen={isCreateModalOpen}
        onClose={() => {
          setIsCreateModalOpen(false);
          setPreselectedWorkOrderVendor('');
          setPreselectedWorkOrderVehicleId('');
        }}
        vehicles={fleetVehicles}
        vendors={approvedVendors}
        recommendedVendors={recommendedVendors}
        defaultVendor={preselectedWorkOrderVendor}
        defaultVehicleId={preselectedWorkOrderVehicleId}
      />
      
      <UpdateWorkOrderStatusModal
        isOpen={!!selectedWorkOrderForUpdate}
        onClose={() => setSelectedWorkOrderForUpdate(null)}
        workOrder={selectedWorkOrderForUpdate}
      />
      
      <WorkOrderDetailsModal
        isOpen={!!selectedWorkOrderForDetails}
        onClose={() => setSelectedWorkOrderForDetails(null)}
        workOrder={selectedWorkOrderForDetails}
      />

      {/* Magic-Link Vendor Dispatch Modal */}
      {dispatchOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setDispatchOrder(null)}
        >
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden border border-gray-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-gray-900">Dispatch Job Card to Vendor</h3>
                <p className="text-xs text-gray-500 mt-0.5">
                  Send a secure one-click link so {dispatchOrder.serviceCenter || 'the workshop'} can Accept, Quote & Complete without logging in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDispatchOrder(null)}
                className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="p-6 space-y-4">
              <div className="bg-gray-50 border border-gray-200 rounded-xl p-3.5 text-sm">
                <div className="font-semibold text-gray-900">{dispatchOrder.title}</div>
                <div className="text-xs text-gray-500 mt-0.5">
                  Workshop: <span className="font-medium text-gray-800">{dispatchOrder.serviceCenter || 'Unassigned'}</span>
                </div>
              </div>

              {dispatchResult ? (
                <div className="space-y-4">
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-sm text-emerald-900">
                    <div className="font-bold">Magic-Link Job Card Ready</div>
                    <p className="text-xs text-emerald-700 mt-1">
                      {dispatchResult.emailSent
                        ? `Job card email sent to ${dispatchResult.vendorEmail}.`
                        : 'Link generated! Share this link directly with the workshop via WhatsApp, SMS, or email.'}
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Vendor Magic Link</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        readOnly
                        value={dispatchResult.magicLink}
                        className="flex-1 px-3 py-2 bg-gray-50 border border-gray-300 rounded-lg text-xs text-gray-700 font-mono"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(dispatchResult.magicLink);
                          setCopiedMagicLink(true);
                          setTimeout(() => setCopiedMagicLink(false), 2500);
                        }}
                        className="px-3.5 py-2 bg-orange-600 text-white text-xs font-semibold rounded-lg hover:bg-orange-700"
                      >
                        {copiedMagicLink ? 'Copied!' : 'Copy Link'}
                      </button>
                    </div>
                  </div>

                  <div className="flex justify-between items-center pt-2">
                    <a
                      href={dispatchResult.magicLink}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-semibold text-orange-600 hover:underline"
                    >
                      Preview Job Card ↗
                    </a>
                    <button
                      type="button"
                      onClick={() => setDispatchOrder(null)}
                      className="px-4 py-2 bg-gray-900 text-white text-xs font-semibold rounded-lg hover:bg-gray-800"
                    >
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleDispatchSubmit} className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Vendor Dispatch Email (optional — sends instant email)
                    </label>
                    <input
                      type="email"
                      placeholder="dispatch@workshop.com"
                      value={dispatchEmail}
                      onChange={(e) => setDispatchEmail(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Vendor Phone / WhatsApp (for reference)
                    </label>
                    <input
                      type="text"
                      placeholder="+234 800 000 0000"
                      value={dispatchPhone}
                      onChange={(e) => setDispatchPhone(e.target.value)}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setDispatchOrder(null)}
                      className="px-4 py-2 border border-gray-300 rounded-lg text-xs font-semibold text-gray-700 hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={dispatching}
                      className="px-4 py-2 bg-orange-600 text-white rounded-lg text-xs font-semibold hover:bg-orange-700 disabled:opacity-50"
                    >
                      {dispatching ? 'Generating...' : dispatchEmail.trim() ? 'Send Email & Generate Link' : 'Generate Magic Link'}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      <MaintenanceWalletTopUpModal
        isOpen={showWalletTopUpModal}
        onClose={() => setShowWalletTopUpModal(false)}
        onSuccess={(msg) => {
          dispatch(fetchWalletBalance());
          setWalletNotice({ type: 'success', text: msg });
        }}
      />
      </>
    </DashboardLayout>
  );
};

export default VehicleMaintenancePage;
