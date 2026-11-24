import React, { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import api from '@/services/api';

type IntegrationCategory = 'erp' | 'alerts' | 'bi' | 'developer';

interface CatalogField {
  key: string;
  label: string;
  placeholder: string;
  type?: 'text' | 'url' | 'password';
  required?: boolean;
  isSecret?: boolean;
}

interface CatalogItem {
  providerKey: string;
  name: string;
  shortCode: string;
  brandColor: string;
  logoUrl?: string | null;
  category: IntegrationCategory;
  tagline: string;
  description: string;
  authType: 'oauth2_client_credentials' | 'api_key' | 'webhook' | 'feed_key';
  supportsJournalExport: boolean;
  defaultActivities: string[];
  fields: CatalogField[];
}

interface CompanyConnection {
  id: string;
  providerKey: string;
  category: IntegrationCategory;
  displayName: string;
  status: 'connected' | 'paused' | 'error';
  config: Record<string, any>;
  hasSecret: boolean;
  lastSyncAt: string | null;
  lastSyncStatus: string | null;
  lastSyncMessage: string | null;
  totalSyncedRecords: number;
}

interface CompanyApiKeyItem {
  id: string;
  name: string;
  keyPrefix: string;
  scopes: string[];
  isActive: boolean;
  lastUsedAt: string | null;
  createdAt: string;
}

interface SyncLogItem {
  id: string;
  providerKey: string;
  trigger: 'manual' | 'scheduled' | 'test' | 'export';
  status: 'success' | 'failed' | 'partial';
  recordsProcessed: number;
  httpStatus: number | null;
  message: string | null;
  durationMs: number;
  createdAt: string;
}

interface IntegrationsPayload {
  catalog: CatalogItem[];
  connections: CompanyConnection[];
  apiKeys: CompanyApiKeyItem[];
  recentLogs: SyncLogItem[];
}

const ACTIVITY_OPTIONS = [
  { key: 'fuel_transactions', label: 'Fuel Card Transactions (GL Journals)' },
  { key: 'invoices_topups', label: 'Wallet Top-Ups & Invoices (AP)' },
  { key: 'work_orders', label: 'Maintenance & Work Orders' },
  { key: 'low_balance_alerts', label: 'Low Balance Card Alerts' },
  { key: 'tamper_fraud_alerts', label: 'Device Tamper & Fuel Fraud Alerts' },
  { key: 'daily_digest', label: 'Daily Fleet Spend Summary' },
  { key: 'vehicles_telemetry', label: 'Vehicles & Odometer Telemetry' },
];

const API_BASE = 'https://api.energysmartng.com/api/v1';

const IntegrationsPage: React.FC = () => {
  const [data, setData] = useState<IntegrationsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'all' | 'erp' | 'alerts' | 'bi' | 'developer' | 'logs'>('all');
  const [search, setSearch] = useState('');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Connect / Configure modal state
  const [selectedProvider, setSelectedProvider] = useState<CatalogItem | null>(null);
  const [formConfig, setFormConfig] = useState<Record<string, any>>({});
  const [formSecret, setFormSecret] = useState('');
  const [saving, setSaving] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  // API Key modal state
  const [newKeyName, setNewKeyName] = useState('');
  const [creatingKey, setCreatingKey] = useState(false);
  const [revealedKey, setRevealedKey] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await api.get<IntegrationsPayload>('/client/integrations');
      setData(res.data);
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || err?.message || 'Failed to load integrations.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const connectionByKey = useMemo(() => {
    const map = new Map<string, CompanyConnection>();
    (data?.connections || []).forEach((c) => map.set(c.providerKey, c));
    return map;
  }, [data]);

  const filteredCatalog = useMemo(() => {
    const list = data?.catalog || [];
    const q = search.trim().toLowerCase();
    return list.filter((item) => {
      if (activeTab !== 'all' && activeTab !== 'logs' && item.category !== activeTab) return false;
      if (q) {
        const hay = `${item.name} ${item.tagline} ${item.description} ${item.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data, activeTab, search]);

  const stats = useMemo(() => {
    const conns = data?.connections || [];
    const connected = conns.filter((c) => c.status === 'connected').length;
    const totalSynced = conns.reduce((s, c) => s + (c.totalSyncedRecords || 0), 0);
    const activeKeys = (data?.apiKeys || []).filter((k) => k.isActive).length;
    const latestSync = conns
      .map((c) => c.lastSyncAt)
      .filter(Boolean)
      .sort()
      .reverse()[0] || null;
    return { connected, totalSynced, activeKeys, latestSync };
  }, [data]);

  const openConnectModal = (item: CatalogItem) => {
    const existing = connectionByKey.get(item.providerKey);
    const exCfg = existing?.config || {};
    setSelectedProvider(item);
    setFormConfig({
      ...exCfg,
      activities: exCfg['activities'] || item.defaultActivities,
      syncFrequency: exCfg['syncFrequency'] || (item.category === 'alerts' ? 'realtime' : 'daily'),
      glFuelAccount: exCfg['glFuelAccount'] || '6100-FUEL',
      apVendorCode: exCfg['apVendorCode'] || 'ENERGYSMART-NG',
      costCenter: exCfg['costCenter'] || 'FLEET-OPS',
    });
    setFormSecret('');
  };

  const handleToggleActivity = (activityKey: string) => {
    const current: string[] = Array.isArray(formConfig['activities']) ? formConfig['activities'] : [];
    const next = current.includes(activityKey)
      ? current.filter((k) => k !== activityKey)
      : [...current, activityKey];
    setFormConfig((prev) => ({ ...prev, activities: next }));
  };

  const handleSaveConnection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedProvider) return;
    setSaving(true);
    setBanner(null);
    try {
      await api.post('/client/integrations/connect', {
        providerKey: selectedProvider.providerKey,
        config: formConfig,
        secret: formSecret.trim() || undefined,
      });
      setBanner({
        type: 'success',
        text: `${selectedProvider.name} integration saved! You can now run a live Test or Sync Now.`,
      });
      setSelectedProvider(null);
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || err?.message || 'Failed to save integration.' });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (conn: CompanyConnection) => {
    setBusyId(`test:${conn.id}`);
    setBanner(null);
    try {
      const res = await api.post(`/client/integrations/${conn.id}/test`);
      setBanner({
        type: res.data.status === 'success' ? 'success' : 'error',
        text: `${conn.displayName} Test: ${res.data.message}`,
      });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Connection test failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleSyncNow = async (conn: CompanyConnection) => {
    setBusyId(`sync:${conn.id}`);
    setBanner(null);
    try {
      const res = await api.post(`/client/integrations/${conn.id}/sync`);
      setBanner({
        type: res.data.status === 'success' ? 'success' : 'error',
        text: `${conn.displayName} Sync: ${res.data.message}`,
      });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Sync failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleDisconnect = async (conn: CompanyConnection) => {
    if (!window.confirm(`Disconnect ${conn.displayName} from FleetOS?`)) return;
    setBusyId(`del:${conn.id}`);
    try {
      await api.delete(`/client/integrations/${conn.id}`);
      setBanner({ type: 'success', text: `Disconnected ${conn.displayName}.` });
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to disconnect.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleExportJournal = async (providerKey: string, format: 'csv' | 'json' = 'csv') => {
    try {
      const res = await api.get(`/client/integrations/export/${providerKey}?format=${format}`, {
        responseType: 'blob',
      });
      const blob = new Blob([res.data], { type: format === 'json' ? 'application/json' : 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `fleetos_${providerKey}_journal_${new Date().toISOString().split('T')[0]}.${format}`;
      a.click();
      URL.revokeObjectURL(url);
      setBanner({ type: 'success', text: `Downloaded ${providerKey.toUpperCase()} journal (${format.toUpperCase()}).` });
      loadData();
    } catch (err: any) {
      setBanner({ type: 'error', text: 'Failed to export ERP journal.' });
    }
  };

  const handleCreateApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim()) return;
    setCreatingKey(true);
    setBanner(null);
    try {
      const res = await api.post('/client/integrations/api-keys', { name: newKeyName.trim() });
      setRevealedKey(res.data.rawKey);
      setNewKeyName('');
      await loadData();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to create API key.' });
    } finally {
      setCreatingKey(false);
    }
  };

  const handleRevokeKey = async (id: string, name: string) => {
    if (!window.confirm(`Revoke API key "${name}"? Any Power BI or ERP feed using it will stop working.`)) return;
    try {
      await api.delete(`/client/integrations/api-keys/${id}`);
      setBanner({ type: 'success', text: `Revoked API key "${name}".` });
      await loadData();
    } catch {
      setBanner({ type: 'error', text: 'Failed to revoke API key.' });
    }
  };

  const copyText = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setBanner({ type: 'success', text: `Copied ${label} to clipboard.` });
  };

  const tabs: Array<{ id: typeof activeTab; label: string }> = [
    { id: 'all', label: 'All Apps' },
    { id: 'erp', label: 'ERP & Accounting' },
    { id: 'alerts', label: 'Alerts & Messaging' },
    { id: 'bi', label: 'BI & Spreadsheets' },
    { id: 'developer', label: 'Developer & API Keys' },
    { id: 'logs', label: `Sync Logs (${data?.recentLogs?.length || 0})` },
  ];

  return (
    <DashboardLayout>
      <div className="flex-1 flex flex-col h-full bg-gray-50 overflow-hidden">
        <PageHeader />
        <main className="flex-1 overflow-y-auto py-6 px-6 lg:px-10 space-y-6">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold tracking-tight text-gray-900">Integrations &amp; ERP Directory</h1>
              <p className="text-xs text-gray-500 mt-0.5">
                Connect FleetOS to Microsoft Dynamics 365, SAP, Odoo, Sage, Slack, Teams, Power BI, and custom webhooks
              </p>
            </div>
            <button
              type="button"
              onClick={loadData}
              disabled={loading}
              className="px-3.5 py-1.5 bg-white border border-gray-200 text-gray-700 text-xs font-semibold rounded-lg hover:bg-gray-50 transition-colors"
            >
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          {banner && (
            <div
              className={`p-3.5 rounded-xl border text-xs font-medium flex items-center justify-between ${
                banner.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              <span>{banner.text}</span>
              <button type="button" onClick={() => setBanner(null)} className="ml-4 font-bold opacity-70 hover:opacity-100">
                ✕
              </button>
            </div>
          )}

          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Connected Apps</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-gray-900 mt-1">{stats.connected}</p>
              <p className="text-xs text-gray-500 mt-1">Out of {data?.catalog?.length || 13} available</p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Records Synced</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-emerald-600 mt-1">
                {stats.totalSynced.toLocaleString()}
              </p>
              <p className="text-xs text-gray-500 mt-1">Transactions &amp; journals pushed</p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Active API Keys</p>
              <p className="text-2xl font-bold tracking-tight tabular-nums text-gray-900 mt-1">{stats.activeKeys}</p>
              <p className="text-xs text-gray-500 mt-1">For Power BI, Sheets &amp; ERP feeds</p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-400">Last Sync Activity</p>
              <p className="text-sm font-bold text-gray-900 mt-2 truncate">
                {stats.latestSync ? new Date(stats.latestSync).toLocaleString() : 'No syncs yet'}
              </p>
              <p className="text-xs text-gray-500 mt-1">Automated hourly &amp; daily scheduler</p>
            </div>
          </div>

          {/* Category Tabs & Search */}
          <div className="bg-white rounded-xl p-3 border border-gray-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveTab(t.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    activeTab === t.id
                      ? 'bg-gray-900 text-white'
                      : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            {activeTab !== 'logs' && (
              <div className="relative min-w-[220px]">
                <svg className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search ERPs, Slack, Power BI..."
                  className="w-full pl-9 pr-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 focus:bg-white"
                />
              </div>
            )}
          </div>

          {/* Main Tab Views */}
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center bg-white rounded-xl border border-gray-200">
              <div className="w-8 h-8 border-4 border-orange-500 border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-gray-500 mt-3">Loading integrations directory...</p>
            </div>
          ) : activeTab === 'logs' ? (
            /* ── Sync Logs Table ── */
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-gray-50 border-b border-gray-200 text-[11px] font-semibold text-gray-500 uppercase tracking-wider">
                    <th className="py-3 px-5">Timestamp</th>
                    <th className="py-3 px-5">Integration</th>
                    <th className="py-3 px-5">Trigger</th>
                    <th className="py-3 px-5">Status</th>
                    <th className="py-3 px-5">Records</th>
                    <th className="py-3 px-5">Duration</th>
                    <th className="py-3 px-5">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-xs">
                  {(data?.recentLogs || []).length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-gray-500">
                        No integration sync logs yet. Connect an ERP or export a journal to see activity here.
                      </td>
                    </tr>
                  ) : (
                    (data?.recentLogs || []).map((log) => (
                      <tr key={log.id} className="hover:bg-gray-50/60">
                        <td className="py-3 px-5 text-gray-600 whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-5 font-semibold text-gray-900 uppercase">{log.providerKey}</td>
                        <td className="py-3 px-5 capitalize text-gray-600">{log.trigger}</td>
                        <td className="py-3 px-5">
                          <span
                            className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold capitalize ${
                              log.status === 'success'
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-red-50 text-red-700'
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                        <td className="py-3 px-5 font-semibold tabular-nums text-gray-900">{log.recordsProcessed}</td>
                        <td className="py-3 px-5 text-gray-500 tabular-nums">{log.durationMs} ms</td>
                        <td className="py-3 px-5 text-gray-600 max-w-md truncate" title={log.message || ''}>
                          {log.message || '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Directory Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                {filteredCatalog.map((item) => {
                  const conn = connectionByKey.get(item.providerKey);
                  const isConnected = Boolean(conn && conn.status === 'connected');
                  const isError = Boolean(conn && conn.status === 'error');
                  return (
                    <div
                      key={item.providerKey}
                      className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm hover:border-gray-300 hover:shadow-md transition-all flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3 mb-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {item.logoUrl ? (
                              <div className="w-11 h-11 rounded-xl bg-white border border-gray-200 flex items-center justify-center p-1.5 shrink-0 shadow-sm overflow-hidden">
                                <img src={item.logoUrl} alt={item.name} className="w-full h-full object-contain" />
                              </div>
                            ) : (
                              <div
                                className="w-11 h-11 rounded-xl flex items-center justify-center text-white font-bold text-xs tracking-tight shrink-0 shadow-sm"
                                style={{ backgroundColor: item.brandColor }}
                              >
                                {item.shortCode}
                              </div>
                            )}
                            <div className="min-w-0">
                              <h3 className="text-[14px] font-semibold text-gray-900 tracking-tight truncate" title={item.name}>
                                {item.name}
                              </h3>
                              <p className="text-[11px] font-medium text-gray-500 truncate">{item.tagline}</p>
                            </div>
                          </div>
                          {isConnected ? (
                            <span className="px-2 py-0.5 text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full shrink-0">
                              Connected
                            </span>
                          ) : isError ? (
                            <span className="px-2 py-0.5 text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200 rounded-full shrink-0">
                              Needs attention
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 text-[10px] font-semibold bg-gray-100 text-gray-500 rounded-full shrink-0">
                              Available
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-gray-600 leading-relaxed mb-4">{item.description}</p>

                        {conn?.lastSyncMessage && (
                          <div className="mb-4 px-3 py-2 rounded-lg bg-gray-50 border border-gray-100 text-[11px] text-gray-600 truncate" title={conn.lastSyncMessage}>
                            Last status: <span className="font-medium text-gray-800">{conn.lastSyncMessage}</span>
                          </div>
                        )}
                      </div>

                      <div className="pt-3 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openConnectModal(item)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                              conn
                                ? 'bg-gray-900 hover:bg-gray-800 text-white'
                                : 'bg-orange-500 hover:bg-orange-600 text-white'
                            }`}
                          >
                            {conn ? 'Configure' : 'Connect'}
                          </button>

                          {conn && (
                            <>
                              <button
                                type="button"
                                disabled={busyId === `test:${conn.id}`}
                                onClick={() => handleTest(conn)}
                                className="px-2.5 py-1.5 bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-lg text-xs font-semibold transition-colors"
                              >
                                {busyId === `test:${conn.id}` ? 'Testing...' : 'Test'}
                              </button>
                              <button
                                type="button"
                                disabled={busyId === `sync:${conn.id}`}
                                onClick={() => handleSyncNow(conn)}
                                className="px-2.5 py-1.5 bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-lg text-xs font-semibold transition-colors"
                              >
                                {busyId === `sync:${conn.id}` ? 'Syncing...' : 'Sync'}
                              </button>
                            </>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          {item.supportsJournalExport && (
                            <button
                              type="button"
                              onClick={() => handleExportJournal(item.providerKey, 'csv')}
                              className="text-[11px] font-semibold text-gray-500 hover:text-gray-900 transition-colors"
                              title="Download ERP-mapped General Journal CSV"
                            >
                              CSV ↓
                            </button>
                          )}
                          {conn && (
                            <button
                              type="button"
                              disabled={busyId === `del:${conn.id}`}
                              onClick={() => handleDisconnect(conn)}
                              className="text-[11px] font-semibold text-red-500 hover:text-red-700 transition-colors"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Developer & BI API Keys Section (shown on All, BI, or Developer tabs) */}
              {(activeTab === 'all' || activeTab === 'bi' || activeTab === 'developer') && (
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <h2 className="text-base font-semibold text-gray-900">Company API Keys &amp; Live BI Feeds</h2>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Generate scoped API keys for Microsoft Power BI, Google Sheets, Power Automate, or custom ERP pull scripts
                      </p>
                    </div>
                    <form onSubmit={handleCreateApiKey} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newKeyName}
                        onChange={(e) => setNewKeyName(e.target.value)}
                        placeholder="Key name (e.g. Power BI Prod)"
                        className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                      />
                      <button
                        type="submit"
                        disabled={creatingKey || !newKeyName.trim()}
                        className="px-3.5 py-1.5 bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap"
                      >
                        {creatingKey ? 'Generating...' : '+ Generate Key'}
                      </button>
                    </form>
                  </div>

                  {revealedKey && (
                    <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="text-xs font-bold text-amber-900">
                          Copy your new API key now — it will not be shown again:
                        </p>
                        <button
                          type="button"
                          onClick={() => setRevealedKey(null)}
                          className="text-xs font-semibold text-amber-700 hover:text-amber-900"
                        >
                          Dismiss
                        </button>
                      </div>
                      <div className="flex items-center gap-2">
                        <code className="flex-1 px-3 py-2 bg-white border border-amber-200 rounded-lg text-xs font-mono text-gray-900 select-all break-all">
                          {revealedKey}
                        </code>
                        <button
                          type="button"
                          onClick={() => copyText(revealedKey, 'API key')}
                          className="px-3 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold rounded-lg shrink-0"
                        >
                          Copy Key
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Feed URLs quick reference */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/80">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                          Live Transactions Feed (JSON / CSV)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(`${API_BASE}/integrations/feed/transactions?format=csv&days=30&apiKey=YOUR_KEY`, 'Transactions Feed URL')
                          }
                          className="text-[11px] font-semibold text-orange-600 hover:text-orange-700"
                        >
                          Copy URL
                        </button>
                      </div>
                      <code className="text-[11px] font-mono text-gray-700 break-all">
                        {API_BASE}/integrations/feed/transactions?format=json&amp;days=30
                      </code>
                    </div>
                    <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200/80">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                          Live Fleet Vehicles Feed (JSON / CSV)
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            copyText(`${API_BASE}/integrations/feed/vehicles?format=csv&apiKey=YOUR_KEY`, 'Vehicles Feed URL')
                          }
                          className="text-[11px] font-semibold text-orange-600 hover:text-orange-700"
                        >
                          Copy URL
                        </button>
                      </div>
                      <code className="text-[11px] font-mono text-gray-700 break-all">
                        {API_BASE}/integrations/feed/vehicles?format=json
                      </code>
                    </div>
                  </div>

                  {/* Active Keys Table */}
                  {(data?.apiKeys || []).length > 0 && (
                    <div className="overflow-x-auto border border-gray-100 rounded-xl">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="bg-gray-50 border-b border-gray-100 text-[11px] font-semibold text-gray-500 uppercase">
                            <th className="py-2.5 px-4">Key Name</th>
                            <th className="py-2.5 px-4">Prefix</th>
                            <th className="py-2.5 px-4">Last Used</th>
                            <th className="py-2.5 px-4">Created</th>
                            <th className="py-2.5 px-4 text-right">Action</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                          {(data?.apiKeys || []).map((k) => (
                            <tr key={k.id}>
                              <td className="py-2.5 px-4 font-semibold text-gray-900">{k.name}</td>
                              <td className="py-2.5 px-4 font-mono text-gray-600">{k.keyPrefix}</td>
                              <td className="py-2.5 px-4 text-gray-500">
                                {k.lastUsedAt ? new Date(k.lastUsedAt).toLocaleString() : 'Never'}
                              </td>
                              <td className="py-2.5 px-4 text-gray-500">
                                {new Date(k.createdAt).toLocaleDateString()}
                              </td>
                              <td className="py-2.5 px-4 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleRevokeKey(k.id, k.name)}
                                  className="text-red-600 hover:text-red-700 font-semibold"
                                >
                                  Revoke
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Connect / Configure Modal */}
      {selectedProvider && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div className="flex items-center gap-3">
                {selectedProvider.logoUrl ? (
                  <div className="w-9 h-9 rounded-lg bg-white border border-gray-200 flex items-center justify-center p-1 shrink-0 overflow-hidden">
                    <img src={selectedProvider.logoUrl} alt={selectedProvider.name} className="w-full h-full object-contain" />
                  </div>
                ) : (
                  <div
                    className="w-9 h-9 rounded-lg flex items-center justify-center text-white font-bold text-xs shrink-0"
                    style={{ backgroundColor: selectedProvider.brandColor }}
                  >
                    {selectedProvider.shortCode}
                  </div>
                )}
                <div>
                  <h2 className="text-base font-bold text-gray-900">Connect {selectedProvider.name}</h2>
                  <p className="text-xs text-gray-500">{selectedProvider.tagline}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedProvider(null)}
                className="text-gray-400 hover:text-gray-600 text-lg font-bold px-2"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveConnection} className="flex-1 overflow-y-auto p-6 space-y-5">
              {/* Provider-specific credential / endpoint fields */}
              <div className="space-y-3.5">
                {selectedProvider.fields.map((field) => (
                  <div key={field.key}>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      {field.label}
                      {field.required && <span className="text-red-500 ml-0.5">*</span>}
                    </label>
                    {field.isSecret ? (
                      <input
                        type="password"
                        value={formSecret}
                        onChange={(e) => setFormSecret(e.target.value)}
                        required={field.required && !connectionByKey.get(selectedProvider.providerKey)?.hasSecret}
                        placeholder={
                          connectionByKey.get(selectedProvider.providerKey)?.hasSecret
                            ? '•••••••• (saved — leave blank to keep existing)'
                            : field.placeholder
                        }
                        className="w-full px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 focus:bg-white"
                      />
                    ) : (
                      <input
                        type={field.type || 'text'}
                        value={formConfig[field.key] || ''}
                        onChange={(e) => setFormConfig((prev) => ({ ...prev, [field.key]: e.target.value }))}
                        required={field.required}
                        placeholder={field.placeholder}
                        className="w-full px-3.5 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 focus:bg-white"
                      />
                    )}
                  </div>
                ))}
              </div>

              {/* ERP Accounting Mapping (for ERP category) */}
              {selectedProvider.category === 'erp' && (
                <div className="pt-4 border-t border-gray-100 space-y-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-400">
                    General Ledger &amp; Cost Center Mapping
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-700 mb-1">Fuel Expense GL</label>
                      <input
                        type="text"
                        value={formConfig['glFuelAccount'] || ''}
                        onChange={(e) => setFormConfig((prev) => ({ ...prev, glFuelAccount: e.target.value }))}
                        placeholder="6100-FUEL"
                        className="w-full px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-700 mb-1">AP Vendor Code</label>
                      <input
                        type="text"
                        value={formConfig['apVendorCode'] || ''}
                        onChange={(e) => setFormConfig((prev) => ({ ...prev, apVendorCode: e.target.value }))}
                        placeholder="ENERGYSMART-NG"
                        className="w-full px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-gray-700 mb-1">Default Cost Center</label>
                      <input
                        type="text"
                        value={formConfig['costCenter'] || ''}
                        onChange={(e) => setFormConfig((prev) => ({ ...prev, costCenter: e.target.value }))}
                        placeholder="FLEET-OPS"
                        className="w-full px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Sync Frequency & Activities */}
              <div className="pt-4 border-t border-gray-100 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Sync Frequency</label>
                    <select
                      value={formConfig['syncFrequency'] || 'daily'}
                      onChange={(e) => setFormConfig((prev) => ({ ...prev, syncFrequency: e.target.value }))}
                      className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-800"
                    >
                      <option value="realtime">Real-time (Instant)</option>
                      <option value="hourly">Hourly</option>
                      <option value="daily">Daily (Midnight UTC)</option>
                      <option value="manual">Manual Only</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-2">FleetOS Activities to Sync</label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {ACTIVITY_OPTIONS.map((act) => {
                      const checked = Array.isArray(formConfig['activities']) && formConfig['activities'].includes(act.key);
                      return (
                        <label
                          key={act.key}
                          className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                            checked ? 'bg-orange-50/50 border-orange-300 text-gray-900 font-medium' : 'bg-white border-gray-200 text-gray-600'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => handleToggleActivity(act.key)}
                            className="accent-orange-500"
                          />
                          <span className="truncate">{act.label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-gray-100 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setSelectedProvider(null)}
                  className="px-4 py-2 bg-white border border-gray-200 text-gray-700 text-xs font-semibold rounded-lg hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold rounded-lg disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Integration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default IntegrationsPage;
