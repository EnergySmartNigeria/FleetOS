import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  AlertTriangle,
  Clock,
  ExternalLink,
  RefreshCw,
  Search,
  Server,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Play,
  Cpu,
} from 'lucide-react';
import apiService, { type AdminVehicleRecord, type AdminCompanyRecord } from '../../services/api';
import AdminDeviceHealthPanel from '../dashboard/AdminDeviceHealthPanel';
import { useAdminProduct } from '../../context/AdminProductContext';

interface QaCheckItem {
  name: string;
  category: string;
  passed: boolean;
  statusCode: number | null;
  durationMs: number;
  detail: string;
}

interface QaHealthRun {
  id: string;
  environment: string;
  triggeredBy: string | null;
  passed: number;
  failed: number;
  total: number;
  durationMs: number;
  results: QaCheckItem[];
  createdAt: string;
}

interface ProviderHealth {
  provider: string;
  total: number;
  errors: number;
  avgLatencyMs: number;
  status: 'HEALTHY' | 'WARNING' | 'DEGRADED';
  lastSeen: string | null;
}

interface MonitorOverview {
  windowHours: number;
  kpis: {
    totalRequests: number;
    incomingCount: number;
    outgoingCount: number;
    errorCount: number;
    errorRate: number;
    avgLatencyMs: number;
  };
  providers: ProviderHealth[];
}

interface ApiLogRow {
  id: string;
  direction: 'INCOMING' | 'OUTGOING';
  provider: string;
  method: string;
  url: string;
  statusCode: number;
  durationMs: number;
  isError: boolean;
  userEmail: string | null;
  ipAddress: string | null;
  errorMessage: string | null;
  createdAt: string;
}

