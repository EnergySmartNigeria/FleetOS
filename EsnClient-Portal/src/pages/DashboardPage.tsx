import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
} from 'recharts';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchDashboard } from '@/store/slices/dashboardSlice';
import { fetchVehicles, deleteVehicle } from '@/store/slices/vehiclesSlice';
import { fetchDriverIntelligence } from '@/store/slices/driverIntelligenceSlice';
import DriverEnrollmentModal from '@/components/modals/DriverEnrollmentModal';
import FleetOsLiteOverview from '@/components/FleetOsLiteOverview';
import FleetStoryBriefCard from '@/components/FleetStoryBriefCard';
import FleetActivityHeatmapCard from '@/components/FleetActivityHeatmapCard';
import FleetStatusDonutCard from '@/components/FleetStatusDonutCard';
import { isFleetOsLiteMode } from '@/utils/platformMode';

// ─── helpers ────────────────────────────────────────────────────────────────

const fmt = (n: number | null | undefined) => n != null ? `₦${Number(n).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—';

// ─── skeleton ───────────────────────────────────────────────────────────────

const Skeleton: React.FC<{ className?: string }> = ({ className = '' }) => (
  <div className={`animate-pulse bg-gray-200 rounded ${className}`} />
);

// ─── component ──────────────────────────────────────────────────────────────

const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const { data, isLoading, error } = useAppSelector((state) => state.dashboard);
  const { user } = useAppSelector((state) => state.auth);
  const { vehicles, isLoading: isVehiclesLoading } = useAppSelector((state) => state.vehicles);
  const { data: intelligenceData, isLoading: isIntelligenceLoading } = useAppSelector((state) => state.driverIntelligence);

  const [isEnrollModalOpen, setIsEnrollModalOpen] = React.useState(false);
  const [selectedDriverId, setSelectedDriverId] = React.useState<string | undefined>();
  const [vehicleSearch, setVehicleSearch] = React.useState('');

  useEffect(() => {
    dispatch(fetchDashboard());
    dispatch(fetchVehicles({ limit: 20 }));
    dispatch(fetchDriverIntelligence());
  }, [dispatch]);

  const flaggedDriversAll = React.useMemo(
    () =>
      intelligenceData?.drivers?.filter(
        (d) =>
          d.trainingStatus !== 'Enrolled' &&
          (d.trainingStatus === 'Recommended' || d.trainingStatus === 'Poor' || d.score < 75)
      ) || [],
    [intelligenceData]
  );

  const driverByPlate = React.useMemo(() => {
    const map = new Map<string, any>();
    (intelligenceData?.drivers || []).forEach((d) => {
      if (d.vehiclePlate) {
        map.set(d.vehiclePlate.trim().toLowerCase(), d);
      }
    });
    return map;
  }, [intelligenceData]);

  const filteredVehicles = React.useMemo(() => {
    const q = vehicleSearch.trim().toLowerCase();
    if (!q) return vehicles;
    return vehicles.filter((v: any) => {
      const matchedDriver = v.plateNumber ? driverByPlate.get(String(v.plateNumber).trim().toLowerCase()) : null;
      const hay = `${v.fuelCardNumber || ''} ${v.plateNumber || ''} ${v.contractId || ''} ${v.fuelType || ''} ${matchedDriver?.name || ''} ${matchedDriver?.enrollmentReason || ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [vehicles, vehicleSearch, driverByPlate]);

  useEffect(() => {
    if (vehicles.length > 0) {
      console.log('[Dashboard] Vehicles loaded:', vehicles);
      console.table(vehicles.map((v: any) => ({
        id: v.id,
        plateNumber: v.plateNumber,
        fuelCardNumber: v.fuelCardNumber,
        contractId: v.contractId,
        runningBalance: v.runningBalance,
        remainingFuel: v.remainingFuel,
        remainingFuelPercentage: v.remainingFuelPercentage,
        tankCapacity: v.tankCapacity,
        mileage: v.mileage,
      })));
    }
  }, [vehicles]);

  // ── KPI cards ─────────────────────────────────────────────────────────────

  const kpiCards = [
    {
      label: 'Vehicles',
      value: isLoading ? null : data?.summary.vehicleCount ?? '—',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10l1 1h12l1-1V8l-3-3h-1" />
        </svg>
      ),
      iconBg: 'bg-orange-100',
      iconText: 'text-orange-500',
      onClick: () => navigate('/vehicles'),
    },
    {
      label: 'Cards Issued',
      value: isLoading ? null : data?.summary.cardsIssued ?? '—',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
        </svg>
      ),
      iconBg: 'bg-orange-100',
      iconText: 'text-orange-500',
      onClick: () => navigate('/cards'),
    },
    {
      label: 'Low Balance Cards',
      value: isLoading ? null : data?.summary.lowBalanceCards ?? '—',
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
      ),
      iconBg: 'bg-orange-100',
      iconText: 'text-orange-500',
      onClick: () => navigate('/low-balance-cards'),
    },
    {
      label: 'Running Balance',
      value: isLoading ? null : (data?.summary.runningBalance !== undefined ? fmt(data.summary.runningBalance) : '—'),
      icon: (
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
        </svg>
      ),
      iconBg: 'bg-orange-100',
      iconText: 'text-orange-500',
      onClick: () => navigate('/wallet'),
    },
  ];

  // ── Fuel Spend Chart (always render full trailing 6 months so a single active month still plots a proper curve) ──

  const fuelData = React.useMemo(() => {
    const raw = (data?.fuelSpendOvertime ?? []).map((d) => ({
      month: String(d.month || '').trim(),
      amount: Math.abs(Number(d.amount) || 0),
    }));
    if (raw.length === 0) return [];
    if (raw.length >= 6) return raw;

    const lookup = new Map<string, number>();
    for (const item of raw) {
      lookup.set(item.month.toLowerCase(), item.amount);
    }

    const now = new Date();
    const padded: Array<{ month: string; amount: number }> = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const mon = d.toLocaleDateString('en-US', { month: 'short' });
      const yr2 = String(d.getFullYear()).slice(-2);
      const label = `${mon} ${yr2}`;
      const matched =
        lookup.get(label.toLowerCase()) ??
        lookup.get(`${mon} ${d.getFullYear()}`.toLowerCase()) ??
        lookup.get(mon.toLowerCase()) ??
        0;
      padded.push({ month: label, amount: matched });
    }
    return padded;
  }, [data?.fuelSpendOvertime]);

  // ── Top Vehicles Bar Chart ─────────────────────────────────────────────────

  const topVehicles = data?.topVehiclesByFuelUsage ?? [];
  const maxSpend = topVehicles.length ? Math.max(...topVehicles.map((v) => v.totalSpend)) : 1;

  // ── Trend Chart ───────────────────────────────────────────────────────────

  const [trendMode, setTrendMode] = React.useState<'financial' | 'liters'>('liters');

  const financialTrend = data?.topUpVsConsumptionTrend ?? [];
  const physicalTrend = data?.physicalTopUpVsConsumptionTrend ?? [];

  const activeTrend = trendMode === 'liters'
    ? physicalTrend.map((p) => ({
        week: p.week,
        topUp: p.pumpedLiters,
        consumption: p.consumedLiters,
        rate: p.consumptionRate,
      }))
    : financialTrend.map((f) => ({
        week: f.week,
        topUp: f.topUp,
        consumption: f.consumption,
        rate: undefined,
      }));

  const iotPhysicalWeeks = physicalTrend.filter((p) => p.hasIotData && p.consumptionRate != null && Number(p.consumptionRate) > 0);
  const avgFleetRate = iotPhysicalWeeks.length
    ? (iotPhysicalWeeks.reduce((s, p) => s + (Number(p.consumptionRate) || 0), 0) / iotPhysicalWeeks.length).toFixed(1)
    : null;

  // ── CSV Export ────────────────────────────────────────────────────────────

  const handleExportCSV = () => {
    const headers = ['Card ID', 'Number', 'Contract ID', 'Running Balance', 'Litres', 'Odometer (KM)', 'Tank Capacity', 'Status'];
    const rows = vehicles.map((v: any) => [
      `"${v.fuelCardNumber || 'N/A'}"`,
      `"${v.plateNumber || 'N/A'}"`,
      `"${v.contractId || 'N/A'}"`,
      v.runningBalance || 0,
      v.remainingFuel != null ? v.remainingFuel : '',
      v.mileage || 0,
      v.tankCapacity || v.fuelBaseline || 0,
      `"${v.remainingFuelPercentage != null ? (v.remainingFuelPercentage < 20 ? 'Low' : 'Normal') : 'Not Calibrated'}"`
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `dashboard_vehicles_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // ── Render ────────────────────────────────────────────────────────────────

  if (isFleetOsLiteMode(user)) {
    return (
      <FleetOsLiteOverview
        data={data}
        isLoading={isLoading}
        error={error}
        vehicles={vehicles}
        isVehiclesLoading={isVehiclesLoading}
        intelligenceData={intelligenceData}
        isIntelligenceLoading={isIntelligenceLoading}
      />
    );
  }

  return (
    <DashboardLayout>
      <PageHeader />

      <main className='flex-1 overflow-auto p-6 bg-gray-50'>

        {/* Error Banner */}
        {error && (
          <div className='mb-4 px-4 py-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-700 font-medium'>
            Could not load dashboard data: {error}
          </div>
        )}

        {/* ── KPI Stats ──────────────────────────────────────────── */}
        <div className='grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 mb-6'>
          {kpiCards.map((stat, index) => (
            <button
              key={index}
              type='button'
              onClick={stat.onClick}
              className='bg-white rounded-xl p-5 shadow-sm border border-gray-200 text-left w-full hover:border-orange-300 hover:shadow-md transition-all cursor-pointer'
            >
              <div className='flex items-center justify-between mb-3'>
                <div className={`w-11 h-11 ${stat.iconBg} rounded-lg flex items-center justify-center ${stat.iconText}`}>
                  {stat.icon}
                </div>
              </div>
              <p className='text-sm text-gray-500 font-medium mb-1'>{stat.label}</p>
              {stat.value === null ? (
                <Skeleton className='h-8 w-24' />
              ) : (
                <p className='text-2xl font-bold text-gray-900 tracking-tight tabular-nums truncate'>{stat.value}</p>
              )}
            </button>
          ))}
        </div>

        {/* ── Executive Fleet Story Brief ────────────────────────── */}
        <FleetStoryBriefCard
          data={data}
          vehicles={vehicles}
          intelligenceData={intelligenceData}
          isLoading={isLoading && isVehiclesLoading}
          isLite={false}
        />

        {/* ── Inefficient Fuel Behaviour Alert Banner ────────────── */}
        {!isIntelligenceLoading && flaggedDriversAll.length > 0 && (
          <div className='bg-red-50/90 border border-red-200/80 rounded-xl p-4 mb-6 flex flex-wrap items-center justify-between gap-4'>
            <div className='flex items-center gap-3.5 min-w-0'>
              <div className='w-10 h-10 rounded-lg bg-red-100 text-red-600 flex items-center justify-center shrink-0'>
                <svg className='w-5 h-5' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                  <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z' />
                </svg>
              </div>
              <div className='min-w-0'>
                <p className='text-sm font-semibold text-gray-900'>
                  {flaggedDriversAll.length} {flaggedDriversAll.length === 1 ? 'driver' : 'drivers'} flagged for inefficient fuel behaviour this month
                </p>
                <p className='text-xs text-gray-600 mt-0.5'>
                  High idling, RPM spikes, and fuel-speed mismatches detected
                </p>
              </div>
            </div>
            <button
              type='button'
              onClick={() => navigate('/driver-intelligence')}
              className='px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-sm'
            >
              View drivers
            </button>
          </div>
        )}

        {/* ── Executive Row: Fleet Operations Heatmap + Fleet Status Donut ── */}
        <div className='grid grid-cols-1 lg:grid-cols-12 gap-4 mb-6'>
          <div className='lg:col-span-7'>
            <FleetActivityHeatmapCard
              vehicles={vehicles}
              recentTransactions={data?.recentTransactions ?? []}
              isLoading={isVehiclesLoading}
              accent="orange"
              isLite={false}
            />
          </div>
          <div className='lg:col-span-5'>
            <FleetStatusDonutCard
              vehicles={vehicles}
              isLoading={isVehiclesLoading}
              accent="orange"
            />
          </div>
        </div>

        {/* ── Charts Row ─────────────────────────────────────────── */}
        <div className='grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6'>

          {/* Fuel Spend Chart */}
          <div className='bg-white rounded-xl p-6 shadow-sm border border-gray-200'>
            <div className='flex items-center justify-between mb-4'>
              <h3 className='text-lg font-semibold text-gray-900'>Fuel Spend Over 6 Months</h3>
              <span className='px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded-lg'>Last 6 Months</span>
            </div>

            {isLoading ? (
              <Skeleton className='h-64 w-full' />
            ) : fuelData.length === 0 ? (
              <div className='h-64 flex items-center justify-center text-sm text-gray-400'>No data available</div>
            ) : (
              <div className='h-64 w-full min-w-0'>
                <ResponsiveContainer width='100%' height={256} minWidth={0}>
                  <LineChart data={fuelData} margin={{ top: 10, right: 16, left: 16, bottom: 20 }}>
                    <CartesianGrid strokeDasharray='3 3' vertical={false} stroke='#e5e7eb' />
                    <XAxis
                      dataKey='month'
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: '#94A3B8' }}
                      label={{
                        value: 'Month',
                        position: 'insideBottom',
                        offset: -12,
                        fontSize: 12,
                        fill: '#94A3B8',
                      }}
                    />
                    <YAxis
                      domain={[0, 'auto']}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: '#94A3B8' }}
                      width={64}
                      tickFormatter={(v: number) =>
                        v >= 1_000_000
                          ? `₦${(v / 1_000_000).toFixed(1)}M`
                          : v >= 1_000
                            ? `₦${(v / 1_000).toFixed(0)}k`
                            : `₦${v.toFixed(0)}`
                      }
                      label={{
                        value: 'Fuel Spend (₦)',
                        angle: -90,
                        position: 'insideLeft',
                        offset: -4,
                        style: { textAnchor: 'middle', fontSize: 12, fill: '#94A3B8' },
                      }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderColor: '#334155',
                        color: '#f8fafc',
                        borderRadius: '0.5rem',
                        fontSize: '12px',
                      }}
                      itemStyle={{ color: '#fb923c' }}
                      labelStyle={{ color: '#e2e8f0', fontWeight: 600 }}
                      formatter={(value: any) => [fmt(Number(value)), 'Fuel Spend']}
                    />
                    <Line
                      type='monotone'
                      dataKey='amount'
                      name='Fuel Spend'
                      stroke='#F97316'
                      strokeWidth={3}
                      isAnimationActive={false}
                      dot={{ r: 4, fill: '#F97316', strokeWidth: 0 }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Top Vehicles by Fuel Usage */}
          <div className='bg-white rounded-lg p-5 shadow-sm border border-gray-200'>
            <div className='flex items-center justify-between mb-4'>
              <div>
                <h3 className='text-base font-semibold text-gray-900'>Top Vehicles by Fuel Usage</h3>
                <p className='text-xs text-gray-500 mt-0.5'>Spend and fuel consumption rate</p>
              </div>
            </div>

            {isLoading ? (
              <Skeleton className='h-72 w-full' />
            ) : topVehicles.length === 0 ? (
              <div className='h-72 flex items-center justify-center text-sm text-gray-400'>No data available</div>
            ) : (
              (() => {
                const BAR_W = 460;
                const BAR_H = 220;
                const BAR_PAD_LEFT = 75;
                const BAR_PAD_RIGHT = 15;
                const BAR_PAD_TOP = 10;
                const BAR_PAD_BOTTOM = 40;
                const chartW = BAR_W - BAR_PAD_LEFT - BAR_PAD_RIGHT;
                const chartH = BAR_H - BAR_PAD_TOP - BAR_PAD_BOTTOM;
                const barCount = topVehicles.length;
                const groupW = chartW / barCount;
                const barW = Math.min(40, groupW * 0.55);
                const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => maxSpend * t);
                const scaleBarY = (v: number) => BAR_PAD_TOP + chartH - (maxSpend > 0 ? (v / maxSpend) * chartH : 0);

                return (
                  <div className='relative' style={{ height: 220 }}>
                    <svg className='w-full h-full' viewBox={`0 0 ${BAR_W} ${BAR_H}`} preserveAspectRatio='xMidYMid meet'>
                      {/* Y-axis grid lines + labels */}
                      {yTicks.map((tick, i) => {
                        const y = scaleBarY(tick);
                        const label = tick >= 1_000_000
                          ? `₦${(tick / 1_000_000).toFixed(1)}M`
                          : tick >= 1_000
                          ? `₦${(tick / 1_000).toFixed(0)}K`
                          : `₦${tick.toFixed(0)}`;
                        return (
                          <g key={i}>
                            <line x1={BAR_PAD_LEFT} y1={y} x2={BAR_W - BAR_PAD_RIGHT} y2={y} stroke='#e5e7eb' strokeWidth='0.8' strokeDasharray={i === 0 ? '0' : '3,3'} />
                            <text x={BAR_PAD_LEFT - 5} y={y + 4} textAnchor='end' fontSize='9' fill='#9ca3af'>{label}</text>
                          </g>
                        );
                      })}

                      {/* Y-axis line */}
                      <line x1={BAR_PAD_LEFT} y1={BAR_PAD_TOP} x2={BAR_PAD_LEFT} y2={BAR_PAD_TOP + chartH} stroke='#d1d5db' strokeWidth='1' />
                      {/* X-axis line */}
                      <line x1={BAR_PAD_LEFT} y1={BAR_PAD_TOP + chartH} x2={BAR_W - BAR_PAD_RIGHT} y2={BAR_PAD_TOP + chartH} stroke='#d1d5db' strokeWidth='1' />

                      {/* Y-axis label */}
                      <text
                        x={12}
                        y={BAR_PAD_TOP + chartH / 2}
                        textAnchor='middle'
                        fontSize='9'
                        fill='#9ca3af'
                        transform={`rotate(-90, 12, ${BAR_PAD_TOP + chartH / 2})`}
                      >
                        Fuel Spend (₦)
                      </text>

                      {/* X-axis label */}
                      <text x={BAR_PAD_LEFT + chartW / 2} y={BAR_H - 2} textAnchor='middle' fontSize='9' fill='#9ca3af'>
                        Vehicle Plate
                      </text>

                      {/* Bars */}
                      {topVehicles.map((v, idx) => {
                        const spend = Number(v.totalSpend) || 0;
                        const barHeight = maxSpend > 0 ? (spend / maxSpend) * chartH : 0;
                        const cx = BAR_PAD_LEFT + idx * groupW + groupW / 2;
                        const barX = cx - barW / 2;
                        const barY = BAR_PAD_TOP + chartH - barHeight;
                        const hasIot = Boolean(v.hasIot && v.consumptionRate != null && Number(v.consumptionRate) > 0);
                        const rate = hasIot ? Number(v.consumptionRate).toFixed(1) : undefined;
                        const liters = v.totalLiters ? Number(v.totalLiters).toLocaleString() : undefined;

                        return (
                          <g key={v.vehicleId}>
                            {/* Bar */}
                            <rect
                              x={barX}
                              y={barY}
                              width={barW}
                              height={Math.max(barHeight, 2)}
                              rx='3'
                              fill='url(#barGradient)'
                              className='cursor-pointer hover:opacity-80 transition-opacity'
                            >
                              <title>{`${v.plateNumber}\nSpend: ${fmt(spend)}${hasIot && rate ? `\nRate: ${rate} L/100km` : '\nIoT Device: Not Installed'}${liters ? `\nTotal: ${liters} L` : ''}`}</title>
                            </rect>

                            {/* Rate label inside bar if tall enough */}
                            {barHeight > 30 && hasIot && rate && (
                              <text x={cx} y={barY + 14} textAnchor='middle' fontSize='8' fill='white' fontWeight='bold'>
                                {rate}
                              </text>
                            )}

                            {/* X-axis tick label (plate number) */}
                            <text
                              x={cx}
                              y={BAR_PAD_TOP + chartH + 14}
                              textAnchor='middle'
                              fontSize='8.5'
                              fill='#374151'
                              fontWeight='600'
                            >
                              {v.plateNumber.length > 9 ? v.plateNumber.slice(0, 9) + '…' : v.plateNumber}
                            </text>

                            {/* Liters sub-label */}
                            {liters && Number(v.totalLiters) > 0 && (
                              <text x={cx} y={BAR_PAD_TOP + chartH + 26} textAnchor='middle' fontSize='7.5' fill='#9ca3af'>
                                {liters}L
                              </text>
                            )}
                          </g>
                        );
                      })}

                      <defs>
                        <linearGradient id='barGradient' x1='0%' y1='0%' x2='0%' y2='100%'>
                          <stop offset='0%' stopColor='#fb923c' />
                          <stop offset='100%' stopColor='#c2410c' />
                        </linearGradient>
                      </defs>
                    </svg>
                  </div>
                );
              })()
            )}
          </div>
        </div>

        {/* ── Bottom Row ─────────────────────────────────────────── */}
        <div className='grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6'>

          {/* Top-Up vs Consumption Trend */}
          <div className='bg-white rounded-xl p-6 shadow-sm border border-gray-200 flex flex-col'>
            <div className='flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4'>
              <div>
                <h3 className='text-lg font-semibold text-gray-900'>Top-Up vs. Consumption Trend</h3>
                <p className='text-xs text-gray-500 mt-0.5'>
                  {trendMode === 'liters'
                    ? 'Fuel volume (Litres) & consumption · Last 4 complete weeks'
                    : 'Financial top-up vs spend · Last 4 complete weeks'}
                </p>
              </div>

              <div className='flex items-center gap-3'>
                {/* Metric toggle */}
                <div className='flex items-center bg-gray-100 p-0.5 rounded-lg text-xs'>
                  <button
                    type='button'
                    onClick={() => setTrendMode('liters')}
                    className={`px-2 py-1 font-semibold rounded-md transition-all ${
                      trendMode === 'liters'
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    Fuel (L)
                  </button>
                  <button
                    type='button'
                    onClick={() => setTrendMode('financial')}
                    className={`px-2 py-1 font-semibold rounded-md transition-all ${
                      trendMode === 'financial'
                        ? 'bg-white text-gray-900 shadow-sm'
                        : 'text-gray-500 hover:text-gray-700'
                    }`}
                  >
                    Spend (₦)
                  </button>
                </div>
              </div>
            </div>

            {isLoading ? (
              <Skeleton className='h-64 w-full' />
            ) : activeTrend.length === 0 ? (
              <div className='h-64 flex items-center justify-center text-sm text-gray-400'>No data available</div>
            ) : (
              <div className='h-64 w-full'>
                <ResponsiveContainer width='100%' height='100%'>
                  <LineChart data={activeTrend} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
                    <XAxis
                      dataKey='week'
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: '#6B7280' }}
                    />
                    <YAxis
                      domain={[0, 'auto']}
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: '#6B7280' }}
                      width={56}
                      tickFormatter={(v: number) =>
                        trendMode === 'liters'
                          ? v >= 1_000
                            ? `${(v / 1_000).toFixed(0)}kL`
                            : `${v.toFixed(0)}L`
                          : v >= 1_000_000
                            ? `₦${(v / 1_000_000).toFixed(1)}M`
                            : v >= 1_000
                              ? `₦${(v / 1_000).toFixed(0)}k`
                              : `₦${v.toFixed(0)}`
                      }
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#ffffff',
                        borderColor: '#E5E7EB',
                        borderRadius: '0.5rem',
                        fontSize: '12px',
                      }}
                      formatter={(value: any, name: any) => [
                        trendMode === 'liters'
                          ? `${Number(value).toLocaleString()} L`
                          : fmt(Number(value)),
                        String(name),
                      ]}
                    />
                    <Legend
                      verticalAlign='bottom'
                      height={28}
                      iconType='plainline'
                      wrapperStyle={{ fontSize: '13px', paddingTop: '4px' }}
                    />
                    <Line
                      type='monotone'
                      dataKey='topUp'
                      name={trendMode === 'liters' ? 'Pumped' : 'Top-Up'}
                      stroke='#F97316'
                      strokeWidth={3}
                      dot={{ r: 4, fill: '#F97316', stroke: '#F97316' }}
                      activeDot={{ r: 6 }}
                    />
                    <Line
                      type='monotone'
                      dataKey='consumption'
                      name='Consumption'
                      stroke='#3B82F6'
                      strokeWidth={3}
                      dot={{ r: 4, fill: '#3B82F6', stroke: '#3B82F6' }}
                      activeDot={{ r: 6 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}

            <div className='mt-3 pt-3 border-t border-gray-100 flex items-center justify-between text-xs'>
              <span className='text-gray-500 font-medium'>Fleet Average Efficiency</span>
              {avgFleetRate ? (
                <span className='font-semibold text-orange-700 bg-orange-50 border border-orange-200 px-2.5 py-0.5 rounded-full'>
                  {avgFleetRate} L/100km
                </span>
              ) : (
                <span className='font-medium text-gray-500 bg-gray-50 border border-gray-200 px-2.5 py-0.5 rounded-full' title='Requires Jimi IoT tracking device'>
                  No IoT Telematics
                </span>
              )}
            </div>
          </div>

          {/* Driver Intelligence */}
          <div className='bg-white rounded-lg shadow-sm border border-gray-200 flex flex-col'>
            <div className='flex items-start gap-3 p-5'>
              <div className='w-10 h-10 rounded-lg bg-orange-50 flex items-center justify-center text-orange-500 shrink-0'>
                <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4.26 10.147a60.438 60.438 0 0 0-.491 6.347A48.62 48.62 0 0 1 12 20.904a48.62 48.62 0 0 1 8.232-4.41 60.46 60.46 0 0 0-.491-6.347m-15.482 0a50.636 50.636 0 0 0-2.658-.813A59.906 59.906 0 0 1 12 3.493a59.903 59.903 0 0 1 10.399 5.84c-.896.248-1.783.52-2.658.814m-15.482 0A50.717 50.717 0 0 1 12 13.489a50.702 50.702 0 0 1 7.74-3.342M6.75 15a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm0 0v-3.675A55.378 55.378 0 0 1 12 8.443m-7.007 11.55A5.981 5.981 0 0 0 6.75 15.75v-1.5" />
                </svg>
              </div>
              <div>
                <h3 className='text-base font-bold text-gray-900'>Driver training recommended</h3>
                <p className='text-sm text-gray-500 mt-0.5'>Based on your fleet's fuel consumption and behaviour data</p>
              </div>
            </div>

            <div className='flex-1 overflow-auto px-5 pb-5 space-y-3 max-h-[400px]'>
              {isIntelligenceLoading ? (
                <div className='space-y-3'>
                  {[1, 2, 3].map((i) => (
                    <div key={i} className='border border-gray-100 rounded-xl p-4 flex items-center justify-between'>
                       <div className='flex items-center gap-4'>
                          <Skeleton className='w-10 h-10 rounded-full' />
                          <div className='space-y-2'>
                            <Skeleton className='h-3 w-24' />
                            <Skeleton className='h-2 w-32' />
                          </div>
                       </div>
                    </div>
                  ))}
                </div>
              ) : (
                (() => {
                  const flaggedDrivers =
                    intelligenceData?.drivers?.filter(
                      (d) =>
                        d.trainingStatus !== 'Enrolled' &&
                        (d.trainingStatus === 'Recommended' || d.score < 75)
                    ) || [];
                  const enrolledCount =
                    intelligenceData?.drivers?.filter((d) => d.trainingStatus === 'Enrolled').length || 0;
                  if (flaggedDrivers.length === 0) {
                    return (
                      <div className='text-center py-6 text-sm text-gray-500'>
                        {enrolledCount > 0
                          ? `All flagged drivers are enrolled in training (${enrolledCount} active).`
                          : 'No drivers currently recommended for training.'}
                      </div>
                    );
                  }
                  
                  return flaggedDrivers.slice(0, 3).map((driver, index) => {
                    const initialsBgColor = index % 3 === 0 ? 'bg-orange-100 text-orange-600' : index % 2 === 0 ? 'bg-amber-100 text-amber-600' : 'bg-red-100 text-red-600';
                    return (
                      <div key={driver.id} className='border border-gray-100 hover:border-orange-100 rounded-xl p-4 flex items-center justify-between transition-colors'>
                        <div className='flex items-center gap-4'>
                          <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm ${initialsBgColor}`}>
                            {driver.initials}
                          </div>
                          <div>
                            <div className='flex items-center gap-2'>
                              <p className='text-sm font-semibold text-gray-900'>{driver.name}</p>
                              {driver.hasIot && driver.consumption ? (
                                <span
                                  className='inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold bg-orange-50 text-orange-700 border border-orange-200'
                                  title='Driver fuel consumption rate via Jimi IoT'
                                >
                                  {Number(driver.consumption).toFixed(1)} L/100km
                                </span>
                              ) : (
                                <span
                                  className='inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium bg-gray-100 text-gray-500'
                                  title='Vehicle has no Jimi IoT device'
                                >
                                  No IoT
                                </span>
                              )}
                            </div>
                            <div className='flex items-center gap-2 mt-0.5 text-xs text-gray-500 font-medium'>
                              <span>{driver.vehiclePlate}</span>
                              {driver.hasIot && driver.efficiency !== undefined && driver.efficiency !== null && (
                                <>
                                  <span className='text-gray-300'>•</span>
                                  <span className={`text-[11px] font-medium ${driver.efficiency >= 75 ? 'text-green-600' : 'text-amber-600'}`}>
                                    {driver.efficiency}% efficiency
                                  </span>
                                </>
                              )}
                            </div>
                            <p className='text-xs text-gray-500 mt-1'>{driver.enrollmentReason || 'Performance improvement recommended'}</p>
                          </div>
                        </div>
                        <div className='flex flex-col items-end gap-2'>
                           <div className='flex items-center gap-2'>
                             <div className='w-12 h-1.5 bg-gray-100 rounded-full overflow-hidden'>
                                <div 
                                  className={`h-full ${driver.score >= 75 ? 'bg-green-500' : driver.score >= 50 ? 'bg-orange-500' : 'bg-red-500'}`}
                                  style={{ width: `${Math.max(10, driver.score)}%` }}
                                />
                             </div>
                             <span className='text-xs font-bold text-gray-700'>{driver.score}</span>
                           </div>
                           <button 
                             onClick={() => { setSelectedDriverId(driver.id); setIsEnrollModalOpen(true); }}
                             className='px-4 py-1.5 bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold rounded-lg transition-colors shadow-sm'
                           >
                             Enrol
                           </button>
                        </div>
                      </div>
                    );
                  });
                })()
              )}
            </div>

            <div className='p-5 border-t border-gray-100 space-y-4 rounded-b-lg'>
               {intelligenceData?.estimatedMonthlyWaste ? (
                 <div className='bg-green-50 border border-green-100 rounded-lg p-3'>
                   <p className='text-sm text-green-800 font-medium'>
                     <span className='font-bold'>Estimated monthly saving:</span> 
                     {' '}₦{intelligenceData.estimatedMonthlyWaste.toLocaleString()} if flagged drivers are trained
                   </p>
                 </div>
               ) : null}
               
               <div>
                 <button 
                   onClick={() => navigate('/driver-intelligence')}
                   className='text-orange-500 hover:text-orange-600 text-sm font-semibold flex items-center gap-1 transition-colors'
                 >
                   See full programme <span aria-hidden="true">&rarr;</span>
                 </button>
               </div>
            </div>
          </div>
        </div>

        {/* ── Vehicles Table ─────────────────────────────────────── */}
        <div className='bg-white rounded-xl shadow-sm border border-gray-200 flex flex-col mb-6'>
          <div className='p-5 border-b border-gray-200 flex flex-col md:flex-row md:items-center justify-between gap-4'>
            <h3 className='text-lg font-semibold text-gray-900'>Vehicles</h3>
            <div className='flex flex-wrap items-center gap-2.5'>
              <div className='relative w-64'>
                <div className='absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none'>
                  <svg className='w-4 h-4 text-gray-400' fill='none' stroke='currentColor' viewBox='0 0 24 24'>
                    <path strokeLinecap='round' strokeLinejoin='round' strokeWidth={2} d='M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z' />
                  </svg>
                </div>
                <input
                  type='text'
                  value={vehicleSearch}
                  onChange={(e) => setVehicleSearch(e.target.value)}
                  placeholder='Search vehicles...'
                  className='w-full pl-9 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 focus:bg-white'
                />
              </div>
              <button
                type='button'
                onClick={() => window.print()}
                className='bg-orange-500 text-white px-3.5 py-1.5 rounded-lg text-sm font-medium hover:bg-orange-600 transition-colors'
              >
                Print
              </button>
              <button
                type='button'
                onClick={handleExportCSV}
                className='bg-orange-500 text-white px-3.5 py-1.5 rounded-lg text-sm font-medium hover:bg-orange-600 transition-colors'
              >
                CSV
              </button>
            </div>
          </div>
          
          <div className='overflow-x-auto'>
            <table className='w-full text-left border-collapse'>
              <thead>
                <tr className='bg-gray-50/50 text-[10px] font-bold text-gray-400 uppercase tracking-wider'>
                  <th className='px-5 py-3'>Card ID</th>
                  <th className='px-5 py-3'>Plate No.</th>
                  <th className='px-5 py-3'>Contract ID</th>
                  <th className='px-5 py-3'>Running Balance</th>
                  <th className='px-5 py-3'>Fuel (L)</th>
                  <th className='px-5 py-3'>Odometer (KM)</th>
                  <th className='px-5 py-3'>Tank Cap. (L)</th>
                  <th className='px-5 py-3'>Status</th>
                  <th className='px-5 py-3'>Behaviour</th>
                  <th className='px-5 py-3'>Action</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-gray-100'>
                {isVehiclesLoading ? (
                  <tr>
                    <td colSpan={10} className='px-5 py-8 text-center text-sm text-gray-500'>
                      Loading vehicles...
                    </td>
                  </tr>
                ) : filteredVehicles.length === 0 ? (
                  <tr>
                    <td colSpan={10} className='px-5 py-8 text-center text-sm text-gray-500'>
                      {vehicleSearch ? 'No vehicles match your search.' : 'No vehicles found.'}
                    </td>
                  </tr>
                ) : filteredVehicles.slice(0, 20).map((v, i) => {
                  const status = (v.remainingFuelPercentage ?? 100) < 20 ? 'Low' : 'Normal';
                  const matchedDriver = v.plateNumber
                    ? driverByPlate.get(String(v.plateNumber).trim().toLowerCase())
                    : null;
                  const isFlagged = Boolean(
                    matchedDriver &&
                      (matchedDriver.trainingStatus === 'Recommended' ||
                        matchedDriver.trainingStatus === 'Poor' ||
                        matchedDriver.score < 75)
                  );
                  const canTrain = Boolean(isFlagged && matchedDriver && matchedDriver.trainingStatus !== 'Enrolled');
                  const rawReason = matchedDriver?.enrollmentReason || '';
                  const behaviour = !isFlagged
                    ? 'Efficient'
                    : rawReason.toLowerCase().includes('fraud')
                    ? 'Fraud suspected'
                    : rawReason.toLowerCase().includes('idle')
                    ? 'High idling'
                    : rawReason.toLowerCase().includes('brak')
                    ? 'High harsh braking'
                    : rawReason.toLowerCase().includes('speed')
                    ? 'Speeding alerts'
                    : 'Needs coaching';
                  const bColor = !isFlagged ? 'green' : behaviour === 'Fraud suspected' ? 'amber' : 'red';
                  
                  return (
                    <tr key={v.id || i} className='hover:bg-gray-50/50 transition-colors'>
                      <td className='px-5 py-4'>
                        <div className='text-xs font-semibold text-gray-900'>{v.fuelCardNumber || 'N/A'}</div>
                        <div className='text-[9px] text-gray-400 mt-0.5 uppercase tracking-wide'>{v.fuelType || 'FUEL'}</div>
                      </td>
                      <td className='px-5 py-4 text-xs font-medium text-gray-700 whitespace-nowrap'>{v.plateNumber || 'N/A'}</td>
                      <td className='px-5 py-4 text-xs font-medium text-gray-700 whitespace-nowrap'>{v.contractId || 'N/A'}</td>
                      <td className='px-5 py-4 text-xs font-bold text-gray-900 tabular-nums whitespace-nowrap'>{fmt(v.runningBalance)}</td>
                      <td className='px-5 py-4 text-xs text-gray-700'>
                        {v.remainingFuel == null && v.remainingFuelPercentage == null ? (
                          <span className='inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-gray-100 text-gray-500'>
                            Not Calibrated
                          </span>
                        ) : (
                          <>
                            <div className='font-medium text-gray-900 whitespace-nowrap'>
                              {v.remainingFuel != null ? v.remainingFuel.toFixed(2) : '0.00'} L
                              {v.remainingFuelPercentage != null && <span className="text-gray-400 ml-1">({v.remainingFuelPercentage.toFixed(1)}%)</span>}
                            </div>
                            {v.currentFuelConsumption != null && v.currentFuelConsumption > 0 ? (
                              <div className='text-[10px] text-orange-600 font-semibold mt-0.5 flex items-center gap-1'>
                                <span>🔥</span>
                                <span>{v.currentFuelConsumption.toFixed(1)} {v.currentConsumptionMethod || 'L/h'}</span>
                              </div>
                            ) : (
                              <div className='text-[10px] text-gray-400 mt-0.5'>
                                <span>— Engine Off</span>
                              </div>
                            )}
                          </>
                        )}
                      </td>
                      <td className='px-5 py-4 text-xs text-gray-700 tabular-nums whitespace-nowrap'>{v.mileage?.toLocaleString() || '0'}</td>
                      <td className='px-5 py-4 text-xs text-gray-700 tabular-nums whitespace-nowrap'>{v.tankCapacity ? `${v.tankCapacity}L` : v.fuelBaseline ? `${v.fuelBaseline}L` : '0L'}</td>
                      <td className='px-5 py-4'>
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          status === 'Low' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'
                        }`}>
                          {status}
                        </span>
                      </td>
                      <td className='px-5 py-4 whitespace-nowrap'>
                        <div className='flex items-center text-xs font-medium text-gray-700'>
                          {bColor === 'red' && <div className='w-1.5 h-1.5 rounded-full bg-red-500 mr-2' />}
                          {bColor === 'amber' && <div className='w-1.5 h-1.5 rounded-full bg-amber-500 mr-2' />}
                          <span className={bColor === 'green' ? 'text-green-600' : ''}>{behaviour}</span>
                        </div>
                      </td>
                      <td className='px-5 py-4 whitespace-nowrap'>
                        <div className='flex items-center space-x-2'>
                          {canTrain && matchedDriver && (
                            <button
                              type='button'
                              onClick={() => {
                                setSelectedDriverId(matchedDriver.id);
                                setIsEnrollModalOpen(true);
                              }}
                              className='bg-orange-500 hover:bg-orange-600 text-white px-2.5 py-1 rounded text-xs font-bold transition-colors'
                            >
                              Train
                            </button>
                          )}
                          <button onClick={() => navigate(`/vehicles/${v.id}`)} className='bg-white border border-gray-200 text-gray-700 px-3 py-1 rounded text-xs font-bold hover:bg-gray-50'>
                            Details
                          </button>
                          <button
                            onClick={() => {
                              if (window.confirm(`Are you sure you want to delete vehicle ${v.plateNumber || ''}? This action cannot be undone.`)) {
                                dispatch(deleteVehicle(v.id))
                                  .unwrap()
                                  .then(() => {
                                    dispatch(fetchVehicles({ limit: 20 }));
                                    alert('Vehicle deleted successfully!');
                                  })
                                  .catch((err) => {
                                    alert(typeof err === 'string' ? err : 'Failed to delete vehicle');
                                  });
                              }
                            }}
                            className='bg-[#dc2626] text-white px-3 py-1 rounded text-xs font-bold hover:bg-red-700'
                          >
                            Delete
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
      </main>

      <DriverEnrollmentModal 
        isOpen={isEnrollModalOpen}
        onClose={() => setIsEnrollModalOpen(false)}
        recommendedDrivers={
          intelligenceData?.drivers?.filter(
            (d) =>
              d.trainingStatus !== 'Enrolled' &&
              (d.trainingStatus === 'Recommended' || d.trainingStatus === 'Poor' || d.score < 75)
          ) || []
        }
        preSelectedDriverId={selectedDriverId}
      />
    </DashboardLayout>
  );
};

export default DashboardPage;
