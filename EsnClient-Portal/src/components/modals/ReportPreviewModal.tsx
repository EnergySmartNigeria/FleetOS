import React from 'react';
import type { Report } from '@/services/reportService';
import TransactionReportView from '@/components/reports/TransactionReportView';
import TripReportView from '@/components/reports/TripReportView';
import esnLogo from '@/assets/esn.jpeg';
import { exportReportAsCsv, exportReportAsExcel, exportReportAsPdf } from '@/utils/reportExporter';

interface ReportPreviewModalProps {
  report: Report;
  reportData: any;
  isLoading?: boolean;
  onClose: () => void;
}

const getEfficiencyColor = (effStr: string) => {
  const val = parseFloat(effStr.replace('%', ''));
  if (isNaN(val)) return 'text-gray-900';
  if (val >= 90) return 'text-green-600';
  if (val >= 80) return 'text-orange-500';
  return 'text-red-600';
};

const ReportPreviewModal: React.FC<ReportPreviewModalProps> = ({ report, reportData, isLoading, onClose }) => {
  const isTransaction = report.type === 'transaction-history' || report.title?.toLowerCase().includes('transaction');
  const isTripManagement = report.type === 'trip-management' || report.title?.toLowerCase().includes('trip management');

  if (isTransaction) {
    return (
      <TransactionReportView
        report={report}
        reportData={reportData}
        isLoading={isLoading}
        onClose={onClose}
      />
    );
  }

  if (isTripManagement) {
    return (
      <TripReportView
        report={report}
        reportData={reportData}
        isLoading={isLoading}
        onClose={onClose}
      />
    );
  }
  
  const friendlyLabels: Record<string, string> = {
    totalTransactions: 'Total Transactions',
    totalAmount: 'Total Amount',
    totalRunningBalance: 'Total Running Balance',
  };

  const fmt = (n: number) =>
    `₦${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const renderSummaryCards = () => {
    if (!reportData?.summary) return null;

    // Build summary entries — for transaction reports, inject the running balance
    // from the rows data (RUN column) so it works without a backend deploy.
    const summaryEntries: [string, any][] = Object.entries(reportData.summary);

    if (isTransaction && !summaryEntries.find(([k]) => k === 'totalRunningBalance')) {
      const rows: any[] = reportData.rows || [];
      // rows are ordered DESC — first row is most recent, last is oldest
      // The "current" running balance is the most recent transaction's RUN value
      const latestRun = rows.length > 0 ? parseFloat(rows[0].RUN || '0') : 0;
      summaryEntries.push(['totalRunningBalance', fmt(latestRun)]);
    }

    return (
      <div className={`grid gap-4 mb-6 ${summaryEntries.length === 3 ? 'grid-cols-3' : 'grid-cols-2 md:grid-cols-4'}`}>
        {summaryEntries.map(([key, value]: [string, any], idx) => {
          const label = friendlyLabels[key] || key.replace(/([A-Z])/g, ' $1').trim().replace(/^./, s => s.toUpperCase());
          return (
            <div key={idx} className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm">
              <p className="text-xs text-gray-500 font-medium mb-1">{label}</p>
              <p className="text-2xl font-bold text-gray-900">{String(value)}</p>
            </div>
          );
        })}
      </div>
    );
  };


  const getTableTitle = () => {
    const count = reportData?.rows?.length || 0;
    if (isTransaction) return `Transaction Feed — ${count} records`;
    return `Data — ${count} records`;
  };

  const getIcon = () => {
    switch(report.type) {
      case 'fleet-overview':
        return (
          <div className="w-10 h-10 bg-orange-50 rounded-lg flex items-center justify-center text-orange-500 border border-orange-100">
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" /></svg>
          </div>
        );
      case 'vehicle-performance':
        return (
          <div className="w-10 h-10 bg-orange-50 rounded-lg flex items-center justify-center text-orange-500 border border-orange-100">
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" /></svg>
          </div>
        );
      case 'fuel-consumption':
        return (
          <div className="w-10 h-10 bg-orange-50 rounded-lg flex items-center justify-center text-orange-500 border border-orange-100">
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z" /></svg>
          </div>
        );
      case 'transaction-history':
        return (
          <div className="w-10 h-10 bg-orange-50 rounded-lg flex items-center justify-center text-orange-500 border border-orange-100">
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></svg>
          </div>
        );
      case 'fuel-forecast':
        return (
          <div className="w-10 h-10 bg-orange-50 rounded-lg flex items-center justify-center text-orange-500 border border-orange-100">
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" /></svg>
          </div>
        );
      case 'fuel-cards':
        return (
          <div className="w-10 h-10 bg-orange-50 rounded-lg flex items-center justify-center text-orange-500 border border-orange-100">
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></svg>
          </div>
        );
      case 'maintenance':
      case 'maintenance-report':
        return (
          <div className="w-10 h-10 bg-orange-50 rounded-lg flex items-center justify-center text-orange-500 border border-orange-100">
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></svg>
          </div>
        );
      case 'driver-behaviour':
        return (
          <div className="w-10 h-10 bg-orange-50 rounded-lg flex items-center justify-center text-orange-500 border border-orange-100">
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></svg>
          </div>
        );
      default:
        return (
          <div className="w-10 h-10 bg-orange-50 rounded-lg flex items-center justify-center text-orange-500 border border-orange-100">
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
          </div>
        );
    }
  };

  const getTitle = () => {
    switch(report.type) {
      case 'fleet-overview': return 'Fleet Overview Report';
      case 'vehicle-performance': return 'Vehicle Performance Report';
      case 'fuel-consumption': return 'Fuel Consumption Report';
      case 'transaction-history': return 'Transaction History Report';
      case 'fuel-forecast': return 'Fuel Forecast Report';
      case 'fuel-cards': return 'Fuel Cards Report';
      case 'maintenance':
      case 'maintenance-report': return 'Maintenance Report';
      case 'driver-behaviour': return 'Driver Behaviour Report';
      default: return report.title;
    }
  };

  const dateRangeStr = report.dateFrom && report.dateTo 
    ? `${report.dateFrom} to ${report.dateTo}`
    : '2026-05-01 to 2026-05-10'; // Fallback to mockup date if missing
  
  const generatedStr = report.createdAt 
    ? new Date(report.createdAt).toLocaleString()
    : '6/15/2026, 3:30:46 PM';

  return (
    <div className="fixed inset-0 z-[60] bg-[#f8f9fa] flex flex-col h-screen w-screen overflow-hidden">
        
        {/* Header */}
        <div className="px-8 py-5 flex items-center justify-between border-b border-gray-200 bg-white">
          <div className="flex items-center gap-4">
            {getIcon()}
            <div>
              <h2 className="text-lg font-bold text-gray-900">{getTitle()}</h2>
              <p className="text-xs text-gray-500 mt-0.5">
                {dateRangeStr.replace(' to ', ' ➔ ')} • Generated by {report.userId || 'Oyinkansola'} • {generatedStr}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={() => exportReportAsPdf(report, reportData)}
              className="px-3.5 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-semibold flex items-center gap-2 transition-colors"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
              PDF
            </button>
            <button
              onClick={() => exportReportAsExcel(report, reportData)}
              className="px-3.5 py-2 bg-white border border-gray-300 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
              Excel
            </button>
            <button
              onClick={() => exportReportAsCsv(report, reportData)}
              className="px-3.5 py-2 bg-white border border-gray-300 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-2"
            >
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
              CSV
            </button>
            <button onClick={() => window.print()} className="px-3.5 py-2 bg-white border border-gray-300 rounded-lg text-sm font-semibold text-gray-700 hover:bg-gray-50 flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></svg>
              Print
            </button>
            <button onClick={onClose} className="p-2 text-gray-400 hover:text-gray-600 rounded-lg transition-colors ml-1">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 p-8 overflow-y-auto">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-32">
              <div className="relative">
                <div className="w-16 h-16 border-4 border-orange-100 rounded-full"></div>
                <div className="w-16 h-16 border-4 border-orange-500 border-t-transparent rounded-full animate-spin absolute top-0 left-0"></div>
              </div>
              <p className="text-gray-500 text-sm mt-6 font-medium">Processing report data...</p>
            </div>
          ) : (
            <>
              {renderSummaryCards()}

              <div className="bg-white border border-gray-200 rounded-xl overflow-hidden flex flex-col">
                <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center bg-white">
              <div className="flex items-center gap-3">
                <h3 className="text-sm font-bold text-gray-900">{getTableTitle()}</h3>
                {isTransaction && (
                  <span className="px-2 py-0.5 bg-green-50 text-green-700 text-xs font-semibold rounded border border-green-200 flex items-center gap-1">
                    <svg className="w-3 h-3" fill="currentColor" viewBox="0 0 24 24"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z"/></svg>
                    Webhook Live
                  </span>
                )}
              </div>
              <div className="px-3 py-1 bg-gray-50 border border-gray-200 rounded-md text-xs font-semibold text-gray-600">
                {dateRangeStr}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-white">
                  <tr>
                    {reportData?.rows && reportData.rows.length > 0 &&
                      Object.keys(reportData.rows[0]).map((header) => {
                        const hTitle = isTransaction ? header.toUpperCase() : header.replace(/([A-Z])/g, ' $1').trim().replace(/^./, str => str.toUpperCase());
                        return (
                          <th key={header} className="px-6 py-4 text-left text-xs font-semibold text-gray-500 tracking-wider whitespace-nowrap">
                            {header.toLowerCase() === 'id' ? '#' : hTitle}
                          </th>
                        );
                      })
                    }
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-gray-100">
                  {reportData?.rows?.map((row: any, idx: number) => {
                    const isTotalRow = isTransaction && idx === reportData.rows.length - 1 && row.DATE === 'TOTAL';
                    
                    return (
                      <tr key={idx} className={`${isTotalRow ? 'bg-gray-50/50' : 'hover:bg-gray-50'} transition-colors`}>
                        {Object.entries(row).map(([key, val]: [string, any], vIdx) => {
                          const strVal = String(val);
                          let cellClass = "px-6 py-4 whitespace-nowrap text-sm ";
                          
                          if (isTotalRow) {
                            cellClass += "font-bold text-gray-900";
                          } else if (key.toLowerCase().includes('efficiency') || key.toLowerCase().includes('confidence')) {
                            cellClass += `font-semibold ${getEfficiencyColor(strVal)}`;
                          } else if (key === 'TRAN_TYPE_') {
                            cellClass += "font-medium text-blue-600 cursor-pointer hover:underline";
                          } else {
                            cellClass += "text-gray-600";
                          }

                          if (key.toLowerCase() === 'status') {
                            if (strVal === 'Active' || strVal === 'Completed') {
                              return <td key={vIdx} className={cellClass}><span className="px-2 py-0.5 bg-green-50 text-green-700 text-xs font-semibold rounded border border-green-200">{strVal}</span></td>;
                            } else if (strVal === 'Suspended') {
                              return <td key={vIdx} className={cellClass}><span className="px-2 py-0.5 bg-red-50 text-red-700 text-xs font-semibold rounded border border-red-200">{strVal}</span></td>;
                            } else if (strVal === 'Scheduled') {
                              return <td key={vIdx} className={cellClass}><span className="px-2 py-0.5 bg-blue-50 text-blue-700 text-xs font-semibold rounded border border-blue-200">{strVal}</span></td>;
                            } else if (strVal === 'In Progress') {
                              return <td key={vIdx} className={cellClass}><span className="px-2 py-0.5 bg-orange-50 text-orange-700 text-xs font-semibold rounded border border-orange-200">{strVal}</span></td>;
                            }
                          }

                          return (
                            <td key={vIdx} className={cellClass}>
                              {strVal}
                            </td>
                          );
                        })}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {(!reportData?.rows || reportData.rows.length === 0) && (
                <div className="py-20 text-center">
                  <p className="text-gray-400 text-sm">No records found for this period.</p>
                </div>
              )}
            </div>
            
            {/* Footer inside the table card */}
            <div className="px-6 py-4 bg-white border-t border-gray-100 flex justify-between items-center text-[11px] text-gray-400">
              <div className="flex items-center gap-2.5">
                <img src={esnLogo} alt="Energy Smart NG" className="h-5 w-auto object-contain" />
                <span>
                  {isTransaction ? "Data sourced via POS webhook - " : `Showing all ${reportData?.rows?.length || 0} records - `}
                  Private and confidential
                </span>
              </div>
              {isTransaction && (
                <p>Last sync: 3:31:16 PM</p>
              )}
            </div>
          </div>

          {Array.isArray(reportData?.alertsAndAlarms) && (
            <div className="bg-white border border-gray-200 rounded-xl overflow-hidden flex flex-col mt-6">
              <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center bg-white">
                <div className="flex items-center gap-2.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-500" />
                  <h3 className="text-sm font-bold text-gray-900">
                    Alerts &amp; Alarms Log — {reportData.alertsAndAlarms.length} event(s)
                  </h3>
                </div>
                <span className="text-xs font-medium text-gray-500">
                  Safety Incidents, Device Tamper &amp; Telemetry Alarms
                </span>
              </div>

              {reportData.alertsAndAlarms.length === 0 ? (
                <div className="py-12 text-center text-sm text-gray-400">
                  No alerts or alarms recorded in this period.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50/70">
                      <tr>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Time</th>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Vehicle</th>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Driver</th>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Alert / Alarm</th>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Severity</th>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Source</th>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Description</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-100 text-sm">
                      {reportData.alertsAndAlarms.map((ev: any, idx: number) => {
                        const sev = String(ev.severity || 'Medium').toLowerCase();
                        const sevClass =
                          sev === 'critical'
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : sev === 'high'
                            ? 'bg-orange-50 text-orange-700 border-orange-200'
                            : sev === 'medium'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-gray-100 text-gray-600 border-gray-200';
                        return (
                          <tr key={idx} className="hover:bg-gray-50/70">
                            <td className="px-5 py-3 whitespace-nowrap text-xs text-gray-600">
                              {ev.timestamp ? new Date(ev.timestamp).toLocaleString() : '—'}
                            </td>
                            <td className="px-5 py-3 whitespace-nowrap text-xs font-semibold text-gray-900">
                              {ev.vehiclePlate || '—'}
                            </td>
                            <td className="px-5 py-3 whitespace-nowrap text-xs text-gray-700">
                              {ev.driver || 'Unassigned'}
                            </td>
                            <td className="px-5 py-3 whitespace-nowrap text-xs font-semibold text-gray-900">
                              {ev.alertType}
                            </td>
                            <td className="px-5 py-3 whitespace-nowrap">
                              <span className={`inline-flex px-2 py-0.5 text-[11px] font-semibold rounded border ${sevClass}`}>
                                {ev.severity || 'Medium'}
                              </span>
                            </td>
                            <td className="px-5 py-3 whitespace-nowrap text-xs text-gray-500">
                              {ev.source || 'Telemetry'}
                            </td>
                            <td className="px-5 py-3 text-xs text-gray-600 max-w-md truncate" title={ev.description || ''}>
                              {ev.description || '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}
        </div>
    </div>
  );
};

export default ReportPreviewModal;
