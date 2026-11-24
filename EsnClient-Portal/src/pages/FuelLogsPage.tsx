import React, { useEffect, useState, useCallback } from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchFuelLogs, setParams, resetParams } from '@/store/slices/fuelLogsSlice';
import { fetchFleetSummary } from '@/store/slices/vehiclesSlice';

// Custom debounce implementation
function debounce<T extends (...args: any[]) => any>(func: T, wait: number): (...args: Parameters<T>) => void {
  let timeout: ReturnType<typeof setTimeout> | null = null;
  return (...args: Parameters<T>) => {
    if (timeout) clearTimeout(timeout);
    timeout = setTimeout(() => func(...args), wait);
  };
}

const FuelLogsPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const { logs, total, fraudAlertsCount, isLoading, error, params } = useAppSelector((state) => state.fuelLogs);
  const { fleetSummary } = useAppSelector((state) => state.vehicles);

  const [searchTerm, setSearchTerm] = useState(params.search || '');

  useEffect(() => {
    dispatch(fetchFuelLogs(params));
  }, [dispatch, params]);

  useEffect(() => {
    if (fleetSummary.length === 0) {
      dispatch(fetchFleetSummary());
    }
  }, [dispatch, fleetSummary.length]);

  // Debounced search
  const debouncedSearch = useCallback(
    debounce((value: string) => {
      dispatch(setParams({ search: value, page: 1 }));
    }, 500),
    [dispatch]
  );

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchTerm(value);
    debouncedSearch(value);
  };

  const handleParamChange = (newParams: any) => {
    dispatch(setParams({ ...newParams, page: 1 }));
  };

  const handlePageChange = (newPage: number) => {
    dispatch(setParams({ page: newPage }));
  };

  return (
    <DashboardLayout>
      <PageHeader />

      <main className="flex-1 overflow-auto py-6 px-10 bg-gray-50">
        <div className="space-y-6">
          {/* Header & Export */}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-gray-900">Fuel Logs</h2>
              <p className="text-sm text-gray-600 mt-1">Complete historical tracking and audit trail of all fuel transactions</p>
            </div>
            <button className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors shadow-sm">
              <svg className="w-4 h-4 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
              </svg>
              <span className="text-sm font-medium">Export History</span>
            </button>
          </div>

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-gray-500 mb-1">Total Transactions</p>
                <h3 className="text-3xl font-bold text-gray-900">{isLoading ? '...' : total.toLocaleString()}</h3>
              </div>
              <div className="w-12 h-12 bg-blue-50 rounded-lg flex items-center justify-center">
                <svg className="w-6 h-6 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                </svg>
              </div>
            </div>

            <div className={`p-6 rounded-xl border shadow-sm flex items-center justify-between transition-colors ${fraudAlertsCount > 0 ? 'bg-red-50 border-red-200' : 'bg-white border-gray-200'
              }`}>
              <div>
                <p className={`text-sm font-medium mb-1 ${fraudAlertsCount > 0 ? 'text-red-600' : 'text-gray-500'}`}>Fraud Alerts Detected</p>
                <h3 className={`text-3xl font-bold ${fraudAlertsCount > 0 ? 'text-red-700' : 'text-gray-900'}`}>
                  {isLoading ? '...' : fraudAlertsCount}
                </h3>
              </div>
              <div className={`w-12 h-12 rounded-lg flex items-center justify-center ${fraudAlertsCount > 0 ? 'bg-red-100' : 'bg-green-50'
                }`}>
                <svg className={`w-6 h-6 ${fraudAlertsCount > 0 ? 'text-red-600' : 'text-green-600'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                </svg>
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white p-6 rounded-xl border border-gray-200 shadow-sm">
            <div className="grid grid-cols-1 md:grid-cols-4 lg:grid-cols-6 gap-4 items-end">
              <div className="lg:col-span-2">
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Search Transactions</label>
                <div className="relative">
                  <input
                    type="text"
                    placeholder="Search plate or driver..."
                    value={searchTerm}
                    onChange={handleSearchChange}
                    className="w-full pl-10 pr-4 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 focus:border-transparent text-sm"
                  />
                  <svg className="absolute left-3 top-2.5 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                  </svg>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Vehicle</label>
                <select
                  value={params.vehicleId}
                  onChange={(e) => handleParamChange({ vehicleId: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm appearance-none"
                >
                  <option value="">All Vehicles</option>
                  {fleetSummary.map(v => (
                    <option key={v.vehicleId} value={v.vehicleId}>{v.plateNumber}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Product</label>
                <select
                  value={params.product}
                  onChange={(e) => handleParamChange({ product: e.target.value })}
                  className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500 text-sm appearance-none"
                >
                  <option value="">All Products</option>
                  <option value="PMS">PMS (Petrol)</option>
                  <option value="AGO">AGO (Diesel)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2">Fraud Only</label>
                <button
                  onClick={() => handleParamChange({ fraudOnly: !params.fraudOnly })}
                  className={`w-full px-4 py-2 rounded-lg border text-sm font-medium transition-all flex items-center justify-center gap-2 ${params.fraudOnly
                      ? 'bg-red-600 border-red-600 text-white shadow-md'
                      : 'bg-gray-50 border-gray-200 text-gray-600 hover:bg-gray-100'
                    }`}
                >
                  <div className={`w-3 h-3 rounded-full border border-current ${params.fraudOnly ? 'bg-white' : ''}`} />
                  {params.fraudOnly ? 'Flagged' : 'All'}
                </button>
              </div>

              <div>
                <button
                  onClick={() => dispatch(resetParams())}
                  className="w-full px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Reset
                </button>
              </div>
            </div>

            <div className="mt-4 pt-4 border-t border-gray-100 flex items-center gap-4">
              <div className="flex-1 flex items-center gap-2">
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Date Range:</span>
                <input
                  type="date"
                  value={params.startDate}
                  onChange={(e) => handleParamChange({ startDate: e.target.value })}
                  className="px-3 py-1 bg-gray-50 border border-gray-200 rounded-md text-xs"
                />
                <span className="text-gray-400">to</span>
                <input
                  type="date"
                  value={params.endDate}
                  onChange={(e) => handleParamChange({ endDate: e.target.value })}
                  className="px-3 py-1 bg-gray-50 border border-gray-200 rounded-md text-xs"
                />
              </div>
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-lg flex items-center gap-3">
              <svg className="w-5 h-5 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <span className="text-sm font-medium text-red-700">{error}</span>
            </div>
          )}

          {/* Transactions Table */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200">
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Date / Time</th>
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Vehicle / Driver</th>
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Product</th>
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-right">Litres / Cost</th>
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider">Location</th>
                    <th className="px-6 py-4 text-xs font-semibold text-gray-500 uppercase tracking-wider text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {isLoading ? (
                    Array(5).fill(0).map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="px-6 py-4"><div className="h-4 bg-gray-100 rounded w-24 mb-2" /><div className="h-3 bg-gray-50 rounded w-16" /></td>
                        <td className="px-6 py-4"><div className="h-4 bg-gray-100 rounded w-32 mb-2" /><div className="h-3 bg-gray-50 rounded w-24" /></td>
                        <td className="px-6 py-4"><div className="h-6 bg-gray-100 rounded-full w-16" /></td>
                        <td className="px-6 py-4 text-right"><div className="h-4 bg-gray-100 rounded w-20 ml-auto" /></td>
                        <td className="px-6 py-4"><div className="h-4 bg-gray-100 rounded w-40" /></td>
                        <td className="px-6 py-4 text-center"><div className="h-6 bg-gray-100 rounded-full w-20 mx-auto" /></td>
                      </tr>
                    ))
                  ) : logs.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-6 py-12 text-center text-gray-500 italic">No transactions found matching your criteria.</td>
                    </tr>
                  ) : (
                    logs.map((log) => (
                      <tr key={log.id} className={`group hover:bg-gray-50 transition-colors ${log.isFraud ? 'bg-red-50 hover:bg-red-100/50' : ''}`}>
                        <td className="px-6 py-4">
                          <p className="text-sm font-medium text-gray-900">{log.dateTime.split(' ')[0]} {log.dateTime.split(' ')[1]}</p>
                          <p className="text-xs text-gray-500 mt-0.5">{log.dateTime.split(' ').slice(2).join(' ')}</p>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-gray-900">{log.plateNumber}</span>
                          </div>
                          <p className="text-xs text-gray-500 mt-0.5 font-medium">{log.driverName}</p>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex px-2.5 py-1 rounded-full text-xs font-bold ring-1 ring-inset ${log.productType === 'PMS'
                              ? 'bg-blue-50 text-blue-700 ring-blue-600/20'
                              : 'bg-purple-50 text-purple-700 ring-purple-600/20'
                            }`}>
                            {log.productType}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right">
                          <p className="text-xs text-gray-700 font-semibold mt-0.5">₦{log.cost.toLocaleString()}</p>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-1.5 text-xs text-gray-600 font-medium max-w-[180px]">
                            <svg className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                            </svg>
                            <span className="truncate">{log.location}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 text-center">
                          {log.isFraud ? (
                            <div className="relative inline-block group/tooltip">
                              <span className="inline-flex px-3 py-1 bg-red-600 text-white text-[10px] font-bold rounded-full uppercase tracking-tighter cursor-help shadow-sm">
                                Flagged
                              </span>
                              <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover/tooltip:block w-48 p-2 bg-gray-900 text-white text-[10px] rounded-lg shadow-xl z-10 border border-gray-700">
                                <p className="font-bold border-b border-gray-700 pb-1 mb-1 text-red-400">Security Alert</p>
                                <p className="leading-relaxed opacity-90">{log.fraudReason}</p>
                                <div className="absolute top-full left-1/2 -translate-x-1/2 border-8 border-transparent border-t-gray-900" />
                              </div>
                            </div>
                          ) : (
                            <span className="inline-flex items-center justify-center w-6 h-6 bg-green-100 text-green-600 rounded-full">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                              </svg>
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Footer */}
            <div className="px-6 py-4 border-t border-gray-200 bg-gray-50 flex items-center justify-between">
              <p className="text-xs font-semibold text-gray-600 uppercase tracking-widest">
                Showing <span className="text-gray-900">{(params.page! - 1) * params.limit! + 1}</span> to <span className="text-gray-900">{Math.min(params.page! * params.limit!, total)}</span> of <span className="text-gray-900">{total}</span> records
              </p>
              <div className="flex gap-2">
                <button
                  disabled={params.page === 1 || isLoading}
                  onClick={() => handlePageChange(params.page! - 1)}
                  className="px-4 py-2 text-xs font-bold uppercase tracking-wider border border-gray-300 rounded-lg hover:bg-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-gray-700 shadow-sm"
                >
                  Previous
                </button>
                <button
                  disabled={params.page! * params.limit! >= total || isLoading}
                  onClick={() => handlePageChange(params.page! + 1)}
                  className="px-4 py-2 text-xs font-bold uppercase tracking-wider border border-gray-300 rounded-lg hover:bg-white transition-colors disabled:opacity-50 disabled:cursor-not-allowed text-gray-700 shadow-sm"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>
    </DashboardLayout>
  );
};

export default FuelLogsPage;
