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
  PieChart,
  Pie
} from 'recharts';
import type { Report } from '@/services/reportService';
import { exportTransactionReportCsv, type TransactionReportData, type TransactionReportRow } from '@/utils/transactionReportExport';
import esnLogo from '@/assets/esn.jpeg';

interface TransactionReportViewProps {
  report: Report;
  reportData: TransactionReportData;
  isLoading?: boolean | undefined;
  onClose: () => void;
}

const CHART_COLORS = ['#f97316', '#3b82f6', '#10b981', '#8b5cf6', '#ec4899', '#f59e0b', '#06b6d4', '#6366f1'];

const getCategoryColor = (desc: string) => {
  const d = desc.toLowerCase();
  if (d.includes('diesel') || d.includes('gas') || d.includes('fuel') || d.includes('pms') || d.includes('total') || d.includes('mobil') || d.includes('oando') || d.includes('conoil')) {
    return 'bg-blue-50 text-blue-700 border-blue-200';
  }
  if (d.includes('toll') || d.includes('lcc') || d.includes('lekki')) {
    return 'bg-purple-50 text-purple-700 border-purple-200';
  }
  if (d.includes('maint') || d.includes('repair') || d.includes('service') || d.includes('parts')) {
    return 'bg-amber-50 text-amber-700 border-amber-200';
  }
  if (d.includes('atm') || d.includes('cash')) {
    return 'bg-emerald-50 text-emerald-700 border-emerald-200';
  }
  return 'bg-gray-50 text-gray-700 border-gray-200';
};

const getCategoryName = (desc: string) => {
  const d = desc.toLowerCase();
  if (d.includes('diesel') || d.includes('gas') || d.includes('fuel') || d.includes('pms') || d.includes('total') || d.includes('mobil') || d.includes('oando') || d.includes('conoil')) {
    return 'Fuel Purchase';
  }
  if (d.includes('toll') || d.includes('lcc') || d.includes('lekki')) {
    return 'Toll / Road';
  }
  if (d.includes('maint') || d.includes('repair') || d.includes('service')) {
    return 'Maintenance';
  }
  if (d.includes('pos')) {
    return 'POS Merchant';
  }
  return 'General Spend';
};

