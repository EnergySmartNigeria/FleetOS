import React, { useState, useEffect } from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchTransactions, setFilters, clearFilters, setPage } from '@/store/slices/transactionsSlice';
import { fetchFleetSummary } from '@/store/slices/vehiclesSlice';
import TransactionDetailsModal from '@/components/modals/TransactionDetailsModal';
import type { GeneralTransaction } from '@/services/transactionService';

const TransactionsPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const { transactions, isLoading, pagination, filters, stats } = useAppSelector((state) => state.transactions);
  const { fleetSummary } = useAppSelector((state) => state.vehicles);
  const [showFilters, setShowFilters] = useState(true);
  const [selectedTransaction, setSelectedTransaction] = useState<GeneralTransaction | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [exportStartDate, setExportStartDate] = useState('');
  const [exportEndDate, setExportEndDate] = useState('');
  const [isExporting, setIsExporting] = useState(false);

  const [debouncedSearch, setDebouncedSearch] = useState(filters.search);

  useEffect(() => {
    dispatch(fetchFleetSummary());
  }, [dispatch]);

  useEffect(() => {
    const handler = setTimeout(() => {
      if (filters.search !== debouncedSearch) {
        setDebouncedSearch(filters.search);
        dispatch(setPage(1));
      }
    }, 500);
    return () => clearTimeout(handler);
  }, [filters.search, debouncedSearch, dispatch]);

  useEffect(() => {
    let finalEndDate = filters.endDate || undefined;
    if (filters.endDate) {
      const d = new Date(filters.endDate);
      if (!isNaN(d.getTime())) {
        d.setDate(d.getDate() + 1);
        finalEndDate = d.toISOString().split('T')[0];
      }
    }

    dispatch(fetchTransactions({
      page: pagination.page,
      limit: pagination.limit,
      type: filters.type || undefined,
      status: filters.status || undefined,
      startDate: filters.startDate || undefined,
      endDate: finalEndDate,
      cid: debouncedSearch || undefined,
      plateNumber: filters.plateNumber || undefined,
    }));
  }, [dispatch, pagination.page, pagination.limit, filters.type, filters.status, filters.startDate, filters.endDate, debouncedSearch, filters.plateNumber]);

  const handleFilterChange = (key: keyof typeof filters, value: string) => {
    dispatch(setFilters({ [key]: value }));
    if (key !== 'search') {
      dispatch(setPage(1));
    }
  };

  const handleClearFilters = () => {
    dispatch(clearFilters());
  };

  const handlePageChange = (newPage: number) => {
    dispatch(setPage(newPage));
  };

  const handleExportCsv = async () => {
    if (!exportStartDate || !exportEndDate) return;
    setIsExporting(true);

    try {
      let finalExportEndDate = exportEndDate;
      if (exportEndDate) {
        const d = new Date(exportEndDate);
        if (!isNaN(d.getTime())) {
          d.setDate(d.getDate() + 1);
          finalExportEndDate = d.toISOString().split('T')[0];
        }
      }

      const { getTransactions } = await import('@/services/transactionService');
      const response = await getTransactions({
        page: 1,
        limit: 10000,
        startDate: exportStartDate,
        endDate: finalExportEndDate,
      });

      const txList = response.data;
      if (!txList.length) {
        alert('No transactions found for the selected date range.');
        setIsExporting(false);
        return;
      }

      const headers = ['DATE', 'CID', 'VEHICLE NO.', 'STATION / LOCATION', 'LAST_FO', 'FIRST_', 'LAST_', 'CARD_TYPE', 'TELLER', 'SUB_NUM', 'SUB_NAME', 'TRAN_ID', 'REF_NUM', 'TRAN_', 'TRAN_TYPE_', 'AMOUNT', 'FEES', 'RUN', 'COUNTRY', 'REFERENCE'];

      const escCsv = (val: string) => {
        if (!val) return '-';
        const strVal = String(val);
        if (strVal.includes(',') || strVal.includes('"') || strVal.includes('\n')) {
          return `"${strVal.replace(/"/g, '""')}"`;
        }
        return strVal;
      };

      const rows = txList.map((r: any) => {
        const tMeta = r.metadata || {};
        const cardInfo = tMeta.cardInfo || {};
        const cMeta = cardInfo.cMetadata || {};
        const print = cardInfo.printDetails || {};

        let dateStr = '';
        if (r.transactionDate) {
            let tDateStr = r.transactionDate;
            const parts = tDateStr.split('-');
            const formattedDate = parts.length === 3 ? `${parseInt(parts[1], 10)}/${parseInt(parts[2], 10)}/${parts[0]}` : tDateStr;
            
            let timeStr = r.transactionTime;
            if (timeStr) {
                timeStr = String(timeStr).trim();
                if (!timeStr.includes(':') && timeStr.length >= 4) {
                    const hh = timeStr.slice(0, 2);
                    const mm = timeStr.slice(2, 4);
                    const ss = timeStr.length >= 6 ? `:${timeStr.slice(4, 6)}` : '';
                    timeStr = `${hh}:${mm}${ss}`;
                }
                const timeParts = timeStr.split(':');
                if (timeParts.length >= 2) {
                    let hours = parseInt(timeParts[0], 10);
                    const minutes = timeParts[1];
                    const ampm = hours >= 12 ? 'PM' : 'AM';
                    hours = hours % 12;
                    hours = hours ? hours : 12;
                    const seconds = timeParts.length === 3 ? `:${timeParts[2]}` : '';
                    timeStr = `${hours}:${minutes}${seconds} ${ampm}`;
                }
            }
            dateStr = timeStr ? `${formattedDate} ${timeStr}` : formattedDate;
        } else {
            const d = new Date(r.createdAt);
            let hours = d.getHours();
            const ampm = hours >= 12 ? 'PM' : 'AM';
            hours = hours % 12;
            hours = hours ? hours : 12;
            dateStr = `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${hours}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')} ${ampm}`;
        }

        let lastFo = '-';
        if (cardInfo.maskedCardNumber && cardInfo.maskedCardNumber.length >= 4) {
            lastFo = cardInfo.maskedCardNumber.slice(-4);
        }

        const holderProfile = cMeta.holderProfile || cMeta.holder_profile || {};
        let country = holderProfile.country || tMeta.country || '-';
        if (country === 'NG' || country === 'NG ') country = 'Nigeria';

        const matchedVeh = fleetSummary.find((v: any) => v.onafriqAccountId === r.onafriqAccountId) as any;
        const hasDevice =
          tMeta.hasIotDevice !== undefined
            ? Boolean(tMeta.hasIotDevice)
            : Boolean((r.vehicle?.imei || matchedVeh?.imei || '').trim());

        let stationLocationCsv = 'No device installed';
        if (hasDevice) {
          const stationVal =
            tMeta.station ||
            r.merchantName ||
            tMeta.onafriqData?.merchantName ||
            tMeta.onafriqData?.cardAcceptorNameLocation ||
            tMeta.onafriqData?.referenceInformation ||
            '';
          const addrVal = tMeta.stationAddress || '';
          stationLocationCsv =
            stationVal && addrVal && !String(stationVal).toLowerCase().includes(String(addrVal).toLowerCase())
              ? `${stationVal} - ${addrVal}`
              : stationVal || addrVal || '-';
        }

        return [
            escCsv(dateStr),
            escCsv(r.onafriqAccountId || '-'),
            escCsv(matchedVeh?.plateNumber || 'Unassigned'),
            escCsv(stationLocationCsv),
            escCsv(lastFo),
            escCsv(print.firstName || print.first_name || '-'),
            escCsv(print.lastName || print.last_name || '-'),
            escCsv(cMeta.cardType || 'Physical Card'),
            escCsv(cMeta.teller || 'VISA'),
            escCsv(holderProfile.subCompany || holderProfile.sub_company || cMeta.sub_num || cMeta.subNum || print.sub_num || '-'),
            escCsv(print.sub_name || print.subName || cMeta.sub_name || 'ESN'),
            escCsv(r.onafriqTransactionId || r.id.substring(0, 8).toUpperCase()),
            escCsv(r.reference || '-'),
            escCsv(tMeta.tranCode || '1105'),
            escCsv(r.description || '-'),
            escCsv(parseFloat(r.amount || 0).toFixed(2)),
            escCsv(parseFloat(r.fee || 0).toFixed(2)),
            escCsv(parseFloat(r.runningBalance || 0).toFixed(2)),
            escCsv(country),
            escCsv(tMeta.onafriqData?.referenceInformation || '-'),
        ].join(',');
      });

      const csvContent = [headers.join(','), ...rows].join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `transactions_${exportStartDate}_to_${exportEndDate}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      setIsExportModalOpen(false);
      setExportStartDate('');
      setExportEndDate('');
    } catch (err) {
      console.error('Export failed:', err);
      alert('Failed to export transactions. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };


  const getPageNumbers = () => {
    const total = pagination.totalPages;
    const current = pagination.page;
    if (total <= 5) return Array.from({ length: total }, (_, i) => i + 1);
    if (current <= 3) return [1, 2, 3, 4, -1, total];
    if (current >= total - 2) return [1, -1, total - 3, total - 2, total - 1, total];
    return [1, -1, current - 1, current, current + 1, -1, total];
  };

  return (
    <DashboardLayout>
      <PageHeader />

      <main className='flex-1 overflow-auto py-8 px-10 bg-gray-50/50'>
        <div className='max-w-full mx-auto space-y-8'>
          {/* Header Section */}
          <div className='flex flex-col md:flex-row md:items-center justify-between gap-4'>
            <div>
              <h2 className='text-3xl font-bold text-gray-900 tracking-tight'>Transaction History</h2>
              <p className='text-base text-gray-500 mt-1 font-medium'>Monitor and analyze your corporate fuel spend and wallet activities.</p>
            </div>
            <div className='flex items-center gap-3'>
              <button
                onClick={() => setShowFilters(!showFilters)}
                className={`px-5 py-2.5 rounded-xl text-sm font-semibold transition-all flex items-center gap-2 border shadow-sm ${showFilters ? 'bg-orange-50 border-orange-200 text-orange-600' : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                  }`}
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
                </svg>
                {showFilters ? 'Hide Filters' : 'Show Filters'}
              </button>
              <button onClick={() => setIsExportModalOpen(true)} className='px-5 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-black transition-all shadow-sm flex items-center gap-2'>
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Export CSV
              </button>
            </div>
          </div>

          {/* Summary Cards */}
          {(filters.startDate || filters.endDate) && (
            <div className='grid grid-cols-1 md:grid-cols-2 gap-6 animate-in fade-in slide-in-from-top-2 duration-300 mb-6'>
              <div className='bg-gradient-to-br from-gray-900 to-black rounded-2xl p-6 shadow-xl relative overflow-hidden'>
                <div className='absolute right-0 top-0 w-32 h-32 bg-white/5 rounded-full blur-2xl -mr-10 -mt-10'></div>
                <div className='relative z-10'>
                  <p className='text-gray-400 text-sm font-medium'>Total Amount (Filtered)</p>
                  <p className='text-3xl font-bold text-white mt-2'>
                    ₦{(stats?.totalAmount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </p>
                </div>
              </div>
              <div className='bg-gradient-to-br from-orange-500 to-orange-600 rounded-2xl p-6 shadow-xl relative overflow-hidden'>
                <div className='absolute right-0 top-0 w-32 h-32 bg-white/10 rounded-full blur-2xl -mr-10 -mt-10'></div>
                <div className='relative z-10'>
                  <p className='text-orange-100 text-sm font-medium'>Remaining Balance (As of Last Tx)</p>
                  <p className='text-3xl font-bold text-white mt-2'>
                    ₦{(stats?.remainingBalance || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Filters Bar */}
          {showFilters && (
            <div className='bg-white p-5 rounded-2xl shadow-sm border border-gray-100 animate-in fade-in slide-in-from-top-2 duration-300'>
              <div className='grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4'>
                {/* Search by CID */}
                <div className='min-w-0 space-y-1.5'>
                  <label className='block text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap'>Quick Search (CID)</label>
                  <div className='relative'>
                    <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    <input
                      type="text"
                      value={filters.search}
                      onChange={(e) => handleFilterChange('search', e.target.value)}
                      placeholder="Search by CID..."
                      className='w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200/80 rounded-xl text-sm focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400 focus:bg-white transition-all placeholder:text-gray-400 outline-none'
                    />
                  </div>
                </div>

                {/* Search by Vehicle No. */}
                <div className='min-w-0 space-y-1.5'>
                  <label className='block text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap'>Vehicle No.</label>
                  <div className='relative'>
                    <svg className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0z" />
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10l2 2h8l2-2zm0 0h5l2-2V9a1 1 0 00-1-1h-4l-2 2v6z" />
                    </svg>
                    <input
                      type="text"
                      value={filters.plateNumber}
                      onChange={(e) => { handleFilterChange('plateNumber', e.target.value); dispatch(setPage(1)); }}
                      placeholder="e.g. LAG-123-XX"
                      className='w-full pl-10 pr-4 py-2.5 bg-gray-50 border border-gray-200/80 rounded-xl text-sm focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400 focus:bg-white transition-all placeholder:text-gray-400 outline-none'
                    />
                  </div>
                </div>

                {/* Start Date */}
                <div className='min-w-0 space-y-1.5'>
                  <label className='block text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap'>From Date</label>
                  <input
                    type="date"
                    value={filters.startDate}
                    onChange={(e) => handleFilterChange('startDate', e.target.value)}
                    className='w-full px-4 py-2.5 bg-gray-50 border border-gray-200/80 rounded-xl text-sm focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400 focus:bg-white transition-all outline-none'
                  />
                </div>

                {/* End Date */}
                <div className='min-w-0 space-y-1.5'>
                  <label className='block text-xs font-bold text-gray-500 uppercase tracking-wider whitespace-nowrap'>To Date</label>
                  <div className='flex items-center gap-2'>
                    <input
                      type="date"
                      value={filters.endDate}
                      onChange={(e) => handleFilterChange('endDate', e.target.value)}
                      className='flex-1 min-w-0 px-4 py-2.5 bg-gray-50 border border-gray-200/80 rounded-xl text-sm focus:ring-2 focus:ring-orange-500/20 focus:border-orange-400 focus:bg-white transition-all outline-none'
                    />
                    <button
                      type="button"
                      onClick={handleClearFilters}
                      className='shrink-0 px-3 py-2.5 bg-gray-100 text-gray-600 rounded-xl hover:bg-gray-200 transition-colors flex items-center gap-1.5 text-xs font-semibold'
                      title="Clear All Filters"
                    >
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                      <span>Clear</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Transactions Table Section */}
          <div className='bg-white rounded-[2rem] shadow-sm border border-gray-100 overflow-hidden'>
            <div className='overflow-x-auto'>
              <table className='w-full border-collapse'>
                <thead>
                  <tr className='bg-gray-50/50 whitespace-nowrap'>
                    {['DATE', 'CID', 'VEHICLE NO.', 'STATION / LOCATION', 'LAST_FO', 'FIRST_', 'LAST_', 'CARD_TYPE', 'TELLER', 'SUB_NUM', 'SUB_NAME', 'TRAN_ID', 'REF_NUM', 'TRAN_', 'TRAN_TYPE_', 'AMOUNT', 'FEES', 'RUN', 'COUNTRY', 'REFERENCE'].map(h => (
                      <th key={h} className='px-4 py-4 text-left text-[10px] font-bold text-gray-500 uppercase tracking-wider border-b border-gray-100'>
                        {h}
                      </th>
                    ))}
                    <th className='px-4 py-4 text-right text-[10px] font-bold text-gray-500 uppercase tracking-wider border-b border-gray-100'>
                      ACTION
                    </th>
                  </tr>
                </thead>
                <tbody className='divide-y divide-gray-50'>
                  {isLoading ? (
                    [...Array(5)].map((_, i) => (
                      <tr key={i} className="animate-pulse">
                        <td colSpan={21} className="px-8 py-6">
                          <div className="h-12 bg-gray-100 rounded-xl w-full"></div>
                        </td>
                      </tr>
                    ))
                  ) : transactions.length === 0 ? (
                    <tr>
                      <td colSpan={21} className="px-8 py-20 text-center">
                        <div className='flex flex-col items-center justify-center space-y-4'>
                          <div className='w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center text-gray-400'>
                            <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                            </svg>
                          </div>
                          <div className='space-y-1'>
                            <p className='text-lg font-bold text-gray-900'>No transactions found</p>
                            <p className='text-sm text-gray-500'>Try adjusting your filters or search terms.</p>
                          </div>
                          <button
                            onClick={handleClearFilters}
                            className='text-orange-600 font-bold text-sm hover:text-orange-700 transition-colors'
                          >
                            Clear all filters
                          </button>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    transactions.map((transaction: any) => {
                      const tMeta = transaction.metadata || {};
                      const cardInfo = tMeta.cardInfo || {};
                      const cMeta = cardInfo.cMetadata || {};
                      const print = cardInfo.printDetails || {};

                      let dateStr = '';
                      if (transaction.transactionDate) {
                          let tDateStr = transaction.transactionDate;
                          const parts = tDateStr.split('-');
                          const formattedDate = parts.length === 3 ? `${parseInt(parts[1], 10)}/${parseInt(parts[2], 10)}/${parts[0]}` : tDateStr;
                          
                          let timeStr = transaction.transactionTime;
                          if (timeStr) {
                              timeStr = String(timeStr).trim();
                              if (!timeStr.includes(':') && timeStr.length >= 4) {
                                  const hh = timeStr.slice(0, 2);
                                  const mm = timeStr.slice(2, 4);
                                  const ss = timeStr.length >= 6 ? `:${timeStr.slice(4, 6)}` : '';
                                  timeStr = `${hh}:${mm}${ss}`;
                              }
                              const timeParts = timeStr.split(':');
                              if (timeParts.length >= 2) {
                                  let hours = parseInt(timeParts[0], 10);
                                  const minutes = timeParts[1];
                                  const ampm = hours >= 12 ? 'PM' : 'AM';
                                  hours = hours % 12;
                                  hours = hours ? hours : 12;
                                  const seconds = timeParts.length === 3 ? `:${timeParts[2]}` : '';
                                  timeStr = `${hours}:${minutes}${seconds} ${ampm}`;
                              }
                          }
                          dateStr = timeStr ? `${formattedDate} ${timeStr}` : formattedDate;
                      } else {
                          const d = new Date(transaction.createdAt);
                          let hours = d.getHours();
                          const ampm = hours >= 12 ? 'PM' : 'AM';
                          hours = hours % 12;
                          hours = hours ? hours : 12;
                          dateStr = `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${hours}:${d.getMinutes().toString().padStart(2, '0')}:${d.getSeconds().toString().padStart(2, '0')} ${ampm}`;
                      }

                      let lastFo = '-';
                      if (cardInfo.maskedCardNumber && cardInfo.maskedCardNumber.length >= 4) {
                          lastFo = cardInfo.maskedCardNumber.slice(-4);
                      }

                      const holderProfile = cMeta.holderProfile || cMeta.holder_profile || {};
                      let country = holderProfile.country || tMeta.country || '-';
                      if (country === 'NG' || country === 'NG ') country = 'Nigeria';

                      const matchedVeh = fleetSummary.find((v: any) => v.onafriqAccountId === transaction.onafriqAccountId) as any;
                      const hasDevice =
                        tMeta.hasIotDevice !== undefined
                          ? Boolean(tMeta.hasIotDevice)
                          : Boolean((transaction.vehicle?.imei || matchedVeh?.imei || '').trim());

                      let stationLocation = 'No device installed';
                      if (hasDevice) {
                        const stationRaw =
                          tMeta.station ||
                          transaction.merchantName ||
                          tMeta.onafriqData?.merchantName ||
                          tMeta.onafriqData?.cardAcceptorNameLocation ||
                          tMeta.onafriqData?.referenceInformation ||
                          '';
                        const stationAddrRaw = tMeta.stationAddress || '';
                        stationLocation =
                          stationRaw &&
                          stationAddrRaw &&
                          !String(stationRaw).toLowerCase().includes(String(stationAddrRaw).toLowerCase())
                            ? `${stationRaw} · ${stationAddrRaw}`
                            : stationRaw || stationAddrRaw || '-';
                      }
                      const isNoDevice = stationLocation.toLowerCase() === 'no device installed';

                      return (
                      <tr key={transaction.id} className='group hover:bg-gray-50/50 transition-all cursor-default whitespace-nowrap'>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{dateStr}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{transaction.onafriqAccountId || '-'}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{matchedVeh?.plateNumber || 'Unassigned'}</span>
                        </td>
                        <td className='px-4 py-4 max-w-[240px] truncate' title={stationLocation}>
                          {isNoDevice ? (
                            <span className='text-[12px] italic text-gray-400'>No device installed</span>
                          ) : stationLocation !== '-' ? (
                            <span className='inline-flex items-center gap-1.5 text-[12px] font-semibold text-gray-800'>
                              <svg className="w-3.5 h-3.5 text-orange-500 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                              </svg>
                              <span className='truncate'>{stationLocation}</span>
                            </span>
                          ) : (
                            <span className='text-[12px] font-medium text-gray-400'>-</span>
                          )}
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{lastFo}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{print.firstName || print.first_name || '-'}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{print.lastName || print.last_name || '-'}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{cMeta.cardType || 'Physical Card'}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{cMeta.teller || 'VISA'}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{holderProfile.subCompany || holderProfile.sub_company || cMeta.sub_num || cMeta.subNum || print.sub_num || '-'}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{print.sub_name || print.subName || cMeta.sub_name || 'ESN'}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-bold text-gray-900'>{transaction.onafriqTransactionId || transaction.id.substring(0, 8).toUpperCase()}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{transaction.reference || '-'}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{tMeta.tranCode || '1105'}</span>
                        </td>
                        <td className='px-4 py-4 max-w-[200px] truncate' title={transaction.description}>
                          <span className='text-[12px] font-medium text-gray-600'>{transaction.description || '-'}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[13px] font-extrabold text-gray-900'>
                            ₦{Math.abs(transaction.amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{parseFloat(transaction.fee || 0).toFixed(2)}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{parseFloat(transaction.runningBalance || 0).toFixed(2)}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{country}</span>
                        </td>
                        <td className='px-4 py-4'>
                          <span className='text-[12px] font-medium text-gray-600'>{tMeta.onafriqData?.referenceInformation || '-'}</span>
                        </td>
                        <td className='px-4 py-4 text-right sticky right-0 bg-white group-hover:bg-gray-50/50 transition-colors'>
                          <button 
                            onClick={() => {
                              setSelectedTransaction(transaction as unknown as GeneralTransaction);
                              setIsModalOpen(true);
                            }}
                            className='px-4 py-1.5 bg-white border border-gray-200 hover:bg-gray-50 text-gray-900 font-bold rounded-xl text-[11px] transition-colors shadow-sm'
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    )})
                  )}
                </tbody>
              </table>
            </div>

            {/* Pagination Controls */}
            <div className='px-8 py-6 bg-gray-50/50 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-4'>
              <div className='flex items-center gap-2 text-sm text-gray-500 font-medium'>
                Showing <span className='text-gray-900 font-bold'>{(pagination.page - 1) * pagination.limit + 1}</span> to <span className='text-gray-900 font-bold'>{Math.min(pagination.page * pagination.limit, pagination.total)}</span> of <span className='text-gray-900 font-bold'>{pagination.total}</span> results
              </div>
              <div className='flex items-center gap-3'>
                <button
                  onClick={() => handlePageChange(pagination.page - 1)}
                  disabled={pagination.page <= 1 || isLoading}
                  className='p-2 bg-white border border-gray-200 rounded-xl text-gray-600 hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm flex items-center gap-2 px-4 py-2 text-sm font-bold'
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
                  </svg>
                  Prev
                </button>
                <div className='flex items-center gap-1.5'>
                  {getPageNumbers().map((pageNum, i) => {
                    if (pageNum === -1) {
                      return <span key={`ellipsis-${i}`} className='text-gray-400 px-1'>•••</span>;
                    }
                    return (
                      <button
                        key={pageNum}
                        onClick={() => handlePageChange(pageNum)}
                        className={`w-9 h-9 flex items-center justify-center rounded-lg text-sm font-bold transition-all ${pagination.page === pageNum ? 'bg-gray-900 text-white shadow-md' : 'bg-white text-gray-600 hover:bg-gray-100 border border-gray-200'
                          }`}
                      >
                        {pageNum}
                      </button>
                    );
                  })}
                </div>
                <button
                  onClick={() => handlePageChange(pagination.page + 1)}
                  disabled={pagination.page >= pagination.totalPages || isLoading}
                  className='p-2 bg-gray-900 border border-gray-900 rounded-xl text-white hover:bg-black disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-md flex items-center gap-2 px-4 py-2 text-sm font-bold'
                >
                  Next
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* Export CSV Modal */}
      {isExportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-8 font-sans">
            <div className="flex justify-between items-start mb-6">
              <div className="flex items-center space-x-3">
                <div className="bg-orange-50 p-2.5 rounded-xl">
                  <svg className="w-6 h-6 text-orange-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                  </svg>
                </div>
                <div>
                  <h3 className="text-xl font-bold text-gray-900">Export Transactions</h3>
                  <p className="text-sm text-gray-500 font-medium">Select a date range to export</p>
                </div>
              </div>
              <button
                onClick={() => { setIsExportModalOpen(false); setExportStartDate(''); setExportEndDate(''); }}
                className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="space-y-4 mb-8">
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">From Date</label>
                <input
                  type="date"
                  value={exportStartDate}
                  onChange={(e) => setExportStartDate(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500/20 focus:border-orange-300 focus:bg-white transition-all"
                />
              </div>
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-400 uppercase tracking-wider ml-1">To Date</label>
                <input
                  type="date"
                  value={exportEndDate}
                  onChange={(e) => setExportEndDate(e.target.value)}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:ring-2 focus:ring-orange-500/20 focus:border-orange-300 focus:bg-white transition-all"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <button
                onClick={() => { setIsExportModalOpen(false); setExportStartDate(''); setExportEndDate(''); }}
                className="px-5 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={handleExportCsv}
                disabled={!exportStartDate || !exportEndDate || isExporting}
                className="px-5 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-bold hover:bg-black transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isExporting ? (
                  <>
                    <svg className="animate-spin w-4 h-4" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Exporting...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                    </svg>
                    Export CSV
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      <TransactionDetailsModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        transaction={selectedTransaction}
        vehicle={
          selectedTransaction
            ? (fleetSummary.find(
                (v: any) =>
                  v.onafriqAccountId &&
                  v.onafriqAccountId === selectedTransaction.onafriqAccountId,
              ) as any) || null
            : null
        }
      />
    </DashboardLayout>
  );
};

export default TransactionsPage;
