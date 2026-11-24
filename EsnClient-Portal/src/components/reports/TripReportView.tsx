import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Cell,
} from 'recharts';
import type { Report } from '@/services/reportService';
import esnLogo from '@/assets/esn.jpeg';

export interface TripReportRow {
  date: string;
  plateNumber: string;
  driver: string;
  odometerBeforeFuelPurchase?: string;
  distanceCoveredAfterFuelPurchase?: string;
  odometerAfterFuelPurchase?: string;
  from: string;
  to: string;
  odometerBefore?: string;
  distanceKm: string;
  odometerAfter?: string;
  fuelLitres: string;
  efficiencyL100km: string;
  avgSpeedKmh: string;
  idlingMins: number | string;
  status: string;
  fuelPurchased?: boolean;
  fuelPurchaseAmount?: number;
}

export interface TripReportData {
  summary?: {
    totalTrips?: number;
    completedTrips?: number;
    totalDistanceKm?: string | number;
    totalFuelLitres?: string | number;
  };
  rows?: TripReportRow[];
}

interface TripReportViewProps {
  report: Report;
  reportData: TripReportData;
  isLoading?: boolean | undefined;
  onClose: () => void;
}

const CHART_COLORS = ['#f97316', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#f59e0b', '#06b6d4', '#6366f1'];

const toNum = (v: unknown): number => {
  const n = parseFloat(String(v ?? '').replace(/[^0-9.-]/g, ''));
  return Number.isFinite(n) ? n : 0;
};

const getEfficiencyBadge = (eff: number) => {
  if (eff <= 0) return 'bg-gray-50 text-gray-600 border-gray-200';
  if (eff <= 11) return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  if (eff <= 15) return 'bg-amber-50 text-amber-700 border-amber-200';
  return 'bg-red-50 text-red-700 border-red-200';
};

export const TripReportView: React.FC<TripReportViewProps> = ({
  report,
  reportData,
  isLoading,
  onClose,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState('ALL');
  const [selectedStatus, setSelectedStatus] = useState('ALL');

  const rawRows: TripReportRow[] = useMemo(() => reportData?.rows || [], [reportData]);

  const {
    totalTrips,
    completedTrips,
    totalDistanceKm,
    totalFuelLitres,
    avgEfficiency,
    avgSpeed,
    totalIdlingMins,
    allPlates,
    allStatuses,
    groupedVehicles,
    dailyDistanceData,
    vehicleDistanceData,
    vehicleFuelData,
    topEfficiencyVehicle,
    highestIdlingVehicle,
    highestMileageVehicle,
    topRoute,
  } = useMemo(() => {
    let distSum = 0;
    let fuelSum = 0;
    let completedCount = 0;
    let speedSum = 0;
    let speedCount = 0;
    let idleSum = 0;

    const vehicleMap = new Map<string, TripReportRow[]>();
    const platesSet = new Set<string>();
    const statusSet = new Set<string>();
    const dailyMap = new Map<string, { distance: number; fuel: number; trips: number }>();
    const routeCountMap = new Map<string, number>();

    rawRows.forEach((r) => {
      const plate = (r.plateNumber || 'Unassigned').trim();
      platesSet.add(plate);
      if (r.status) statusSet.add(r.status);

      if (!vehicleMap.has(plate)) vehicleMap.set(plate, []);
      vehicleMap.get(plate)!.push(r);

      const d = toNum(r.distanceKm);
      const f = toNum(r.fuelLitres);
      const s = toNum(r.avgSpeedKmh);
      const idle = toNum(r.idlingMins);

      distSum += d;
      fuelSum += f;
      idleSum += idle;
      if (s > 0) {
        speedSum += s;
        speedCount++;
      }
      if (r.status === 'completed') completedCount++;

      const dateKey = r.date || 'Unknown';
      const existingDaily = dailyMap.get(dateKey) || { distance: 0, fuel: 0, trips: 0 };
      dailyMap.set(dateKey, {
        distance: Number((existingDaily.distance + d).toFixed(1)),
        fuel: Number((existingDaily.fuel + f).toFixed(1)),
        trips: existingDaily.trips + 1,
      });

      if (r.from && r.to && r.from !== 'N/A' && r.to !== 'N/A') {
        const fromShort = r.from.split(',')[0].trim();
        const toShort = r.to.split(',')[0].trim();
        if (fromShort && toShort && fromShort !== toShort) {
          const routeKey = `${fromShort} → ${toShort}`;
          routeCountMap.set(routeKey, (routeCountMap.get(routeKey) || 0) + 1);
        }
      }
    });

    const dailyDistanceData = Array.from(dailyMap.entries())
      .map(([date, val]) => ({ date, ...val }))
      .reverse();

    const vehicleStats = Array.from(vehicleMap.entries()).map(([plate, rows]) => {
      const vDist = rows.reduce((acc, r) => acc + toNum(r.distanceKm), 0);
      const vFuel = rows.reduce((acc, r) => acc + toNum(r.fuelLitres), 0);
      const vIdle = rows.reduce((acc, r) => acc + toNum(r.idlingMins), 0);
      const vEff = vDist > 0 ? (vFuel / vDist) * 100 : toNum(rows[0]?.efficiencyL100km);
      return {
        plate,
        trips: rows.length,
        distance: Number(vDist.toFixed(1)),
        fuel: Number(vFuel.toFixed(1)),
        efficiency: Number(vEff.toFixed(2)),
        idling: Math.round(vIdle),
      };
    });

    const vehicleDistanceData = [...vehicleStats].sort((a, b) => b.distance - a.distance);
    const vehicleFuelData = [...vehicleStats].sort((a, b) => b.fuel - a.fuel);
    const vehicleIdlingData = [...vehicleStats].sort((a, b) => b.idling - a.idling);

    const withEff = vehicleStats.filter((v) => v.efficiency > 0);
    const topEfficiencyVehicle = withEff.length > 0
      ? [...withEff].sort((a, b) => a.efficiency - b.efficiency)[0]
      : null;
    const highestIdlingVehicle = vehicleIdlingData.length > 0 ? vehicleIdlingData[0] : null;
    const highestMileageVehicle = vehicleDistanceData.length > 0 ? vehicleDistanceData[0] : null;

    let topRoute: { route: string; count: number } | null = null;
    routeCountMap.forEach((count, route) => {
      if (!topRoute || count > topRoute.count) topRoute = { route, count };
    });

    const overallEff = distSum > 0 ? (fuelSum / distSum) * 100 : 0;

    return {
      totalTrips: rawRows.length,
      completedTrips: completedCount,
      totalDistanceKm: distSum,
      totalFuelLitres: fuelSum,
      avgEfficiency: overallEff,
      avgSpeed: speedCount > 0 ? speedSum / speedCount : 0,
      totalIdlingMins: idleSum,
      allPlates: Array.from(platesSet),
      allStatuses: Array.from(statusSet),
      groupedVehicles: vehicleMap,
      dailyDistanceData,
      vehicleDistanceData,
      vehicleFuelData,
      vehicleIdlingData,
      topEfficiencyVehicle,
      highestIdlingVehicle,
      highestMileageVehicle,
      topRoute,
    };
  }, [rawRows]);

  const filteredGroups = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    const result = new Map<string, TripReportRow[]>();

    groupedVehicles.forEach((rows, plate) => {
      if (selectedVehicle !== 'ALL' && plate !== selectedVehicle) return;

      const filtered = rows.filter((r) => {
        if (selectedStatus !== 'ALL' && r.status !== selectedStatus) return false;
        if (!q) return true;
        const pool = [
          plate,
          r.driver,
          r.from,
          r.to,
          r.date,
          r.status,
        ]
          .join(' ')
          .toLowerCase();
        return pool.includes(q);
      });

      if (filtered.length > 0) {
        result.set(plate, filtered);
      }
    });

    return result;
  }, [groupedVehicles, selectedVehicle, selectedStatus, searchTerm]);

  const dateRangeStr =
    report.dateFrom && report.dateTo ? `${report.dateFrom} - ${report.dateTo}` : 'Current Period';

  const generatedStr = report.createdAt
    ? new Date(report.createdAt).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
      })
    : new Date().toLocaleString();

  const handleDownloadCsv = () => {
    if (!rawRows.length) {
      alert('No data available to download.');
      return;
    }
    const headers = Object.keys(rawRows[0]);
    const csvContent = [
      headers.join(','),
      ...rawRows.map((row: any) =>
        headers.map((h) => `"${String(row[h] ?? '').replace(/"/g, '""')}"`).join(',')
      ),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `${report.title || 'trip_management_report'}_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handlePrint = () => {
    const originalTitle = document.title;
    document.title = `Trip_Management_Report_${report.dateFrom || 'start'}_to_${report.dateTo || 'end'}`;
    window.print();
    setTimeout(() => {
      document.title = originalTitle;
    }, 1500);
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] bg-[#f8f9fa] flex flex-col h-screen w-screen overflow-hidden report-root-container print:static print:h-auto print:min-h-screen print:w-full print:overflow-visible print:bg-white print:block">
      <style>{`
        @media print {
          @page { size: A4 landscape; margin: 10mm 8mm 12mm 8mm; }
          html, body { height: auto !important; overflow: visible !important; background: white !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          #root { display: none !important; }
          .report-root-container, .report-content-scroll { position: static !important; display: block !important; width: 100% !important; height: auto !important; overflow: visible !important; padding: 0 !important; margin: 0 !important; }
          .report-vehicle-section { page-break-inside: auto !important; break-inside: auto !important; margin-bottom: 20px !important; border: 1px solid #cbd5e1 !important; box-shadow: none !important; }
          thead { display: table-header-group !important; }
          tfoot { display: table-footer-group !important; }
          tr { page-break-inside: avoid !important; break-inside: avoid !important; }
          th, td { padding: 4px 5px !important; font-size: 8px !important; border-bottom: 1px solid #e2e8f0 !important; }
          .report-page-avoid { page-break-inside: avoid !important; break-inside: avoid !important; }
        }
      `}</style>

      {/* Top Header Bar */}
      <header className="px-6 py-4 flex items-center justify-between border-b border-gray-200/80 bg-white shadow-sm flex-shrink-0 print:hidden">
        <div className="flex items-center gap-3.5">
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-all"
            title="Back / Close"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
          </button>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl font-extrabold text-gray-900 tracking-tight">Trip Management Report</h1>
              <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold rounded-full flex items-center gap-1.5 shadow-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {report.status || 'COMPLETED'}
              </span>
            </div>
            <p className="text-xs text-gray-500 font-medium mt-0.5">
              {dateRangeStr} • {allPlates.length} Active Vehicles • Generated {generatedStr}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handleDownloadCsv}
            className="px-4 py-2 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 hover:border-gray-400 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-2"
          >
            <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
            </svg>
            Download CSV
          </button>

          <button
            onClick={handlePrint}
            className="px-4 py-2 bg-white border border-gray-300 text-gray-700 hover:bg-gray-50 hover:border-gray-400 rounded-xl text-xs font-bold transition-all shadow-sm flex items-center gap-2"
          >
            <svg className="w-4 h-4 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            Download PDF
          </button>

          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-700 hover:bg-gray-100 rounded-xl transition-all ml-1"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 w-full space-y-6 report-content-scroll print:overflow-visible print:h-auto print:max-h-none print:p-0 print:m-0 print:block print:space-y-4">
        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-32">
            <div className="relative">
              <div className="w-16 h-16 border-4 border-orange-100 rounded-full" />
              <div className="w-16 h-16 border-4 border-orange-500 border-t-transparent rounded-full animate-spin absolute top-0 left-0" />
            </div>
            <p className="text-gray-500 text-sm mt-6 font-medium">Processing trip telemetry & odometer analytics...</p>
          </div>
        ) : (
          <>
            {/* Printable Header */}
            <div className="hidden print:block border-b border-gray-300 pb-4 mb-6">
              <div className="flex justify-between items-start">
                <div>
                  <h1 className="text-2xl font-black text-gray-900 uppercase tracking-tight">Fleet Intelligence Operating System</h1>
                  <h2 className="text-lg font-bold text-gray-700">Trip Management & Odometer Analytics Report</h2>
                  <p className="text-xs text-gray-500 mt-1">{dateRangeStr} • Generated on {generatedStr}</p>
                </div>
                <div className="text-right text-xs text-gray-500">
                  <p className="font-bold text-gray-900">PRIVATE & CONFIDENTIAL</p>
                  <p>Fleet Telematics & Fuel Operations</p>
                </div>
              </div>
            </div>

            {/* KPI Summary Cards */}
            <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Total Trips</span>
                <div className="text-lg font-black text-gray-900 tracking-tight">{totalTrips}</div>
                <span className="text-[11px] font-medium text-emerald-600 mt-0.5 block">{completedTrips} completed</span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Total Distance</span>
                <div className="text-lg font-black text-gray-900 tracking-tight">{totalDistanceKm.toFixed(1)} <span className="text-xs font-semibold text-gray-500">km</span></div>
                <span className="text-[11px] font-medium text-gray-400 mt-0.5 block">Avg {totalTrips > 0 ? (totalDistanceKm / totalTrips).toFixed(1) : '0.0'} km / trip</span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Total Fuel Used</span>
                <div className="text-lg font-black text-orange-600 tracking-tight">{totalFuelLitres.toFixed(1)} <span className="text-xs font-semibold text-gray-500">L</span></div>
                <span className="text-[11px] font-medium text-gray-400 mt-0.5 block">Avg {totalTrips > 0 ? (totalFuelLitres / totalTrips).toFixed(2) : '0.00'} L / trip</span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Fleet Efficiency</span>
                <div className="text-lg font-black text-gray-900 tracking-tight">{avgEfficiency.toFixed(2)} <span className="text-xs font-semibold text-gray-500">L/100km</span></div>
                <span className="text-[11px] font-medium text-gray-400 mt-0.5 block">{avgEfficiency > 0 ? `${(100 / avgEfficiency).toFixed(1)} km/L` : '—'}</span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Avg Speed</span>
                <div className="text-lg font-black text-gray-900 tracking-tight">{avgSpeed.toFixed(1)} <span className="text-xs font-semibold text-gray-500">km/h</span></div>
                <span className="text-[11px] font-medium text-gray-400 mt-0.5 block">Active driving pace</span>
              </div>

              <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm">
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Total Idling</span>
                <div className="text-lg font-black text-gray-900 tracking-tight">{Math.round(totalIdlingMins)} <span className="text-xs font-semibold text-gray-500">mins</span></div>
                <span className="text-[11px] font-medium text-gray-400 mt-0.5 block">Across {allPlates.length} vehicles</span>
              </div>
            </section>

            {/* Search & Filter Bar */}
            <div className="bg-white p-3.5 rounded-2xl border border-gray-200/90 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 print:hidden">
              <div className="relative flex-1 w-full">
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by plate number, driver, street address, date..."
                  className="w-full pl-9 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400 transition-all"
                />
                <svg className="w-4 h-4 text-gray-400 absolute left-3 top-2.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <select
                  value={selectedVehicle}
                  onChange={(e) => setSelectedVehicle(e.target.value)}
                  className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                >
                  <option value="ALL">All Vehicles ({allPlates.length})</option>
                  {allPlates.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>

                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
                >
                  <option value="ALL">All Statuses ({allStatuses.length})</option>
                  {allStatuses.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>

                {(searchTerm || selectedVehicle !== 'ALL' || selectedStatus !== 'ALL') && (
                  <button
                    onClick={() => {
                      setSearchTerm('');
                      setSelectedVehicle('ALL');
                      setSelectedStatus('ALL');
                    }}
                    className="px-3 py-2 text-xs font-bold text-gray-500 hover:text-orange-600 hover:bg-orange-50 rounded-xl transition-all"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>

            {/* Segmented Trip Tables Grouped by Vehicle */}
            <section className="space-y-6">
              {Array.from(filteredGroups.entries()).map(([plate, rows]) => {
                const firstRow = rows[0];
                const driverName = firstRow.driver || 'Unassigned';
                const vDist = rows.reduce((s, r) => s + toNum(r.distanceKm), 0);
                const vFuel = rows.reduce((s, r) => s + toNum(r.fuelLitres), 0);
                const vIdle = rows.reduce((s, r) => s + toNum(r.idlingMins), 0);
                const vEff = vDist > 0 ? (vFuel / vDist) * 100 : toNum(firstRow.efficiencyL100km);
                const latestOdo = firstRow.odometerAfter && firstRow.odometerAfter !== 'N/A' ? firstRow.odometerAfter : '—';

                return (
                  <div
                    key={plate}
                    className="bg-white rounded-2xl border border-gray-200/90 shadow-sm overflow-hidden report-vehicle-section print:border print:border-gray-300 print:shadow-none"
                  >
                    {/* Vehicle Header Bar */}
                    <div className="px-5 py-3.5 bg-gray-50/70 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => setSelectedVehicle(selectedVehicle === plate ? 'ALL' : plate)}
                          className={`px-3 py-1 font-mono font-black text-xs rounded-lg shadow-sm tracking-wider transition-all ${
                            selectedVehicle === plate
                              ? 'bg-orange-600 text-white ring-2 ring-orange-300'
                              : 'bg-blue-600 text-white hover:bg-blue-700'
                          }`}
                          title={selectedVehicle === plate ? 'Showing this vehicle. Click to show all vehicles' : `Filter to ${plate}`}
                        >
                          {plate}
                        </button>
                        <div className="flex items-center gap-2 text-xs text-gray-600">
                          <span className="font-semibold text-gray-800">Driver: {driverName}</span>
                          <span className="text-gray-300">•</span>
                          <span className="font-medium text-gray-500">Latest Odometer: <span className="font-bold text-gray-800">{latestOdo} km</span></span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <span className="font-medium text-gray-500">{rows.length} Trips</span>
                        <span className="font-bold text-gray-900">Distance: <span className="text-blue-600 font-extrabold">{vDist.toFixed(1)} km</span></span>
                        <span className="font-bold text-gray-900">Fuel: <span className="text-orange-600 font-extrabold">{vFuel.toFixed(1)} L</span></span>
                        <span className={`px-2.5 py-1 border font-bold rounded-lg shadow-sm ${getEfficiencyBadge(vEff)}`}>
                          {vEff.toFixed(2)} L/100km
                        </span>
                      </div>
                    </div>

                    {/* Vehicle Trips Table */}
                    <div className="overflow-x-auto print:overflow-visible print:w-full">
                      <table className="min-w-full divide-y divide-gray-100 text-left">
                        <thead className="bg-white text-[10px] font-extrabold text-gray-400 uppercase tracking-wider">
                          <tr>
                            <th className="px-4 py-3 whitespace-nowrap">Date</th>
                            <th className="px-3 py-3 whitespace-nowrap">Plate Number</th>
                            <th className="px-3 py-3 whitespace-nowrap">Driver</th>
                            <th className="px-3 py-3 whitespace-nowrap text-right">Odometer Before Fuel Purchase</th>
                            <th className="px-3 py-3 whitespace-nowrap text-right">Distance Covered After Fuel Purchase</th>
                            <th className="px-3 py-3 whitespace-nowrap text-right">Odometer After Fuel Purchase</th>
                            <th className="px-4 py-3 whitespace-nowrap">From</th>
                            <th className="px-4 py-3 whitespace-nowrap">To</th>
                            <th className="px-3 py-3 whitespace-nowrap text-right">Fuel Litres</th>
                            <th className="px-3 py-3 whitespace-nowrap text-right">Efficiency L100km</th>
                            <th className="px-3 py-3 whitespace-nowrap text-right">Avg Speed Kmh</th>
                            <th className="px-3 py-3 whitespace-nowrap text-right">Idling Mins</th>
                            <th className="px-3 py-3 whitespace-nowrap">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50 text-xs text-gray-600 font-medium">
                          {rows.map((r, idx) => (
                            <tr key={idx} className={`${r.fuelPurchased ? 'bg-orange-50/50 hover:bg-orange-50/80' : 'hover:bg-gray-50/60'} transition-colors`}>
                              <td className="px-4 py-2.5 whitespace-nowrap text-gray-800 font-medium">
                                <div className="flex items-center gap-2">
                                  <span>{r.date}</span>
                                  {r.fuelPurchased && (
                                    <span
                                      className="px-1.5 py-0.5 bg-orange-100 text-orange-700 border border-orange-200 rounded text-[10px] font-bold"
                                      title={r.fuelPurchaseAmount ? `Fuel purchased: ₦${r.fuelPurchaseAmount.toLocaleString()}` : 'Fuel purchased before this trip'}
                                    >
                                      ⛽ {r.fuelPurchaseAmount ? `₦${r.fuelPurchaseAmount.toLocaleString()}` : 'Fuel'}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="px-3 py-2.5 whitespace-nowrap font-mono font-bold text-gray-900">{r.plateNumber}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap text-gray-700">{r.driver}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono text-gray-700">{r.odometerBeforeFuelPurchase || 'N/A'}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono font-semibold text-blue-600">{r.distanceCoveredAfterFuelPurchase || 'N/A'}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono text-gray-700">{r.odometerAfterFuelPurchase || 'N/A'}</td>
                              <td className="px-4 py-2.5 whitespace-nowrap text-gray-700 max-w-[220px] truncate" title={r.from}>{r.from}</td>
                              <td className="px-4 py-2.5 whitespace-nowrap text-gray-700 max-w-[220px] truncate" title={r.to}>{r.to}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono font-semibold text-orange-600">{r.fuelLitres}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono font-semibold text-gray-800">{r.efficiencyL100km}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono text-gray-600">{r.avgSpeedKmh}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap text-right font-mono text-gray-600">{r.idlingMins}</td>
                              <td className="px-3 py-2.5 whitespace-nowrap">
                                <span className={`px-2 py-0.5 text-[10px] font-bold rounded border capitalize ${
                                  r.status === 'completed'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : 'bg-blue-50 text-blue-700 border-blue-200'
                                }`}>
                                  {r.status}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot className="bg-gray-50/80 border-t border-gray-200 text-xs font-bold text-gray-800">
                          <tr>
                            <td colSpan={8} className="px-4 py-3">
                              Subtotal for <span className="font-extrabold text-blue-700">{plate}</span> ({rows.length} trips)
                            </td>
                            <td className="px-3 py-3 text-right font-black text-orange-600">{vFuel.toFixed(1)} L</td>
                            <td className="px-3 py-3 text-right font-bold text-gray-700">{vEff.toFixed(2)}</td>
                            <td className="px-3 py-3" />
                            <td className="px-3 py-3 text-right font-bold text-gray-700">{Math.round(vIdle)} m</td>
                            <td className="px-3 py-3" />
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                );
              })}

              {filteredGroups.size === 0 && (
                <div className="bg-white p-12 rounded-2xl border border-gray-200 text-center">
                  <p className="text-gray-500 font-bold">No trips found matching the filter criteria.</p>
                  <button
                    onClick={() => {
                      setSearchTerm('');
                      setSelectedVehicle('ALL');
                      setSelectedStatus('ALL');
                    }}
                    className="mt-3 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all"
                  >
                    Clear Filters
                  </button>
                </div>
              )}
            </section>

            {/* Grand Total Navy Summary Banner */}
            <section className="bg-[#1a1d29] text-white rounded-2xl p-6 shadow-xl flex flex-col md:flex-row items-center justify-between gap-4 report-page-avoid">
              <div>
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
                  <h3 className="text-lg font-black tracking-tight">Fleet Trip Summary</h3>
                </div>
                <p className="text-xs text-gray-400 mt-1">
                  {totalTrips} recorded trips across {allPlates.length} active fleet vehicles
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <div className="text-right">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Total Distance</span>
                  <span className="text-2xl font-black text-blue-400 tracking-tight">{totalDistanceKm.toFixed(1)} km</span>
                </div>
                <div className="text-right border-l border-gray-700/60 pl-6">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Total Fuel Used</span>
                  <span className="text-2xl font-black text-orange-400 tracking-tight">{totalFuelLitres.toFixed(1)} L</span>
                </div>
                <div className="text-right border-l border-gray-700/60 pl-6">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Avg Efficiency</span>
                  <span className="text-xl font-bold text-emerald-400">{avgEfficiency.toFixed(2)} L/100km</span>
                </div>
              </div>
            </section>

            {/* Charts & Visual Analytics */}
            <section className="space-y-4 pt-2 report-page-avoid">
              <div>
                <h3 className="text-base font-extrabold text-gray-900 tracking-tight">Charts & Visual Analytics</h3>
                <p className="text-xs text-gray-500">Distance trends, per-vehicle fuel consumption, efficiency comparison, and idling analysis</p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Daily Distance Trend */}
                <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold text-gray-800">Daily Distance Covered (km)</span>
                    <span className="text-[11px] font-medium text-gray-400">By Trip Date</span>
                  </div>
                  <div className="h-56 w-full">
                    {dailyDistanceData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={dailyDistanceData} margin={{ top: 5, right: 10, left: -15, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                          <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                          <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
                          <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11 }} />
                          <Bar dataKey="distance" name="Distance (km)" radius={[6, 6, 0, 0]}>
                            {dailyDistanceData.map((_, i) => (
                              <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                            ))}
                          </Bar>
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-xs text-gray-400">No daily trip data</div>
                    )}
                  </div>
                </div>

                {/* Distance by Vehicle */}
                <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold text-gray-800">Distance Covered by Vehicle (km)</span>
                    <span className="text-[11px] font-medium text-gray-400">Fleet Utilization</span>
                  </div>
                  <div className="h-56 w-full">
                    {vehicleDistanceData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart layout="vertical" data={vehicleDistanceData} margin={{ top: 5, right: 20, left: 20, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                          <XAxis type="number" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                          <YAxis dataKey="plate" type="category" tick={{ fontSize: 10, fill: '#475569', fontWeight: 600 }} width={85} />
                          <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11 }} />
                          <Bar dataKey="distance" name="Distance (km)" fill="#3b82f6" radius={[0, 6, 6, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-xs text-gray-400">No vehicle data</div>
                    )}
                  </div>
                </div>

                {/* Fuel Consumed by Vehicle */}
                <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold text-gray-800">Fuel Consumed by Vehicle (Litres)</span>
                    <span className="text-[11px] font-medium text-gray-400">Consumption Distribution</span>
                  </div>
                  <div className="h-56 w-full">
                    {vehicleFuelData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={vehicleFuelData} margin={{ top: 5, right: 10, left: -15, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                          <XAxis dataKey="plate" tick={{ fontSize: 10, fill: '#475569', fontWeight: 600 }} />
                          <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
                          <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11 }} />
                          <Bar dataKey="fuel" name="Fuel (L)" fill="#f97316" radius={[6, 6, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-xs text-gray-400">No fuel data</div>
                    )}
                  </div>
                </div>

                {/* Daily Fuel Consumption Trend */}
                <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm">
                  <div className="flex items-center justify-between mb-4">
                    <span className="text-xs font-bold text-gray-800">Daily Fuel Burn Trend (Litres)</span>
                    <span className="text-[11px] font-medium text-gray-400">Consumption Trajectory</span>
                  </div>
                  <div className="h-56 w-full">
                    {dailyDistanceData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={dailyDistanceData} margin={{ top: 5, right: 10, left: -15, bottom: 5 }}>
                          <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                          <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                          <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} />
                          <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11 }} />
                          <Line type="monotone" dataKey="fuel" name="Fuel (L)" stroke="#10b981" strokeWidth={2.5} dot={{ r: 3 }} />
                        </LineChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="h-full flex items-center justify-center text-xs text-gray-400">No trend data</div>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Insights & Findings */}
            <section className="space-y-4 pt-2 report-page-avoid">
              <div>
                <h3 className="text-base font-extrabold text-gray-900 tracking-tight">Insights & Findings</h3>
                <p className="text-xs text-gray-500">Automated operational intelligence from GPS telemetry, odometer logs, and fuel purchase cycles</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 font-extrabold flex items-center justify-center text-xs flex-shrink-0">1</div>
                  <div>
                    <h4 className="text-xs font-bold text-gray-900">Highest Fleet Utilization</h4>
                    <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                      {highestMileageVehicle
                        ? `${highestMileageVehicle.plate} led fleet operations with ${highestMileageVehicle.distance.toFixed(1)} km across ${highestMileageVehicle.trips} trips.`
                        : 'No vehicle distance records available for this period.'}
                    </p>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 font-extrabold flex items-center justify-center text-xs flex-shrink-0">2</div>
                  <div>
                    <h4 className="text-xs font-bold text-gray-900">Top Fuel Efficiency Benchmark</h4>
                    <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                      {topEfficiencyVehicle
                        ? `${topEfficiencyVehicle.plate} achieved the best fuel economy at ${topEfficiencyVehicle.efficiency.toFixed(2)} L/100km compared to the ${avgEfficiency.toFixed(2)} L/100km fleet average.`
                        : 'Efficiency benchmarks will populate as vehicles complete synced trips.'}
                    </p>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 font-extrabold flex items-center justify-center text-xs flex-shrink-0">3</div>
                  <div>
                    <h4 className="text-xs font-bold text-gray-900">Idling & Engine-On Waste</h4>
                    <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                      {totalIdlingMins > 0 && highestIdlingVehicle
                        ? `Total idling time reached ${Math.round(totalIdlingMins)} mins, led by ${highestIdlingVehicle.plate} (${highestIdlingVehicle.idling} mins).`
                        : 'Minimal stationary idling recorded across active vehicles during this reporting window.'}
                    </p>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 font-extrabold flex items-center justify-center text-xs flex-shrink-0">4</div>
                  <div>
                    <h4 className="text-xs font-bold text-gray-900">Primary Route Corridor</h4>
                    <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                      {topRoute
                        ? `Most frequent corridor: ${(topRoute as any).route} (${(topRoute as any).count} trips), ideal for route optimization and fuel-stop planning.`
                        : 'Trips span diverse urban corridors with street-level GPS address verification.'}
                    </p>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 font-extrabold flex items-center justify-center text-xs flex-shrink-0">5</div>
                  <div>
                    <h4 className="text-xs font-bold text-gray-900">Refuel-to-Refuel Tracking</h4>
                    <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                      Odometer readings before and after each fuel purchase are cross-referenced with POS card transactions to verify tank-to-tank distance.
                    </p>
                  </div>
                </div>

                <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-start gap-3">
                  <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 font-extrabold flex items-center justify-center text-xs flex-shrink-0">6</div>
                  <div>
                    <h4 className="text-xs font-bold text-gray-900">Average Trip Profile</h4>
                    <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                      Vehicles averaged {totalTrips > 0 ? (totalDistanceKm / totalTrips).toFixed(1) : '0.0'} km per trip at {avgSpeed.toFixed(1)} km/h average speed across {completedTrips} completed runs.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Strategic Recommendations */}
            <section className="space-y-4 pt-2 report-page-avoid">
              <div>
                <h3 className="text-base font-extrabold text-gray-900 tracking-tight">Recommendations</h3>
                <p className="text-xs text-gray-500">Actionable steps to reduce fuel waste, improve driver habits, and protect fleet assets</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm">
                  <span className="px-2 py-0.5 bg-red-100 text-red-700 text-[10px] font-black uppercase rounded tracking-wider inline-block mb-2">HIGH PRIORITY</span>
                  <h4 className="text-xs font-bold text-gray-900">Audit Refuel-to-Refuel Variance</h4>
                  <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">
                    Review any vehicle whose Distance Covered After Fuel Purchase is significantly lower than expected from its {avgEfficiency.toFixed(1)} L/100km baseline to catch fuel leakage early.
                  </p>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm">
                  <span className="px-2 py-0.5 bg-amber-100 text-amber-700 text-[10px] font-black uppercase rounded tracking-wider inline-block mb-2">MEDIUM PRIORITY</span>
                  <h4 className="text-xs font-bold text-gray-900">Enforce Anti-Idling & Eco-Driving</h4>
                  <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">
                    Coach drivers on turning off engines during stops over 3 minutes and maintaining steady cruising speeds to bring high-consumption vehicles closer to {topEfficiencyVehicle ? `${topEfficiencyVehicle.efficiency.toFixed(1)} L/100km` : 'optimal L/100km'}.
                  </p>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm">
                  <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-[10px] font-black uppercase rounded tracking-wider inline-block mb-2">LOW PRIORITY</span>
                  <h4 className="text-xs font-bold text-gray-900">Sync Preventive Service Intervals</h4>
                  <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">
                    Use the live Odometer After readings for high-mileage vehicles{highestMileageVehicle ? ` like ${highestMileageVehicle.plate}` : ''} to schedule oil changes and tire checks ahead of 15,000 km intervals.
                  </p>
                </div>
              </div>
            </section>

            {/* Footer with ESN Logo on bottom-left */}
            <footer className="pt-6 pb-8 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-400 gap-3">
              <div className="flex items-center gap-3">
                <img src={esnLogo} alt="Energy Smart NG" className="h-7 w-auto object-contain rounded" />
                <span className="text-gray-300">|</span>
                <span>Private and confidential • Fleet Intelligence Operating System</span>
              </div>
              <div className="text-[11px] font-mono">
                Report ID: {report.id?.substring(0, 8) || 'TRP-REP'} • JimiIoT & Onafriq Verified
              </div>
            </footer>
          </>
        )}
      </div>
    </div>,
    document.body
  );
};

export default TripReportView;