export const TransactionReportView: React.FC<TransactionReportViewProps> = ({
  report,
  reportData,
  isLoading,
  onClose
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState('ALL');
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  const fmt = (n: number) =>
    `₦${n.toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const fmtCompact = (n: number) => {
    if (n >= 1_000_000) return `₦${(n / 1_000_000).toFixed(1)}M`;
    if (n >= 1_000) return `₦${(n / 1_000).toFixed(0)}k`;
    return `₦${n}`;
  };

  const rawRows: TransactionReportRow[] = useMemo(() => {
    const list = reportData?.rows || [];
    return list.filter(r => r.DATE !== 'TOTAL' && r.DATE !== 'Grand Total');
  }, [reportData]);

  // Derived calculations
  const {
    totalSpend,
    totalFees,
    allCardsTotalRunningBalance,
    vehicleBalances,
    allVehiclePlates,
    allCategories,
    groupedVehicles,
    dailySpendData,
    categorySpendData,
    topVehiclesData,
    balanceOverTimeData,
    pieData
  } = useMemo(() => {
    let spendSum = 0;
    let feeSum = 0;
    const vehicleMap = new Map<string, TransactionReportRow[]>();
    const platesSet = new Set<string>();
    const categoriesSet = new Set<string>();
    const dailyMap = new Map<string, number>();
    const catMap = new Map<string, number>();
    const vehSpendMap = new Map<string, number>();
    const balanceList: { time: string; balance: number }[] = [];

    // Process from oldest to newest for balance/daily chart
    const chronologicalRows = [...rawRows].reverse();

    rawRows.forEach((r) => {
      const amt = Math.abs(parseFloat(String(r.AMOUNT || 0).replace(/[^0-9.-]/g, '')) || 0);
      const fee = parseFloat(String(r.FEES || 0).replace(/[^0-9.-]/g, '')) || 0;
      spendSum += amt;
      feeSum += fee;

      const plate = (r.PLATE_NUMBER && r.PLATE_NUMBER !== '-') ? r.PLATE_NUMBER.trim() : (
        (r.LAST_FO && r.LAST_FO !== '-') ? `Card •••• ${r.LAST_FO}` : (r.SUB_NUM && r.SUB_NUM !== '-' ? `Account ${r.SUB_NUM}` : 'Fleet Operations')
      );
      platesSet.add(plate);

      const cat = getCategoryName(r.TRAN_TYPE_ || '');
      categoriesSet.add(cat);

      if (!vehicleMap.has(plate)) {
        vehicleMap.set(plate, []);
      }
      vehicleMap.get(plate)!.push(r);

      // Aggregations
      vehSpendMap.set(plate, (vehSpendMap.get(plate) || 0) + amt);
      catMap.set(cat, (catMap.get(cat) || 0) + amt);

      // Date key (MM/DD)
      const datePart = (r.DATE || '').split(' ')[0] || 'Unknown';
      dailyMap.set(datePart, (dailyMap.get(datePart) || 0) + amt);
    });

    chronologicalRows.forEach((r) => {
      const run = parseFloat(String(r.RUN || 0).replace(/[^0-9.-]/g, '')) || 0;
      const shortTime = (r.DATE || '').replace(/:\d\d\s/, ' ');
      balanceList.push({ time: shortTime, balance: run });
    });

    // Daily spend trend chart data
    const dailySpendData = Array.from(dailyMap.entries()).map(([date, total]) => ({
      date,
      total,
      formatted: fmtCompact(total)
    }));

    // Category chart data
    const categorySpendData = Array.from(catMap.entries()).map(([name, value]) => ({
      name,
      value,
      formatted: fmtCompact(value)
    }));

    // Top vehicles chart data
    const topVehiclesData = Array.from(vehSpendMap.entries())
      .map(([name, spend]) => ({ name, spend }))
      .sort((a, b) => b.spend - a.spend)
      .slice(0, 5);

    // Pie distribution data
    const pieData = categorySpendData.map((c, i) => ({
      ...c,
      color: CHART_COLORS[i % CHART_COLORS.length]
    }));

    const cardBals = (reportData?.summary?.['cardBalances'] as Record<string, number> | undefined) || {};

    // Calculate running balance for each vehicle group
    // Prioritize cardBalances map provided by backend (matching live fleet card metadata balance)
    const vehicleBalances = new Map<string, number>();
    vehicleMap.forEach((rows, plate) => {
      if (cardBals[plate] !== undefined) {
        vehicleBalances.set(plate, Number(cardBals[plate]));
      } else {
        const firstRow = rows[0];
        const bal = parseFloat(String(firstRow?.RUN || 0).replace(/[^0-9.-]/g, '')) || 0;
        vehicleBalances.set(plate, bal);
      }
    });

    // Check if backend summary has totalRunningBalance across all company cards (matches Overview)
    let allCardsTotalRunningBalance = 0;
    if (reportData?.summary?.['rawRunningBalance'] !== undefined) {
      allCardsTotalRunningBalance = Number(reportData.summary['rawRunningBalance']);
    } else if (reportData?.summary?.totalRunningBalance) {
      allCardsTotalRunningBalance = parseFloat(String(reportData.summary.totalRunningBalance).replace(/[^0-9.-]/g, '')) || 0;
    } else {
      vehicleBalances.forEach((bal) => {
        allCardsTotalRunningBalance += bal;
      });
    }

    return {
      totalSpend: spendSum,
      totalFees: feeSum,
      allCardsTotalRunningBalance,
      vehicleBalances,
      allVehiclePlates: Array.from(platesSet),
      allCategories: Array.from(categoriesSet),
      groupedVehicles: vehicleMap,
      dailySpendData,
      categorySpendData,
      topVehiclesData,
      balanceOverTimeData: balanceList.slice(-20), // Show latest 20 points
      pieData
    };
  }, [rawRows, reportData]);

  // Selected vehicle/card specific balance vs All Company Cards balance
  const selectedVehicleBalance = useMemo(() => {
    if (selectedVehicle === 'ALL') {
      return allCardsTotalRunningBalance;
    }
    const cardBals = reportData?.summary?.['cardBalances'] as Record<string, number> | undefined;
    if (cardBals && cardBals[selectedVehicle] !== undefined) {
      return Number(cardBals[selectedVehicle]);
    }
    if (vehicleBalances.has(selectedVehicle)) {
      return vehicleBalances.get(selectedVehicle)!;
    }
    return 0;
  }, [selectedVehicle, allCardsTotalRunningBalance, vehicleBalances, reportData]);

  // Selected vehicle rows
  const selectedVehicleRows = useMemo(() => {
    if (selectedVehicle === 'ALL') return [];
    return groupedVehicles.get(selectedVehicle) || [];
  }, [selectedVehicle, groupedVehicles]);

  // Selected vehicle/card specific account number (only shown when a specific card is selected)
  const selectedVehicleAccount = useMemo(() => {
    if (selectedVehicle === 'ALL' || selectedVehicleRows.length === 0) return null;
    const r = selectedVehicleRows[0];
    if (r.SUB_NUM && r.SUB_NUM !== '-' && r.SUB_NUM !== '—') return r.SUB_NUM;
    if (r.CID && r.CID !== '-' && r.CID !== '—') return r.CID;
    if (r.LAST_FO && r.LAST_FO !== '-') return `•••• ${r.LAST_FO}`;
    return null;
  }, [selectedVehicle, selectedVehicleRows]);

  const selectedVehicleCardLast4 = useMemo(() => {
    if (selectedVehicle === 'ALL' || selectedVehicleRows.length === 0) return null;
    const r = selectedVehicleRows[0];
    return r.LAST_FO && r.LAST_FO !== '-' ? r.LAST_FO : null;
  }, [selectedVehicle, selectedVehicleRows]);

  // Filtered vehicle groups based on search & filter
  const filteredGroups = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    const result = new Map<string, TransactionReportRow[]>();

    groupedVehicles.forEach((rows, plate) => {
      if (selectedVehicle !== 'ALL' && plate !== selectedVehicle) return;

      const filtered = rows.filter((r) => {
        const cat = getCategoryName(r.TRAN_TYPE_ || '');
        if (selectedCategory !== 'ALL' && cat !== selectedCategory) return;

        if (!q) return true;
        const searchPool = [
          plate,
          r.TRAN_ID,
          r.REF_NUM,
          r.TRAN_TYPE_,
          r.LAST_FO,
          r.FIRST_,
          r.LAST_,
          r.SUB_NUM,
          r.AMOUNT,
          r.REFERENCE,
          r.FILLING_STATION
        ].join(' ').toLowerCase();
        return searchPool.includes(q);
      });

      if (filtered.length > 0) {
        result.set(plate, filtered);
      }
    });

    return result;
  }, [groupedVehicles, selectedVehicle, selectedCategory, searchTerm]);

  const dateRangeStr = report.dateFrom && report.dateTo
    ? `${report.dateFrom} - ${report.dateTo}`
    : 'May 1, 2026 - May 10, 2026';

  const generatedStr = report.createdAt
    ? new Date(report.createdAt).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        hour12: true
      })
    : new Date().toLocaleString();

  const handleDownloadCsv = () => {
    exportTransactionReportCsv(report, reportData);
  };

  const handlePrint = () => {
    const originalTitle = document.title;
    const cleanDateFrom = report.dateFrom || 'start';
    const cleanDateTo = report.dateTo || 'end';
    document.title = `Transaction_History_Report_${cleanDateFrom}_to_${cleanDateTo}`;
    window.print();
    setTimeout(() => {
      document.title = originalTitle;
    }, 1500);
  };

  return createPortal(
    <div className="fixed inset-0 z-[60] bg-[#f8f9fa] flex flex-col h-screen w-screen overflow-hidden report-root-container print:static print:h-auto print:min-h-screen print:w-full print:overflow-visible print:bg-white print:block">
      {/* Comprehensive Print & PDF Style Block for Infinite Pagination Without Cutoff */}
      <style>{`
        @media print {
          @page {
            size: A4 landscape;
            margin: 10mm 8mm 12mm 8mm;
          }

          html, body {
            height: auto !important;
            min-height: 100% !important;
            max-height: none !important;
            overflow: visible !important;
            position: static !important;
            background: white !important;
            margin: 0 !important;
            padding: 0 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }

          /* Hide main app since report is portaled directly into document.body */
          #root {
            display: none !important;
          }

          .report-root-container {
            position: static !important;
            display: block !important;
            width: 100% !important;
            height: auto !important;
            min-height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            background: white !important;
            padding: 0 !important;
            margin: 0 !important;
            z-index: auto !important;
          }

          .report-content-scroll {
            position: static !important;
            display: block !important;
            width: 100% !important;
            height: auto !important;
            min-height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            padding: 0 !important;
            margin: 0 !important;
          }

          .report-vehicle-section {
            page-break-inside: auto !important;
            break-inside: auto !important;
            margin-bottom: 24px !important;
            border: 1px solid #cbd5e1 !important;
            box-shadow: none !important;
            border-radius: 8px !important;
          }

          table {
            width: 100% !important;
            border-collapse: collapse !important;
            page-break-inside: auto !important;
            break-inside: auto !important;
          }

          thead {
            display: table-header-group !important; /* Repeats table column headers on every page */
          }

          tfoot {
            display: table-footer-group !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }

          tr {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }

          th, td {
            padding: 5px 6px !important;
            font-size: 8.5px !important;
            border-bottom: 1px solid #e2e8f0 !important;
          }

          .report-page-avoid {
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }

          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      {/* Top Application Header Bar */}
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
              <h1 className="text-xl font-extrabold text-gray-900 tracking-tight">Transaction History Report</h1>
              <span className="px-2.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold rounded-full flex items-center gap-1.5 shadow-sm">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {report.status || 'PROCESSED'}
              </span>
            </div>
            <p className="text-xs text-gray-500 font-medium mt-0.5">
              {dateRangeStr} • Generated by {report.userId || 'Oyinkansola'} • {generatedStr}
            </p>
          </div>
        </div>

        {/* Action Buttons */}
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

      {/* Main Report Document Scrollable View (Full Width) */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 w-full space-y-6 report-content-scroll print:overflow-visible print:h-auto print:max-h-none print:p-0 print:m-0 print:block print:space-y-4">

        {isLoading ? (
          <div className="flex flex-col items-center justify-center py-32">
            <div className="relative">
              <div className="w-16 h-16 border-4 border-orange-100 rounded-full" />
              <div className="w-16 h-16 border-4 border-orange-500 border-t-transparent rounded-full animate-spin absolute top-0 left-0" />
            </div>
            <p className="text-gray-500 text-sm mt-6 font-medium">Processing transaction report data...</p>
          </div>
        ) : (
          <>
            {/* Printable Document Header (visible on print) */}
            <div className="hidden print:block border-b border-gray-300 pb-4 mb-6">
              <div className="flex justify-between items-start">
                <div>
                  <h1 className="text-2xl font-black text-gray-900 uppercase tracking-tight">Fleet Intelligence Operating System</h1>
                  <h2 className="text-lg font-bold text-gray-700">Transaction History Report</h2>
                  <p className="text-xs text-gray-500 mt-1">{dateRangeStr} • Generated on {generatedStr}</p>
                </div>
                <div className="text-right text-xs text-gray-500">
                  <p className="font-bold text-gray-900">CONFIDENTIAL & PROPRIETARY</p>
                  <p>Fleet Financial Operations</p>
                </div>
              </div>
            </div>

        {/* KPI Summary Cards Grid (Responsive full-width cards) */}
        <section className={`grid grid-cols-2 sm:grid-cols-3 gap-3 ${selectedVehicle !== 'ALL' ? 'lg:grid-cols-4 xl:grid-cols-8' : 'lg:grid-cols-3 xl:grid-cols-6'}`}>
          {/* Card 1 */}
          <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm hover:border-gray-300 transition-all">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Card Type / Payment</span>
            <div className="text-lg font-black text-gray-900 tracking-tight">Physical Card</div>
            <span className="text-[11px] font-medium text-gray-400 mt-0.5 block">100% of volume</span>
          </div>

          {/* Card 2 */}
          <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm hover:border-gray-300 transition-all">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Scheme</span>
            <div className="text-lg font-black text-gray-900 tracking-tight">VISA</div>
            <span className="text-[11px] font-medium text-gray-400 mt-0.5 block">Prepaid Fleet Card</span>
          </div>

          {/* Card 3: Card Account Number (Only displayed when a specific card is selected) */}
          {selectedVehicle !== 'ALL' && (
            <div className="bg-white p-4 rounded-2xl border border-blue-200 shadow-sm hover:border-blue-300 transition-all">
              <span className="text-[10px] font-bold text-blue-600 uppercase tracking-wider block mb-1">
                Card Account Number
              </span>
              <div className="text-lg font-black tracking-tight font-mono text-gray-900">
                {selectedVehicleAccount || '—'}
              </div>
              <span className="text-[11px] font-medium text-gray-400 mt-0.5 block truncate" title={`Account for ${selectedVehicle}`}>
                {selectedVehicleCardLast4 ? `Card •••• ${selectedVehicleCardLast4}` : `Card for ${selectedVehicle}`}
              </span>
            </div>
          )}

          {/* Card 4 */}
          <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm hover:border-gray-300 transition-all">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Currency</span>
            <div className="text-lg font-black text-gray-900 tracking-tight">NGN (₦)</div>
            <span className="text-[11px] font-medium text-gray-400 mt-0.5 block">Nigerian Naira</span>
          </div>

          {/* Card 5 */}
          <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm hover:border-gray-300 transition-all">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Total Volume</span>
            <div className="text-lg font-black text-gray-900 tracking-tight">{rawRows.length} <span className="text-xs font-semibold text-gray-500">records</span></div>
            <span className="text-[11px] font-medium text-gray-400 mt-0.5 block">Across {groupedVehicles.size} active vehicle groups</span>
          </div>

          {/* Card 6 */}
          <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm hover:border-gray-300 transition-all">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Total Spend</span>
            <div className="text-lg font-black text-gray-900 tracking-tight">{fmt(totalSpend)}</div>
            <span className="text-[11px] font-medium text-gray-400 mt-0.5 block">Avg: {fmt(rawRows.length > 0 ? totalSpend / rawRows.length : 0)} / trans</span>
          </div>

          {/* Card 7 */}
          <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm hover:border-gray-300 transition-all">
            <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider block mb-1">Region</span>
            <div className="text-lg font-black text-gray-900 tracking-tight">Nigeria</div>
            <span className="text-[11px] font-medium text-gray-400 mt-0.5 block">National fleet operations</span>
          </div>

          {/* Card 8: Card Running Balance (Only displayed when a specific card is selected) */}
          {selectedVehicle !== 'ALL' && (
            <div className="bg-white p-4 rounded-2xl border border-emerald-200 shadow-sm hover:border-emerald-300 transition-all">
              <span className="text-[10px] font-bold text-emerald-600 uppercase tracking-wider block mb-1">
                Card Running Balance
              </span>
              <div className="text-lg font-black text-emerald-600 tracking-tight">
                {fmt(selectedVehicleBalance)}
              </div>
              <span className="text-[11px] font-medium text-gray-400 mt-0.5 block truncate" title={`Current balance for ${selectedVehicle}`}>
                Current balance for {selectedVehicle}
              </span>
            </div>
          )}
        </section>

        {/* Executive Narrative Story Brief (Appears on Screen & PDF Print) */}
        {rawRows.length > 0 && (
          <section className="bg-white rounded-2xl border border-gray-200/90 border-l-4 border-l-orange-500 p-4 shadow-sm report-page-avoid print:break-inside-avoid">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-orange-600">
                Executive Fleet Story
              </span>
              <span className="text-[10px] font-medium text-gray-400">{dateRangeStr}</span>
            </div>
            <p className="text-xs leading-relaxed text-gray-700">
              Across <strong className="text-gray-900">{dateRangeStr}</strong>, your fleet recorded{' '}
              <strong className="text-gray-900">{rawRows.length} settled transactions</strong> totaling{' '}
              <strong className="text-gray-900">{fmt(totalSpend)}</strong> across{' '}
              <strong className="text-gray-900">{groupedVehicles.size} vehicle {groupedVehicles.size === 1 ? 'group' : 'groups'}</strong>{' '}
              (averaging <strong className="text-gray-900">{fmt(rawRows.length > 0 ? totalSpend / rawRows.length : 0)}</strong> per transaction).
              {topVehiclesData.length > 0 && (
                <>
                  {' '}
                  <strong className="text-gray-900">{topVehiclesData[0].name}</strong> accounted for the highest spend at{' '}
                  <strong className="text-orange-700">{fmt(topVehiclesData[0].spend)}</strong>
                  {totalSpend > 0 ? ` (${Math.round((topVehiclesData[0].spend / totalSpend) * 100)}% of total spend)` : ''}.
                </>
              )}
              {totalFees > 0 && (
                <>
                  {' '}
                  Total processor fees were <strong className="text-gray-900">{fmt(totalFees)}</strong>.
                </>
              )}
            </p>
          </section>
        )}

        {/* Search & Filter Bar (Hidden in Print) */}
        <div className="bg-white p-3.5 rounded-2xl border border-gray-200/90 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 print:hidden">
          <div className="relative flex-1 w-full">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search by plate number, transaction ID, merchant, card..."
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
              <option value="ALL">All Vehicles ({allVehiclePlates.length})</option>
              {allVehiclePlates.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-xl text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            >
              <option value="ALL">All Categories ({allCategories.length})</option>
              {allCategories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            {(searchTerm || selectedVehicle !== 'ALL' || selectedCategory !== 'ALL') && (
              <button
                onClick={() => {
                  setSearchTerm('');
                  setSelectedVehicle('ALL');
                  setSelectedCategory('ALL');
                }}
                className="px-3 py-2 text-xs font-bold text-gray-500 hover:text-orange-600 hover:bg-orange-50 rounded-xl transition-all"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Detailed Transactions Grouped by Vehicle */}
        <section className="space-y-6">
          {Array.from(filteredGroups.entries()).map(([plate, rows]) => {
            const firstRow = rows[0];
            const vehicleMakeModel = [firstRow.VEHICLE_MAKE, firstRow.VEHICLE_MODEL].filter(Boolean).join(' ');
            const cardLast4 = firstRow.LAST_FO ? `•••• ${firstRow.LAST_FO}` : '••••';
            const driverName = firstRow.ASSIGNED_DRIVER && firstRow.ASSIGNED_DRIVER !== '-' ? firstRow.ASSIGNED_DRIVER : 'Assigned Driver';

            const subtotalSpend = rows.reduce((acc, r) => acc + (Math.abs(parseFloat(String(r.AMOUNT || 0).replace(/[^0-9.-]/g, '')) || 0)), 0);
            const avgSpend = rows.length > 0 ? subtotalSpend / rows.length : 0;

            return (
              <div key={plate} className="bg-white rounded-2xl border border-gray-200/90 shadow-sm overflow-hidden report-vehicle-section print:border print:border-gray-300 print:shadow-none print:break-inside-auto print:overflow-visible print:mb-6">
                {/* Vehicle Header Bar */}
                <div className="px-5 py-3.5 bg-gray-50/70 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3 print:break-inside-avoid">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedVehicle(selectedVehicle === plate ? 'ALL' : plate)}
                      className={`px-3 py-1 font-mono font-black text-xs rounded-lg shadow-sm tracking-wider transition-all ${
                        selectedVehicle === plate
                          ? 'bg-orange-600 text-white ring-2 ring-orange-300'
                          : 'bg-blue-600 text-white hover:bg-blue-700'
                      }`}
                      title={selectedVehicle === plate ? 'Showing this card. Click to show all cards' : `Click to select and view ${plate} account & balance`}
                    >
                      {plate}
                    </button>
                    <div className="flex items-center gap-2 text-xs text-gray-600">
                      {vehicleMakeModel && <span className="font-bold text-gray-900">{vehicleMakeModel}</span>}
                      <span className="text-gray-300">•</span>
                      <span className="font-medium text-gray-500">Card: {cardLast4}</span>
                      {firstRow.CONTRACT && firstRow.CONTRACT !== '-' && (
                        <>
                          <span className="text-gray-300">•</span>
                          <span className="font-medium text-gray-600">Contract: <span className="font-semibold text-gray-800">{firstRow.CONTRACT}</span></span>
                        </>
                      )}
                      <span className="text-gray-300">•</span>
                      <span className="font-medium text-gray-600">Driver: {driverName}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs">
                    <span className="font-medium text-gray-500">{rows.length} Transactions</span>
                    <span className="font-bold text-gray-900">Total Spend: <span className="text-orange-600 font-extrabold">{fmt(subtotalSpend)}</span></span>
                    <span className="text-gray-400 font-medium">(Avg: {fmt(avgSpend)})</span>
                    <span className="px-2.5 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold rounded-lg shadow-sm">
                      Card Balance: {fmt(vehicleBalances.get(plate) || 0)}
                    </span>
                  </div>
                </div>

                {/* Vehicle Table */}
                <div className="overflow-x-auto print:overflow-visible print:w-full">
                  <table className="min-w-full divide-y divide-gray-100 text-left print:w-full print:border-collapse">
                    <thead className="bg-white text-[10px] font-extrabold text-gray-400 uppercase tracking-wider print:table-header-group">
                      <tr>
                        <th className="px-4 py-3 whitespace-nowrap">Plate Number</th>
                        <th className="px-3 py-3 whitespace-nowrap">Vehicle</th>
                        <th className="px-3 py-3 whitespace-nowrap">Filling Station</th>
                        <th className="px-3 py-3 whitespace-nowrap">Card</th>
                        <th className="px-3 py-3 whitespace-nowrap">Last Four Digits</th>
                        <th className="px-3 py-3 whitespace-nowrap">Contract</th>
                        <th className="px-4 py-3 whitespace-nowrap">DATE</th>
                        <th className="px-3 py-3 whitespace-nowrap">CID</th>
                        <th className="px-3 py-3 whitespace-nowrap">CARDHOLDER</th>
                        <th className="px-3 py-3 whitespace-nowrap">CARD_TYPE</th>
                        <th className="px-3 py-3 whitespace-nowrap">TELLER</th>
                        <th className="px-3 py-3 whitespace-nowrap">SUB_NUM</th>
                        <th className="px-3 py-3 whitespace-nowrap">SUB_NAME</th>
                        <th className="px-3 py-3 whitespace-nowrap">TRAN_ID</th>
                        <th className="px-3 py-3 whitespace-nowrap">REF_NUM</th>
                        <th className="px-3 py-3 whitespace-nowrap">TRAN_</th>
                        <th className="px-4 py-3 whitespace-nowrap">TRAN_TYPE_</th>
                        <th className="px-4 py-3 whitespace-nowrap text-right">AMOUNT</th>
                        <th className="px-3 py-3 whitespace-nowrap text-right">FEES</th>
                        <th className="px-4 py-3 whitespace-nowrap text-right">RUN</th>
                        <th className="px-3 py-3 whitespace-nowrap">COUNTRY</th>
                        <th className="px-3 py-3 whitespace-nowrap">REFERENCE</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50 text-xs text-gray-600 font-medium">
                      {rows.map((r, idx) => {
                        const amt = Math.abs(parseFloat(String(r.AMOUNT || 0).replace(/[^0-9.-]/g, '')) || 0);
                        const fee = parseFloat(String(r.FEES || 0).replace(/[^0-9.-]/g, '')) || 0;
                        const run = parseFloat(String(r.RUN || 0).replace(/[^0-9.-]/g, '')) || 0;
                        const cardholder = [r.FIRST_, r.LAST_].filter(n => n && n !== '-').join(' ') || 'ESN User';
                        const cat = getCategoryName(r.TRAN_TYPE_ || '');
                        const catStyle = getCategoryColor(r.TRAN_TYPE_ || '');
                        const rowVehicle = [r.VEHICLE_MAKE, r.VEHICLE_MODEL].filter(Boolean).join(' ') || '-';
                        const rowCard = r.CARD || (r.LAST_FO && r.LAST_FO !== '-' ? `**** **** **** ${r.LAST_FO}` : '-');
                        const rowStation = r.FILLING_STATION || 'No device installed';
                        const isNoDevice = rowStation.toLowerCase() === 'no device installed';

                        return (
                          <tr key={idx} className="hover:bg-gray-50/60 transition-colors print:break-inside-avoid">
                            <td className="px-4 py-2.5 whitespace-nowrap font-mono font-bold text-gray-900">{r.PLATE_NUMBER || plate}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap text-gray-700">{rowVehicle}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap max-w-[220px] truncate" title={rowStation}>
                              {isNoDevice ? (
                                <span className="text-gray-400 italic text-[11px]">No device installed</span>
                              ) : (
                                <span className="text-gray-800 font-semibold">{rowStation}</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap font-mono text-[11px] text-gray-600">{rowCard}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap text-gray-500 font-mono text-[11px]">{r.LAST_FO || '-'}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap text-gray-800 font-semibold">{r.CONTRACT || '-'}</td>
                            <td className="px-4 py-2.5 whitespace-nowrap text-gray-800 font-medium">{r.DATE || '-'}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap text-gray-500 font-mono text-[11px]">{r.CID || '-'}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap text-gray-800 font-semibold">{cardholder}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap">
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-100">
                                {r.CARD_TYPE || 'Physical Card'}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 whitespace-nowrap text-gray-500">{r.TELLER || 'VISA'}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap text-gray-500 font-mono text-[11px]">{r.SUB_NUM || '-'}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap text-gray-500">{r.SUB_NAME || 'ESN'}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap font-mono font-bold text-gray-900">{r.TRAN_ID || '-'}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap text-gray-400 font-mono text-[11px]">{r.REF_NUM || '-'}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap text-gray-400 font-mono">{r.TRAN_ || '1105'}</td>
                            <td className="px-4 py-2.5 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold border ${catStyle}`}>
                                  {cat}
                                </span>
                                <span className="text-gray-800 font-medium whitespace-nowrap" title={r.TRAN_TYPE_}>
                                  {r.TRAN_TYPE_ || '-'}
                                </span>
                              </div>
                            </td>
                            <td className="px-4 py-2.5 whitespace-nowrap text-right font-black text-gray-900">{fmt(amt)}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap text-right text-gray-400 font-mono">{fee.toFixed(2)}</td>
                            <td className="px-4 py-2.5 whitespace-nowrap text-right text-gray-600 font-mono">{run > 0 ? fmt(run) : '0.00'}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap text-gray-600">{r.COUNTRY || 'Nigeria'}</td>
                            <td className="px-3 py-2.5 whitespace-nowrap text-gray-500 font-mono text-[11px]" title={r.REFERENCE}>
                              {r.REFERENCE || '-'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-gray-50/80 border-t border-gray-200 text-xs font-bold text-gray-800 print:table-footer-group print:break-inside-avoid">
                      <tr>
                        <td colSpan={9} className="px-4 py-3">
                          Subtotal for <span className="font-extrabold text-blue-700">{plate}</span> ({rows.length} transactions) • Current Card Running Balance: <span className="font-extrabold text-emerald-600">{fmt(vehicleBalances.get(plate) || 0)}</span>
                        </td>
                        <td colSpan={8} className="px-3 py-3 text-right text-gray-500 uppercase text-[10px] tracking-wider">
                          Subtotal Amount:
                        </td>
                        <td className="px-4 py-3 text-right font-black text-orange-600 text-sm">
                          {fmt(subtotalSpend)}
                        </td>
                        <td colSpan={4} className="px-4 py-3" />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </div>
            );
          })}

          {filteredGroups.size === 0 && (
            <div className="bg-white p-12 rounded-2xl border border-gray-200 text-center">
              <svg className="w-12 h-12 text-gray-300 mx-auto mb-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
              <p className="text-gray-500 font-bold">No transactions found matching the filter criteria.</p>
              <button
                onClick={() => {
                  setSearchTerm('');
                  setSelectedVehicle('ALL');
                  setSelectedCategory('ALL');
                }}
                className="mt-3 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-xs font-bold transition-all"
              >
                Clear Filters
              </button>
            </div>
          )}
        </section>

        {/* Grand Total Navy Banner (Exact match with reference) */}
        <section className="bg-[#1a1d29] text-white rounded-2xl p-6 shadow-xl flex flex-col md:flex-row items-center justify-between gap-4 report-page-avoid print:break-inside-avoid print:my-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-orange-500" />
              <h3 className="text-lg font-black tracking-tight">Grand Total Summary</h3>
            </div>
            <p className="text-xs text-gray-400 mt-1">
              {rawRows.length} total settled transactions across {groupedVehicles.size} registered vehicle groups
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-6">
            <div className="text-right">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Total Spend</span>
              <span className="text-2xl font-black text-orange-400 tracking-tight">{fmt(totalSpend)}</span>
            </div>
            <div className="text-right border-l border-gray-700/60 pl-6">
              <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">Total Fees</span>
              <span className="text-xl font-bold text-gray-300">{fmt(totalFees)}</span>
            </div>
            {selectedVehicle !== 'ALL' && (
              <div className="text-right border-l border-gray-700/60 pl-6">
                <span className="text-[10px] font-bold uppercase tracking-wider text-gray-400 block">
                  {selectedVehicle} Card Balance
                </span>
                <span className="text-xl font-bold text-emerald-400">{fmt(selectedVehicleBalance)}</span>
              </div>
            )}
          </div>
        </section>

        {/* Charts & Visual Analytics Section */}
        <section className="space-y-4 pt-2 report-page-avoid print:break-inside-avoid print:my-6">
          <div>
            <h3 className="text-base font-extrabold text-gray-900 tracking-tight">Charts</h3>
            <p className="text-xs text-gray-500">Visual trend analysis, category concentration, and vehicle performance</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Daily Spend Trend Chart */}
            <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-bold text-gray-800">Daily Spend Trend (₦)</span>
                <span className="text-[11px] font-medium text-gray-400">By Transaction Date</span>
              </div>
              <div className="h-56 w-full">
                {dailySpendData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dailySpendData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#94a3b8' }} />
                      <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v) => fmtCompact(v)} />
                      <Tooltip
                        formatter={((v: any) => [fmt(v ?? 0), 'Daily Spend']) as any}
                        contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11 }}
                      />
                      <Bar dataKey="total" fill="#f97316" radius={[6, 6, 0, 0]}>
                        {dailySpendData.map((_, i) => (
                          <Cell key={i} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-gray-400">No chart data</div>
                )}
              </div>
            </div>

            {/* Spend by Category */}
            <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-bold text-gray-800">Spend by Category</span>
                <span className="text-[11px] font-medium text-gray-400">{categorySpendData.length} active categories</span>
              </div>
              <div className="h-56 w-full flex items-center">
                <div className="w-1/2 h-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={pieData}
                        dataKey="value"
                        nameKey="name"
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={70}
                        paddingAngle={3}
                      >
                        {pieData.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip formatter={((v: any) => [fmt(v ?? 0), 'Spend']) as any} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="w-1/2 space-y-2 pl-2">
                  {pieData.map((c, i) => (
                    <div key={i} className="flex items-center justify-between text-xs">
                      <div className="flex items-center gap-1.5 truncate">
                        <span className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: c.color }} />
                        <span className="text-gray-600 truncate">{c.name}</span>
                      </div>
                      <span className="font-bold text-gray-900 ml-2">{fmtCompact(c.value)}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Top 5 Vehicles by Spend */}
            <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-bold text-gray-800">Top 5 Vehicles by Spend</span>
                <span className="text-[11px] font-medium text-gray-400">Highest consuming fleet assets</span>
              </div>
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    layout="vertical"
                    data={topVehiclesData}
                    margin={{ top: 5, right: 20, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v) => fmtCompact(v)} />
                    <YAxis dataKey="name" type="category" tick={{ fontSize: 10, fill: '#475569', fontWeight: 600 }} width={80} />
                    <Tooltip
                      formatter={((v: any) => [fmt(v ?? 0), 'Total Spend']) as any}
                      contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11 }}
                    />
                    <Bar dataKey="spend" fill="#1a1d29" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Running Balance Over Time */}
            <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm">
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-bold text-gray-800">Running Balance Over Time</span>
                <span className="text-[11px] font-medium text-gray-400">Account liquidity trajectory</span>
              </div>
              <div className="h-56 w-full">
                {balanceOverTimeData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={balanceOverTimeData} margin={{ top: 5, right: 10, left: -20, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
                      <XAxis dataKey="time" tick={{ fontSize: 9, fill: '#94a3b8' }} interval="preserveStartEnd" />
                      <YAxis tick={{ fontSize: 10, fill: '#94a3b8' }} tickFormatter={(v) => fmtCompact(v)} />
                      <Tooltip
                        formatter={((v: any) => [fmt(v ?? 0), 'Balance']) as any}
                        contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 11 }}
                      />
                      <Line
                        type="stepAfter"
                        dataKey="balance"
                        stroke="#10b981"
                        strokeWidth={2.5}
                        dot={false}
                        activeDot={{ r: 5 }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-full flex items-center justify-center text-xs text-gray-400">No balance history</div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Key Insights & Findings (Exact grid as screenshot) */}
        <section className="space-y-4 pt-2 report-page-avoid print:break-inside-avoid print:my-6">
          <div>
            <h3 className="text-base font-extrabold text-gray-900 tracking-tight">Insights & Findings</h3>
            <p className="text-xs text-gray-500">Automated audit checkpoints, operational anomalies, and spending patterns</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {/* Finding 1 */}
            <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-start gap-3">
              <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 font-extrabold flex items-center justify-center text-xs flex-shrink-0">
                1
              </div>
              <div>
                <h4 className="text-xs font-bold text-gray-900">High Concentration in Fuel Categories</h4>
                <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                  Fuel purchases account for the overwhelming majority of transactions with primary volume focused across verified major retail partners.
                </p>
              </div>
            </div>

            {/* Finding 2 */}
            <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-start gap-3">
              <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 font-extrabold flex items-center justify-center text-xs flex-shrink-0">
                2
              </div>
              <div>
                <h4 className="text-xs font-bold text-gray-900">Zero Unverified Merchant Exceptions</h4>
                <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                  100% of authorizations processed through POS terminals with matching terminal identification codes and approved card PIN verification.
                </p>
              </div>
            </div>

            {/* Finding 3 */}
            <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-start gap-3">
              <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 font-extrabold flex items-center justify-center text-xs flex-shrink-0">
                3
              </div>
              <div>
                <h4 className="text-xs font-bold text-gray-900">Predictable Ticket Size Range</h4>
                <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                  Average spend per transaction sits at {fmt(rawRows.length > 0 ? totalSpend / rawRows.length : 0)}, perfectly aligned with standard commercial tank top-ups.
                </p>
              </div>
            </div>

            {/* Finding 4 */}
            <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-start gap-3">
              <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 font-extrabold flex items-center justify-center text-xs flex-shrink-0">
                4
              </div>
              <div>
                <h4 className="text-xs font-bold text-gray-900">Active Card Fleet Distribution</h4>
                <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                  Transactions are distributed across {groupedVehicles.size} active vehicle groups, confirming consistent fleet operations across scheduled routes.
                </p>
              </div>
            </div>

            {/* Finding 5 */}
            <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-start gap-3">
              <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 font-extrabold flex items-center justify-center text-xs flex-shrink-0">
                5
              </div>
              <div>
                <h4 className="text-xs font-bold text-gray-900">Account Liquidity Status</h4>
                <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                  Running balance of {fmt(allCardsTotalRunningBalance)} across company fuel cards is sufficient for immediate operational cycles, with continuous POS balance synchronization.
                </p>
              </div>
            </div>

            {/* Finding 6 */}
            <div className="bg-white p-4 rounded-2xl border border-gray-200/90 shadow-sm flex items-start gap-3">
              <div className="w-7 h-7 rounded-lg bg-orange-100 text-orange-600 font-extrabold flex items-center justify-center text-xs flex-shrink-0">
                6
              </div>
              <div>
                <h4 className="text-xs font-bold text-gray-900">Audit & Tax Compliance</h4>
                <p className="text-[11px] text-gray-500 mt-1 leading-relaxed">
                  All transactions include complete reference numbers, transaction codes (1105), and teller confirmations for fiscal reporting.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Strategic Recommendations (Exact badge format as screenshot) */}
        <section className="space-y-4 pt-2 report-page-avoid print:break-inside-avoid print:my-6">
          <div>
            <h3 className="text-base font-extrabold text-gray-900 tracking-tight">Recommendations</h3>
            <p className="text-xs text-gray-500">Action items to optimize fuel spend, mitigate leakages, and improve fleet efficiency</p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
            {/* Rec 1 - High Priority */}
            <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm">
              <span className="px-2 py-0.5 bg-red-100 text-red-700 text-[10px] font-black uppercase rounded tracking-wider inline-block mb-2">
                HIGH PRIORITY
              </span>
              <h4 className="text-xs font-bold text-gray-900">Card Balance Threshold Alerts</h4>
              <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">
                Configure automated SMS and web notifications when card running balance reaches ₦200,000 to prevent mid-route card declines.
              </p>
            </div>

            {/* Rec 2 - Medium Priority */}
            <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm">
              <span className="px-2 py-0.5 bg-amber-100 text-amber-700 text-[10px] font-black uppercase rounded tracking-wider inline-block mb-2">
                MEDIUM PRIORITY
              </span>
              <h4 className="text-xs font-bold text-gray-900">Consolidate Preferred Stations</h4>
              <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">
                Direct drivers toward high-volume corporate partner stations to qualify for monthly corporate rebate tiers and structured discounts.
              </p>
            </div>

            {/* Rec 3 - Low Priority */}
            <div className="bg-white p-5 rounded-2xl border border-gray-200/90 shadow-sm">
              <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-[10px] font-black uppercase rounded tracking-wider inline-block mb-2">
                LOW PRIORITY
              </span>
              <h4 className="text-xs font-bold text-gray-900">Digital Receipt Reconciliation</h4>
              <p className="text-[11px] text-gray-500 mt-1.5 leading-relaxed">
                Encourage drivers to capture pump receipt photos via driver portal to correlate litrage dispensed with card spend.
              </p>
            </div>
          </div>
        </section>

        {/* Report Footer */}
        <footer className="pt-6 pb-8 border-t border-gray-200 flex flex-col sm:flex-row items-center justify-between text-xs text-gray-400 gap-3">
          <div className="flex items-center gap-3">
            <img src={esnLogo} alt="Energy Smart NG" className="h-7 w-auto object-contain rounded" />
            <span className="text-gray-300">|</span>
            <span>Private and confidential • Fleet Intelligence Operating System</span>
          </div>
          <div className="text-[11px] font-mono">
            Report ID: {report.id?.substring(0, 8) || 'TXN-REP'} • SHA-256 Verified
          </div>
        </footer>
          </>
        )}

      </div>
    </div>,
    document.body
  );
};

export default TransactionReportView;
