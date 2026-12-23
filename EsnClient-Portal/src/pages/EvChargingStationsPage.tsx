import React, { useEffect, useMemo, useState } from 'react';
import { BatteryCharging, ExternalLink, MapPin, RefreshCw, Search, Sun, Zap } from 'lucide-react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import api from '@/services/api';

interface EvStationItem {
  id: string;
  name: string;
  brand: string;
  stationType?: string;
  state: string;
  city: string | null;
  location: string;
  latitude: number | null;
  longitude: number | null;
  evTariffPerKwh: number | null;
  connectorTypes: string | null;
  chargerPowerKw: number | null;
  powerStatus: string | null;
  source: string;
  lastUpdated: string | null;
}

interface EvStationsResponse {
  stations: EvStationItem[];
  states: string[];
  brands: string[];
}

const POWER_STATUS_META: Record<string, { label: string; cls: string }> = {
  SOLAR_BESS: { label: 'Solar + BESS Online', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  ONLINE: { label: 'Online · Band A Grid', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  GEN_BACKED: { label: 'Online · Gen Backed', cls: 'bg-amber-50 text-amber-700 border-amber-200' },
  OFFLINE: { label: 'Temporarily Offline', cls: 'bg-red-50 text-red-700 border-red-200' },
};

const EvChargingStationsPage: React.FC = () => {
  const [stations, setStations] = useState<EvStationItem[]>([]);
  const [states, setStates] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [selectedState, setSelectedState] = useState('All');
  const [selectedConnector, setSelectedConnector] = useState('All');
  const [sortBy, setSortBy] = useState<'tariff_asc' | 'power_desc' | 'name'>('tariff_asc');

  const fetchEvStations = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get<EvStationsResponse>('/client/fuel-prices/stations', {
        params: { stationType: 'EV' },
      });
      const payload = res.data;
      setStations(Array.isArray(payload?.stations) ? payload.stations : []);
      setStates(Array.isArray(payload?.states) ? payload.states : []);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load EV charging stations.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEvStations();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...stations]
      .filter((st) => {
        if (selectedState !== 'All' && st.state !== selectedState) return false;
        if (selectedConnector !== 'All') {
          const conn = (st.connectorTypes || '').toLowerCase();
          if (!conn.includes(selectedConnector.toLowerCase())) return false;
        }
        if (q) {
          const hay = `${st.name} ${st.brand} ${st.state} ${st.city || ''} ${st.location} ${st.connectorTypes || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'tariff_asc') return (a.evTariffPerKwh ?? 999999) - (b.evTariffPerKwh ?? 999999);
        if (sortBy === 'power_desc') return (b.chargerPowerKw ?? 0) - (a.chargerPowerKw ?? 0);
        return a.name.localeCompare(b.name);
      });
  }, [stations, search, selectedState, selectedConnector, sortBy]);

  const summary = useMemo(() => {
    const withTariff = filtered.filter((s) => s.evTariffPerKwh != null && s.evTariffPerKwh > 0);
    const lowestTariff = withTariff.length > 0
      ? withTariff.reduce((min, s) => (s.evTariffPerKwh! < min.evTariffPerKwh! ? s : min), withTariff[0])
      : null;
    const withPower = filtered.filter((s) => s.chargerPowerKw != null && s.chargerPowerKw > 0);
    const fastest = withPower.length > 0
      ? withPower.reduce((max, s) => (s.chargerPowerKw! > max.chargerPowerKw! ? s : max), withPower[0])
      : null;
    const solarCount = filtered.filter((s) => (s.powerStatus || '').toUpperCase() === 'SOLAR_BESS').length;
    return {
      count: filtered.length,
      statesCount: new Set(filtered.map((s) => s.state)).size,
      lowestTariff,
      fastest,
      solarCount,
    };
  }, [filtered]);

  const getMapsUrl = (st: EvStationItem) => {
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
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-semibold tracking-tight text-gray-900 flex items-center gap-2">
                  <BatteryCharging className="w-5 h-5 text-violet-600" />
                  EV Charging Stations &amp; Live Tariffs
                </h1>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider bg-amber-100 text-amber-800 border border-amber-300">
                  Coming Soon
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                Preview of ESN-verified Nigerian EV charging hubs, connector compatibility (CCS2, Type 2, GB/T &amp; Battery Swap), and live tariffs — full OCPP charging &amp; card settlement launching soon
              </p>
            </div>
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold border bg-violet-50 text-violet-700 border-violet-200 whitespace-nowrap">
                <span className="w-1.5 h-1.5 rounded-full bg-violet-500 animate-pulse" />
                {stations.length} Verified EV Hub{stations.length === 1 ? '' : 's'}
              </span>
              <button
                onClick={fetchEvStations}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-white border border-gray-200 text-gray-700 text-xs font-semibold rounded-lg hover:bg-gray-50 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                {loading ? 'Refreshing...' : 'Refresh'}
              </button>
            </div>
          </div>

          {/* Coming Soon Banner */}
          <div className="rounded-xl bg-gradient-to-r from-violet-50 via-amber-50/70 to-orange-50/70 border border-amber-200/90 px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-amber-100 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                <Zap className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-gray-900">
                  EV Charging Integration — Coming Soon
                </p>
                <p className="text-xs text-gray-600 mt-0.5">
                  Explore our verified 47-station Nigerian EV directory below. Live charger availability, OCPP tap-to-charge, and EV card billing are rolling out soon.
                </p>
              </div>
            </div>
            <span className="px-3 py-1 rounded-full text-[11px] font-bold bg-amber-500 text-white shrink-0">
              Early Preview
            </span>
          </div>

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">EV Charging Hubs</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-gray-900 mt-1">{summary.count}</p>
              <p className="text-xs text-gray-500 mt-1">Across {summary.statesCount} Nigerian state(s)</p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Lowest Tariff</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-violet-600 mt-1">
                {summary.lowestTariff ? `₦${Math.round(summary.lowestTariff.evTariffPerKwh!).toLocaleString()}/kWh` : '—'}
              </p>
              <p className="text-xs text-gray-500 mt-1 truncate">
                {summary.lowestTariff ? `${summary.lowestTariff.name}` : 'No tariff data'}
              </p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Fastest Charger</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-orange-600 mt-1">
                {summary.fastest ? `${summary.fastest.chargerPowerKw} kW DC` : '—'}
              </p>
              <p className="text-xs text-gray-500 mt-1 truncate">
                {summary.fastest ? `${summary.fastest.name}` : 'No output data'}
              </p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Solar + BESS Backed</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-emerald-600 mt-1">{summary.solarCount}</p>
              <p className="text-xs text-gray-500 mt-1">Grid-independent charging hubs</p>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white rounded-xl p-4 border border-gray-200/80 shadow-sm flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search hub name, street, CCS2, GB/T..."
                className="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-violet-500"
              />
            </div>
            <select
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value)}
              className="px-3 py-2 text-xs border border-gray-200 rounded-lg bg-white text-gray-700"
            >
              <option value="All">All States</option>
              {states.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
            <select
              value={selectedConnector}
              onChange={(e) => setSelectedConnector(e.target.value)}
              className="px-3 py-2 text-xs border border-gray-200 rounded-lg bg-white text-gray-700"
            >
              <option value="All">All Connectors</option>
              <option value="CCS2">CCS2 (DC Fast)</option>
              <option value="Type 2">Type 2 (AC)</option>
              <option value="GB/T">GB/T (Chinese EVs)</option>
              <option value="Battery Swap">Battery Swap (2/3-Wheeler)</option>
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              className="px-3 py-2 text-xs border border-gray-200 rounded-lg bg-white text-gray-700"
            >
              <option value="tariff_asc">Sort: Lowest ₦/kWh</option>
              <option value="power_desc">Sort: Highest kW Output</option>
              <option value="name">Sort: Name (A–Z)</option>
            </select>
          </div>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-4 text-xs text-red-700">{error}</div>
          )}

          {/* Grid */}
          {loading && stations.length === 0 ? (
            <div className="bg-white rounded-xl p-12 border border-gray-200 text-center text-sm text-gray-500">
              Loading EV charging stations...
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-white rounded-xl p-12 border border-gray-200 text-center text-sm text-gray-500">
              No EV charging stations match your current filter.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filtered.map((st) => {
                const statusInfo = POWER_STATUS_META[(st.powerStatus || 'ONLINE').toUpperCase()] ?? POWER_STATUS_META['ONLINE']!;
                const connectors = (st.connectorTypes || 'CCS2, Type 2')
                  .split(',')
                  .map((c) => c.trim())
                  .filter(Boolean);
                return (
                  <div
                    key={st.id}
                    className="bg-white rounded-xl border border-gray-200/80 shadow-sm p-5 flex flex-col justify-between gap-4 hover:border-violet-300 transition-colors"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-gray-900 leading-snug">{st.name}</h3>
                          <p className="text-xs text-gray-500 mt-0.5">{st.brand}</p>
                        </div>
                        <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold border shrink-0 ${statusInfo.cls}`}>
                          {st.powerStatus === 'SOLAR_BESS' ? <Sun className="w-3 h-3" /> : <Zap className="w-3 h-3" />}
                          {statusInfo.label}
                        </span>
                      </div>

                      <div className="flex items-start gap-1.5 text-xs text-gray-600">
                        <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0 mt-0.5" />
                        <span>{st.location} ({st.state})</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-lg bg-violet-50/70 border border-violet-100 p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-violet-600">Tariff</p>
                          <p className="text-base font-extrabold text-violet-800 tabular-nums mt-0.5">
                            {st.evTariffPerKwh != null ? `₦${Math.round(st.evTariffPerKwh).toLocaleString()}/kWh` : '—'}
                          </p>
                        </div>
                        <div className="rounded-lg bg-gray-50 border border-gray-200/80 p-2.5">
                          <p className="text-[10px] font-semibold uppercase tracking-wider text-gray-500">Max Output</p>
                          <p className="text-base font-extrabold text-gray-900 tabular-nums mt-0.5">
                            {st.chargerPowerKw != null ? `${st.chargerPowerKw} kW` : 'AC / DC'}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {connectors.map((conn) => (
                          <span
                            key={conn}
                            className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-700 text-[11px] font-semibold border border-gray-200"
                          >
                            {conn}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-gray-100">
                      <span className="text-[11px] text-gray-400">
                        {st.source}
                      </span>
                      <a
                        href={getMapsUrl(st)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-violet-600 hover:text-violet-700"
                      >
                        Navigate <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </DashboardLayout>
  );
};

export default EvChargingStationsPage;
