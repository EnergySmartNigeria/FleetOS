import React, { useEffect, useState, useCallback } from 'react';
import { Cpu, Droplets, Thermometer, Building2, FlaskConical, RefreshCw, Sparkles, Globe, Mail, Plus, ExternalLink, Check, Bookmark, X, Database } from 'lucide-react';
import { apiService } from '../../services/api';
import { useAuth } from '../../hooks/useAuth';
import NationalDatasetsPanel from '../dashboard/NationalDatasetsPanel';

type AdminLabTab = 'kalman' | 'purity' | 'battery' | 'industry' | 'experiments' | 'innovation' | 'datasets';

const ResearchEngineeringLabPage: React.FC = () => {
  const { user } = useAuth();
  const [activeTab, setActiveTab] = useState<AdminLabTab>(() => {
    try {
      const saved = sessionStorage.getItem('esn_admin_lab_tab') as AdminLabTab | null;
      if (saved && ['kalman', 'purity', 'battery', 'industry', 'experiments', 'innovation', 'datasets'].includes(saved)) {
        sessionStorage.removeItem('esn_admin_lab_tab');
        return saved;
      }
    } catch {
      // ignore
    }
    return 'kalman';
  });
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [kalman, setKalman] = useState<any>(null);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');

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

  const [industryData, setIndustryData] = useState<any>(null);
  const [experiments, setExperiments] = useState<any>(null);
  const [expVariancePct, setExpVariancePct] = useState(15);
  const [expPriceShiftPct, setExpPriceShiftPct] = useState(20);

  // Innovation Radar state
  const [radar, setRadar] = useState<any>(null);
  const [nationalDatasets, setNationalDatasets] = useState<any>(null);
  const [radarFilter, setRadarFilter] = useState<'ALL' | 'NEW' | 'BUILD_NEXT' | 'SAVED' | 'DISMISSED'>('ALL');
  const [scanningTrends, setScanningTrends] = useState(false);
  const [briefEmail, setBriefEmail] = useState<string>(() => (user as any)?.email || 'uche@energysmartng.com');
  const [sendingBrief, setSendingBrief] = useState(false);
  const [showIdeaForm, setShowIdeaForm] = useState(false);
  const [ideaForm, setIdeaForm] = useState({
    title: '',
    category: 'Executive Idea',
    targetModule: 'FleetOS Core',
    summary: '',
    fleetosImpact: '',
    sourceUrl: '',
  });

  const adminFirstName = (user as any)?.firstName || (user as any)?.name || 'Uche';

  const loadTab = useCallback(async () => {
    setLoading(true);
    try {
      if (activeTab === 'kalman') {
        setKalman(await apiService.getAdminEdgeKalman(selectedVehicleId || undefined));
      } else if (activeTab === 'purity') {
        setPurity(await apiService.getAdminFuelPurity());
      } else if (activeTab === 'battery') {
        setBattery(await apiService.getAdminTropicalBattery());
      } else if (activeTab === 'industry') {
        setIndustryData(await apiService.getAdminIndustryIntelligence());
      } else if (activeTab === 'experiments') {
        setExperiments(await apiService.getAdminAutomatedExperiments(expVariancePct, expPriceShiftPct));
      } else if (activeTab === 'innovation') {
        setRadar(await apiService.getAdminInnovationRadar(adminFirstName));
      } else if (activeTab === 'datasets') {
        setNationalDatasets(await apiService.getAdminNationalDatasets());
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to load ESN R&E Lab data.' });
    } finally {
      setLoading(false);
    }
  }, [activeTab, selectedVehicleId, expVariancePct, expPriceShiftPct, adminFirstName]);

  useEffect(() => {
    loadTab();
  }, [loadTab]);

  const card: React.CSSProperties = {
    background: '#ffffff',
    border: '1px solid #e5e7eb',
    borderRadius: 14,
    padding: 18,
    boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
  };

  const input: React.CSSProperties = {
    width: '100%',
    padding: '8px 10px',
    borderRadius: 8,
    border: '1px solid #d1d5db',
    fontSize: 12,
    boxSizing: 'border-box',
  };

  return (
    <div style={{ padding: '20px 24px', maxWidth: 1280, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', color: '#ea580c', marginBottom: 4 }}>
            ESN-Admin · Physical R&amp;E Lab &amp; National Data Bureau
          </div>
          <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: '#111827' }}>ESN Research &amp; Engineering Lab</h1>
          <p style={{ margin: '4px 0 0', fontSize: 13, color: '#6b7280' }}>
            Cross-fleet Kalman edge signal processing, Nigeria Filling Station Purity Index, 35–45°C Tropical EV Battery study &amp; Client Industry Intelligence.
          </p>
        </div>
        <button
          onClick={loadTab}
          disabled={loading}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 8, border: '1px solid #e5e7eb', background: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
        >
          <RefreshCw size={14} /> {loading ? 'Refreshing...' : 'Refresh Lab'}
        </button>
      </div>

      {banner && (
        <div style={{ padding: '10px 14px', borderRadius: 8, fontSize: 12, fontWeight: 600, background: banner.type === 'success' ? '#ecfdf5' : '#fef2f2', color: banner.type === 'success' ? '#065f46' : '#991b1b', border: `1px solid ${banner.type === 'success' ? '#a7f3d0' : '#fecaca'}`, display: 'flex', justifyContent: 'space-between' }}>
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)} style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontWeight: 700 }}>✕</button>
        </div>
      )}

      {/* Clean Underline Tabs (No Pills) */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 22, borderBottom: '1px solid #e5e7eb' }}>
        {[
          { id: 'kalman' as const, label: 'Edge & Kalman Slosh Lab', icon: Cpu },
          { id: 'purity' as const, label: 'Fuel Purity & Adulteration Index', icon: Droplets },
          { id: 'battery' as const, label: 'Tropical EV Battery (35–45°C)', icon: Thermometer },
          { id: 'industry' as const, label: 'Industry & Service-Tier Index', icon: Building2 },
          { id: 'experiments' as const, label: 'Silent Experiments', icon: FlaskConical },
          { id: 'innovation' as const, label: 'Innovation Radar', icon: Sparkles },
          { id: 'datasets' as const, label: 'National Datasets (6)', icon: Database },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setActiveTab(t.id)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '0 0 11px 0',
                border: 'none',
                borderBottom: active ? '2px solid #ea580c' : '2px solid transparent',
                marginBottom: -1,
                background: 'transparent',
                color: active ? '#ea580c' : '#6b7280',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Icon size={14} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: EDGE & KALMAN SLOSH LAB */}
      {activeTab === 'kalman' && kalman && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ ...card, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#111827' }}>1D Kalman Tank-Slosh Filter &amp; Voltage-Surge Hardening</div>
              <div style={{ fontSize: 12, color: '#6b7280' }}>{kalman.sourceLabel}</div>
            </div>
            <select
              value={selectedVehicleId}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
              style={{ ...input, width: 240 }}
            >
              <option value="">Auto-select IoT Vehicle (All Fleets)</option>
              {(kalman.vehicles || []).map((v: any) => (
                <option key={v.id} value={v.id}>{v.plateNumber} {v.hasImei ? '(IoT)' : '(Virtual)'}</option>
              ))}
            </select>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
            <div style={{ ...card, background: '#ecfdf5', borderColor: '#a7f3d0' }}>
              <div style={{ fontSize: 11, color: '#047857', fontWeight: 700 }}>Slosh Noise Reduction</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: '#064e3b', marginTop: 4 }}>{kalman.noiseReductionPct}%</div>
              <div style={{ fontSize: 11, color: '#047857' }}>{kalman.rawNoiseStdDevPct}% → {kalman.kalmanNoiseStdDevPct}%</div>
            </div>
            <div style={card}><div style={{ fontSize: 11, color: '#6b7280' }}>Slosh Spikes Rejected</div><div style={{ fontSize: 24, fontWeight: 800, color: '#ea580c', marginTop: 4 }}>{kalman.sloshSpikesRejected}</div></div>
            <div style={card}><div style={{ fontSize: 11, color: '#6b7280' }}>Offline Buffer Recoveries</div><div style={{ fontSize: 24, fontWeight: 800, color: '#1d4ed8', marginTop: 4 }}>{kalman.offlineBufferRecoveries}</div></div>
            <div style={card}><div style={{ fontSize: 11, color: '#6b7280' }}>Voltage Surges (&gt;15.2V)</div><div style={{ fontSize: 24, fontWeight: 800, color: '#dc2626', marginTop: 4 }}>{kalman.voltageSurgeEvents}</div></div>
            <div style={card}><div style={{ fontSize: 11, color: '#6b7280' }}>Brownouts (&lt;11.4V)</div><div style={{ fontSize: 24, fontWeight: 800, color: '#d97706', marginTop: 4 }}>{kalman.voltageBrownoutEvents}</div></div>
          </div>

          <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
            <div style={{ overflowX: 'auto', maxHeight: 380 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: '#6b7280' }}>
                    <th style={{ padding: '10px 14px' }}>Timestamp</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right' }}>Raw Probe %</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right' }}>Kalman Ground Truth %</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right' }}>Speed</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right' }}>Voltage</th>
                    <th style={{ padding: '10px 14px' }}>Edge Event</th>
                  </tr>
                </thead>
                <tbody>
                  {(kalman.series || []).slice(-25).reverse().map((r: any, i: number) => (
                    <tr key={i} style={{ borderBottom: '1px solid #f3f4f6', background: r.sloshRejected ? '#fff7ed' : '#fff' }}>
                      <td style={{ padding: '8px 14px', fontFamily: 'monospace' }}>{new Date(r.timestamp).toLocaleTimeString()}</td>
                      <td style={{ padding: '8px 14px', textAlign: 'right', color: '#6b7280' }}>{r.rawFuelPct}%</td>
                      <td style={{ padding: '8px 14px', textAlign: 'right', fontWeight: 700, color: '#047857' }}>{r.kalmanFuelPct}%</td>
                      <td style={{ padding: '8px 14px', textAlign: 'right' }}>{r.speedKmh} km/h</td>
                      <td style={{ padding: '8px 14px', textAlign: 'right', fontFamily: 'monospace' }}>{r.voltageV != null ? `${r.voltageV}V` : '—'}</td>
                      <td style={{ padding: '8px 14px' }}>
                        {r.sloshRejected && <span style={{ color: '#c2410c', fontWeight: 700, fontSize: 11, marginRight: 8 }}>Slosh Rejected</span>}
                        {r.voltageAnomaly !== 'NONE' && <span style={{ color: '#dc2626', fontWeight: 700, fontSize: 11, marginRight: 8 }}>{r.voltageAnomaly}</span>}
                        {r.offlineGapMinutes > 0 && <span style={{ color: '#1d4ed8', fontWeight: 700, fontSize: 11 }}>Offline Re-sync ({r.offlineGapMinutes}m)</span>}
                        {!r.sloshRejected && r.voltageAnomaly === 'NONE' && r.offlineGapMinutes === 0 && <span style={{ color: '#9ca3af' }}>Clean</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FUEL PURITY INDEX */}
      {activeTab === 'purity' && purity && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={card}>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#111827', marginBottom: 10 }}>Log ESN HQ Inline Dielectric / Optical Fuel Quality Sample</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
              <input placeholder="Filling Station Name *" value={purityForm.stationName} onChange={(e) => setPurityForm({ ...purityForm, stationName: e.target.value })} style={input} />
              <input placeholder="State (e.g. Lagos)" value={purityForm.state} onChange={(e) => setPurityForm({ ...purityForm, state: e.target.value })} style={input} />
              <select value={purityForm.fuelType} onChange={(e) => setPurityForm({ ...purityForm, fuelType: e.target.value as any })} style={input}>
                <option value="PMS">PMS (Petrol)</option>
                <option value="AGO">AGO (Diesel)</option>
              </select>
              <input type="number" step="0.01" placeholder="Dielectric (2.0–2.4)" value={purityForm.dielectricConstant} onChange={(e) => setPurityForm({ ...purityForm, dielectricConstant: e.target.value })} style={input} />
              <input type="number" placeholder="Water Content (ppm)" value={purityForm.waterContentPpm} onChange={(e) => setPurityForm({ ...purityForm, waterContentPpm: e.target.value })} style={input} />
              <input type="number" step="0.1" placeholder="Implied km/L" value={purityForm.impliedKmPerL} onChange={(e) => setPurityForm({ ...purityForm, impliedKmPerL: e.target.value })} style={input} />
              <input type="number" step="0.1" placeholder="Baseline km/L" value={purityForm.baselineKmPerL} onChange={(e) => setPurityForm({ ...purityForm, baselineKmPerL: e.target.value })} style={input} />
              <button
                onClick={async () => {
                  if (!purityForm.stationName.trim()) return;
                  await apiService.recordAdminFuelQuality({
                    ...purityForm,
                    dielectricConstant: Number(purityForm.dielectricConstant),
                    waterContentPpm: Number(purityForm.waterContentPpm),
                    impliedKmPerL: Number(purityForm.impliedKmPerL),
                    baselineKmPerL: Number(purityForm.baselineKmPerL),
                  });
                  setPurityForm({ ...purityForm, stationName: '' });
                  setBanner({ type: 'success', text: 'Recorded ESN HQ fuel purity sample and updated Nigeria Station Purity Index.' });
                  loadTab();
                }}
                style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#ea580c', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
              >
                Record &amp; Score
              </button>
            </div>
          </div>

          <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 700 }}>
              <span>National Nigeria Filling Station Purity Index</span>
              <span style={{ color: '#6b7280', fontWeight: 500 }}>{purity.summary.totalSamplesLogged} samples nationwide</span>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: '#6b7280' }}>
                  <th style={{ padding: '10px 14px' }}>Station</th>
                  <th style={{ padding: '10px 14px' }}>State / Fuel</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Samples</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Purity Score</th>
                  <th style={{ padding: '10px 14px' }}>Grade</th>
                  <th style={{ padding: '10px 14px' }}>Adulteration Risk</th>
                </tr>
              </thead>
              <tbody>
                {(purity.index.length > 0 ? purity.index : purity.referenceDirectory).map((row: any, idx: number) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '9px 14px', fontWeight: 700 }}>{row.stationName}</td>
                    <td style={{ padding: '9px 14px', color: '#4b5563' }}>{row.state} · {row.fuelType}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right' }}>{row.samples}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 700 }}>{row.purityScore != null ? `${row.purityScore}/100` : '—'}</td>
                    <td style={{ padding: '9px 14px', fontWeight: 800, color: '#047857' }}>{row.grade}</td>
                    <td style={{ padding: '9px 14px' }}>{row.adulterationRisk}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: TROPICAL EV BATTERY STUDY */}
      {activeTab === 'battery' && battery && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ ...card, background: '#f5f3ff', borderColor: '#ddd6fe', fontSize: 12, color: '#4c1d95', fontWeight: 600 }}>
            <strong>Empirical Tropical Finding:</strong> {battery.summary.recommendedChemistry}
          </div>
          <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid #e5e7eb', fontSize: 13, fontWeight: 700 }}>
              Arrhenius Tropical Degradation Model (25°C – 45°C Nigerian Duty Cycle, 0.7C + A/C Load)
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: '#6b7280' }}>
                  <th style={{ padding: '10px 14px' }}>Ambient Temp</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>LFP Annual Fade</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>NMC Annual Fade</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>LFP 5-Yr Retained SoH</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>NMC 5-Yr Retained SoH</th>
                </tr>
              </thead>
              <tbody>
                {battery.thermalCurve.map((pt: any) => (
                  <tr key={pt.ambientTempC} style={{ borderBottom: '1px solid #f3f4f6', background: pt.ambientTempC >= 35 ? '#fffbeb' : '#fff' }}>
                    <td style={{ padding: '9px 14px', fontWeight: 700 }}>{pt.ambientTempC}°C</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', color: '#047857', fontWeight: 700 }}>-{pt.lfpAnnualFadePct}%/yr</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', color: '#dc2626', fontWeight: 700 }}>-{pt.nmcAnnualFadePct}%/yr</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 800, color: '#065f46' }}>{pt.lfpSoH5Yr}%</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 800, color: '#991b1b' }}>{pt.nmcSoH5Yr}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={card}>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>Record National EV BMS Thermal &amp; SoH Sample</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
              <input placeholder="EV Plate *" value={batteryForm.vehiclePlate} onChange={(e) => setBatteryForm({ ...batteryForm, vehiclePlate: e.target.value })} style={input} />
              <select value={batteryForm.chemistry} onChange={(e) => setBatteryForm({ ...batteryForm, chemistry: e.target.value as any })} style={input}>
                <option value="LFP">LFP Chemistry</option>
                <option value="NMC">NMC Chemistry</option>
              </select>
              <input type="number" placeholder="Ambient °C" value={batteryForm.ambientTempC} onChange={(e) => setBatteryForm({ ...batteryForm, ambientTempC: e.target.value })} style={input} />
              <input type="number" step="0.1" placeholder="Current SoH %" value={batteryForm.sohPct} onChange={(e) => setBatteryForm({ ...batteryForm, sohPct: e.target.value })} style={input} />
              <button
                onClick={async () => {
                  if (!batteryForm.vehiclePlate.trim()) return;
                  await apiService.recordAdminBatterySample({
                    ...batteryForm,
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
                  setBanner({ type: 'success', text: 'Recorded EV BMS sample and projected 1/3/5-year SoH.' });
                  loadTab();
                }}
                style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#6d28d9', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
              >
                Log BMS Sample
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: INDUSTRY & SERVICE-TIER INTELLIGENCE */}
      {activeTab === 'industry' && industryData && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
            <div style={card}><div style={{ fontSize: 11, color: '#6b7280' }}>Total Onboarded Clients</div><div style={{ fontSize: 24, fontWeight: 800, marginTop: 4 }}>{industryData.summary.totalClients}</div></div>
            <div style={card}><div style={{ fontSize: 11, color: '#ea580c', fontWeight: 700 }}>Cards + IoT (FleetOS Full)</div><div style={{ fontSize: 24, fontWeight: 800, color: '#9a3412', marginTop: 4 }}>{industryData.summary.cardsAndIotClients}</div></div>
            <div style={card}><div style={{ fontSize: 11, color: '#2563eb', fontWeight: 700 }}>Fuel Cards Only</div><div style={{ fontSize: 24, fontWeight: 800, color: '#1e3a8a', marginTop: 4 }}>{industryData.summary.cardsOnlyClients}</div></div>
            <div style={card}><div style={{ fontSize: 11, color: '#0f766e', fontWeight: 700 }}>IoT Only (FleetOS Lite)</div><div style={{ fontSize: 24, fontWeight: 800, color: '#134e4a', marginTop: 4 }}>{industryData.summary.iotOnlyClients}</div></div>
          </div>

          <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid #e5e7eb', fontSize: 13, fontWeight: 700 }}>
              Demand Segmentation: Client Industry × ESN Product Tier
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: '#6b7280' }}>
                  <th style={{ padding: '10px 14px' }}>Client Industry</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Total Clients</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Cards Only</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Cards + IoT</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>IoT Only (Lite)</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Fleet Vehicles (IoT)</th>
                </tr>
              </thead>
              <tbody>
                {industryData.industries.map((row: any) => (
                  <tr key={row.industry} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '9px 14px', fontWeight: 700, color: '#111827' }}>{row.industry}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 700 }}>{row.totalClients}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right' }}>{row.cardsOnly}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', color: '#ea580c', fontWeight: 700 }}>{row.cardsAndIot}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', color: '#0f766e', fontWeight: 700 }}>{row.iotOnly}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right' }}>{row.totalVehicles} ({row.iotVehicles} IoT)</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: SILENT AUTOMATED EXPERIMENTS (ADMIN HQ ONLY) */}
      {activeTab === 'experiments' && experiments && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Controls bar */}
          <div style={{ ...card, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#111827' }}>Silent Shadow Experiments (Zero Client Impact)</div>
              <div style={{ fontSize: 12, color: '#6b7280' }}>
                Runs quietly against live FleetOS telemetry &amp; transactions. Last run: {new Date(experiments.ranAt).toLocaleString()}
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'flex', alignItems: 'center', gap: 6 }}>
                Fraud Variance %:
                <select
                  value={expVariancePct}
                  onChange={(e) => setExpVariancePct(Number(e.target.value))}
                  style={{ ...input, width: 82 }}
                >
                  {[10, 15, 20, 25, 30].map((v) => (
                    <option key={v} value={v}>{v}%</option>
                  ))}
                </select>
              </label>
              <label style={{ fontSize: 12, fontWeight: 600, color: '#374151', display: 'flex', alignItems: 'center', gap: 6 }}>
                Fuel Price Shift:
                <select
                  value={expPriceShiftPct}
                  onChange={(e) => setExpPriceShiftPct(Number(e.target.value))}
                  style={{ ...input, width: 92 }}
                >
                  {[-10, 0, 10, 20, 35, 50].map((v) => (
                    <option key={v} value={v}>{v >= 0 ? `+${v}%` : `${v}%`}</option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          {/* 1. Telemetry & Model-Drift Audit */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
            <div style={card}>
              <div style={{ fontSize: 11, color: '#6b7280' }}>Telemetry Integrity Score</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: experiments.telemetryAudit.integrityScorePct >= 90 ? '#059669' : '#d97706', marginTop: 4 }}>
                {experiments.telemetryAudit.integrityScorePct}%
              </div>
              <div style={{ fontSize: 11, color: '#6b7280', marginTop: 2 }}>
                {experiments.telemetryAudit.iotVehiclesScanned} IoT assets · {experiments.telemetryAudit.telemetryPacketsScanned} packets
              </div>
            </div>
            <div style={card}>
              <div style={{ fontSize: 11, color: '#6b7280' }}>Silent / Stale Trackers (&gt;72h)</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: '#111827', marginTop: 4 }}>{experiments.telemetryAudit.staleTrackerCount}</div>
            </div>
            <div style={card}>
              <div style={{ fontSize: 11, color: '#6b7280' }}>GPS Speed Spikes (&gt;180 km/h)</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: experiments.telemetryAudit.speedSpikeCount > 0 ? '#dc2626' : '#059669', marginTop: 4 }}>
                {experiments.telemetryAudit.speedSpikeCount}
              </div>
            </div>
            <div style={card}>
              <div style={{ fontSize: 11, color: '#6b7280' }}>Voltage / Stationary Drift</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: '#111827', marginTop: 4 }}>
                {experiments.telemetryAudit.voltageAnomalyCount} / {experiments.telemetryAudit.stationaryDriftCount}
              </div>
            </div>
          </div>

          {experiments.telemetryAudit.findings.length > 0 && (
            <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
              <div style={{ padding: '12px 16px', borderBottom: '1px solid #e5e7eb', fontSize: 13, fontWeight: 700 }}>
                1. Telemetry &amp; Model-Drift Audit Findings (Last 7 Days)
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: '#6b7280' }}>
                    <th style={{ padding: '10px 14px' }}>Asset / Plate</th>
                    <th style={{ padding: '10px 14px' }}>Issue</th>
                    <th style={{ padding: '10px 14px' }}>Detail</th>
                    <th style={{ padding: '10px 14px' }}>Severity</th>
                  </tr>
                </thead>
                <tbody>
                  {experiments.telemetryAudit.findings.map((f: any, i: number) => (
                    <tr key={`${f.plate}-${i}`} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '9px 14px', fontWeight: 700, color: '#111827' }}>{f.plate}</td>
                      <td style={{ padding: '9px 14px', fontWeight: 600 }}>{f.issue}</td>
                      <td style={{ padding: '9px 14px', color: '#4b5563' }}>{f.detail}</td>
                      <td style={{ padding: '9px 14px', fontWeight: 700, color: f.severity === 'HIGH' ? '#dc2626' : f.severity === 'MEDIUM' ? '#d97706' : '#6b7280' }}>
                        {f.severity}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 2. Fraud Threshold Shadow Backtester */}
          <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>2. Fraud Threshold Shadow Backtester (90-Day Replay)</span>
              <span style={{ fontSize: 12, color: '#6b7280' }}>
                {experiments.fraudBacktest.transactionsReplayed} fuel debits · Avg Ticket ₦{Number(experiments.fraudBacktest.avgFuelTicketNgn || 0).toLocaleString()}
              </span>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: '#6b7280' }}>
                  <th style={{ padding: '10px 14px' }}>Variance Threshold</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Shadow-Flagged Tx</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Flag Rate</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Excess Exposure (₦)</th>
                  <th style={{ padding: '10px 14px' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {experiments.fraudBacktest.sweepResults.map((row: any) => (
                  <tr key={row.varianceThresholdPct} style={{ borderBottom: '1px solid #f3f4f6', background: row.isSelected ? '#fff7ed' : 'transparent' }}>
                    <td style={{ padding: '9px 14px', fontWeight: 700, color: '#111827' }}>+{row.varianceThresholdPct}% above avg ticket</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 700 }}>{row.flaggedCount}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right' }}>{row.flagRatePct}%</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 700, color: '#ea580c' }}>₦{Number(row.estimatedExposureNgn || 0).toLocaleString()}</td>
                    <td style={{ padding: '9px 14px', fontWeight: 700, color: row.isSelected ? '#ea580c' : '#6b7280' }}>
                      {row.isSelected ? 'Active Test' : 'Reference'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* 3. EV / CNG Macro Price-Sensitivity Simulator */}
          <div style={{ ...card, padding: 0, overflow: 'hidden' }}>
            <div style={{ padding: '12px 16px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
              <span style={{ fontSize: 13, fontWeight: 700 }}>3. EV &amp; CNG Macro Price-Sensitivity Simulator</span>
              <span style={{ fontSize: 12, color: '#6b7280' }}>
                {experiments.macroSensitivity.fleetSize} vehicles · Base Monthly Spend ₦{Number(experiments.macroSensitivity.baseMonthlySpendNgn || 0).toLocaleString()}
              </span>
            </div>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: '#6b7280' }}>
                  <th style={{ padding: '10px 14px' }}>Nigerian Macro Scenario</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>Projected Fuel / Mo</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>EV Annual Savings</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>EV Payback</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>CNG Annual Savings</th>
                  <th style={{ padding: '10px 14px', textAlign: 'right' }}>CNG Payback</th>
                </tr>
              </thead>
              <tbody>
                {experiments.macroSensitivity.scenarios.map((s: any) => (
                  <tr key={s.scenario} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '9px 14px', fontWeight: 700, color: '#111827' }}>{s.scenario}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right' }}>₦{Number(s.projectedMonthlyFuelNgn || 0).toLocaleString()}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 700, color: '#059669' }}>₦{Number(s.evAnnualSavingsNgn || 0).toLocaleString()}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 700 }}>{s.evPaybackMonths} mo</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 700, color: '#0f766e' }}>₦{Number(s.cngAnnualSavingsNgn || 0).toLocaleString()}</td>
                    <td style={{ padding: '9px 14px', textAlign: 'right', fontWeight: 700 }}>{s.cngPaybackMonths} mo</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 6: FLEETOS INNOVATION & BREAKTHROUGH RADAR */}
      {activeTab === 'innovation' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Personalized Executive Drop-In Header */}
          <div
            style={{
              background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
              border: '1px solid #334155',
              borderRadius: 12,
              padding: '20px 22px',
              color: '#f8fafc',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
              <div style={{ maxWidth: 740 }}>
                <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#fb923c', marginBottom: 6 }}>
                  <Sparkles size={13} /> ESN R&amp;E Intelligence · {radar?.editionWeek || 'Live Edition'}
                </div>
                <h2 style={{ margin: '0 0 6px 0', fontSize: 19, fontWeight: 800, color: '#ffffff', lineHeight: 1.35 }}>
                  Fleet Innovation &amp; Breakthrough Drop-In
                </h2>
                <p style={{ margin: 0, fontSize: 12.5, color: '#cbd5e1', lineHeight: 1.5 }}>
                  Curated fleet management trends, breakthroughs &amp; actionable ideas that can impact or upgrade FleetOS — scanning global telematics, EV/CNG, predictive maintenance, and mobility feeds every Monday (and on-demand).
                </p>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  onClick={async () => {
                    setScanningTrends(true);
                    setBanner(null);
                    try {
                      const res = await apiService.scanAdminInnovationRadar();
                      setBanner({
                        type: 'success',
                        text: `Live web scan complete: ${res.addedCount} new breakthrough(s) added from ${res.scannedFeeds} industry feed(s).`,
                      });
                      await loadTab();
                    } catch (err: any) {
                      setBanner({ type: 'error', text: err?.message || 'Live web scan failed.' });
                    } finally {
                      setScanningTrends(false);
                    }
                  }}
                  disabled={scanningTrends}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '8px 14px',
                    borderRadius: 8,
                    border: 'none',
                    background: '#ea580c',
                    color: '#ffffff',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: scanningTrends ? 'not-allowed' : 'pointer',
                    opacity: scanningTrends ? 0.7 : 1,
                  }}
                >
                  <Globe size={14} /> {scanningTrends ? 'Scanning Live Feeds...' : 'Scan Live Web Trends'}
                </button>
                <button
                  onClick={() => setShowIdeaForm((v) => !v)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 6,
                    padding: '8px 14px',
                    borderRadius: 8,
                    border: '1px solid #475569',
                    background: 'rgba(255,255,255,0.08)',
                    color: '#f8fafc',
                    fontSize: 12,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <Plus size={14} /> Log Custom Idea
                </button>
              </div>
            </div>

            {/* Email This Brief Bar */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 10,
                paddingTop: 12,
                borderTop: '1px solid rgba(148,163,184,0.2)',
              }}
            >
              <span style={{ fontSize: 12, color: '#cbd5e1', fontWeight: 600 }}>
                Send this brief to email:
              </span>
              <input
                type="email"
                value={briefEmail}
                onChange={(e) => setBriefEmail(e.target.value)}
                placeholder="uche@energysmartng.com"
                style={{
                  padding: '6px 10px',
                  borderRadius: 7,
                  border: '1px solid #475569',
                  background: '#0f172a',
                  color: '#f8fafc',
                  fontSize: 12,
                  minWidth: 230,
                }}
              />
              <button
                onClick={async () => {
                  if (!briefEmail.trim()) return;
                  setSendingBrief(true);
                  setBanner(null);
                  try {
                    const res = await apiService.emailAdminInnovationBrief({
                      email: briefEmail.trim(),
                      name: adminFirstName,
                    });
                    setBanner({
                      type: 'success',
                      text: `Innovation brief (${res.itemCount} breakthroughs) emailed to ${res.to}.`,
                    });
                  } catch (err: any) {
                    setBanner({ type: 'error', text: err?.message || 'Could not send email brief.' });
                  } finally {
                    setSendingBrief(false);
                  }
                }}
                disabled={sendingBrief || !briefEmail.trim()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  padding: '7px 12px',
                  borderRadius: 7,
                  border: '1px solid #fb923c',
                  background: 'rgba(234,88,12,0.16)',
                  color: '#fed7aa',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: sendingBrief ? 'not-allowed' : 'pointer',
                }}
              >
                <Mail size={13} /> {sendingBrief ? 'Sending...' : 'Email Me This Brief'}
              </button>
            </div>
          </div>

          {/* Optional Custom Executive Idea Form */}
          {showIdeaForm && (
            <div style={{ ...card, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 12 }}>
              <div style={{ gridColumn: '1 / -1', fontSize: 13, fontWeight: 700, color: '#111827' }}>
                Log a New FleetOS Innovation Idea
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 4 }}>Idea / Trend Title</label>
                <input
                  style={input}
                  value={ideaForm.title}
                  onChange={(e) => setIdeaForm({ ...ideaForm, title: e.target.value })}
                  placeholder="e.g. Tire Pressure Monitoring (TPMS) Telemetry Alerts"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 4 }}>Target FleetOS Module</label>
                <input
                  style={input}
                  value={ideaForm.targetModule}
                  onChange={(e) => setIdeaForm({ ...ideaForm, targetModule: e.target.value })}
                  placeholder="e.g. Maintenance & Vehicle Health"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 4 }}>Source Link (optional)</label>
                <input
                  style={input}
                  value={ideaForm.sourceUrl}
                  onChange={(e) => setIdeaForm({ ...ideaForm, sourceUrl: e.target.value })}
                  placeholder="https://..."
                />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 4 }}>What is the trend / breakthrough?</label>
                <textarea
                  rows={2}
                  style={input}
                  value={ideaForm.summary}
                  onChange={(e) => setIdeaForm({ ...ideaForm, summary: e.target.value })}
                  placeholder="Brief summary of the innovation..."
                />
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ display: 'block', fontSize: 11, fontWeight: 600, color: '#6b7280', marginBottom: 4 }}>How can this improve FleetOS?</label>
                <textarea
                  rows={2}
                  style={input}
                  value={ideaForm.fleetosImpact}
                  onChange={(e) => setIdeaForm({ ...ideaForm, fleetosImpact: e.target.value })}
                  placeholder="Concrete value for ESN clients..."
                />
              </div>
              <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
                <button
                  onClick={async () => {
                    if (!ideaForm.title.trim() || !ideaForm.summary.trim() || !ideaForm.fleetosImpact.trim()) {
                      setBanner({ type: 'error', text: 'Please enter a title, summary, and FleetOS impact.' });
                      return;
                    }
                    try {
                      await apiService.addAdminInnovationIdea(ideaForm);
                      setIdeaForm({ title: '', category: 'Executive Idea', targetModule: 'FleetOS Core', summary: '', fleetosImpact: '', sourceUrl: '' });
                      setShowIdeaForm(false);
                      setBanner({ type: 'success', text: 'Custom idea logged and marked Build Next.' });
                      await loadTab();
                    } catch (err: any) {
                      setBanner({ type: 'error', text: err?.message || 'Failed to save idea.' });
                    }
                  }}
                  style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#ea580c', color: '#fff', fontSize: 12, fontWeight: 700, cursor: 'pointer' }}
                >
                  Save to Innovation Radar
                </button>
                <button
                  onClick={() => setShowIdeaForm(false)}
                  style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #d1d5db', background: '#fff', color: '#374151', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Filter Strip (Clean flat tabs, no pills) */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 18, borderBottom: '1px solid #e5e7eb' }}>
              {[
                { key: 'ALL' as const, label: `All (${radar?.stats?.total ?? 0})` },
                { key: 'NEW' as const, label: `New (${radar?.stats?.newCount ?? 0})` },
                { key: 'BUILD_NEXT' as const, label: `Build Next (${radar?.stats?.buildNextCount ?? 0})` },
                { key: 'SAVED' as const, label: `Saved (${radar?.stats?.savedCount ?? 0})` },
                { key: 'DISMISSED' as const, label: 'Dismissed' },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => setRadarFilter(f.key)}
                  style={{
                    padding: '6px 0 8px',
                    border: 'none',
                    borderBottom: radarFilter === f.key ? '2px solid #ea580c' : '2px solid transparent',
                    background: 'transparent',
                    fontSize: 12,
                    fontWeight: 700,
                    color: radarFilter === f.key ? '#ea580c' : '#6b7280',
                    cursor: 'pointer',
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div style={{ fontSize: 12, color: '#6b7280' }}>
              {radar?.stats?.liveWebCount ?? 0} live web trend(s) · Auto-scans every Monday 08:00 WAT
            </div>
          </div>

          {/* Breakthrough Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 14 }}>
            {(radar?.items || [])
              .filter((item: any) => (radarFilter === 'ALL' ? item.status !== 'DISMISSED' : item.status === radarFilter))
              .map((item: any) => (
                <div key={item.id} style={{ ...card, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: '#ea580c', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        {item.category} · {item.targetModule}
                      </span>
                      <span style={{ fontSize: 11, fontWeight: 800, color: item.impactScore >= 90 ? '#059669' : '#2563eb' }}>
                        Impact {item.impactScore}/100
                      </span>
                    </div>

                    <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#111827', lineHeight: 1.35 }}>
                      {item.title}
                    </h3>

                    <p style={{ margin: 0, fontSize: 12.5, color: '#4b5563', lineHeight: 1.55 }}>
                      {item.summary}
                    </p>

                    <div
                      style={{
                        background: '#fff7ed',
                        border: '1px solid #fed7aa',
                        borderRadius: 8,
                        padding: '10px 12px',
                        fontSize: 12,
                        color: '#9a3412',
                        lineHeight: 1.5,
                      }}
                    >
                      <strong>How this upgrades FleetOS:</strong> {item.fleetosImpact}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8, paddingTop: 10, borderTop: '1px solid #f3f4f6' }}>
                    <div style={{ fontSize: 11, color: '#6b7280', display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span>{item.sourceName}</span>
                      {item.sourceUrl && (
                        <a
                          href={item.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#ea580c', fontWeight: 700, textDecoration: 'none' }}
                        >
                          Source <ExternalLink size={11} />
                        </a>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: 6 }}>
                      <button
                        onClick={async () => {
                          await apiService.updateAdminInnovationStatus(item.id, 'BUILD_NEXT');
                          await loadTab();
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '5px 9px',
                          borderRadius: 6,
                          border: item.status === 'BUILD_NEXT' ? '1px solid #059669' : '1px solid #d1d5db',
                          background: item.status === 'BUILD_NEXT' ? '#ecfdf5' : '#ffffff',
                          color: item.status === 'BUILD_NEXT' ? '#047857' : '#374151',
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <Check size={12} /> Build Next
                      </button>
                      <button
                        onClick={async () => {
                          await apiService.updateAdminInnovationStatus(item.id, 'SAVED');
                          await loadTab();
                        }}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 4,
                          padding: '5px 9px',
                          borderRadius: 6,
                          border: item.status === 'SAVED' ? '1px solid #2563eb' : '1px solid #d1d5db',
                          background: item.status === 'SAVED' ? '#eff6ff' : '#ffffff',
                          color: item.status === 'SAVED' ? '#1d4ed8' : '#374151',
                          fontSize: 11,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        <Bookmark size={12} /> Save
                      </button>
                      <button
                        onClick={async () => {
                          await apiService.updateAdminInnovationStatus(item.id, 'DISMISSED');
                          await loadTab();
                        }}
                        title="Dismiss"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          padding: '5px 7px',
                          borderRadius: 6,
                          border: '1px solid #e5e7eb',
                          background: '#ffffff',
                          color: '#9ca3af',
                          cursor: 'pointer',
                        }}
                      >
                        <X size={12} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* TAB 7: THE 6 NATIONAL DATASETS (AUTO-POPULATED) */}
      {activeTab === 'datasets' && (
        <NationalDatasetsPanel data={nationalDatasets} loading={loading} />
      )}
    </div>
  );
};

export default ResearchEngineeringLabPage;
