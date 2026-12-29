import React, { useEffect, useState, useCallback } from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import CarbonEsgEstimatorCard from '@/components/tools/CarbonEsgEstimatorCard';
import { researchLabApi } from '@/services/researchLabApi';
import {
  Activity,
  BatteryCharging,
  CheckCircle2,
  Download,
  Gauge,
  Leaf,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Square,
  Zap,
} from 'lucide-react';

type LabTab = 'readiness' | 'depot' | 'simulator' | 'carbon';

const TABS: Array<{ id: LabTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'readiness', label: 'EV/CNG Readiness Audit', icon: Zap },
  { id: 'depot', label: 'OCPP & Depot Energy', icon: BatteryCharging },
  { id: 'simulator', label: 'Simulator → FleetOS', icon: Gauge },
  { id: 'carbon', label: 'Carbon & ESG', icon: Leaf },
];

const fmtNgn = (n: number) => `₦${Math.round(Number(n || 0)).toLocaleString()}`;

const ResearchLabPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<LabTab>('readiness');
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Module states
  const [readiness, setReadiness] = useState<any>(null);
  const [readinessMonths, setReadinessMonths] = useState(6);

  const [depot, setDepot] = useState<any>(null);
  const [powerMix, setPowerMix] = useState({ solarSharePct: 50, bessSharePct: 25, gridSharePct: 20, genSharePct: 5, inverterCapKw: 120 });
  const [newCharger, setNewCharger] = useState({ name: '', connectorType: 'CCS2' as 'CCS2' | 'Type 2' | 'GB/T', maxPowerKw: 22, location: '' });
  const [sessionPlate, setSessionPlate] = useState<Record<string, string>>({});

  const [simulator, setSimulator] = useState<any>(null);
  const [carbon, setCarbon] = useState<any>(null);
  const [carbonMonths, setCarbonMonths] = useState(6);

  const loadActiveTab = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === 'readiness') {
        const res = await researchLabApi.getEvCngReadiness(readinessMonths);
        setReadiness(res);
      } else if (activeTab === 'depot') {
        const res = await researchLabApi.getDepotEnergy();
        setDepot(res);
        if (res?.chargers?.[0]) {
          setPowerMix({
            solarSharePct: Number(res.chargers[0].solarSharePct ?? 50),
            bessSharePct: Number(res.chargers[0].bessSharePct ?? 25),
            gridSharePct: Number(res.chargers[0].gridSharePct ?? 20),
            genSharePct: Number(res.chargers[0].genSharePct ?? 5),
            inverterCapKw: Number(res.chargers[0].inverterCapKw ?? 120),
          });
        }
      } else if (activeTab === 'simulator') {
        setSimulator(await researchLabApi.getSimulatorBridge());
      } else if (activeTab === 'carbon') {
        setCarbon(await researchLabApi.getCarbonMrv(carbonMonths));
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || err?.message || 'Failed to load Energy & Transition data.' });
    } finally {
      setLoading(false);
    }
  }, [activeTab, readinessMonths, carbonMonths]);

  useEffect(() => {
    loadActiveTab();
  }, [loadActiveTab]);

  const downloadCarbonFile = (format: 'json' | 'csv') => {
    if (!carbon) return;
    let content = '';
    let mime = 'application/json';
    if (format === 'json') {
      content = JSON.stringify(carbon, null, 2);
    } else {
      mime = 'text/csv;charset=utf-8;';
      const rows = [
        ['Certificate ID', carbon.certificateId],
        ['Standard', carbon.standard],
        ['Period Start', carbon.periodStart],
        ['Period End', carbon.periodEnd],
        ['Verified Vehicles', String(carbon.vehiclesCount)],
        ['Verified Odometer (km)', String(carbon.totalKmVerified)],
        ['PMS Consumed (L)', String(carbon.energyLedger.pmsLitres)],
        ['AGO Consumed (L)', String(carbon.energyLedger.agoLitres)],
        ['CNG Consumed (SCM)', String(carbon.energyLedger.cngScm)],
        ['EV Energy (kWh)', String(carbon.energyLedger.evKwh)],
        ['Total Scope 1 Emissions (tCO2e)', String(carbon.emissionsTonnesCo2e.totalScope1)],
        ['Verified Avoided Emissions (tCO2e)', String(carbon.emissionsTonnesCo2e.totalAvoided)],
        ['Estimated Carbon Value (USD)', String(carbon.estimatedCarbonValueUsd)],
        ['Estimated Carbon Value (NGN)', String(carbon.estimatedCarbonValueNgn)],
        ['SHA-256 Tamper-Evident Hash', carbon.verificationHash],
      ];
      content = 'Metric,Value\n' + rows.map((r) => `"${r[0]}","${r[1]}"`).join('\n');
    }
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${carbon.certificateId || 'esn-carbon-mrv'}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardLayout>
      <PageHeader />
      <main className="flex-1 overflow-y-auto">
      <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto pb-12">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-orange-600 mb-1">
              FleetOS Energy Transition &amp; Sustainability Suite
            </div>
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">Energy &amp; Transition Hub</h1>
            <p className="text-sm text-gray-500 mt-1">
              EV/CNG fleet conversion audits, OCPP Solar+BESS+Gen depot charging, Driving Simulator ROI, and verified Scope 1 Carbon MRV.
            </p>
          </div>
          <button
            onClick={loadActiveTab}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-gray-200 text-xs font-semibold text-gray-700 hover:bg-gray-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>

        {banner && (
          <div
            className={`px-4 py-3 rounded-lg text-sm font-medium flex items-center justify-between border ${
              banner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <span>{banner.text}</span>
            <button onClick={() => setBanner(null)} className="text-xs underline ml-4">Dismiss</button>
          </div>
        )}

        {/* 4-Module Client Tab Bar (clean underline tabs — no pills) */}
        <div className="flex flex-wrap gap-6 border-b border-gray-200">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 pb-3 text-xs font-semibold border-b-2 transition-colors -mb-px ${
                  active
                    ? 'border-orange-600 text-orange-600'
                    : 'border-transparent text-gray-500 hover:text-gray-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* ── TAB 1: AUTOMATED EV/CNG READINESS AUDIT ── */}
        {activeTab === 'readiness' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-gray-200">
              <div>
                <h2 className="text-base font-bold text-gray-900">Automated EV &amp; CNG Fleet Transition Readiness Audit</h2>
                <p className="text-xs text-gray-500">Analyzes real GPS trips, fuel logs &amp; card spend to prescribe vehicle-by-vehicle conversion.</p>
              </div>
              <select
                value={readinessMonths}
                onChange={(e) => setReadinessMonths(Number(e.target.value))}
                className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold text-gray-700"
              >
                <option value={3}>Last 3 Months</option>
                <option value={6}>Last 6 Months</option>
                <option value={12}>Last 12 Months</option>
              </select>
            </div>

            {readiness && (
              <>
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                  <div className="bg-white p-4 rounded-2xl border border-gray-200">
                    <div className="text-xs text-gray-500">Vehicles Audited</div>
                    <div className="text-2xl font-bold text-gray-900 mt-1">{readiness.summary.totalVehiclesAudited}</div>
                  </div>
                  <div className="bg-purple-50/70 p-4 rounded-2xl border border-purple-200">
                    <div className="text-xs text-purple-700 font-semibold">EV Ready (&lt;160 km/day)</div>
                    <div className="text-2xl font-bold text-purple-900 mt-1">{readiness.summary.evReadyCount}</div>
                  </div>
                  <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200">
                    <div className="text-xs text-emerald-700 font-semibold">CNG Ideal (160–360 km/day)</div>
                    <div className="text-2xl font-bold text-emerald-900 mt-1">{readiness.summary.cngIdealCount}</div>
                  </div>
                  <div className="bg-orange-50/70 p-4 rounded-2xl border border-orange-200">
                    <div className="text-xs text-orange-700 font-semibold">Projected Annual Savings</div>
                    <div className="text-xl font-bold text-orange-900 mt-1">{fmtNgn(readiness.summary.totalAnnualSavingsNgn)}</div>
                  </div>
                  <div className="bg-white p-4 rounded-2xl border border-gray-200">
                    <div className="text-xs text-gray-500">Annual CO₂ Avoidable</div>
                    <div className="text-2xl font-bold text-emerald-700 mt-1">{readiness.summary.totalAnnualCo2SavedTonnes} t</div>
                  </div>
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase">
                        <tr>
                          <th className="px-4 py-3">Vehicle</th>
                          <th className="px-4 py-3">Avg Daily / Monthly km</th>
                          <th className="px-4 py-3">Current ICE Spend/Mo</th>
                          <th className="px-4 py-3">Verdict</th>
                          <th className="px-4 py-3 text-right">Annual Savings</th>
                          <th className="px-4 py-3 text-right">Payback</th>
                          <th className="px-4 py-3">Engineering Rationale</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100">
                        {readiness.vehicles.map((v: any) => (
                          <tr key={v.vehicleId} className="hover:bg-gray-50/60">
                            <td className="px-4 py-3">
                              <div className="font-bold text-gray-900">{v.plateNumber}</div>
                              <div className="text-gray-500">{v.makeModel} · {v.currentFuelType}</div>
                            </td>
                            <td className="px-4 py-3">
                              {v.isStationary ? (
                                <>
                                  <div className="font-semibold text-gray-900">Stationary Asset</div>
                                  <div className="text-gray-400">
                                    {v.monthlyLitres > 0 ? `~${v.monthlyLitres.toLocaleString()} L/mo` : 'Non-moving generator'}
                                  </div>
                                </>
                              ) : v.recommendation === 'PENDING_DATA' ? (
                                <>
                                  <div className="font-semibold text-gray-400">—</div>
                                  <div className="text-gray-400">{v.dataSource}</div>
                                </>
                              ) : (
                                <>
                                  <div className="font-semibold text-gray-900">{v.dailyAvgKm} km/day</div>
                                  <div className="text-gray-400">{v.monthlyKm.toLocaleString()} km/mo ({v.dataSource})</div>
                                </>
                              )}
                            </td>
                            <td className="px-4 py-3 font-semibold text-gray-800">{fmtNgn(v.monthlyIceCostNgn)}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`text-xs font-bold ${
                                  v.recommendation === 'EV_READY'
                                    ? 'text-purple-700'
                                    : v.recommendation === 'CNG_IDEAL'
                                      ? 'text-emerald-700'
                                      : v.recommendation === 'SOLAR_BESS'
                                        ? 'text-amber-700'
                                        : v.recommendation === 'PENDING_DATA'
                                          ? 'text-gray-400'
                                          : 'text-gray-600'
                                }`}
                              >
                                {v.recommendation === 'EV_READY'
                                  ? 'EV Ready'
                                  : v.recommendation === 'CNG_IDEAL'
                                    ? 'CNG Ideal'
                                    : v.recommendation === 'SOLAR_BESS'
                                      ? 'Solar + BESS'
                                      : v.recommendation === 'PENDING_DATA'
                                        ? 'Pending Data'
                                        : 'Keep ICE'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right font-bold text-emerald-700">{fmtNgn(v.projectedAnnualSavingsNgn)}</td>
                            <td className="px-4 py-3 text-right font-semibold text-gray-700">
                              {v.paybackMonths > 0 ? `${v.paybackMonths} mo` : '—'}
                            </td>
                            <td className="px-4 py-3 text-gray-600 max-w-xs">{v.rationale}</td>
                          </tr>
                        ))}
                        {readiness.vehicles.length === 0 && (
                          <tr>
                            <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                              No fleet vehicles found for this company yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* ── TAB 2: OCPP & DEPOT ENERGY MODULE ── */}
        {activeTab === 'depot' && depot && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white p-4 rounded-2xl border border-gray-200">
                <div className="text-xs text-gray-500">Active / Total Chargers</div>
                <div className="text-2xl font-bold text-gray-900 mt-1">
                  {depot.summary.activeSessions} / {depot.summary.totalChargers}
                </div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-gray-200">
                <div className="text-xs text-gray-500">Depot Inverter Load</div>
                <div className="text-2xl font-bold text-orange-600 mt-1">
                  {depot.summary.totalCurrentLoadKw} / {depot.summary.depotInverterCapKw} kW
                </div>
                <div className="text-[11px] text-gray-400">{depot.summary.inverterUtilizationPct}% load-balanced cap</div>
              </div>
              <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200">
                <div className="text-xs text-emerald-700 font-semibold">Blended Depot Tariff</div>
                <div className="text-2xl font-bold text-emerald-900 mt-1">₦{depot.summary.avgBlendedTariffPerKwh}/kWh</div>
                <div className="text-[11px] text-emerald-700">Solar + BESS + Grid + Gen</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-gray-200">
                <div className="text-xs text-gray-500">Delivered Energy</div>
                <div className="text-2xl font-bold text-gray-900 mt-1">{depot.summary.totalKwhDelivered} kWh</div>
                <div className="text-[11px] text-gray-400">{fmtNgn(depot.summary.totalCostNgn)} billed</div>
              </div>
            </div>

            {/* Blended Power Mix Controller */}
            <div className="bg-white p-5 rounded-2xl border border-gray-200 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-gray-900">Solar PV + BESS + Grid + Generator Blended kWh Mix</h3>
                  <p className="text-xs text-gray-500">Tariff anchors: Solar ₦95 · BESS ₦145 · Band A Grid ₦225 · Diesel Gen ₦430 / kWh</p>
                </div>
                <button
                  onClick={async () => {
                    const res = await researchLabApi.updateDepotPowerMix(powerMix);
                    setBanner({ type: 'success', text: `Updated depot power mix — new blended tariff: ₦${res.blendedTariffPerKwh}/kWh` });
                    loadActiveTab();
                  }}
                  className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
                >
                  Apply Power Mix
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                {[
                  { key: 'solarSharePct', label: 'Solar PV (%)' },
                  { key: 'bessSharePct', label: 'BESS Battery (%)' },
                  { key: 'gridSharePct', label: 'Band A Grid (%)' },
                  { key: 'genSharePct', label: 'Diesel Gen (%)' },
                  { key: 'inverterCapKw', label: 'Inverter Cap (kW)' },
                ].map((f) => (
                  <div key={f.key}>
                    <label className="block text-[11px] font-semibold text-gray-600 mb-1">{f.label}</label>
                    <input
                      type="number"
                      value={(powerMix as any)[f.key]}
                      onChange={(e) => setPowerMix({ ...powerMix, [f.key]: Number(e.target.value) })}
                      className="w-full px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold"
                    />
                  </div>
                ))}
              </div>
            </div>

            {/* Chargers Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {depot.chargers.map((ch: any) => (
                <div key={ch.id} className="bg-white p-5 rounded-2xl border border-gray-200 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-gray-900">{ch.name}</div>
                      <div className="text-xs text-gray-500">
                        {ch.ocppChargePointId} · {ch.connectorType} · {ch.maxPowerKw} kW · {ch.location}
                      </div>
                    </div>
                    <span
                      className={`text-xs font-bold uppercase tracking-wide ${
                        ch.status === 'CHARGING'
                          ? 'text-orange-600'
                          : ch.status === 'AVAILABLE'
                            ? 'text-emerald-700'
                            : 'text-red-600'
                      }`}
                    >
                      {ch.status}
                    </span>
                  </div>

                  {ch.status === 'CHARGING' ? (
                    <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 flex items-center justify-between gap-2">
                      <div className="text-xs">
                        <div className="font-bold text-orange-900">Vehicle: {ch.activeSessionVehiclePlate}</div>
                        <div className="text-orange-700">RFID/QR: {ch.activeSessionRfid} · Drawing {ch.currentLoadKw} kW</div>
                      </div>
                      <button
                        onClick={async () => {
                          await researchLabApi.stopChargingSession(ch.id);
                          setBanner({ type: 'success', text: `Stopped session on ${ch.name} and billed blended kWh.` });
                          loadActiveTab();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700"
                      >
                        <Square className="w-3 h-3" /> Stop &amp; Bill
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2">
                      <input
                        placeholder="Vehicle plate (e.g. KJA 102 EV)"
                        value={sessionPlate[ch.id] || ''}
                        onChange={(e) => setSessionPlate({ ...sessionPlate, [ch.id]: e.target.value })}
                        className="flex-1 px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
                      />
                      <button
                        onClick={async () => {
                          await researchLabApi.startChargingSession(ch.id, {
                            vehiclePlate: sessionPlate[ch.id] || 'LAG 402 EV',
                            authMethod: 'RFID',
                          });
                          setBanner({ type: 'success', text: `Started RFID session on ${ch.name} with load balancing.` });
                          loadActiveTab();
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                      >
                        <Play className="w-3 h-3" /> Start RFID/QR
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Add New OCPP Charger */}
            <div className="bg-white p-4 rounded-2xl border border-gray-200 flex flex-wrap items-end gap-3">
              <div className="flex-1 min-w-[180px]">
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">Register OCPP Charger Name</label>
                <input
                  value={newCharger.name}
                  onChange={(e) => setNewCharger({ ...newCharger, name: e.target.value })}
                  placeholder="e.g. Apapa Depot Fast Bay 03"
                  className="w-full px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">Connector</label>
                <select
                  value={newCharger.connectorType}
                  onChange={(e) => setNewCharger({ ...newCharger, connectorType: e.target.value as any })}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
                >
                  <option value="CCS2">CCS2</option>
                  <option value="GB/T">GB/T (Chinese EV)</option>
                  <option value="Type 2">Type 2 AC</option>
                </select>
              </div>
              <div className="w-28">
                <label className="block text-[11px] font-semibold text-gray-600 mb-1">Power (kW)</label>
                <input
                  type="number"
                  value={newCharger.maxPowerKw}
                  onChange={(e) => setNewCharger({ ...newCharger, maxPowerKw: Number(e.target.value) })}
                  className="w-full px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
                />
              </div>
              <button
                onClick={async () => {
                  if (!newCharger.name.trim()) return;
                  await researchLabApi.createDepotCharger(newCharger);
                  setNewCharger({ name: '', connectorType: 'CCS2', maxPowerKw: 22, location: '' });
                  setBanner({ type: 'success', text: 'Registered new OCPP depot charger.' });
                  loadActiveTab();
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black"
              >
                <Plus className="w-3.5 h-3.5" /> Add Charger
              </button>
            </div>
          </div>
        )}

        {/* ── TAB 3: SIMULATOR → FLEETOS BRIDGE ── */}
        {activeTab === 'simulator' && simulator && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-gray-200">
              <div>
                <h2 className="text-base font-bold text-gray-900">Closed-Loop Simulator → FleetOS Bridge</h2>
                <p className="text-xs text-gray-500">Auto-assigns targeted ESN Driving Simulator modules from 30-day harsh-driving telemetry alerts and tracks 90-day fuel &amp; safety ROI.</p>
              </div>
              <button
                onClick={async () => {
                  const res = await researchLabApi.autoAssignSimulator();
                  setBanner({
                    type: 'success',
                    text: `Scanned ${res.alertsScanned} telemetry alerts — created ${res.newAssignmentsCreated} targeted simulator assignment(s).`,
                  });
                  loadActiveTab();
                }}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
              >
                <Activity className="w-4 h-4" /> Scan Alerts &amp; Auto-Assign Modules
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white p-4 rounded-2xl border border-gray-200">
                <div className="text-xs text-gray-500">Active / Completed Modules</div>
                <div className="text-2xl font-bold text-gray-900 mt-1">
                  {simulator.summary.pendingCount} / {simulator.summary.completedCount}
                </div>
              </div>
              <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200">
                <div className="text-xs text-emerald-700 font-semibold">Avg Post-Training Fuel Drop</div>
                <div className="text-2xl font-bold text-emerald-900 mt-1">{simulator.summary.avgFuelImprovementPct}%</div>
              </div>
              <div className="bg-blue-50/70 p-4 rounded-2xl border border-blue-200">
                <div className="text-xs text-blue-700 font-semibold">Avg Incident Reduction</div>
                <div className="text-2xl font-bold text-blue-900 mt-1">{simulator.summary.avgIncidentDropPct}%</div>
              </div>
              <div className="bg-orange-50/70 p-4 rounded-2xl border border-orange-200">
                <div className="text-xs text-orange-700 font-semibold">Est. 90-Day ROI Savings</div>
                <div className="text-xl font-bold text-orange-900 mt-1">{fmtNgn(simulator.summary.total90DaySavingsNgn)}</div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase">
                    <tr>
                      <th className="px-4 py-3">Driver / Vehicle</th>
                      <th className="px-4 py-3">Assigned ESN Simulator Module</th>
                      <th className="px-4 py-3">Telemetry Trigger</th>
                      <th className="px-4 py-3">Fuel (Pre → Post)</th>
                      <th className="px-4 py-3 text-right">90-Day ROI</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {simulator.assignments.map((a: any) => (
                      <tr key={a.id} className="hover:bg-gray-50/60">
                        <td className="px-4 py-3">
                          <div className="font-bold text-gray-900">{a.driverName}</div>
                          <div className="text-gray-500">{a.vehiclePlate || 'Pool Driver'}</div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-gray-900">{a.moduleTitle}</div>
                          <div className="text-[11px] text-orange-600 font-mono">{a.moduleCode}</div>
                        </td>
                        <td className="px-4 py-3 text-gray-600">{a.triggerReason}</td>
                        <td className="px-4 py-3 font-mono text-gray-700">
                          {a.preTrainingFuelL100km ?? '—'} → <span className="text-emerald-700 font-bold">{a.postTrainingFuelL100km ?? 'Pending'}</span> L/100km
                        </td>
                        <td className="px-4 py-3 text-right font-bold text-emerald-700">{fmtNgn(a.estimated90DaySavingsNgn)}</td>
                        <td className="px-4 py-3 text-right">
                          {a.status === 'COMPLETED' ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-bold">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Verified
                            </span>
                          ) : (
                            <button
                              onClick={async () => {
                                await researchLabApi.completeSimulatorAssignment(a.id);
                                setBanner({ type: 'success', text: `Marked ${a.moduleCode} completed and computed 90-day ROI.` });
                                loadActiveTab();
                              }}
                              className="px-3 py-1 rounded-lg bg-gray-900 text-white text-[11px] font-bold hover:bg-black"
                            >
                              Mark Completed
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                    {simulator.assignments.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                          No simulator assignments yet. Click <strong>Scan Alerts &amp; Auto-Assign Modules</strong> above to analyze live harsh-driving telemetry.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 4: CARBON CREDIT MRV EXPORT ── */}
        {activeTab === 'carbon' && carbon && (
          <div className="space-y-5">
            <div className="bg-white p-5 rounded-2xl border border-gray-200 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 mb-1">
                  <ShieldCheck className="w-4 h-4" /> {carbon.standard}
                </div>
                <h2 className="text-lg font-bold text-gray-900">Certificate {carbon.certificateId}</h2>
                <p className="text-xs font-mono text-gray-500 break-all mt-1">SHA-256: {carbon.verificationHash}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={carbonMonths}
                  onChange={(e) => setCarbonMonths(Number(e.target.value))}
                  className="px-3 py-2 rounded-xl border border-gray-200 text-xs font-semibold"
                >
                  <option value={3}>3 Months</option>
                  <option value={6}>6 Months</option>
                  <option value={12}>12 Months</option>
                </select>
                <button
                  onClick={() => downloadCarbonFile('csv')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700"
                >
                  <Download className="w-3.5 h-3.5" /> Export MRV CSV
                </button>
                <button
                  onClick={() => downloadCarbonFile('json')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gray-900 text-white text-xs font-bold hover:bg-black"
                >
                  <Download className="w-3.5 h-3.5" /> Export Audit JSON
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="bg-white p-4 rounded-2xl border border-gray-200">
                <div className="text-xs text-gray-500">Total Scope 1 Emissions</div>
                <div className="text-2xl font-bold text-gray-900 mt-1">{carbon.emissionsTonnesCo2e.totalScope1} tCO₂e</div>
              </div>
              <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200">
                <div className="text-xs text-emerald-700 font-semibold">Verified Avoided CO₂ (CNG/EV)</div>
                <div className="text-2xl font-bold text-emerald-900 mt-1">{carbon.emissionsTonnesCo2e.totalAvoided} tCO₂e</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-gray-200">
                <div className="text-xs text-gray-500">Verified Fleet Odometer</div>
                <div className="text-2xl font-bold text-gray-900 mt-1">{carbon.totalKmVerified.toLocaleString()} km</div>
              </div>
              <div className="bg-orange-50/70 p-4 rounded-2xl border border-orange-200">
                <div className="text-xs text-orange-700 font-semibold">Est. Carbon Credit Value</div>
                <div className="text-2xl font-bold text-orange-900 mt-1">${carbon.estimatedCarbonValueUsd}</div>
                <div className="text-[11px] text-orange-700">≈ {fmtNgn(carbon.estimatedCarbonValueNgn)}</div>
              </div>
            </div>

            {/* Carbon Emissions (CO2) & ESG Estimator (relocated from Reports) */}
            <CarbonEsgEstimatorCard />
          </div>
        )}
      </div>
      </main>
    </DashboardLayout>
  );
};

export default ResearchLabPage;
