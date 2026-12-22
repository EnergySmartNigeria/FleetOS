import React, { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import StationBrandLogo from '@/components/StationBrandLogo';
import api from '@/services/api';

interface FuelStationItem {
  id: string;
  externalStationId: string | null;
  name: string;
  brand: string;
  logoUrl?: string | null;
  state: string;
  city: string | null;
  location: string;
  latitude: number | null;
  longitude: number | null;
  pmsPrice: number | null;
  agoPrice: number | null;
  dpkPrice: number | null;
  source: string;
  lastUpdated: string | null;
  statePmsBenchmark: number;
  stateAgoBenchmark: number;
  pmsDiffFromState: number | null;
  agoDiffFromState: number | null;
}

interface StationsResponse {
  stations: FuelStationItem[];
  states: string[];
  brands: string[];
  hasLiveFeed: boolean;
}

const FuelStationsPage: React.FC = () => {
  const [stations, setStations] = useState<FuelStationItem[]>([]);
  const [states, setStates] = useState<string[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [hasLiveFeed, setHasLiveFeed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [selectedState, setSelectedState] = useState('All');
  const [selectedBrand, setSelectedBrand] = useState('All');
  const [sortBy, setSortBy] = useState<'pms_asc' | 'ago_asc' | 'name' | 'updated'>('pms_asc');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');

  const fetchStations = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<StationsResponse>('/client/fuel-prices/stations', {
        params: { stationType: 'FUEL' },
      });
      const payload = res.data;
      setStations(Array.isArray(payload?.stations) ? payload.stations : []);
      setStates(Array.isArray(payload?.states) ? payload.states : []);
      setBrands(Array.isArray(payload?.brands) ? payload.brands : []);
      setHasLiveFeed(Boolean(payload?.hasLiveFeed));
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load filling stations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStations();
  }, []);

  const filteredStations = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...stations]
      .filter((st) => {
        if (selectedState !== 'All' && st.state !== selectedState) return false;
        if (selectedBrand !== 'All' && st.brand !== selectedBrand) return false;
        if (q) {
          const hay = `${st.name} ${st.brand} ${st.state} ${st.city || ''} ${st.location}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'pms_asc') return (a.pmsPrice ?? 999999) - (b.pmsPrice ?? 999999);
        if (sortBy === 'ago_asc') return (a.agoPrice ?? 999999) - (b.agoPrice ?? 999999);
        if (sortBy === 'updated') {
          return new Date(b.lastUpdated || 0).getTime() - new Date(a.lastUpdated || 0).getTime();
        }
        return a.name.localeCompare(b.name);
      });
  }, [stations, search, selectedState, selectedBrand, sortBy]);

  const summary = useMemo(() => {
    const withPms = filteredStations.filter((s) => s.pmsPrice != null && s.pmsPrice > 0);
    const withAgo = filteredStations.filter((s) => s.agoPrice != null && s.agoPrice > 0);
    const cheapestPms = withPms.length > 0
      ? withPms.reduce((min, s) => (s.pmsPrice! < min.pmsPrice! ? s : min), withPms[0])
      : null;
    const cheapestAgo = withAgo.length > 0
      ? withAgo.reduce((min, s) => (s.agoPrice! < min.agoPrice! ? s : min), withAgo[0])
      : null;
    const uniqueStates = new Set(filteredStations.map((s) => s.state));
    return {
      count: filteredStations.length,
      statesCount: uniqueStates.size,
      cheapestPms,
      cheapestAgo,
    };
  }, [filteredStations]);

  const getMapsUrl = (st: FuelStationItem) => {
    if (st.latitude != null && st.longitude != null && (st.latitude !== 0 || st.longitude !== 0)) {
      return `https://www.google.com/maps?q=${st.latitude},${st.longitude}`;
    }
    return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${st.name}, ${st.location}`)}`;
  };

  return (
    <DashboardLayout>
      <div className="flex-1 flex flex-col h-full bg-gray-50 overflow-hidden">
        <PageHeader />
        <main className="flex-1 overflow-y-auto py-6 px-6 lg:px-10 space-y-6">
          {/* Page Title */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-gray-900">Filling Stations &amp; Live Pump Prices</h1>
              <p className="text-xs text-gray-500 mt-0.5">
                Browse ESN-approved filling stations and verified petrol (PMS) &amp; diesel (AGO) pump prices
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <span className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border whitespace-nowrap ${
                stations.length > 0
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                  : 'bg-slate-100 text-slate-700 border-slate-200'
              }`}>
                <span className={`w-1.5 h-1.5 rounded-full ${stations.length > 0 ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
                {hasLiveFeed ? 'Fuel Price Watch Feed Active' : stations.length > 0 ? 'Approved Stations Active' : 'Directory Pending Approval'}
              </span>
              <button
                onClick={fetchStations}
                disabled={loading}
                className="px-3.5 py-1.5 bg-white border border-gray-200 text-gray-700 text-xs font-semibold rounded-lg hover:bg-gray-50 transition-colors whitespace-nowrap"
              >
                {loading ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Verified Stations</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-gray-900 mt-1">{summary.count}</p>
              <p className="text-xs text-gray-500 mt-1 truncate">Across {summary.statesCount} Nigerian state(s)</p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Lowest Petrol (PMS)</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-emerald-600 mt-1 whitespace-nowrap">
                {summary.cheapestPms ? `₦${summary.cheapestPms.pmsPrice!.toLocaleString()}/L` : '—'}
              </p>
              <p className="text-xs text-gray-500 mt-1 truncate" title={summary.cheapestPms?.name}>
                {summary.cheapestPms ? `${summary.cheapestPms.name} (${summary.cheapestPms.state})` : 'No data'}
              </p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Lowest Diesel (AGO)</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-blue-600 mt-1 whitespace-nowrap">
                {summary.cheapestAgo ? `₦${summary.cheapestAgo.agoPrice!.toLocaleString()}/L` : '—'}
              </p>
              <p className="text-xs text-gray-500 mt-1 truncate" title={summary.cheapestAgo?.name}>
                {summary.cheapestAgo ? `${summary.cheapestAgo.name} (${summary.cheapestAgo.state})` : 'No data'}
              </p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Verification Source</p>
              <p className="text-lg font-bold tracking-tight text-gray-900 mt-1.5 truncate">
                {hasLiveFeed ? 'Fuel Price Watch' : 'ESN Verified Network'}
              </p>
              <p className="text-xs text-gray-500 mt-1 truncate">Only Admin-approved stations shown</p>
            </div>
          </div>

          {/* Filters Toolbar */}
          <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <svg className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search station name, brand, street, city..."
                className="w-full pl-9 pr-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500 focus:bg-white"
              />
            </div>

            <select
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value)}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              <option value="All">All States</option>
              {states.map((st) => (
                <option key={st} value={st}>{st}</option>
              ))}
            </select>

            <select
              value={selectedBrand}
              onChange={(e) => setSelectedBrand(e.target.value)}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              <option value="All">All Brands</option>
              {brands.map((b) => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
            >
              <option value="pms_asc">Cheapest Petrol (PMS)</option>
              <option value="ago_asc">Cheapest Diesel (AGO)</option>
              <option value="updated">Most Recently Updated</option>
              <option value="name">Station Name (A–Z)</option>
            </select>

            <div className="inline-flex bg-gray-100 p-0.5 rounded-lg border border-gray-200">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors ${
                  viewMode === 'cards' ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                Cards
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors ${
                  viewMode === 'table' ? 'bg-white text-orange-600 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                Table
              </button>
            </div>
          </div>

          {error && (
            <div className="p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm font-medium">
              {error}
            </div>
          )}

          {/* Stations Content */}
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center bg-white rounded-xl border border-gray-200">
              <div className="w-9 h-9 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-gray-500 mt-3">Loading filling stations...</p>
            </div>
          ) : filteredStations.length === 0 ? (
            <div className="py-16 text-center bg-white rounded-xl border border-dashed border-gray-300">
              <p className="text-gray-500 font-medium">
                {stations.length === 0
                  ? 'No Admin-approved filling stations published yet.'
                  : 'No approved filling stations match your current filters.'}
              </p>
            </div>
          ) : viewMode === 'cards' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {filteredStations.map((st) => {
                const pmsDiff = st.pmsDiffFromState;
                return (
                  <div
                    key={st.id}
                    className="bg-white rounded-2xl border border-gray-200/90 p-5 shadow-sm hover:border-gray-300 hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2.5 mb-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <StationBrandLogo brand={st.brand} logoUrl={st.logoUrl} size="md" />
                          <div className="min-w-0 flex-1">
                            <h3
                              className="text-[14px] font-semibold text-gray-900 tracking-tight leading-snug truncate"
                              title={st.name}
                            >
                              {st.name}
                            </h3>
                            <div className="flex items-center gap-1.5 mt-0.5 text-[11px] font-medium text-gray-500 min-w-0">
                              <span className="truncate">{st.brand}</span>
                              <span className="text-gray-300 shrink-0">•</span>
                              <span className="shrink-0 text-gray-500">{st.state}</span>
                            </div>
                          </div>
                        </div>
                        {pmsDiff != null && pmsDiff <= -5 && (
                          <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/70 rounded-full shrink-0 whitespace-nowrap">
                            -₦{Math.abs(pmsDiff)}/L
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 text-xs text-gray-500 mb-4 min-w-0">
                        <svg className="w-3.5 h-3.5 text-gray-400 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" />
                        </svg>
                        <span className="truncate" title={st.location}>{st.location}</span>
                      </div>

                      {/* Price Pills */}
                      <div className="grid grid-cols-3 gap-2 mb-4">
                        <div className="px-2.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-center">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500 whitespace-nowrap">PMS</p>
                          <p className="text-[14px] font-bold tracking-tight tabular-nums text-gray-900 mt-0.5 whitespace-nowrap">
                            {st.pmsPrice != null ? `₦${st.pmsPrice.toLocaleString()}` : '—'}
                          </p>
                        </div>
                        <div className="px-2.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-center">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-blue-600 whitespace-nowrap">AGO</p>
                          <p className="text-[14px] font-bold tracking-tight tabular-nums text-gray-900 mt-0.5 whitespace-nowrap">
                            {st.agoPrice != null ? `₦${st.agoPrice.toLocaleString()}` : '—'}
                          </p>
                        </div>
                        <div className="px-2.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-center">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-purple-600 whitespace-nowrap">DPK</p>
                          <p className="text-[14px] font-bold tracking-tight tabular-nums text-gray-900 mt-0.5 whitespace-nowrap">
                            {st.dpkPrice != null ? `₦${st.dpkPrice.toLocaleString()}` : '—'}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-gray-100 text-[11px]">
                      <span className="text-gray-400 truncate">
                        {st.source} • {st.lastUpdated ? new Date(st.lastUpdated).toLocaleDateString() : 'Live'}
                      </span>
                      <a
                        href={getMapsUrl(st)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-gray-700 hover:text-orange-600 flex items-center gap-1 shrink-0 transition-colors"
                      >
                        <span>Directions</span>
                        <span>↗</span>
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-xs font-bold text-gray-500 uppercase tracking-wider">
                    <th className="py-3 px-5">Station</th>
                    <th className="py-3 px-5">State</th>
                    <th className="py-3 px-5">Location</th>
                    <th className="py-3 px-5">PMS (Petrol)</th>
                    <th className="py-3 px-5">AGO (Diesel)</th>
                    <th className="py-3 px-5">vs State Avg</th>
                    <th className="py-3 px-5">Map</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-sm">
                  {filteredStations.map((st) => (
                    <tr key={st.id} className="hover:bg-gray-50/70">
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3 min-w-0">
                          <StationBrandLogo brand={st.brand} logoUrl={st.logoUrl} size="sm" />
                          <div className="min-w-0">
                            <div className="text-[13px] font-semibold text-gray-900 tracking-tight truncate max-w-[240px]" title={st.name}>
                              {st.name}
                            </div>
                            <div className="text-[11px] text-gray-400 truncate">{st.brand} • {st.source}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-5 text-xs font-semibold text-gray-700 whitespace-nowrap">{st.state}</td>
                      <td className="py-3.5 px-5 text-xs text-gray-600 max-w-xs truncate" title={st.location}>{st.location}</td>
                      <td className="py-3.5 px-5 text-[13px] font-bold tabular-nums text-gray-900 whitespace-nowrap">
                        {st.pmsPrice != null ? `₦${st.pmsPrice.toLocaleString()}/L` : '—'}
                      </td>
                      <td className="py-3.5 px-5 text-[13px] font-semibold tabular-nums text-blue-700 whitespace-nowrap">
                        {st.agoPrice != null ? `₦${st.agoPrice.toLocaleString()}/L` : '—'}
                      </td>
                      <td className="py-3.5 px-5 text-xs font-semibold whitespace-nowrap">
                        {st.pmsDiffFromState == null ? (
                          <span className="text-gray-400">—</span>
                        ) : st.pmsDiffFromState < 0 ? (
                          <span className="text-green-600">₦{Math.abs(st.pmsDiffFromState)} below</span>
                        ) : st.pmsDiffFromState > 0 ? (
                          <span className="text-amber-600">+₦{st.pmsDiffFromState} above</span>
                        ) : (
                          <span className="text-gray-500">At avg</span>
                        )}
                      </td>
                      <td className="py-3.5 px-5">
                        <a
                          href={getMapsUrl(st)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-bold text-orange-600 hover:underline"
                        >
                          Open ↗
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </main>
      </div>
    </DashboardLayout>
  );
};

export default FuelStationsPage;
