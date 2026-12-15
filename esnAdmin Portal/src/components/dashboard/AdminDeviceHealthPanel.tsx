import React, { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import {
  Activity,
  AlertTriangle,
  BatteryWarning,
  CheckCircle2,
  Cpu,
  Radio,
  WifiOff,
} from 'lucide-react';
import type { AdminVehicleRecord } from '../../services/api';

interface AdminDeviceHealthPanelProps {
  vehicles: AdminVehicleRecord[];
  compact?: boolean;
}

const HOURS_24_MS = 24 * 60 * 60 * 1000;

const AdminDeviceHealthPanel: React.FC<AdminDeviceHealthPanelProps> = ({
  vehicles,
  compact = false,
}) => {
  const [issueFilter, setIssueFilter] = useState<'all' | 'silent' | 'no-imei' | 'no-fuel' | 'low-battery'>('all');

  const nowMs = Date.now();

  const evaluated = useMemo(() => {
    return vehicles.map((v) => {
      const hasImei = Boolean(v.imei && String(v.imei).trim().length > 0);
      const lastPingMs = v.lastLocationUpdate ? new Date(v.lastLocationUpdate).getTime() : NaN;
      const hasValidPing = !Number.isNaN(lastPingMs);
      const ageHours = hasValidPing ? Math.max(0, (nowMs - lastPingMs) / (1000 * 60 * 60)) : null;
      const isFresh = hasImei && hasValidPing && nowMs - lastPingMs <= HOURS_24_MS;
      const isSilent = hasImei && (!hasValidPing || nowMs - lastPingMs > HOURS_24_MS);

      const hasFuelTelemetry =
        v.fuelLevel != null ||
        v.remainingFuelPercentage != null ||
        v.remainingFuel != null ||
        Boolean(v.useVirtualFuelTracking);

      const batteryLow = v.batteryVoltage != null && Number(v.batteryVoltage) > 0 && Number(v.batteryVoltage) < 11.8;

      const issues: string[] = [];
      if (!hasImei) issues.push('Missing IMEI');
      else if (!hasValidPing) issues.push('Never Pinged');
      else if (ageHours != null && ageHours > 24) issues.push(`Silent ${Math.round(ageHours)}h`);
      if (!hasFuelTelemetry) issues.push('No Fuel Telemetry');
      if (batteryLow) issues.push(`Low Battery (${Number(v.batteryVoltage).toFixed(1)}V)`);

      return {
        vehicle: v,
        companyName: v.company?.legalName || 'Unassigned',
        hasImei,
        isFresh,
        isSilent,
        hasFuelTelemetry,
        batteryLow,
        ageHours,
        issues,
      };
    });
  }, [vehicles, nowMs]);

  const metrics = useMemo(() => {
    const total = evaluated.length;
    const withImei = evaluated.filter((e) => e.hasImei).length;
    const fresh = evaluated.filter((e) => e.isFresh).length;
    const silent = evaluated.filter((e) => e.isSilent).length;
    const noImei = total - withImei;
    const fuelCovered = evaluated.filter((e) => e.hasFuelTelemetry).length;
    const lowBattery = evaluated.filter((e) => e.batteryLow).length;

    const qualityScore =
      total > 0
        ? Math.round(((fresh * 0.5 + withImei * 0.25 + fuelCovered * 0.25) / total) * 100)
        : 100;

    return { total, withImei, fresh, silent, noImei, fuelCovered, lowBattery, qualityScore };
  }, [evaluated]);

  const companyBreakdown = useMemo(() => {
    const map = new Map<string, { company: string; fresh: number; silent: number; noImei: number; total: number }>();
    for (const item of evaluated) {
      const key = item.companyName;
      const row = map.get(key) || {
        company: key.length > 18 ? `${key.slice(0, 16)}…` : key,
        fresh: 0,
        silent: 0,
        noImei: 0,
        total: 0,
      };
      row.total += 1;
      if (!item.hasImei) row.noImei += 1;
      else if (item.isFresh) row.fresh += 1;
      else row.silent += 1;
      map.set(key, row);
    }
    return Array.from(map.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 10);
  }, [evaluated]);

  const watchlist = useMemo(() => {
    return evaluated
      .filter((e) => {
        if (issueFilter === 'silent') return e.isSilent;
        if (issueFilter === 'no-imei') return !e.hasImei;
        if (issueFilter === 'no-fuel') return !e.hasFuelTelemetry;
        if (issueFilter === 'low-battery') return e.batteryLow;
        return e.issues.length > 0;
      })
      .slice(0, compact ? 12 : 40);
  }, [evaluated, issueFilter, compact]);

  const qualityColor =
    metrics.qualityScore >= 85 ? '#059669' : metrics.qualityScore >= 60 ? '#d97706' : '#dc2626';

  return (
    <div
      style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: 14,
        padding: 20,
        marginBottom: 20,
        boxShadow: '0 1px 2px rgba(15,23,42,0.04)',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          marginBottom: 16,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div
            style={{
              width: 36,
              height: 36,
              borderRadius: 10,
              background: '#f0fdfa',
              color: '#0d9488',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Cpu size={18} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#0f172a' }}>
                Fleet-Wide Device &amp; Telemetry Data Quality
              </h3>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  textTransform: 'uppercase',
                  letterSpacing: '0.04em',
                  background: '#f0fdfa',
                  color: '#0f766e',
                  border: '1px solid #99f6e4',
                  padding: '2px 8px',
                  borderRadius: 999,
                }}
              >
                Data Engineering
              </span>
            </div>
            <p style={{ margin: '2px 0 0', fontSize: 12, color: '#64748b' }}>
              Live tracker heartbeat freshness (&lt;24h), IMEI binding, fuel sensor/calibration coverage, and voltage anomalies across all clients
            </p>
          </div>
        </div>

        <div
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '6px 12px',
            borderRadius: 10,
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
          }}
        >
          <span style={{ fontSize: 11, fontWeight: 600, color: '#64748b' }}>Data Quality Score</span>
          <span style={{ fontSize: 18, fontWeight: 800, color: qualityColor }}>{metrics.qualityScore}%</span>
        </div>
      </div>

      {/* KPI Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))',
          gap: 12,
          marginBottom: 18,
        }}
      >
        <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: 10, padding: '12px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, color: '#166534' }}>
            <Radio size={13} /> Fresh Trackers (&lt;24h)
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#14532d', marginTop: 4 }}>
            {metrics.fresh} <span style={{ fontSize: 12, fontWeight: 500, color: '#15803d' }}>/ {metrics.withImei} bound</span>
          </div>
        </div>

        <div style={{ background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 10, padding: '12px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, color: '#9a3412' }}>
            <WifiOff size={13} /> Silent / Stale (&gt;24h)
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#7c2d12', marginTop: 4 }}>
            {metrics.silent}{' '}
            <span style={{ fontSize: 12, fontWeight: 500, color: '#c2410c' }}>
              ({metrics.noImei} no IMEI)
            </span>
          </div>
        </div>

        <div style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: 10, padding: '12px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, color: '#1e40af' }}>
            <Activity size={13} /> Fuel Telemetry Coverage
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, color: '#1e3a8a', marginTop: 4 }}>
            {metrics.total > 0 ? Math.round((metrics.fuelCovered / metrics.total) * 100) : 0}%{' '}
            <span style={{ fontSize: 12, fontWeight: 500, color: '#2563eb' }}>
              ({metrics.fuelCovered}/{metrics.total})
            </span>
          </div>
        </div>

        <div style={{ background: metrics.lowBattery > 0 ? '#fef2f2' : '#f8fafc', border: `1px solid ${metrics.lowBattery > 0 ? '#fecaca' : '#e2e8f0'}`, borderRadius: 10, padding: '12px 14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, color: metrics.lowBattery > 0 ? '#991b1b' : '#475569' }}>
            <BatteryWarning size={13} /> Low Voltage (&lt;11.8V)
          </div>
          <div style={{ fontSize: 22, fontWeight: 800, color: metrics.lowBattery > 0 ? '#7f1d1d' : '#0f172a', marginTop: 4 }}>
            {metrics.lowBattery}
          </div>
        </div>
      </div>

      {/* Chart + Watchlist Grid */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: 16,
          alignItems: 'start',
        }}
      >
        {/* Client-by-Client Device Health Stacked Bar Chart */}
        <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 14, background: '#fcfcfd' }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginBottom: 4 }}>
            Tracker Health by Client Company
          </div>
          <div style={{ fontSize: 11, color: '#64748b', marginBottom: 12 }}>
            Top 10 fleets ranked by vehicle count (Fresh &lt;24h vs. Silent &gt;24h vs. Unbound IMEI)
          </div>
          {companyBreakdown.length === 0 ? (
            <div style={{ height: 220, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, color: '#94a3b8' }}>
              No vehicles loaded yet.
            </div>
          ) : (
            <div style={{ width: '100%', height: 230 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={companyBreakdown} margin={{ top: 6, right: 12, left: -16, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="company"
                    tick={{ fontSize: 10, fill: '#475569' }}
                    angle={-20}
                    textAnchor="end"
                    interval={0}
                  />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 10,
                      border: '1px solid #e2e8f0',
                      fontSize: 12,
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: 11, paddingTop: 6 }} />
                  <Bar dataKey="fresh" name="Fresh (<24h)" stackId="a" fill="#10b981" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="silent" name="Silent (>24h)" stackId="a" fill="#f59e0b" />
                  <Bar dataKey="noImei" name="No IMEI" stackId="a" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Device Data Quality Watchlist */}
        <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, padding: 14, background: '#fcfcfd' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 10 }}>
            <div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                Devices Needing Attention ({watchlist.length})
              </div>
              <div style={{ fontSize: 11, color: '#64748b' }}>
                Silent SIMs, unbound IMEIs, missing fuel calibration, or low battery
              </div>
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {(
                [
                  { id: 'all', label: 'All Issues' },
                  { id: 'silent', label: 'Silent' },
                  { id: 'no-imei', label: 'No IMEI' },
                  { id: 'no-fuel', label: 'No Fuel' },
                  { id: 'low-battery', label: 'Low V' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setIssueFilter(tab.id)}
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    padding: '4px 8px',
                    borderRadius: 6,
                    cursor: 'pointer',
                    border: issueFilter === tab.id ? '1px solid #0d9488' : '1px solid #e2e8f0',
                    background: issueFilter === tab.id ? '#f0fdfa' : '#fff',
                    color: issueFilter === tab.id ? '#0f766e' : '#475569',
                  }}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {watchlist.length === 0 ? (
            <div
              style={{
                height: 200,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 6,
                color: '#059669',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              <CheckCircle2 size={24} />
              All devices pass this data quality check.
            </div>
          ) : (
            <div style={{ maxHeight: 225, overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: 8, background: '#fff' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                    <th style={{ padding: '7px 10px', fontWeight: 600, color: '#475569' }}>Plate / Client</th>
                    <th style={{ padding: '7px 10px', fontWeight: 600, color: '#475569' }}>IMEI</th>
                    <th style={{ padding: '7px 10px', fontWeight: 600, color: '#475569' }}>Flags</th>
                  </tr>
                </thead>
                <tbody>
                  {watchlist.map((row) => (
                    <tr key={row.vehicle.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '7px 10px' }}>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>
                          {row.vehicle.plateNumber || 'Unnamed'}
                        </div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>{row.companyName}</div>
                      </td>
                      <td style={{ padding: '7px 10px', fontFamily: 'monospace', fontSize: 11, color: '#334155' }}>
                        {row.vehicle.imei || '—'}
                      </td>
                      <td style={{ padding: '7px 10px' }}>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                          {row.issues.map((flag) => (
                            <span
                              key={flag}
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 3,
                                fontSize: 10,
                                fontWeight: 600,
                                padding: '2px 6px',
                                borderRadius: 999,
                                background: flag.includes('Missing') || flag.includes('Low Battery') ? '#fef2f2' : '#fff7ed',
                                color: flag.includes('Missing') || flag.includes('Low Battery') ? '#b91c1c' : '#c2410c',
                                border: `1px solid ${flag.includes('Missing') || flag.includes('Low Battery') ? '#fecaca' : '#fed7aa'}`,
                              }}
                            >
                              <AlertTriangle size={10} />
                              {flag}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminDeviceHealthPanel;
