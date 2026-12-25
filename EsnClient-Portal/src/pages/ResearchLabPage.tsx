import React, { useEffect, useState, useCallback } from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import { researchLabApi } from '@/services/researchLabApi';
import {
  Activity,
  BatteryCharging,
  CheckCircle2,
  Cpu,
  Download,
  Droplets,
  FlaskConical,
  Gauge,
  Leaf,
  Play,
  Plus,
  RefreshCw,
  ShieldCheck,
  Square,
  Thermometer,
  Zap,
} from 'lucide-react';

type LabTab =
  | 'readiness'
  | 'depot'
  | 'simulator'
  | 'carbon'
  | 'kalman'
  | 'purity'
  | 'battery';

const TABS: Array<{ id: LabTab; label: string; group: 'Software' | 'Physical Lab'; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'readiness', label: 'EV/CNG Readiness Audit', group: 'Software', icon: Zap },
  { id: 'depot', label: 'OCPP & Depot Energy', group: 'Software', icon: BatteryCharging },
  { id: 'simulator', label: 'Simulator → FleetOS', group: 'Software', icon: Gauge },
  { id: 'carbon', label: 'Carbon Credit MRV', group: 'Software', icon: Leaf },
  { id: 'kalman', label: 'Edge & Kalman Slosh', group: 'Physical Lab', icon: Cpu },
  { id: 'purity', label: 'Fuel Purity Index', group: 'Physical Lab', icon: Droplets },
  { id: 'battery', label: 'Tropical EV Battery', group: 'Physical Lab', icon: Thermometer },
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

  const [kalman, setKalman] = useState<any>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState<string>('');

  const [purity, setPurity] = useState<any>(null);
  const [purityForm, setPurityForm] = useState({
    stationName: '',
    brand: 'TotalEnergies',
    state: 'Lagos',
    fuelType: 'PMS' as 'PMS' | 'AGO',
    sensorType: 'INLINE_DIELECTRIC' as 'INLINE_DIELECTRIC' | 'OPTICAL_DENSITY' | 'EMPIRICAL_KML',
    dielectricConstant: '2.12',
    waterContentPpm: '85',
    impliedKmPerL: '9.4',
    baselineKmPerL: '9.6',
    notes: '',
  });

  const [battery, setBattery] = useState<any>(null);
  const [batteryForm, setBatteryForm] = useState({
    vehiclePlate: '',
    chemistry: 'LFP' as 'LFP' | 'NMC',
    packCapacityKwh: '64',
    socPct: '78',
    sohPct: '97.2',
    ambientTempC: '39',
    packTempC: '43',
    chargeCRate: '0.6',
    cycleCount: '145',
    acLoadKw: '2.6',
    vibrationG: '1.25',
  });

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
      } else if (activeTab === 'kalman') {
        setKalman(await researchLabApi.getEdgeKalman(selectedVehicleId || undefined));
      } else if (activeTab === 'purity') {
        setPurity(await researchLabApi.getFuelPurity());
      } else if (activeTab === 'battery') {
        setBattery(await researchLabApi.getTropicalBattery());
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || err?.message || 'Failed to load R&E Lab data.' });
    } finally {
      setLoading(false);
    }
  }, [activeTab, readinessMonths, carbonMonths, selectedVehicleId]);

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
      <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-50 border border-orange-200 text-orange-700 text-xs font-semibold mb-2">
              <FlaskConical className="w-3.5 h-3.5" />
              ESN Research &amp; Engineering · FleetOS Graduation &amp; Physical Lab
            </div>
            <h1 className="text-2xl font-bold text-gray-900 tracking-tight">R&amp;E Intelligence Lab</h1>
            <p className="text-sm text-gray-500 mt-1">
              Applied Mathematics, Chemistry &amp; Physics engines feeding stronger ground truth into FleetOS &amp; FleetOS Lite.
            </p>
          </div>
          <button
            onClick={loadActiveTab}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-gray-200 text-sm font-semibold text-gray-700 hover:bg-gray-50 shadow-sm"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh Lab
          </button>
        </div>

        {banner && (
          <div
            className={`px-4 py-3 rounded-xl text-sm font-medium flex items-center justify-between border ${
              banner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <span>{banner.text}</span>
            <button onClick={() => setBanner(null)} className="text-xs underline ml-4">Dismiss</button>
          </div>
        )}

        {/* 7-Module Tab Bar */}
        <div className="flex flex-wrap gap-2 pb-1">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
                  active
                    ? 'bg-gray-900 text-white border-gray-900 shadow-sm'
                    : 'bg-white text-gray-700 border-gray-200 hover:border-orange-300 hover:bg-orange-50/40'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-md ${
                    active ? 'bg-white/15 text-orange-200' : t.group === 'Physical Lab' ? 'bg-purple-50 text-purple-700' : 'bg-orange-50 text-orange-700'
                  }`}
                >
                  {t.group === 'Physical Lab' ? 'Lab' : 'OS'}
                </span>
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
                              <div className="font-semibold text-gray-900">{v.dailyAvgKm} km/day</div>
                              <div className="text-gray-400">{v.monthlyKm.toLocaleString()} km/mo ({v.dataSource})</div>
                            </td>
                            <td className="px-4 py-3 font-semibold text-gray-800">{fmtNgn(v.monthlyIceCostNgn)}</td>
                            <td className="px-4 py-3">
                              <span
                                className={`inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                  v.recommendation === 'EV_READY'
                                    ? 'bg-purple-100 text-purple-800'
                                    : v.recommendation === 'CNG_IDEAL'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-gray-100 text-gray-700'
                                }`}
                              >
                                {v.recommendation === 'EV_READY' ? '⚡ EV Ready' : v.recommendation === 'CNG_IDEAL' ? '🌿 CNG Ideal' : 'Keep ICE'}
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
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        ch.status === 'CHARGING'
                          ? 'bg-orange-100 text-orange-800'
                          : ch.status === 'AVAILABLE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-red-100 text-red-700'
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
          </div>
        )}

        {/* ── TAB 5: EDGE FIRMWARE & KALMAN TANK-SLOSH LAB ── */}
        {activeTab === 'kalman' && kalman && (
          <div className="space-y-5">
            <div className="bg-white p-4 rounded-2xl border border-gray-200 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-gray-900">1D Kalman Tank-Slosh Filter &amp; Edge Hardening Monitor</h2>
                <p className="text-xs text-gray-500">{kalman.sourceLabel}</p>
              </div>
              <select
                value={selectedVehicleId}
                onChange={(e) => setSelectedVehicleId(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-semibold"
              >
                <option value="">Auto-select IoT Vehicle</option>
                {(kalman.vehicles || []).map((v: any) => (
                  <option key={v.id} value={v.id}>
                    {v.plateNumber} {v.hasImei ? '(IoT)' : '(Virtual)'}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="bg-emerald-50/70 p-4 rounded-2xl border border-emerald-200">
                <div className="text-xs text-emerald-700 font-semibold">Slosh Noise Reduction</div>
                <div className="text-2xl font-bold text-emerald-900 mt-1">{kalman.noiseReductionPct}%</div>
                <div className="text-[11px] text-emerald-700">{kalman.rawNoiseStdDevPct}% → {kalman.kalmanNoiseStdDevPct}%</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-gray-200">
                <div className="text-xs text-gray-500">Slosh Spikes Rejected</div>
                <div className="text-2xl font-bold text-orange-600 mt-1">{kalman.sloshSpikesRejected}</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-gray-200">
                <div className="text-xs text-gray-500">Offline Buffer Recoveries</div>
                <div className="text-2xl font-bold text-blue-700 mt-1">{kalman.offlineBufferRecoveries}</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-gray-200">
                <div className="text-xs text-gray-500">Voltage Surges (&gt;15.2V)</div>
                <div className="text-2xl font-bold text-red-600 mt-1">{kalman.voltageSurgeEvents}</div>
              </div>
              <div className="bg-white p-4 rounded-2xl border border-gray-200">
                <div className="text-xs text-gray-500">Brownouts (&lt;11.4V)</div>
                <div className="text-2xl font-bold text-amber-600 mt-1">{kalman.voltageBrownoutEvents}</div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="overflow-x-auto max-h-96">
                <table className="w-full text-left text-xs">
                  <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase sticky top-0">
                    <tr>
                      <th className="px-4 py-2.5">Timestamp</th>
                      <th className="px-4 py-2.5 text-right">Raw Probe %</th>
                      <th className="px-4 py-2.5 text-right">Kalman Ground Truth %</th>
                      <th className="px-4 py-2.5 text-right">Speed (km/h)</th>
                      <th className="px-4 py-2.5 text-right">Voltage (V)</th>
                      <th className="px-4 py-2.5">Edge Filter Event</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {(kalman.series || []).slice(-25).reverse().map((row: any, idx: number) => (
                      <tr key={idx} className={row.sloshRejected ? 'bg-orange-50/50' : ''}>
                        <td className="px-4 py-2 font-mono text-gray-600">{new Date(row.timestamp).toLocaleTimeString()}</td>
                        <td className="px-4 py-2 text-right text-gray-500">{row.rawFuelPct}%</td>
                        <td className="px-4 py-2 text-right font-bold text-emerald-700">{row.kalmanFuelPct}%</td>
                        <td className="px-4 py-2 text-right text-gray-700">{row.speedKmh}</td>
                        <td className="px-4 py-2 text-right font-mono">{row.voltageV != null ? `${row.voltageV}V` : '—'}</td>
                        <td className="px-4 py-2">
                          {row.sloshRejected && <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-800 font-bold mr-1">Slosh Rejected</span>}
                          {row.voltageAnomaly !== 'NONE' && <span className="px-2 py-0.5 rounded bg-red-100 text-red-700 font-bold mr-1">{row.voltageAnomaly}</span>}
                          {row.offlineGapMinutes > 0 && <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-700 font-bold">Offline Re-sync ({row.offlineGapMinutes}m)</span>}
                          {!row.sloshRejected && row.voltageAnomaly === 'NONE' && row.offlineGapMinutes === 0 && <span className="text-gray-400">Clean</span>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 6: CHEMISTRY / FUEL PURITY INDEX ── */}
        {activeTab === 'purity' && purity && (
          <div className="space-y-5">
            <div className="bg-white p-5 rounded-2xl border border-gray-200 space-y-3">
              <h2 className="text-base font-bold text-gray-900">Log Inline Dielectric / Optical Fuel Quality Sample</h2>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <input
                  placeholder="Filling Station Name *"
                  value={purityForm.stationName}
                  onChange={(e) => setPurityForm({ ...purityForm, stationName: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
                />
                <input
                  placeholder="State (e.g. Lagos)"
                  value={purityForm.state}
                  onChange={(e) => setPurityForm({ ...purityForm, state: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
                />
                <select
                  value={purityForm.fuelType}
                  onChange={(e) => setPurityForm({ ...purityForm, fuelType: e.target.value as any })}
                  className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
                >
                  <option value="PMS">PMS (Petrol)</option>
                  <option value="AGO">AGO (Diesel)</option>
                </select>
                <input
                  type="number"
                  step="0.01"
                  placeholder="Dielectric Constant (2.0–2.4)"
                  value={purityForm.dielectricConstant}
                  onChange={(e) => setPurityForm({ ...purityForm, dielectricConstant: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
                />
                <input
                  type="number"
                  placeholder="Water Content (ppm, <200)"
                  value={purityForm.waterContentPpm}
                  onChange={(e) => setPurityForm({ ...purityForm, waterContentPpm: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Implied km/L"
                  value={purityForm.impliedKmPerL}
                  onChange={(e) => setPurityForm({ ...purityForm, impliedKmPerL: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Vehicle Baseline km/L"
                  value={purityForm.baselineKmPerL}
                  onChange={(e) => setPurityForm({ ...purityForm, baselineKmPerL: e.target.value })}
                  className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
                />
                <button
                  onClick={async () => {
                    if (!purityForm.stationName.trim()) return;
                    await researchLabApi.recordFuelQuality({
                      stationName: purityForm.stationName,
                      brand: purityForm.brand,
                      state: purityForm.state,
                      fuelType: purityForm.fuelType,
                      sensorType: purityForm.sensorType,
                      dielectricConstant: Number(purityForm.dielectricConstant),
                      waterContentPpm: Number(purityForm.waterContentPpm),
                      impliedKmPerL: Number(purityForm.impliedKmPerL),
                      baselineKmPerL: Number(purityForm.baselineKmPerL),
                    });
                    setPurityForm({ ...purityForm, stationName: '' });
                    setBanner({ type: 'success', text: 'Recorded fuel quality sample and updated Nigeria Station Purity Index.' });
                    loadActiveTab();
                  }}
                  className="px-4 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700"
                >
                  Record &amp; Score Sample
                </button>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between">
                <h3 className="text-sm font-bold text-gray-900">Nigeria Filling Station Purity Index</h3>
                <span className="text-xs text-gray-500">{purity.summary.totalSamplesLogged} lab/sensor samples logged</span>
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Station</th>
                    <th className="px-4 py-2.5">State / Fuel</th>
                    <th className="px-4 py-2.5 text-right">Samples</th>
                    <th className="px-4 py-2.5 text-right">Purity Score</th>
                    <th className="px-4 py-2.5">Grade</th>
                    <th className="px-4 py-2.5">Adulteration Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(purity.index.length > 0 ? purity.index : purity.referenceDirectory).map((row: any, idx: number) => (
                    <tr key={idx}>
                      <td className="px-4 py-2.5 font-bold text-gray-900">{row.stationName}</td>
                      <td className="px-4 py-2.5 text-gray-600">{row.state} · {row.fuelType}</td>
                      <td className="px-4 py-2.5 text-right">{row.samples}</td>
                      <td className="px-4 py-2.5 text-right font-bold">{row.purityScore != null ? `${row.purityScore}/100` : '—'}</td>
                      <td className="px-4 py-2.5 font-bold text-emerald-700">{row.grade}</td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            row.adulterationRisk === 'LOW'
                              ? 'bg-emerald-100 text-emerald-800'
                              : row.adulterationRisk === 'HIGH'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-gray-100 text-gray-600'
                          }`}
                        >
                          {row.adulterationRisk}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ── TAB 7: TROPICAL EV BATTERY STUDY (35–45°C LFP vs NMC) ── */}
        {activeTab === 'battery' && battery && (
          <div className="space-y-5">
            <div className="bg-purple-50/70 p-4 rounded-2xl border border-purple-200 text-xs text-purple-900 font-medium">
              <strong>Empirical Tropical Finding:</strong> {battery.summary.recommendedChemistry}
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="px-4 py-3 border-b border-gray-200 font-bold text-sm text-gray-900">
                Arrhenius Tropical Degradation Model (25°C – 45°C Nigerian Duty Cycle, 0.7C + A/C Load)
              </div>
              <table className="w-full text-left text-xs">
                <thead className="bg-gray-50 border-b border-gray-200 text-gray-500 uppercase">
                  <tr>
                    <th className="px-4 py-2.5">Ambient Temp (°C)</th>
                    <th className="px-4 py-2.5 text-right">LFP Annual Fade</th>
                    <th className="px-4 py-2.5 text-right">NMC Annual Fade</th>
                    <th className="px-4 py-2.5 text-right">LFP 5-Yr Retained SoH</th>
                    <th className="px-4 py-2.5 text-right">NMC 5-Yr Retained SoH</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {battery.thermalCurve.map((pt: any) => (
                    <tr key={pt.ambientTempC} className={pt.ambientTempC >= 35 ? 'bg-amber-50/40' : ''}>
                      <td className="px-4 py-2.5 font-bold text-gray-900">{pt.ambientTempC}°C</td>
                      <td className="px-4 py-2.5 text-right text-emerald-700 font-semibold">-{pt.lfpAnnualFadePct}%/yr</td>
                      <td className="px-4 py-2.5 text-right text-red-700 font-semibold">-{pt.nmcAnnualFadePct}%/yr</td>
                      <td className="px-4 py-2.5 text-right font-bold text-emerald-800">{pt.lfpSoH5Yr}%</td>
                      <td className="px-4 py-2.5 text-right font-bold text-red-800">{pt.nmcSoH5Yr}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Log BMS Telemetry Sample */}
            <div className="bg-white p-5 rounded-2xl border border-gray-200 space-y-3">
              <h3 className="text-sm font-bold text-gray-900">Record EV BMS Thermal &amp; SoH Sample</h3>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <input
                  placeholder="EV Plate *"
                  value={batteryForm.vehiclePlate}
                  onChange={(e) => setBatteryForm({ ...batteryForm, vehiclePlate: e.target.value })}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
                />
                <select
                  value={batteryForm.chemistry}
                  onChange={(e) => setBatteryForm({ ...batteryForm, chemistry: e.target.value as any })}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
                >
                  <option value="LFP">LFP Chemistry</option>
                  <option value="NMC">NMC Chemistry</option>
                </select>
                <input
                  type="number"
                  placeholder="Ambient °C"
                  value={batteryForm.ambientTempC}
                  onChange={(e) => setBatteryForm({ ...batteryForm, ambientTempC: e.target.value })}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Current SoH %"
                  value={batteryForm.sohPct}
                  onChange={(e) => setBatteryForm({ ...batteryForm, sohPct: e.target.value })}
                  className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
                />
                <button
                  onClick={async () => {
                    if (!batteryForm.vehiclePlate.trim()) return;
                    await researchLabApi.recordBatterySample({
                      vehiclePlate: batteryForm.vehiclePlate,
                      chemistry: batteryForm.chemistry,
                      packCapacityKwh: Number(batteryForm.packCapacityKwh),
                      socPct: Number(batteryForm.socPct),
                      sohPct: Number(batteryForm.sohPct),
                      ambientTempC: Number(batteryForm.ambientTempC),
                      packTempC: Number(batteryForm.packTempC),
                      chargeCRate: Number(batteryForm.chargeCRate),
                      cycleCount: Number(batteryForm.cycleCount),
                      acLoadKw: Number(batteryForm.acLoadKw),
                      vibrationG: Number(batteryForm.vibrationG),
                    });
                    setBatteryForm({ ...batteryForm, vehiclePlate: '' });
                    setBanner({ type: 'success', text: 'Recorded EV BMS thermal sample and computed 1/3/5-year SoH projection.' });
                    loadActiveTab();
                  }}
                  className="px-4 py-1.5 rounded-xl bg-purple-700 text-white text-xs font-bold hover:bg-purple-800"
                >
                  Log BMS Sample
                </button>
              </div>

              {battery.samples.length > 0 && (
                <div className="pt-3 border-t border-gray-100 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="text-gray-500 uppercase">
                      <tr>
                        <th className="py-2">Vehicle</th>
                        <th className="py-2">Chemistry</th>
                        <th className="py-2 text-right">Ambient / Pack °C</th>
                        <th className="py-2 text-right">Current SoH</th>
                        <th className="py-2 text-right">1-Yr / 3-Yr / 5-Yr Projected SoH</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {battery.samples.map((s: any) => (
                        <tr key={s.id}>
                          <td className="py-2 font-bold text-gray-900">{s.vehiclePlate}</td>
                          <td className="py-2 font-semibold">{s.chemistry} ({s.packCapacityKwh} kWh)</td>
                          <td className="py-2 text-right">{s.ambientTempC}°C / {s.packTempC}°C</td>
                          <td className="py-2 text-right font-bold">{s.sohPct}%</td>
                          <td className="py-2 text-right font-mono text-purple-800">
                            {s.projectedSoH1Yr}% → {s.projectedSoH3Yr}% → {s.projectedSoH5Yr}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
};

export default ResearchLabPage;
