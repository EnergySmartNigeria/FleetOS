import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, BookOpen, CheckCircle2, Flame, ShieldAlert, TrendingDown, TrendingUp } from 'lucide-react';

interface FleetStoryBriefCardProps {
  data: any;
  vehicles: any[];
  intelligenceData?: any;
  isLoading?: boolean;
  isLite?: boolean;
}

const fmtNairaCompact = (value: number): string => {
  const abs = Math.abs(value);
  if (abs >= 1_000_000) return `₦${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `₦${Math.round(abs).toLocaleString()}`;
  return `₦${abs.toFixed(0)}`;
};

const FleetStoryBriefCard: React.FC<FleetStoryBriefCardProps> = ({
  data,
  vehicles,
  intelligenceData,
  isLoading = false,
  isLite = false,
}) => {
  const navigate = useNavigate();

  const story = useMemo(() => {
    const totalVehicles = data?.summary?.vehicleCount ?? vehicles.length ?? 0;
    const onlineCount = vehicles.filter(
      (v: any) =>
        v.isOnline === true ||
        String(v.status || '').toLowerCase() === 'active' ||
        String(v.status || '').toLowerCase() === 'moving' ||
        Number(v.currentSpeed || v.speed || 0) > 0,
    ).length;

    const calibrated = vehicles.filter(
      (v: any) => v.remainingFuelPercentage != null && !isNaN(Number(v.remainingFuelPercentage)),
    );
    const lowFuel = [...calibrated]
      .filter((v: any) => Number(v.remainingFuelPercentage) < 20)
      .sort((a: any, b: any) => Number(a.remainingFuelPercentage) - Number(b.remainingFuelPercentage));

    const drivers: any[] = intelligenceData?.drivers || [];
    const flaggedDrivers = drivers.filter(
      (d: any) =>
        d.trainingStatus !== 'Enrolled' &&
        (d.trainingStatus === 'Recommended' || d.trainingStatus === 'Poor' || Number(d.score) < 75),
    );
    const topDriver =
      drivers.length > 0
        ? [...drivers].sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0))[0]
        : null;

    // Weekly financial trend (Full Suite)
    const finTrend: any[] = data?.topUpVsConsumptionTrend || [];
    const latestFin = finTrend.length > 0 ? finTrend[finTrend.length - 1] : null;
    const prevFin = finTrend.length > 1 ? finTrend[finTrend.length - 2] : null;
    const latestSpend = Number(latestFin?.consumption || 0);
    const prevSpend = Number(prevFin?.consumption || 0);
    const spendDeltaPct =
      prevSpend > 0 ? Math.round(((latestSpend - prevSpend) / prevSpend) * 100) : null;

    const runningBalance = Number(data?.summary?.runningBalance ?? 0);
    const recentTx: any[] = data?.recentTransactions || [];

    // Weekly physical trend (Lite & IoT)
    const physTrend: any[] = data?.physicalTopUpVsConsumptionTrend || [];
    const latestPhys = physTrend.length > 0 ? physTrend[physTrend.length - 1] : null;
    const latestLiters = Number(latestPhys?.consumedLiters || 0);
    const iotWeeks = physTrend.filter(
      (p: any) => p.hasIotData && p.consumptionRate != null && Number(p.consumptionRate) > 0,
    );
    const avgKmPerL =
      iotWeeks.length > 0
        ? (
            iotWeeks.reduce((s: number, p: any) => s + (Number(p.consumptionRate) || 0), 0) /
            iotWeeks.length
          ).toFixed(1)
        : null;

    // Build crisp 3-part narrative
    const sentences: React.ReactNode[] = [];

    if (isLite) {
      sentences.push(
        <span key="s1">
          <strong className="text-gray-900">
            {onlineCount} of {totalVehicles}
          </strong>{' '}
          {totalVehicles === 1 ? 'vehicle is' : 'vehicles are'} actively reporting live telemetry
          {calibrated.length > 0 ? (
            <>
              {' '}
              with <strong className="text-gray-900">{calibrated.length}</strong> calibrated hardware fuel{' '}
              {calibrated.length === 1 ? 'probe' : 'probes'} online.
            </>
          ) : (
            '.'
          )}
        </span>,
      );

      if (latestLiters > 0 || avgKmPerL) {
        sentences.push(
          <span key="s2">
            {' '}
            {latestLiters > 0 && (
              <>
                Your fleet consumed <strong className="text-gray-900">{Math.round(latestLiters).toLocaleString()} L</strong> in the latest tracking window
              </>
            )}
            {avgKmPerL && (
              <>
                {latestLiters > 0 ? ', averaging ' : 'Average fleet efficiency is '}
                <strong className="text-gray-900">{avgKmPerL} km/L</strong>
              </>
            )}
            .
          </span>,
        );
      }
    } else {
      if (latestSpend > 0) {
        sentences.push(
          <span key="s1">
            Your fleet spent{' '}
            <strong className="text-gray-900">{fmtNairaCompact(latestSpend)}</strong> on fuel in the latest period
            {spendDeltaPct !== null ? (
              <>
                {' '}
                (
                <strong className={spendDeltaPct <= 0 ? 'text-emerald-700' : 'text-orange-700'}>
                  {spendDeltaPct <= 0 ? `${Math.abs(spendDeltaPct)}% lower` : `${spendDeltaPct}% higher`}
                </strong>{' '}
                than the prior week)
              </>
            ) : null}
            , with{' '}
            <strong className="text-gray-900">{fmtNairaCompact(runningBalance)}</strong> remaining across active cards.
          </span>,
        );
      } else {
        sentences.push(
          <span key="s1">
            <strong className="text-gray-900">
              {onlineCount} of {totalVehicles}
            </strong>{' '}
            fleet {totalVehicles === 1 ? 'vehicle is' : 'vehicles are'} currently active, with{' '}
            <strong className="text-gray-900">{fmtNairaCompact(runningBalance)}</strong> available across active fuel cards
            {recentTx.length > 0 ? ` and ${recentTx.length} recent card transactions logged.` : '.'}
          </span>,
        );
      }
    }

    // Attention / spotlight sentence
    if (lowFuel.length > 0) {
      const lowest = lowFuel[0];
      sentences.push(
        <span key="s3">
          {' '}
          <strong className="text-amber-700">{lowest.plateNumber}</strong> needs refueling attention soon at{' '}
          <strong className="text-amber-700">{Math.round(Number(lowest.remainingFuelPercentage))}%</strong> tank level
          {lowFuel.length > 1 ? ` (${lowFuel.length} vehicles below 20%)` : ''}.
        </span>,
      );
    } else if (flaggedDrivers.length > 0) {
      sentences.push(
        <span key="s3">
          {' '}
          <strong className="text-red-700">
            {flaggedDrivers.length} {flaggedDrivers.length === 1 ? 'driver' : 'drivers'}
          </strong>{' '}
          {flaggedDrivers.length === 1 ? 'was' : 'were'} flagged for high idling or inefficient driving — reviewing them can cut avoidable fuel waste.
        </span>,
      );
    } else if (topDriver) {
      sentences.push(
        <span key="s3">
          {' '}
          <strong className="text-gray-900">{topDriver.driverName || topDriver.vehiclePlate}</strong> leads fleet safety &amp; efficiency at{' '}
          <strong className="text-emerald-700">{Math.round(Number(topDriver.score || 0))}/100</strong> with zero low-fuel alerts across calibrated tanks.
        </span>,
      );
    } else {
      sentences.push(
        <span key="s3">
          {' '}
          Operations look steady with{' '}
          <strong className="text-emerald-700">zero critical fuel alerts</strong> detected right now.
        </span>,
      );
    }

    // 3 quick-glance story highlights
    const highlights: Array<{
      label: string;
      value: string;
      tone: 'positive' | 'warning' | 'neutral';
      to: string;
    }> = [
      isLite
        ? {
            label: 'Fleet Pulse',
            value:
              avgKmPerL != null
                ? `${avgKmPerL} km/L avg efficiency`
                : `${onlineCount}/${totalVehicles} trackers live`,
            tone: 'positive',
            to: '/command-center',
          }
        : {
            label: 'Spend Pulse',
            value:
              spendDeltaPct !== null
                ? `${spendDeltaPct <= 0 ? 'Down' : 'Up'} ${Math.abs(spendDeltaPct)}% vs prior week`
                : `${fmtNairaCompact(runningBalance)} card balance`,
            tone: spendDeltaPct !== null && spendDeltaPct > 15 ? 'warning' : 'positive',
            to: '/transactions',
          },
      lowFuel.length > 0
        ? {
            label: 'Tank Watch',
            value: `${lowFuel[0].plateNumber} at ${Math.round(Number(lowFuel[0].remainingFuelPercentage))}%`,
            tone: 'warning',
            to: '/fuel-sensor-monitor',
          }
        : {
            label: 'Tank Watch',
            value: calibrated.length > 0 ? `All ${calibrated.length} tanks above 20%` : 'Sensors standing by',
            tone: 'positive',
            to: '/fuel-sensor-monitor',
          },
      flaggedDrivers.length > 0
        ? {
            label: 'Driver Focus',
            value: `${flaggedDrivers.length} driver${flaggedDrivers.length === 1 ? '' : 's'} to coach`,
            tone: 'warning',
            to: '/driver-intelligence',
          }
        : {
            label: 'Driver Focus',
            value: topDriver
              ? `Top: ${topDriver.driverName || topDriver.vehiclePlate} (${Math.round(Number(topDriver.score || 0))})`
              : 'All drivers on track',
            tone: 'positive',
            to: '/driver-intelligence',
          },
    ];

    return { sentences, highlights, spendDeltaPct };
  }, [data, vehicles, intelligenceData, isLite]);

  const todayLabel = new Date().toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const accentBorder = isLite ? 'border-l-teal-600' : 'border-l-orange-500';
  const accentIconBg = isLite ? 'bg-teal-50 text-teal-700' : 'bg-orange-50 text-orange-600';
  const accentHover = isLite ? 'hover:border-teal-300' : 'hover:border-orange-300';

  if (isLoading) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-5 mb-6 animate-pulse">
        <div className="h-4 w-44 bg-gray-200 rounded mb-3" />
        <div className="h-4 w-full bg-gray-100 rounded mb-2" />
        <div className="h-4 w-4/5 bg-gray-100 rounded" />
      </div>
    );
  }

  return (
    <section
      aria-label="Executive Fleet Brief"
      className={`bg-white rounded-2xl border border-gray-200/90 border-l-4 ${accentBorder} shadow-sm p-5 mb-6`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2.5">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${accentIconBg}`}>
            <BookOpen className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-gray-900 tracking-tight">Executive Fleet Brief</h3>
            <p className="text-[11px] text-gray-500">Plain-English summary narrated from your live fleet data</p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-[11px] font-medium text-gray-500">
          <span className={`w-1.5 h-1.5 rounded-full ${isLite ? 'bg-teal-500' : 'bg-orange-500'} animate-pulse`} />
          <span>{todayLabel}</span>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-gray-700 mb-4">{story.sentences}</p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {story.highlights.map((item) => {
          const ToneIcon =
            item.tone === 'warning'
              ? ShieldAlert
              : item.label === 'Spend Pulse' && story.spendDeltaPct !== null
                ? story.spendDeltaPct <= 0
                  ? TrendingDown
                  : TrendingUp
                : item.tone === 'positive'
                  ? CheckCircle2
                  : Flame;

          const toneText =
            item.tone === 'warning'
              ? 'text-amber-700'
              : item.tone === 'positive'
                ? 'text-emerald-700'
                : 'text-gray-700';

          return (
            <button
              key={item.label}
              type="button"
              onClick={() => navigate(item.to)}
              className={`group flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-gray-50/80 border border-gray-100 ${accentHover} hover:bg-white transition-all text-left`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <ToneIcon className={`w-4 h-4 shrink-0 ${toneText}`} />
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-400">
                    {item.label}
                  </p>
                  <p className="text-xs font-bold text-gray-900 truncate">{item.value}</p>
                </div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-gray-300 group-hover:text-gray-600 shrink-0 transition-colors" />
            </button>
          );
        })}
      </div>
    </section>
  );
};

export default FleetStoryBriefCard;
