import React, { useState } from 'react';
import { Database, Download, Fuel, MapPin, Gauge, ShieldAlert, Wrench, Landmark } from 'lucide-react';

interface NationalDatasetsPanelProps {
  data: any;
  loading: boolean;
}

type DatasetTab = 'all' | '1' | '2' | '3' | '4' | '5' | '6';

const NationalDatasetsPanel: React.FC<NationalDatasetsPanelProps> = ({ data, loading }) => {
  const [selected, setSelected] = useState<DatasetTab>('all');

  const card: React.CSSProperties = {
    background: '#ffffff',
    border: '1px solid #e5e7eb',
    borderRadius: 12,
    padding: 18,
    boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
  };

  const statBox: React.CSSProperties = {
    background: '#f9fafb',
    border: '1px solid #e5e7eb',
    borderRadius: 8,
    padding: '10px 12px',
  };

  const handleExportJson = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `esn-nigeria-fleet-energy-index-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !data) {
    return (
      <div style={{ ...card, textAlign: 'center', padding: 36, color: '#6b7280', fontSize: 13 }}>
        Aggregating live telemetry, ledger, maintenance &amp; fuel pricing datasets across FleetOS &amp; FleetOS Lite...
      </div>
    );
  }

  if (!data?.datasets) {
    return (
      <div style={{ ...card, textAlign: 'center', padding: 36, color: '#6b7280', fontSize: 13 }}>
        No dataset payload loaded yet. Click <strong>Refresh Lab</strong> to populate.
      </div>
    );
  }

  const d1 = data.datasets.energyPricingAndFlow;
  const d2 = data.datasets.stationPerformanceAndIntegrity;
  const d3 = data.datasets.vehicleDutyCycleTelemetry;
  const d4 = data.datasets.driverBehaviorAndSafety;
  const d5 = data.datasets.maintenanceAndFailureCurves;
  const d6 = data.datasets.corporateFinancialAndCredit;

  const show = (n: DatasetTab) => selected === 'all' || selected === n;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
          border: '1px solid #334155',
          borderRadius: 12,
          padding: '18px 22px',
          color: '#f8fafc',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.07em', color: '#fb923c', marginBottom: 4 }}>
            <Database size={13} /> ESN-Admin · National Data Bureau (Auto-Populated Live)
          </div>
          <h2 style={{ margin: '0 0 4px 0', fontSize: 18, fontWeight: 800, color: '#ffffff' }}>
            The 6 Datasets FleetOS &amp; FleetOS Lite Gather
          </h2>
          <p style={{ margin: 0, fontSize: 12, color: '#cbd5e1' }}>
            Live cross-fleet intelligence powering the <strong>Nigeria Commercial Fleet Energy Index</strong> · Updated{' '}
            {data.generatedAt ? new Date(data.generatedAt).toLocaleString() : 'just now'}
          </p>
        </div>
        <button
          onClick={handleExportJson}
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
            cursor: 'pointer',
          }}
        >
          <Download size={14} /> Export All 6 Datasets (JSON)
        </button>
      </div>

      {/* Clean Underline Dataset Selector (No Pills) */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 18, borderBottom: '1px solid #e5e7eb' }}>
        {[
          { key: 'all' as const, label: 'All 6 Datasets' },
          { key: '1' as const, label: '1. Energy Pricing & Flow' },
          { key: '2' as const, label: '2. Station Integrity' },
          { key: '3' as const, label: '3. Vehicle Duty-Cycle' },
          { key: '4' as const, label: '4. Driver Safety' },
          { key: '5' as const, label: '5. Maintenance Curves' },
          { key: '6' as const, label: '6. Corporate Credit' },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setSelected(t.key)}
            style={{
              padding: '6px 0 9px',
              border: 'none',
              borderBottom: selected === t.key ? '2px solid #ea580c' : '2px solid transparent',
              background: 'transparent',
              fontSize: 12,
              fontWeight: 700,
              color: selected === t.key ? '#ea580c' : '#6b7280',
              cursor: 'pointer',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* DATASET 1: Real-Time Energy Pricing & Flow Data */}
      {show('1') && d1 && (
        <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#ea580c', textTransform: 'uppercase' }}>
                <Fuel size={13} /> Dataset 1 of 6
              </div>
              <h3 style={{ margin: '2px 0 2px', fontSize: 15, fontWeight: 800, color: '#111827' }}>{d1.title}</h3>
              <div style={{ fontSize: 12, color: '#6b7280' }}>{d1.subtitle}</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 10 }}>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>States Tracked</div><div style={{ fontSize: 18, fontWeight: 800 }}>{d1.kpis.statesTracked} / 37</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>National Avg PMS</div><div style={{ fontSize: 18, fontWeight: 800, color: '#ea580c' }}>₦{Number(d1.kpis.nationalAvgPmsNgn || 0).toLocaleString()}/L</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>National Avg AGO</div><div style={{ fontSize: 18, fontWeight: 800, color: '#0f766e' }}>₦{Number(d1.kpis.nationalAvgAgoNgn || 0).toLocaleString()}/L</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Total Fuel Flow</div><div style={{ fontSize: 18, fontWeight: 800 }}>₦{Number(d1.kpis.totalFuelSpendNgn || 0).toLocaleString()}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>EV Depot Energy</div><div style={{ fontSize: 18, fontWeight: 800, color: '#2563eb' }}>{d1.kpis.evEnergyKwh} kWh</div></div>
          </div>

          {d1.demandMix?.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 12, color: '#374151', padding: '8px 12px', background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
              <strong>Fleet Energy Demand Mix:</strong>
              {d1.demandMix.map((m: any) => (
                <span key={m.fuelType}><strong>{m.fuelType}:</strong> {m.vehicleCount} vehicle(s)</span>
              ))}
            </div>
          )}

          {d1.statePrices?.length > 0 && (
            <div style={{ maxHeight: 240, overflowY: 'auto', border: '1px solid #e5e7eb', borderRadius: 8 }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: '#6b7280' }}>
                    <th style={{ padding: '8px 12px' }}>State</th>
                    <th style={{ padding: '8px 12px', textAlign: 'right' }}>PMS (₦/L)</th>
                    <th style={{ padding: '8px 12px', textAlign: 'right' }}>AGO / Diesel (₦/L)</th>
                    <th style={{ padding: '8px 12px', textAlign: 'right' }}>DPK (₦/L)</th>
                  </tr>
                </thead>
                <tbody>
                  {d1.statePrices.map((s: any) => (
                    <tr key={s.state} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '7px 12px', fontWeight: 700 }}>{s.state}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right' }}>{s.pmsNgn ? `₦${s.pmsNgn.toLocaleString()}` : '—'}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right' }}>{s.agoNgn ? `₦${s.agoNgn.toLocaleString()}` : '—'}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right' }}>{s.dpkNgn ? `₦${s.dpkNgn.toLocaleString()}` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* DATASET 2: Station-Level Performance & Integrity Data */}
      {show('2') && d2 && (
        <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#ea580c', textTransform: 'uppercase' }}>
              <MapPin size={13} /> Dataset 2 of 6
            </div>
            <h3 style={{ margin: '2px 0 2px', fontSize: 15, fontWeight: 800, color: '#111827' }}>{d2.title}</h3>
            <div style={{ fontSize: 12, color: '#6b7280' }}>{d2.subtitle}</div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 10 }}>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Stations Ranked</div><div style={{ fontSize: 18, fontWeight: 800 }}>{d2.kpis.stationsTracked}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Station Visits</div><div style={{ fontSize: 18, fontWeight: 800 }}>{d2.kpis.totalStationVisits}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Clean Stations</div><div style={{ fontSize: 18, fontWeight: 800, color: '#059669' }}>{d2.kpis.cleanStationsCount}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Fraud-Flagged</div><div style={{ fontSize: 18, fontWeight: 800, color: '#dc2626' }}>{d2.kpis.flaggedStationsCount}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Purity Samples</div><div style={{ fontSize: 18, fontWeight: 800 }}>{d2.kpis.puritySamplesLogged}</div></div>
          </div>

          <div style={{ maxHeight: 240, overflowY: 'auto', border: '1px solid #e5e7eb', borderRadius: 8 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: '#6b7280' }}>
                  <th style={{ padding: '8px 12px' }}>Filling Station / Merchant</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Traffic (Tx)</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Total Spend</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Implied km/L</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Purity</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Fraud Flags</th>
                  <th style={{ padding: '8px 12px' }}>Integrity</th>
                </tr>
              </thead>
              <tbody>
                {(d2.stations || []).length === 0 ? (
                  <tr><td colSpan={7} style={{ padding: 16, textAlign: 'center', color: '#6b7280' }}>No station transactions recorded yet.</td></tr>
                ) : (
                  d2.stations.map((st: any) => (
                    <tr key={st.stationName} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '7px 12px', fontWeight: 700 }}>{st.stationName}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right' }}>{st.txCount}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right' }}>₦{Number(st.totalSpendNgn || 0).toLocaleString()}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right' }}>{st.impliedKmPerL ? `${st.impliedKmPerL} km/L` : '—'}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right', fontWeight: 700 }}>{st.purityScore}/100</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right', color: st.fraudFlags > 0 ? '#dc2626' : '#059669', fontWeight: 700 }}>{st.fraudFlags}</td>
                      <td style={{ padding: '7px 12px', fontWeight: 700, color: st.integrityGrade.startsWith('A') ? '#059669' : st.integrityGrade.startsWith('B') ? '#d97706' : '#dc2626' }}>{st.integrityGrade}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DATASET 3: Vehicle & Duty-Cycle Telemetry */}
      {show('3') && d3 && (
        <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#ea580c', textTransform: 'uppercase' }}>
              <Gauge size={13} /> Dataset 3 of 6
            </div>
            <h3 style={{ margin: '2px 0 2px', fontSize: 15, fontWeight: 800, color: '#111827' }}>{d3.title}</h3>
            <div style={{ fontSize: 12, color: '#6b7280' }}>{d3.subtitle}</div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 10 }}>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Distinct Models</div><div style={{ fontSize: 18, fontWeight: 800 }}>{d3.kpis.distinctModels}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Avg Nigerian Burn</div><div style={{ fontSize: 18, fontWeight: 800, color: '#ea580c' }}>{d3.kpis.nationalAvgLPer100Km} L/100km</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>30d Idling Ratio</div><div style={{ fontSize: 18, fontWeight: 800, color: '#d97706' }}>{d3.kpis.idlingRatioPct}%</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>30d Telemetry Pings</div><div style={{ fontSize: 18, fontWeight: 800 }}>{Number(d3.kpis.telemetryPings30d || 0).toLocaleString()}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Logged Trip Distance</div><div style={{ fontSize: 18, fontWeight: 800 }}>{Number(d3.kpis.totalTripDistanceKm || 0).toLocaleString()} km</div></div>
          </div>

          <div style={{ maxHeight: 240, overflowY: 'auto', border: '1px solid #e5e7eb', borderRadius: 8 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: '#6b7280' }}>
                  <th style={{ padding: '8px 12px' }}>Make &amp; Model</th>
                  <th style={{ padding: '8px 12px' }}>Year</th>
                  <th style={{ padding: '8px 12px' }}>Fuel</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Units</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Avg L/100km</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Implied km/L</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Cumulative Odometer</th>
                </tr>
              </thead>
              <tbody>
                {(d3.models || []).map((m: any, idx: number) => (
                  <tr key={`${m.make}-${m.model}-${m.year}-${idx}`} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '7px 12px', fontWeight: 700 }}>{m.make} {m.model}</td>
                    <td style={{ padding: '7px 12px' }}>{m.year}</td>
                    <td style={{ padding: '7px 12px' }}>{m.fuelType}</td>
                    <td style={{ padding: '7px 12px', textAlign: 'right' }}>{m.fleetCount}</td>
                    <td style={{ padding: '7px 12px', textAlign: 'right', fontWeight: 700 }}>{m.avgLPer100Km ? `${m.avgLPer100Km}` : '—'}</td>
                    <td style={{ padding: '7px 12px', textAlign: 'right' }}>{m.impliedKmPerL ? `${m.impliedKmPerL}` : '—'}</td>
                    <td style={{ padding: '7px 12px', textAlign: 'right' }}>{Number(m.totalOdometerKm || 0).toLocaleString()} km</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DATASET 4: Driver Behavior & Safety Risk Profiles */}
      {show('4') && d4 && (
        <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#ea580c', textTransform: 'uppercase' }}>
              <ShieldAlert size={13} /> Dataset 4 of 6
            </div>
            <h3 style={{ margin: '2px 0 2px', fontSize: 15, fontWeight: 800, color: '#111827' }}>{d4.title}</h3>
            <div style={{ fontSize: 12, color: '#6b7280' }}>{d4.subtitle}</div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 10 }}>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Drivers Tracked</div><div style={{ fontSize: 18, fontWeight: 800 }}>{d4.kpis.totalDrivers}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Avg Safety Score</div><div style={{ fontSize: 18, fontWeight: 800, color: '#059669' }}>{d4.kpis.avgSafetyScore}/100</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>90d Safety Events</div><div style={{ fontSize: 18, fontWeight: 800, color: '#dc2626' }}>{d4.kpis.totalIncidents90d}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Night-Shift Share</div><div style={{ fontSize: 18, fontWeight: 800, color: '#d97706' }}>{d4.kpis.nightShiftSharePct}%</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Simulator Modules</div><div style={{ fontSize: 18, fontWeight: 800 }}>{d4.kpis.simulatorCompleted}/{d4.kpis.simulatorAssignments}</div></div>
          </div>

          <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: '#6b7280' }}>
                  <th style={{ padding: '8px 12px' }}>Behavior / Risk Event Type (90d)</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Total Events</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Night-Shift (22:00–05:00)</th>
                </tr>
              </thead>
              <tbody>
                {(d4.incidentBreakdown || []).length === 0 ? (
                  <tr><td colSpan={3} style={{ padding: 14, textAlign: 'center', color: '#6b7280' }}>No safety incidents logged in the last 90 days.</td></tr>
                ) : (
                  d4.incidentBreakdown.map((row: any) => (
                    <tr key={row.incidentType} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '7px 12px', fontWeight: 700 }}>{row.incidentType}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right', fontWeight: 700 }}>{row.count}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right', color: row.nightShiftCount > 0 ? '#d97706' : '#6b7280' }}>{row.nightShiftCount}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DATASET 5: Maintenance & Failure Curves */}
      {show('5') && d5 && (
        <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#ea580c', textTransform: 'uppercase' }}>
              <Wrench size={13} /> Dataset 5 of 6
            </div>
            <h3 style={{ margin: '2px 0 2px', fontSize: 15, fontWeight: 800, color: '#111827' }}>{d5.title}</h3>
            <div style={{ fontSize: 12, color: '#6b7280' }}>{d5.subtitle}</div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 10 }}>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Work Orders Logged</div><div style={{ fontSize: 18, fontWeight: 800 }}>{d5.kpis.totalWorkOrders}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Breakdowns / Corrective</div><div style={{ fontSize: 18, fontWeight: 800, color: '#dc2626' }}>{d5.kpis.breakdownsAndCorrective}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Avg Workshop Cost</div><div style={{ fontSize: 18, fontWeight: 800 }}>₦{Number(d5.kpis.avgRepairCostNgn || 0).toLocaleString()}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Total Repair Spend</div><div style={{ fontSize: 18, fontWeight: 800, color: '#ea580c' }}>₦{Number(d5.kpis.totalRepairSpendNgn || 0).toLocaleString()}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Expired Compliance Docs</div><div style={{ fontSize: 18, fontWeight: 800, color: d5.kpis.expiredDocumentsCount > 0 ? '#dc2626' : '#059669' }}>{d5.kpis.expiredDocumentsCount} / {d5.kpis.trackedDocumentsCount}</div></div>
          </div>

          <div style={{ border: '1px solid #e5e7eb', borderRadius: 8, overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: '#6b7280' }}>
                  <th style={{ padding: '8px 12px' }}>Vehicle Model</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Work Orders</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Breakdowns</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Avg Service Mileage</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Avg Repair Cost</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Total Spend</th>
                </tr>
              </thead>
              <tbody>
                {(d5.models || []).length === 0 ? (
                  <tr><td colSpan={6} style={{ padding: 14, textAlign: 'center', color: '#6b7280' }}>No workshop work orders logged yet — curves will auto-populate as clients schedule maintenance.</td></tr>
                ) : (
                  d5.models.map((m: any, idx: number) => (
                    <tr key={`${m.make}-${m.model}-${idx}`} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '7px 12px', fontWeight: 700 }}>{m.make} {m.model}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right' }}>{m.workOrderCount}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right', color: m.breakdownCount > 0 ? '#dc2626' : '#059669', fontWeight: 700 }}>{m.breakdownCount}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right' }}>{m.avgServiceOdometerKm ? `${m.avgServiceOdometerKm.toLocaleString()} km` : '—'}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right' }}>₦{Number(m.avgRepairCostNgn || 0).toLocaleString()}</td>
                      <td style={{ padding: '7px 12px', textAlign: 'right', fontWeight: 700 }}>₦{Number(m.totalRepairSpendNgn || 0).toLocaleString()}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DATASET 6: Corporate Fleet Financial & Credit Behavior */}
      {show('6') && d6 && (
        <div style={{ ...card, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 700, color: '#ea580c', textTransform: 'uppercase' }}>
              <Landmark size={13} /> Dataset 6 of 6
            </div>
            <h3 style={{ margin: '2px 0 2px', fontSize: 15, fontWeight: 800, color: '#111827' }}>{d6.title}</h3>
            <div style={{ fontSize: 12, color: '#6b7280' }}>{d6.subtitle}</div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(155px, 1fr))', gap: 10 }}>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Companies Analyzed</div><div style={{ fontSize: 18, fontWeight: 800 }}>{d6.kpis.activeCompaniesAnalyzed}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Card Pool Liquidity</div><div style={{ fontSize: 18, fontWeight: 800, color: '#059669' }}>₦{Number(d6.kpis.totalCardLiquidityNgn || 0).toLocaleString()}</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Network Burn Velocity</div><div style={{ fontSize: 18, fontWeight: 800, color: '#ea580c' }}>₦{Number(d6.kpis.totalBurnVelocityPerDayNgn || 0).toLocaleString()}/day</div></div>
            <div style={statBox}><div style={{ fontSize: 11, color: '#6b7280' }}>Repayment Reliability</div><div style={{ fontSize: 18, fontWeight: 800, color: '#2563eb' }}>{d6.kpis.repaymentReliabilityPct}%</div></div>
          </div>

          <div style={{ maxHeight: 240, overflowY: 'auto', border: '1px solid #e5e7eb', borderRadius: 8 }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ background: '#f9fafb', borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: '#6b7280' }}>
                  <th style={{ padding: '8px 12px' }}>Corporate Fleet</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>90d Refuels</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Refuel Cadence</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>Burn Velocity / Day</th>
                  <th style={{ padding: '8px 12px', textAlign: 'right' }}>90d Spend</th>
                </tr>
              </thead>
              <tbody>
                {(d6.companies || []).map((c: any) => (
                  <tr key={c.companyId} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '7px 12px', fontWeight: 700 }}>{c.companyName}</td>
                    <td style={{ padding: '7px 12px', textAlign: 'right' }}>{c.txCount90d}</td>
                    <td style={{ padding: '7px 12px', textAlign: 'right' }}>{c.refuelCadenceDays ? `Every ${c.refuelCadenceDays} days` : '—'}</td>
                    <td style={{ padding: '7px 12px', textAlign: 'right', fontWeight: 700, color: '#ea580c' }}>₦{Number(c.burnVelocityPerDayNgn || 0).toLocaleString()}</td>
                    <td style={{ padding: '7px 12px', textAlign: 'right', fontWeight: 700 }}>₦{Number(c.spend90dNgn || 0).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

export default NationalDatasetsPanel;
