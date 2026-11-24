import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import api from '@/services/api';

interface LowBalanceCardItem {
  id: string;
  cardReference: string | null;
  maskedCardNumber: string;
  status: string;
  balance: number | null;
  threshold: number;
  deficit: number;
  vehicleId: string | null;
  vehiclePlate: string | null;
  vehicleName: string | null;
  fuelType: string | null;
  lastSyncAt: string | null;
}

interface LowBalanceResponse {
  threshold: number;
  totalCards: number;
  lowBalanceCount: number;
  totalDeficit: number;
  cards: LowBalanceCardItem[];
}

const fmtNaira = (val: number | null | undefined) =>
  val != null ? `₦${Number(val).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—';

const LowBalanceCardsPage: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<LowBalanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');

  const fetchLowBalanceCards = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<LowBalanceResponse>('/client/card/low-balance');
      setData(res.data);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load low balance cards.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLowBalanceCards();
  }, []);

  const filteredCards = useMemo(() => {
    const list = data?.cards || [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) =>
      `${c.maskedCardNumber} ${c.cardReference || ''} ${c.vehiclePlate || ''} ${c.vehicleName || ''} ${c.status}`
        .toLowerCase()
        .includes(q)
    );
  }, [data, search]);

  const handleExportCsv = () => {
    if (!filteredCards.length) return;
    const headers = ['Card Number', 'Card Reference', 'Vehicle Plate', 'Vehicle', 'Current Balance (NGN)', 'Threshold (NGN)', 'Deficit (NGN)', 'Status'];
    const rows = filteredCards.map((c) => [
      `"${c.maskedCardNumber}"`,
      `"${c.cardReference || ''}"`,
      `"${c.vehiclePlate || 'Unassigned'}"`,
      `"${c.vehicleName || ''}"`,
      c.balance ?? 0,
      c.threshold,
      c.deficit,
      `"${c.status}"`,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `low_balance_cards_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardLayout>
      <div className="flex-1 flex flex-col h-full bg-gray-50 overflow-hidden">
        <PageHeader />
        <main className="flex-1 overflow-y-auto py-6 px-6 lg:px-10 space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-gray-500 hover:text-gray-900 mb-2 transition-colors"
              >
                <span>&larr;</span>
                <span>Back to Overview</span>
              </button>
              <h1 className="text-xl font-semibold tracking-tight text-gray-900">Low Balance Fuel Cards</h1>
              <p className="text-xs text-gray-500 mt-0.5">
                Cards at or below your company&apos;s predetermined low balance threshold configured at onboarding
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              {data && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                  Threshold: {fmtNaira(data.threshold)}
                </span>
              )}
              <button
                type="button"
                onClick={fetchLowBalanceCards}
                disabled={loading}
                className="px-3.5 py-1.5 bg-white border border-gray-200 text-gray-700 text-xs font-semibold rounded-lg hover:bg-gray-50 transition-colors"
              >
                {loading ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Low Balance Cards</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-red-600 mt-1">
                {loading ? '—' : data?.lowBalanceCount ?? 0}
              </p>
              <p className="text-xs text-gray-500 mt-1">Require top-up attention</p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Company Threshold</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-gray-900 mt-1">
                {loading ? '—' : fmtNaira(data?.threshold ?? 5000)}
              </p>
              <p className="text-xs text-gray-500 mt-1">Set by EnergySmart admin</p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Min. Top-Up Needed</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-orange-600 mt-1">
                {loading ? '—' : fmtNaira(data?.totalDeficit ?? 0)}
              </p>
              <p className="text-xs text-gray-500 mt-1">To bring all cards above threshold</p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Active Fleet Cards</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-gray-900 mt-1">
                {loading ? '—' : data?.totalCards ?? 0}
              </p>
              <p className="text-xs text-gray-500 mt-1">Monitored across your fleet</p>
            </div>
          </div>

          {error && (
            <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm font-medium">
              {error}
            </div>
          )}

          {/* Table Card */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-4 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
              <div className="relative flex-1 min-w-[220px] max-w-sm">
                <svg className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search card number, plate, vehicle..."
                  className="w-full pl-9 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 focus:bg-white"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  disabled={filteredCards.length === 0}
                  className="px-3.5 py-1.5 bg-white border border-gray-200 text-gray-700 text-xs font-semibold rounded-lg hover:bg-gray-50 disabled:opacity-50 transition-colors"
                >
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/cards')}
                  className="px-3.5 py-1.5 bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold rounded-lg transition-colors"
                >
                  Manage All Cards
                </button>
              </div>
            </div>

            {loading ? (
              <div className="py-16 flex flex-col items-center justify-center">
                <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
                <p className="text-sm text-gray-500 mt-3">Checking card balances...</p>
              </div>
            ) : filteredCards.length === 0 ? (
              <div className="py-16 text-center px-6">
                <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-3">
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <p className="text-sm font-semibold text-gray-900">
                  {search ? 'No low balance cards match your search.' : 'All cards are above the low balance threshold!'}
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  {!search && data
                    ? `Every active card currently holds more than ${fmtNaira(data.threshold)}.`
                    : 'Try clearing your search filter.'}
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
                      <th className="py-3 px-5">Card</th>
                      <th className="py-3 px-5">Assigned Vehicle</th>
                      <th className="py-3 px-5">Current Balance</th>
                      <th className="py-3 px-5">Threshold</th>
                      <th className="py-3 px-5">Shortfall</th>
                      <th className="py-3 px-5">Status</th>
                      <th className="py-3 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 text-sm">
                    {filteredCards.map((card) => {
                      const pct = card.threshold > 0 && card.balance != null
                        ? Math.max(0, Math.min(100, Math.round((card.balance / card.threshold) * 100)))
                        : 0;
                      const isCritical = (card.balance ?? 0) <= card.threshold * 0.25;
                      return (
                        <tr key={card.id} className="hover:bg-gray-50/70 transition-colors">
                          <td className="py-3.5 px-5">
                            <div className="text-[13px] font-semibold text-gray-900 tabular-nums">
                              {card.maskedCardNumber}
                            </div>
                            {card.cardReference && (
                              <div className="text-[11px] text-gray-400">{card.cardReference}</div>
                            )}
                          </td>
                          <td className="py-3.5 px-5">
                            {card.vehiclePlate ? (
                              <div>
                                <div className="text-[13px] font-semibold text-gray-900">{card.vehiclePlate}</div>
                                <div className="text-[11px] text-gray-400">
                                  {card.vehicleName || 'Fleet Vehicle'}
                                  {card.fuelType ? ` • ${card.fuelType}` : ''}
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400">Unassigned</span>
                            )}
                          </td>
                          <td className="py-3.5 px-5">
                            <div className={`text-[13px] font-bold tabular-nums whitespace-nowrap ${isCritical ? 'text-red-600' : 'text-amber-600'}`}>
                              {fmtNaira(card.balance)}
                            </div>
                            <div className="w-24 h-1.5 bg-gray-100 rounded-full overflow-hidden mt-1">
                              <div
                                className={`h-full rounded-full ${isCritical ? 'bg-red-500' : 'bg-amber-500'}`}
                                style={{ width: `${Math.max(4, pct)}%` }}
                              />
                            </div>
                          </td>
                          <td className="py-3.5 px-5 text-xs font-medium text-gray-600 tabular-nums whitespace-nowrap">
                            {fmtNaira(card.threshold)}
                          </td>
                          <td className="py-3.5 px-5 text-xs font-semibold text-red-600 tabular-nums whitespace-nowrap">
                            -{fmtNaira(card.deficit)}
                          </td>
                          <td className="py-3.5 px-5">
                            <span className="inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold capitalize bg-gray-100 text-gray-700">
                              {card.status}
                            </span>
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {card.vehicleId && (
                                <button
                                  type="button"
                                  onClick={() => navigate(`/vehicles/${card.vehicleId}`)}
                                  className="px-2.5 py-1 bg-white border border-gray-200 text-gray-700 text-xs font-semibold rounded-md hover:bg-gray-50 transition-colors"
                                >
                                  Vehicle
                                </button>
                              )}
                              <a
                                href="https://cards.onafriqpartners.com/Visa/MerchantLite/UserLogin.aspx?ReturnUrl=%2fVisa%2fMerchantLite%2fLoadAuthApprove.aspx"
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center px-2.5 py-1 bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold rounded-md transition-colors"
                              >
                                Top Up
                              </a>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </main>
      </div>
    </DashboardLayout>
  );
};

export default LowBalanceCardsPage;