interface LogsResponse {
  data: ApiLogRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

const PROVIDER_LABELS: Record<string, string> = {
  INTERNAL: 'ESN Backend API',
  JIMI_IOT: 'Jimi IoT (GPS)',
  ONAFRIQ: 'Card Provider',
  TERMII_SMS: 'Termii SMS',
  ZOHO_EMAIL: 'Zoho Email',
  OTHER: 'External HTTP',
};

const ApiMonitorPage: React.FC = () => {
  const { productMode } = useAdminProduct();
  const [activeTab, setActiveTab] = useState<'traffic' | 'qa' | 'devices'>('traffic');
  const [deviceVehicles, setDeviceVehicles] = useState<AdminVehicleRecord[]>([]);
  const [devicesLoading, setDevicesLoading] = useState(false);
  const [overview, setOverview] = useState<MonitorOverview | null>(null);
  const [logsRes, setLogsRes] = useState<LogsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [qaLatest, setQaLatest] = useState<QaHealthRun | null>(null);
  const [qaHistory, setQaHistory] = useState<QaHealthRun[]>([]);
  const [qaRunning, setQaRunning] = useState(false);
  const [qaError, setQaError] = useState<string | null>(null);

  const [direction, setDirection] = useState<'ALL' | 'INCOMING' | 'OUTGOING'>('ALL');
  const [provider, setProvider] = useState<string>('ALL');
  const [errorsOnly, setErrorsOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const loadQa = useCallback(async () => {
    try {
      const res = await apiService.getLatestQaHealthChecks<{ latest: QaHealthRun | null; history: QaHealthRun[] }>();
      setQaLatest(res?.latest || null);
      setQaHistory(res?.history || []);
    } catch {
      // ignore initial empty QA state
    }
  }, []);

  const loadDevices = useCallback(async () => {
    try {
      setDevicesLoading(true);
      const [list, companies] = await Promise.all([
        apiService.getAdminVehicles(),
        apiService.getAdminCompanies(),
      ]);
      const vehList = Array.isArray(list) ? list : [];
      if (productMode === 'ALL') {
        setDeviceVehicles(vehList);
      } else {
        const compList: AdminCompanyRecord[] = Array.isArray(companies) ? companies : [];
        const allowedIds = new Set(
          compList
            .filter((c) => {
              const tier = (c.preferences as any)?.productTier === 'FLEETOS_LITE' ? 'FLEETOS_LITE' : 'FLEETOS';
              return tier === productMode;
            })
            .map((c) => c.id)
        );
        setDeviceVehicles(vehList.filter((v) => allowedIds.has(v.companyId)));
      }
    } catch {
      // non-blocking
    } finally {
      setDevicesLoading(false);
    }
  }, [productMode]);

  const handleRunQa = async () => {
    try {
      setQaRunning(true);
      setQaError(null);
      const run = await apiService.runQaHealthChecks<QaHealthRun>();
      setQaLatest(run);
      await loadQa();
    } catch (err: any) {
      setQaError(err?.message || 'Failed to execute QA Health Checks');
    } finally {
      setQaRunning(false);
    }
  };

  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      const q = new URLSearchParams();
      if (direction !== 'ALL') q.set('direction', direction);
      if (provider !== 'ALL') q.set('provider', provider);
      if (errorsOnly) q.set('errorsOnly', 'true');
      if (search.trim()) q.set('search', search.trim());
      q.set('page', String(page));
      q.set('limit', '30');

      const [ov, lg] = await Promise.all([
        apiService.getApiMonitorOverview<MonitorOverview>(24),
        apiService.getApiMonitorLogs<LogsResponse>(q.toString()),
      ]);
      setOverview(ov);
      setLogsRes(lg);
    } catch (err) {
      console.error('Failed to load API monitor data:', err);
    } finally {
      setLoading(false);
    }
  }, [direction, provider, errorsOnly, search, page]);

  useEffect(() => {
    loadData();
    loadQa();
    loadDevices();
  }, [loadData, loadQa, loadDevices]);

  useEffect(() => {
    if (!autoRefresh) return;
    const t = window.setInterval(loadData, 10000);
    return () => window.clearInterval(t);
  }, [autoRefresh, loadData]);

  const statusColor = (code: number) => {
    if (code >= 200 && code < 300) return { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' };
    if (code >= 300 && code < 400) return { bg: '#eff6ff', color: '#1d4ed8', border: '#bfdbfe' };
    if (code >= 400 && code < 500) return { bg: '#fffbeb', color: '#b45309', border: '#fde68a' };
    return { bg: '#fef2f2', color: '#b91c1c', border: '#fecaca' };
  };

  return (
    <div style={{ padding: '24px 28px', maxWidth: 1400, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: '#0f172a', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Activity size={22} color="#f97316" />
            API Traffic &amp; Error Command Center
          </h1>
          <p style={{ fontSize: 13, color: '#64748b', margin: '4px 0 0' }}>
            Real-time monitor of all incoming FleetOS API requests and outgoing third-party calls (Jimi IoT, Card Provider, SMS, Email)
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: '#475569', cursor: 'pointer' }}>
            <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} />
            Auto-refresh (10s)
          </label>
          <button
            type="button"
            onClick={loadData}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              background: '#fff',
              border: '1px solid #cbd5e1',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 600,
              color: '#334155',
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={14} />
            Refresh
          </button>
          <a
            href="https://logs.energysmartng.com"
            target="_blank"
            rel="noopener noreferrer"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              padding: '8px 14px',
              background: '#0f172a',
              border: '1px solid #0f172a',
              borderRadius: 8,
              fontSize: 13,
              fontWeight: 600,
              color: '#fff',
              textDecoration: 'none',
            }}
          >
            Live Docker Logs
            <ExternalLink size={14} />
          </a>
        </div>
      </div>

      {/* Top Tab Switcher */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 20, borderBottom: '1px solid #e2e8f0', paddingBottom: 12 }}>
        <button
          type="button"
          onClick={() => setActiveTab('traffic')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 16px',
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
            border: activeTab === 'traffic' ? `1px solid ${productMode === 'FLEETOS_LITE' ? '#0d9488' : '#f97316'}` : '1px solid #e2e8f0',
            background: activeTab === 'traffic' ? (productMode === 'FLEETOS_LITE' ? '#f0fdfa' : '#fff7ed') : '#fff',
            color: activeTab === 'traffic' ? (productMode === 'FLEETOS_LITE' ? '#0f766e' : '#c2410c') : '#475569',
          }}
        >
          <Activity size={14} />
          Live API Traffic
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('qa')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 16px',
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
            border: activeTab === 'qa' ? `1px solid ${productMode === 'FLEETOS_LITE' ? '#0d9488' : '#f97316'}` : '1px solid #e2e8f0',
            background: activeTab === 'qa' ? (productMode === 'FLEETOS_LITE' ? '#f0fdfa' : '#fff7ed') : '#fff',
            color: activeTab === 'qa' ? (productMode === 'FLEETOS_LITE' ? '#0f766e' : '#c2410c') : '#475569',
          }}
        >
          <ShieldCheck size={14} />
          QA Health Checks
          {qaLatest && (
            <span
              style={{
                padding: '1px 7px',
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 700,
                background: qaLatest.failed === 0 ? '#ecfdf5' : '#fef2f2',
                color: qaLatest.failed === 0 ? '#047857' : '#b91c1c',
                border: `1px solid ${qaLatest.failed === 0 ? '#a7f3d0' : '#fecaca'}`,
              }}
            >
              {qaLatest.passed}/{qaLatest.total}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('devices')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 16px',
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 700,
            cursor: 'pointer',
            border: activeTab === 'devices' ? '1px solid #0d9488' : '1px solid #e2e8f0',
            background: activeTab === 'devices' ? '#f0fdfa' : '#fff',
            color: activeTab === 'devices' ? '#0f766e' : '#475569',
          }}
        >
          <Cpu size={14} />
          Device &amp; Data Quality
          <span
            style={{
              padding: '1px 7px',
              borderRadius: 999,
              fontSize: 11,
              fontWeight: 700,
              background: '#f1f5f9',
              color: '#334155',
            }}
          >
            {deviceVehicles.length}
          </span>
        </button>
      </div>

      {activeTab === 'devices' ? (
        devicesLoading && deviceVehicles.length === 0 ? (
          <div style={{ padding: 32, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
            Loading fleet-wide device telemetry health…
          </div>
        ) : (
          <AdminDeviceHealthPanel vehicles={deviceVehicles} />
        )
      ) : activeTab === 'qa' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* QA Action Header */}
          <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 18, display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 14 }}>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: 8 }}>
                <ShieldCheck size={18} color="#f97316" />
                Automated Platform QA &amp; Smoke Suite
              </div>
              <p style={{ fontSize: 12.5, color: '#64748b', margin: '4px 0 0' }}>
                Verifies PostgreSQL, Camera IMEI schema, Jimi IoT OAuth &amp; JC181 Video API permissions, HTTPS portals, Dozzle auth wall, and core API endpoints in one click.
              </p>
            </div>
            <button
              type="button"
              onClick={handleRunQa}
              disabled={qaRunning}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 7,
                padding: '10px 18px',
                borderRadius: 10,
                border: 'none',
                background: qaRunning ? '#fdba74' : '#f97316',
                color: '#fff',
                fontSize: 13,
                fontWeight: 700,
                cursor: qaRunning ? 'wait' : 'pointer',
              }}
            >
              <Play size={14} />
              {qaRunning ? 'Running QA Suite...' : 'Run QA Suite Now'}
            </button>
          </div>

          {qaError && (
            <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: 12, padding: '12px 16px', fontSize: 13, fontWeight: 600 }}>
              {qaError}
            </div>
          )}

          {qaLatest ? (
            <>
              {/* QA Summary KPIs */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}>
                <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: 14, padding: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#047857', textTransform: 'uppercase' }}>Passed</div>
                  <div style={{ fontSize: 28, fontWeight: 800, color: '#047857', marginTop: 4 }}>
                    {qaLatest.passed} / {qaLatest.total}
                  </div>
                </div>
                <div style={{ background: qaLatest.failed > 0 ? '#fef2f2' : '#fff', border: `1px solid ${qaLatest.failed > 0 ? '#fecaca' : '#e2e8f0'}`, borderRadius: 14, padding: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: qaLatest.failed > 0 ? '#b91c1c' : '#64748b', textTransform: 'uppercase' }}>Failed</div>
                  <div style={{ fontSize: 28, fontWeight: 800, color: qaLatest.failed > 0 ? '#b91c1c' : '#0f172a', marginTop: 4 }}>
                    {qaLatest.failed}
                  </div>
                </div>
                <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Suite Duration</div>
                  <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
                    {(qaLatest.durationMs / 1000).toFixed(2)} <span style={{ fontSize: 14, fontWeight: 600, color: '#64748b' }}>s</span>
                  </div>
                </div>
                <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 16 }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase' }}>Last Run ({qaLatest.environment})</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginTop: 8 }}>
                    {new Date(qaLatest.createdAt).toLocaleString()}
                  </div>
                  <div style={{ fontSize: 11.5, color: '#64748b', marginTop: 2 }}>
                    by {qaLatest.triggeredBy || 'admin'}
                  </div>
                </div>
              </div>

              {/* QA Checks Table */}
              <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, overflow: 'hidden' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569', fontSize: 11, textTransform: 'uppercase' }}>
                      <th style={{ padding: '12px 16px' }}>Status</th>
                      <th style={{ padding: '12px 16px' }}>Category</th>
                      <th style={{ padding: '12px 16px' }}>Check</th>
                      <th style={{ padding: '12px 16px' }}>Latency</th>
                      <th style={{ padding: '12px 16px' }}>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(qaLatest.results || []).map((item, idx) => (
                      <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '11px 16px', whiteSpace: 'nowrap' }}>
                          {item.passed ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 9px', borderRadius: 999, background: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', fontSize: 11, fontWeight: 700 }}>
                              <CheckCircle2 size={12} /> PASS
                            </span>
                          ) : (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '3px 9px', borderRadius: 999, background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca', fontSize: 11, fontWeight: 700 }}>
                              <XCircle size={12} /> FAIL
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '11px 16px', color: '#64748b', fontWeight: 600, fontSize: 12 }}>{item.category}</td>
                        <td style={{ padding: '11px 16px', color: '#0f172a', fontWeight: 600 }}>{item.name}</td>
                        <td style={{ padding: '11px 16px', fontFamily: 'monospace', fontSize: 12, color: '#475569' }}>{item.durationMs} ms</td>
                        <td style={{ padding: '11px 16px', fontSize: 12, color: item.passed ? '#475569' : '#b91c1c' }}>{item.detail}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Recent Runs History */}
              {qaHistory.length > 1 && (
                <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 16 }}>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a', marginBottom: 10 }}>Recent QA Runs</div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {qaHistory.map((h) => (
                      <button
                        key={h.id}
                        type="button"
                        onClick={() => setQaLatest(h)}
                        style={{
                          padding: '6px 12px',
                          borderRadius: 8,
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: qaLatest.id === h.id ? '1.5px solid #f97316' : '1px solid #e2e8f0',
                          background: h.failed === 0 ? '#ecfdf5' : '#fef2f2',
                          color: h.failed === 0 ? '#047857' : '#b91c1c',
                        }}
                      >
                        {h.passed}/{h.total} · {new Date(h.createdAt).toLocaleTimeString()}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 36, textAlign: 'center', color: '#64748b', fontSize: 13 }}>
              No QA health checks have been run yet. Click <strong>Run QA Suite Now</strong> above to test all platform services.
            </div>
          )}
        </div>
      ) : (
      <>
      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 16, marginBottom: 20 }}>
        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 18 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Total Requests (24h)
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 6 }}>
            {(overview?.kpis.totalRequests ?? 0).toLocaleString()}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 6, display: 'flex', gap: 12 }}>
            <span style={{ color: '#2563eb', fontWeight: 600 }}>↓ {overview?.kpis.incomingCount ?? 0} in</span>
            <span style={{ color: '#7c3aed', fontWeight: 600 }}>↑ {overview?.kpis.outgoingCount ?? 0} out</span>
          </div>
        </div>

        <div
          onClick={() => { setErrorsOnly((v) => !v); setPage(1); }}
          style={{
            background: (overview?.kpis.errorCount ?? 0) > 0 ? '#fef2f2' : '#fff',
            border: `1px solid ${(overview?.kpis.errorCount ?? 0) > 0 ? '#fecaca' : '#e2e8f0'}`,
            borderRadius: 14,
            padding: 18,
            cursor: 'pointer',
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: '#b91c1c', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 6 }}>
            <AlertTriangle size={13} /> Errors (4xx / 5xx)
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, color: (overview?.kpis.errorCount ?? 0) > 0 ? '#b91c1c' : '#0f172a', marginTop: 6 }}>
            {(overview?.kpis.errorCount ?? 0).toLocaleString()}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>
            Error rate: <strong>{overview?.kpis.errorRate ?? 0}%</strong> · Click to filter
          </div>
        </div>

        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 18 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Clock size={13} /> Avg Response Latency
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 6 }}>
            {overview?.kpis.avgLatencyMs ?? 0} <span style={{ fontSize: 14, fontWeight: 600, color: '#64748b' }}>ms</span>
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>Across incoming &amp; outgoing calls</div>
        </div>

        <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, padding: 18 }}>
          <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Server size={13} /> Active Integrations
          </div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 6 }}>
            {overview?.providers.length ?? 0}
          </div>
          <div style={{ fontSize: 12, color: '#047857', marginTop: 6, fontWeight: 600 }}>
            Live interceptor active
          </div>
        </div>
      </div>

      {/* Provider Health Cards */}
      {overview && overview.providers.length > 0 && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 20 }}>
          {overview.providers.map((p) => {
            const st =
              p.status === 'HEALTHY'
                ? { bg: '#ecfdf5', text: '#047857', border: '#a7f3d0' }
                : p.status === 'WARNING'
                  ? { bg: '#fffbeb', text: '#b45309', border: '#fde68a' }
                  : { bg: '#fef2f2', text: '#b91c1c', border: '#fecaca' };
            return (
              <button
                key={p.provider}
                type="button"
                onClick={() => {
                  setProvider(provider === p.provider ? 'ALL' : p.provider);
                  setPage(1);
                }}
                style={{
                  background: provider === p.provider ? '#fff7ed' : '#fff',
                  border: `1px solid ${provider === p.provider ? '#f97316' : '#e2e8f0'}`,
                  borderRadius: 12,
                  padding: '10px 14px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  cursor: 'pointer',
                  textAlign: 'left',
                }}
              >
                <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 10, fontWeight: 700, background: st.bg, color: st.text, border: `1px solid ${st.border}` }}>
                  {p.status}
                </span>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                    {PROVIDER_LABELS[p.provider] || p.provider}
                  </div>
                  <div style={{ fontSize: 11, color: '#64748b' }}>
                    {p.total} calls · {p.errors} err · {p.avgLatencyMs}ms avg
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Filter Bar + Table */}
      <div style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: 14, overflow: 'hidden' }}>
        <div style={{ padding: 14, borderBottom: '1px solid #e2e8f0', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, background: '#f8fafc' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            {(['ALL', 'INCOMING', 'OUTGOING'] as const).map((dir) => (
              <button
                key={dir}
                type="button"
                onClick={() => { setDirection(dir); setPage(1); }}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  fontSize: 12,
                  fontWeight: 700,
                  border: '1px solid',
                  borderColor: direction === dir ? '#f97316' : '#cbd5e1',
                  background: direction === dir ? '#f97316' : '#fff',
                  color: direction === dir ? '#fff' : '#475569',
                  cursor: 'pointer',
                }}
              >
                {dir === 'ALL' ? 'All Traffic' : dir === 'INCOMING' ? '↓ Incoming' : '↑ Outgoing'}
              </button>
            ))}

            <button
              type="button"
              onClick={() => { setErrorsOnly((v) => !v); setPage(1); }}
              style={{
                padding: '6px 12px',
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                border: '1px solid',
                borderColor: errorsOnly ? '#dc2626' : '#cbd5e1',
                background: errorsOnly ? '#dc2626' : '#fff',
                color: errorsOnly ? '#fff' : '#475569',
                cursor: 'pointer',
              }}
            >
              Errors Only
            </button>
          </div>

          <div style={{ position: 'relative', minWidth: 260 }}>
            <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search endpoint, email, or error..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              style={{
                width: '100%',
                padding: '7px 12px 7px 32px',
                borderRadius: 8,
                border: '1px solid #cbd5e1',
                fontSize: 13,
                background: '#fff',
              }}
            />
          </div>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', textAlign: 'left', fontSize: 11, textTransform: 'uppercase' }}>
                <th style={{ padding: '10px 14px' }}>Time</th>
                <th style={{ padding: '10px 14px' }}>Dir</th>
                <th style={{ padding: '10px 14px' }}>Provider</th>
                <th style={{ padding: '10px 14px' }}>Method &amp; Endpoint</th>
                <th style={{ padding: '10px 14px' }}>Status</th>
                <th style={{ padding: '10px 14px' }}>Latency</th>
                <th style={{ padding: '10px 14px' }}>Actor / Error</th>
              </tr>
            </thead>
            <tbody>
              {!logsRes || logsRes.data.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 36, textAlign: 'center', color: '#64748b' }}>
                    {loading ? 'Loading API traffic...' : 'No API requests recorded for this filter yet.'}
                  </td>
                </tr>
              ) : (
                logsRes.data.map((row) => {
                  const sc = statusColor(row.statusCode);
                  return (
                    <tr
                      key={row.id}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        background: row.isError ? '#fef2f2' : '#fff',
                      }}
                    >
                      <td style={{ padding: '10px 14px', whiteSpace: 'nowrap', color: '#475569' }}>
                        {new Date(row.createdAt).toLocaleString()}
                      </td>
                      <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                        {row.direction === 'INCOMING' ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#2563eb', fontWeight: 700, fontSize: 11 }}>
                            <ArrowDownLeft size={13} /> IN
                          </span>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: '#7c3aed', fontWeight: 700, fontSize: 11 }}>
                            <ArrowUpRight size={13} /> OUT
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '10px 14px', whiteSpace: 'nowrap', fontWeight: 600, color: '#334155' }}>
                        {PROVIDER_LABELS[row.provider] || row.provider}
                      </td>
                      <td style={{ padding: '10px 14px', maxWidth: 420 }}>
                        <span style={{ display: 'inline-block', padding: '1px 6px', borderRadius: 4, background: '#f1f5f9', fontWeight: 700, fontSize: 10.5, marginRight: 6, color: '#0f172a' }}>
                          {row.method}
                        </span>
                        <span style={{ fontFamily: 'monospace', fontSize: 12, color: '#0f172a', wordBreak: 'break-all' }}>
                          {row.url}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>
                        <span style={{ padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700, background: sc.bg, color: sc.color, border: `1px solid ${sc.border}` }}>
                          {row.statusCode || 'ERR'}
                        </span>
                      </td>
                      <td style={{ padding: '10px 14px', whiteSpace: 'nowrap', fontFamily: 'monospace', color: row.durationMs > 1500 ? '#b45309' : '#334155' }}>
                        {row.durationMs} ms
                      </td>
                      <td style={{ padding: '10px 14px', maxWidth: 280 }}>
                        {row.errorMessage ? (
                          <div style={{ color: '#b91c1c', fontWeight: 600, fontSize: 11.5 }}>{row.errorMessage}</div>
                        ) : (
                          <div style={{ color: '#64748b', fontSize: 11.5 }}>{row.userEmail || row.ipAddress || '—'}</div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {logsRes && logsRes.total > 0 && (
          <div style={{ padding: '12px 16px', background: '#f8fafc', borderTop: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12, color: '#475569' }}>
            <span>
              Page <strong>{logsRes.page}</strong> of <strong>{Math.max(1, logsRes.totalPages)}</strong> ({logsRes.total.toLocaleString()} records)
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                style={{ padding: '5px 12px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', opacity: page <= 1 ? 0.5 : 1 }}
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= logsRes.totalPages}
                onClick={() => setPage((p) => p + 1)}
                style={{ padding: '5px 12px', borderRadius: 6, border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', opacity: page >= logsRes.totalPages ? 0.5 : 1 }}
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
      </>
      )}
    </div>
  );
};

export default ApiMonitorPage;
