import React, { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import {
  getFraudOverview,
  runFraudAuditScan,
  getFraudAuditLogs,
  updateFraudAlertStatus,
  freezeCardForFraudAlert,
  updateFraudRules,
  getAlertDashcamEvidence,
  type FraudOverviewResponse,
  type FraudAlertRecord,
  type FraudAlertStatus,
  type FraudRulesConfig,
  type AuditChecklistResponse,
  type FraudCategory,
  type AlertDashcamResponse,
} from '@/services/fraudApi';
import { FRAUD_PLAYBOOK_CASES } from '@/data/fraudPlaybook';
import {
  StationsReceiptsPanel,
  ApprovalsSecurityPanel,
  DashcamEvidenceModal,
} from '@/components/FraudGovernancePanels';

type ActiveTab = 'alerts' | 'audit' | 'stations' | 'approvals' | 'playbook' | 'rules';

const CATEGORY_LABELS: Record<FraudCategory, string> = {
  INTERNAL_DRIVER: 'Internal & Driver',
  COLLUSION_STATION: 'Collusion & Station',
  EXTERNAL_CYBER: 'External & Cyber',
};

const SEVERITY_PILL: Record<string, string> = {
  CRITICAL: 'bg-red-100 text-red-800 border border-red-200',
  HIGH: 'bg-orange-100 text-orange-800 border border-orange-200',
  MEDIUM: 'bg-amber-100 text-amber-800 border border-amber-200',
  LOW: 'bg-slate-100 text-slate-700 border border-slate-200',
};

const STATUS_PILL: Record<string, string> = {
  OPEN: 'bg-red-50 text-red-700 border border-red-200',
  INVESTIGATING: 'bg-blue-50 text-blue-700 border border-blue-200',
  CONFIRMED_FRAUD: 'bg-rose-100 text-rose-800 border border-rose-200',
  FALSE_POSITIVE: 'bg-gray-100 text-gray-700 border border-gray-200',
  RESOLVED: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
};

const AUDIT_PILL: Record<string, string> = {
  FLAGGED: 'bg-red-100 text-red-800 border border-red-200',
  REVIEW: 'bg-amber-100 text-amber-800 border border-amber-200',
  PASS: 'bg-emerald-100 text-emerald-800 border border-emerald-200',
};

const FraudCenterPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('alerts');
  const [overview, setOverview] = useState<FraudOverviewResponse | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditChecklistResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [savingRules, setSavingRules] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [severityFilter, setSeverityFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [auditDays, setAuditDays] = useState(30);
  const [playbookCategory, setPlaybookCategory] = useState<string>('ALL');

  // Expanded alert & rules form
  const [expandedAlertId, setExpandedAlertId] = useState<string | null>(null);
  const [rulesDraft, setRulesDraft] = useState<FraudRulesConfig | null>(null);
  const [busyAlertId, setBusyAlertId] = useState<string | null>(null);
  const [dashcamModalData, setDashcamModalData] = useState<AlertDashcamResponse | null>(null);
  const [dashcamModalLoading, setDashcamModalLoading] = useState(false);

  const handleOpenDashcamEvidence = async (alert: FraudAlertRecord) => {
    setDashcamModalLoading(true);
    setDashcamModalData(null);
    try {
      const res = await getAlertDashcamEvidence(alert.id);
      setDashcamModalData(res);
    } catch {
      setDashcamModalData({
        alertId: alert.id,
        ...(alert.vehiclePlate ? { plateNumber: alert.vehiclePlate } : {}),
        hasCamera: false,
        message: 'Could not query Tracksolid Pro media events for this alert.',
        events: [],
      });
    } finally {
      setDashcamModalLoading(false);
    }
  };

  const loadOverview = async () => {
    try {
      const data = await getFraudOverview({
        category: categoryFilter,
        severity: severityFilter,
        status: statusFilter,
        ...(searchTerm.trim() ? { search: searchTerm.trim() } : {}),
      });
      setOverview(data);
      if (!rulesDraft && data.rules) {
        setRulesDraft(data.rules);
      }
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to load Fraud Center data.' });
    }
  };

  const loadAuditLogs = async (days = auditDays) => {
    try {
      const data = await getFraudAuditLogs(days);
      setAuditLogs(data);
    } catch {
      // ignore if empty
    }
  };

  useEffect(() => {
    setLoading(true);
    Promise.all([loadOverview(), loadAuditLogs(auditDays)]).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categoryFilter, severityFilter, statusFilter]);

  const handleRunScan = async () => {
    setScanning(true);
    setBanner(null);
    try {
      const res = await runFraudAuditScan(auditDays);
      await Promise.all([loadOverview(), loadAuditLogs(auditDays)]);
      setBanner({
        type: 'success',
        text: `Fraud scan complete: analyzed ${res.scannedTransactions} card transactions and detected ${res.alertsCreated} new alert(s).`,
      });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Fraud scan failed.' });
    } finally {
      setScanning(false);
    }
  };

  const handleStatusChange = async (alert: FraudAlertRecord, status: FraudAlertStatus) => {
    setBusyAlertId(alert.id);
    try {
      await updateFraudAlertStatus(alert.id, status);
      await loadOverview();
      setBanner({ type: 'success', text: `Alert "${alert.title}" marked as ${status.replace('_', ' ')}.` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to update alert status.' });
    } finally {
      setBusyAlertId(null);
    }
  };

  const handleFreezeCard = async (alert: FraudAlertRecord) => {
    if (!window.confirm(`Freeze fuel card for ${alert.vehiclePlate || 'this vehicle'} immediately?`)) return;
    setBusyAlertId(alert.id);
    try {
      await freezeCardForFraudAlert(alert.id, `Frozen from Fraud Center (${alert.fraudType})`);
      await loadOverview();
      setBanner({ type: 'success', text: `Fuel card for ${alert.vehiclePlate || 'vehicle'} has been locked.` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Could not freeze card.' });
    } finally {
      setBusyAlertId(null);
    }
  };

  const handleSaveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rulesDraft) return;
    setSavingRules(true);
    setBanner(null);
    try {
      const res = await updateFraudRules(rulesDraft);
      setRulesDraft(res.rules);
      setBanner({ type: 'success', text: 'Fraud detection rules and automated thresholds saved.' });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || 'Failed to save fraud rules.' });
    } finally {
      setSavingRules(false);
    }
  };

  const exportAuditCsv = () => {
    if (!auditLogs?.rows?.length) return;
    const headers = [
      'Timestamp',
      'Reference',
      'Plate',
      'Driver',
      'Merchant',
      'Verified Merchant',
      'Amount (NGN)',
      'Expected Liters',
      'Actual Liters',
      'Distance (km)',
      'Off-Hours',
      'Audit Status',
      'Flags',
    ];
    const lines = auditLogs.rows.map((r) => [
      new Date(r.timestamp).toLocaleString(),
      r.reference || '',
      r.plateNumber,
      r.driverName,
      `"${(r.merchantName || '').replace(/"/g, '""')}"`,
      r.merchantVerified ? 'Yes' : 'No',
      r.amount,
      r.expectedLiters ?? '',
      r.actualLiters ?? '',
      r.distanceKm ?? '',
      r.offHours ? 'Yes' : 'No',
      r.auditStatus,
      `"${r.flags.map((f) => f.title).join('; ').replace(/"/g, '""')}"`,
    ].join(','));

    const csv = [headers.join(','), ...lines].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fleetos-fuel-audit-${auditDays}d.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filteredPlaybook = useMemo(() => {
    if (playbookCategory === 'ALL') return FRAUD_PLAYBOOK_CASES;
    return FRAUD_PLAYBOOK_CASES.filter((c) => c.category === playbookCategory);
  }, [playbookCategory]);

  const playbookByType = useMemo(() => {
    const map = new Map(FRAUD_PLAYBOOK_CASES.map((c) => [c.fraudType, c]));
    return map;
  }, []);

  const kpis = overview?.kpis;

  return (
    <DashboardLayout>
      <>
        <PageHeader />
        <main className="flex-1 overflow-y-auto bg-gray-50">
          <div className="px-4 sm:px-6 lg:px-8 py-8 max-w-7xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Fraud & Risk Center</h1>
            <p className="text-sm text-gray-500 mt-0.5">
              Automated fuel card anomaly engine, 17-scenario fraud playbook, and fuel log audit checklist
            </p>
          </div>
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={handleRunScan}
              disabled={scanning}
              className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-sm font-medium shadow-sm transition-colors"
            >
              {scanning ? 'Scanning Fleet...' : `Run Fraud Scan (${auditDays}d)`}
            </button>
            <button
              onClick={() => Promise.all([loadOverview(), loadAuditLogs(auditDays)])}
              className="px-3.5 py-2 rounded-lg bg-white border border-gray-200 hover:bg-gray-50 text-gray-700 text-sm font-medium shadow-sm transition-colors"
            >
              Refresh
            </button>
          </div>
        </div>

        {banner && (
          <div
            className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between ${
              banner.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-800'
            }`}
          >
            <span>{banner.text}</span>
            <button onClick={() => setBanner(null)} className="text-xs font-semibold ml-4 underline">
              Dismiss
            </button>
          </div>
        )}

        {/* KPI Cards (clean uniform borders, single-line badges) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide truncate">Open Risk Alerts</span>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 font-semibold whitespace-nowrap shrink-0">
                {kpis?.criticalAlerts ?? 0} Critical
              </span>
            </div>
            <div className="mt-2.5 text-2xl font-bold text-gray-900">{kpis?.openAlerts ?? 0}</div>
            <div className="mt-1 text-xs text-gray-500">{kpis?.totalAlerts ?? 0} total historical alerts</div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide truncate">Amount at Risk</span>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-semibold whitespace-nowrap shrink-0">
                Risk {kpis?.avgRiskScore ?? 0}/100
              </span>
            </div>
            <div className="mt-2.5 text-2xl font-bold text-gray-900">
              ₦{(kpis?.amountAtRisk ?? 0).toLocaleString()}
            </div>
            <div className="mt-1 text-xs text-gray-500">Across open & investigating alerts</div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide truncate">Confirmed Fraud</span>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 font-semibold whitespace-nowrap shrink-0">
                17 Rules
              </span>
            </div>
            <div className="mt-2.5 text-2xl font-bold text-gray-900">{kpis?.confirmedFraud ?? 0}</div>
            <div className="mt-1 text-xs text-gray-500">Verified incidents escalated</div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide truncate">Fleet Protection</span>
              <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-semibold whitespace-nowrap shrink-0">
                Active
              </span>
            </div>
            <div className="mt-2.5 text-2xl font-bold text-gray-900">{kpis?.monitoredVehicles ?? 0} Vehicles</div>
            <div className="mt-1 text-xs text-gray-500">{kpis?.lockedCards ?? 0} card(s) currently locked</div>
          </div>
        </div>

        {/* Tab Bar */}
        <div className="bg-white rounded-xl border border-gray-200 p-1.5 inline-flex flex-wrap gap-1 shadow-sm">
          {[
            { id: 'alerts', label: `Live Alerts (${overview?.alerts?.length ?? 0})` },
            { id: 'audit', label: `Audit Checklist (${auditLogs?.rows?.length ?? 0})` },
            { id: 'stations', label: 'Stations & Receipts' },
            { id: 'approvals', label: 'Approvals & 2FA' },
            { id: 'playbook', label: '17-Case Playbook' },
            { id: 'rules', label: 'Detection Rules' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as ActiveTab)}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'bg-orange-600 text-white shadow-sm'
                  : 'text-gray-600 hover:bg-gray-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* ── TAB 1: LIVE FRAUD ALERTS ──────────────────────────────────────── */}
        {activeTab === 'alerts' && (
          <div className="space-y-6">
            {/* Filters */}
            <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-wrap items-center gap-3">
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadOverview()}
                placeholder="Search plate, driver, station, or alert..."
                className="flex-1 min-w-[200px] px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white"
              >
                <option value="ALL">All Categories</option>
                <option value="INTERNAL_DRIVER">Internal & Driver Fraud</option>
                <option value="COLLUSION_STATION">Collusion & Station Fraud</option>
                <option value="EXTERNAL_CYBER">External & Cyber Fraud</option>
              </select>
              <select
                value={severityFilter}
                onChange={(e) => setSeverityFilter(e.target.value)}
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white"
              >
                <option value="ALL">All Severities</option>
                <option value="CRITICAL">Critical</option>
                <option value="HIGH">High</option>
                <option value="MEDIUM">Medium</option>
                <option value="LOW">Low</option>
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="OPEN">Open</option>
                <option value="INVESTIGATING">Investigating</option>
                <option value="CONFIRMED_FRAUD">Confirmed Fraud</option>
                <option value="FALSE_POSITIVE">False Positive</option>
                <option value="RESOLVED">Resolved</option>
              </select>
              <button
                onClick={loadOverview}
                className="px-3 py-2 rounded-lg bg-gray-900 text-white text-sm font-medium hover:bg-gray-800"
              >
                Apply
              </button>
            </div>

            {/* Alert List */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              {loading ? (
                <div className="p-10 text-center text-sm text-gray-500">Loading fraud alerts...</div>
              ) : !overview?.alerts?.length ? (
                <div className="p-10 text-center space-y-3">
                  <div className="text-base font-semibold text-gray-800">No fraud alerts match your current filters</div>
                  <p className="text-sm text-gray-500 max-w-md mx-auto">
                    Click <strong>Run Fraud Scan ({auditDays}d)</strong> above to evaluate all recent card transactions and odometer logs against the Phase 1 rules engine.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {overview.alerts.map((alert) => {
                    const isExpanded = expandedAlertId === alert.id;
                    const playbookMatch = playbookByType.get(alert.fraudType);
                    const isLocked = String(alert.cardStatus || '').toUpperCase() === 'LOCKED';
                    return (
                      <div key={alert.id} className="p-4 hover:bg-gray-50/70 transition-colors">
                        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                          <div className="space-y-1 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${SEVERITY_PILL[alert.severity] || SEVERITY_PILL['MEDIUM']}`}>
                                {alert.severity} · Risk {alert.riskScore}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700 border border-gray-200">
                                {CATEGORY_LABELS[alert.category] || alert.category}
                              </span>
                              <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${STATUS_PILL[alert.status] || STATUS_PILL['OPEN']}`}>
                                {alert.status.replace('_', ' ')}
                              </span>
                              <span className="text-xs text-gray-400">
                                {new Date(alert.detectedAt).toLocaleString()}
                              </span>
                            </div>
                            <h3 className="text-sm font-semibold text-gray-900">{alert.title}</h3>
                            <p className="text-xs text-gray-600">{alert.description}</p>
                            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-500 pt-1">
                              {alert.vehiclePlate && <span><strong>Vehicle:</strong> {alert.vehiclePlate}</span>}
                              {alert.driverName && <span><strong>Driver:</strong> {alert.driverName}</span>}
                              {alert.merchantName && <span><strong>Station:</strong> {alert.merchantName}</span>}
                              {alert.amount > 0 && <span><strong>Amount:</strong> ₦{alert.amount.toLocaleString()}</span>}
                              {alert.expectedLiters != null && (
                                <span>
                                  <strong>Volume:</strong> ~{alert.expectedLiters}L paid
                                  {alert.actualLiters != null ? ` vs ${alert.actualLiters}L tank gain` : ''}
                                </span>
                              )}
                              {alert.distanceKm != null && <span><strong>GPS Distance:</strong> {alert.distanceKm} km</span>}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <select
                              disabled={busyAlertId === alert.id}
                              value={alert.status}
                              onChange={(e) => handleStatusChange(alert, e.target.value as FraudAlertStatus)}
                              className="px-2.5 py-1.5 border border-gray-200 rounded-lg text-xs bg-white font-medium"
                            >
                              <option value="OPEN">Open</option>
                              <option value="INVESTIGATING">Investigating</option>
                              <option value="CONFIRMED_FRAUD">Confirmed Fraud</option>
                              <option value="FALSE_POSITIVE">False Positive</option>
                              <option value="RESOLVED">Resolved</option>
                            </select>
                            {alert.cardId && (
                              <button
                                disabled={busyAlertId === alert.id || isLocked}
                                onClick={() => handleFreezeCard(alert)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                                  isLocked
                                    ? 'bg-gray-100 text-gray-500 cursor-not-allowed'
                                    : 'bg-red-600 hover:bg-red-700 text-white'
                                }`}
                              >
                                {isLocked ? 'Card Locked' : 'Freeze Card'}
                              </button>
                            )}
                            {alert.vehicleId && (
                              <button
                                onClick={() => handleOpenDashcamEvidence(alert)}
                                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-white border border-gray-200 hover:bg-gray-50 text-gray-700"
                              >
                                Dashcam Clips
                              </button>
                            )}
                            <button
                              onClick={() => setExpandedAlertId(isExpanded ? null : alert.id)}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium bg-gray-100 hover:bg-gray-200 text-gray-700"
                            >
                              {isExpanded ? 'Hide Details' : 'Inspect'}
                            </button>
                          </div>
                        </div>

                        {isExpanded && (
                          <div className="mt-3 pt-3 border-t border-gray-100 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                            <div className="bg-gray-50 rounded-lg p-3.5 border border-gray-200">
                              <div className="font-semibold text-gray-800 mb-2">Captured Anomaly Evidence</div>
                              {alert.evidence && Object.keys(alert.evidence).length > 0 ? (
                                <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                                  {Object.entries(alert.evidence).map(([k, v]) => (
                                    <div key={k} className="flex flex-col">
                                      <dt className="text-[10px] uppercase tracking-wide text-gray-400">
                                        {k.replace(/([A-Z])/g, ' $1').trim()}
                                      </dt>
                                      <dd className="font-semibold text-gray-800">
                                        {typeof v === 'number' ? v.toLocaleString() : String(v)}
                                      </dd>
                                    </div>
                                  ))}
                                </dl>
                              ) : (
                                <p className="text-xs text-gray-500">No extra telemetry payload recorded.</p>
                              )}
                            </div>
                            {playbookMatch && (
                              <div className="bg-orange-50/50 rounded-lg p-3 border border-orange-200 space-y-1.5">
                                <div className="font-semibold text-orange-900">
                                  Recommended Action — {playbookMatch.name}
                                </div>
                                <p className="text-gray-700"><strong>Audit Check:</strong> {playbookMatch.auditChecklist.actionIfFlagged}</p>
                                <p className="text-gray-700"><strong>Card Rule:</strong> {playbookMatch.prevention.cardRules}</p>
                                <p className="text-gray-700"><strong>Telematics:</strong> {playbookMatch.prevention.telematicsChecks}</p>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Top Risk Vehicles & Stations */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
                <h3 className="text-sm font-semibold text-gray-900 mb-3">Top Risk Vehicles</h3>
                {!overview?.topRiskVehicles?.length ? (
                  <p className="text-xs text-gray-500">No vehicles flagged yet.</p>
                ) : (
                  <div className="space-y-2">
                    {overview.topRiskVehicles.map((v) => (
                      <div key={v.plate} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-gray-50 border border-gray-100">
                        <div>
                          <div className="font-semibold text-gray-900">{v.plate}</div>
                          <div className="text-gray-500">{v.driver || 'Unassigned driver'}</div>
                        </div>
                        <div className="text-right">
                          <div className="font-semibold text-red-700">{v.count} alert(s) · ₦{Math.round(v.amount).toLocaleString()}</div>
                          <div className="text-gray-500">Max Risk {v.maxRisk}/100</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
                <h3 className="text-sm font-semibold text-gray-900 mb-3">Top Risk Stations / Merchants</h3>
                {!overview?.topRiskStations?.length ? (
                  <p className="text-xs text-gray-500">No stations flagged yet.</p>
                ) : (
                  <div className="space-y-2">
                    {overview.topRiskStations.map((s) => (
                      <div key={s.merchant} className="flex items-center justify-between text-xs p-2.5 rounded-lg bg-gray-50 border border-gray-100">
                        <div className="font-semibold text-gray-900 truncate max-w-[60%]">{s.merchant}</div>
                        <div className="text-right">
                          <div className="font-semibold text-orange-700">{s.count} alert(s) · ₦{Math.round(s.amount).toLocaleString()}</div>
                          <div className="text-gray-500">Max Risk {s.maxRisk}/100</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ── TAB 2: FUEL LOG AUDIT CHECKLIST ───────────────────────────────── */}
        {activeTab === 'audit' && (
          <div className="space-y-6">
            {/* Live Transaction Audit Table */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900">Live Fuel Log Audit Review</h3>
                  <p className="text-xs text-gray-500">
                    Benchmark Price: ₦{(auditLogs?.regionalPrice ?? 1380).toLocaleString()}/L ·{' '}
                    <span className="text-red-700 font-medium">{auditLogs?.summary?.flagged ?? 0} Flagged</span> ·{' '}
                    <span className="text-amber-700 font-medium">{auditLogs?.summary?.review ?? 0} Review</span> ·{' '}
                    <span className="text-emerald-700 font-medium">{auditLogs?.summary?.pass ?? 0} Pass</span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={auditDays}
                    onChange={(e) => {
                      const d = Number(e.target.value);
                      setAuditDays(d);
                      loadAuditLogs(d);
                    }}
                    className="px-3 py-1.5 border border-gray-200 rounded-lg text-xs bg-white"
                  >
                    <option value={7}>Last 7 Days</option>
                    <option value={30}>Last 30 Days</option>
                    <option value={90}>Last 90 Days</option>
                  </select>
                  <button
                    onClick={exportAuditCsv}
                    disabled={!auditLogs?.rows?.length}
                    className="px-3 py-1.5 rounded-lg bg-gray-900 hover:bg-gray-800 disabled:opacity-50 text-white text-xs font-medium"
                  >
                    Export CSV
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="min-w-full text-xs text-left">
                  <thead className="bg-gray-50 text-gray-600 uppercase text-[11px]">
                    <tr>
                      <th className="px-4 py-3">Date & Time</th>
                      <th className="px-4 py-3">Vehicle / Driver</th>
                      <th className="px-4 py-3">Station / Merchant</th>
                      <th className="px-4 py-3 text-right">Amount</th>
                      <th className="px-4 py-3 text-right">Est. / Actual L</th>
                      <th className="px-4 py-3 text-right">GPS Dist.</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3">Detected Flags</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {!auditLogs?.rows?.length ? (
                      <tr>
                        <td colSpan={8} className="px-4 py-8 text-center text-gray-500">
                          No card spend transactions found in the last {auditDays} days.
                        </td>
                      </tr>
                    ) : (
                      auditLogs.rows.map((row) => (
                        <tr key={row.id} className="hover:bg-gray-50/70">
                          <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                            <div>{new Date(row.timestamp).toLocaleDateString()}</div>
                            <div className="text-gray-400">
                              {new Date(row.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              {row.offHours && <span className="ml-1 text-amber-600 font-semibold">(Off-hrs)</span>}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="font-semibold text-gray-900">{row.plateNumber}</div>
                            <div className="text-gray-500">{row.driverName}</div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="text-gray-900 font-medium">{row.merchantName}</div>
                            <span className={`text-[10px] font-semibold ${row.merchantVerified ? 'text-emerald-700' : 'text-amber-700'}`}>
                              {row.merchantVerified ? '✓ Approved Station' : '⚠ Unverified Merchant'}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right font-semibold text-gray-900">
                            ₦{row.amount.toLocaleString()}
                          </td>
                          <td className="px-4 py-3 text-right text-gray-700">
                            {row.expectedLiters != null ? `~${row.expectedLiters}L` : '—'}
                            {row.actualLiters != null && (
                              <div className="text-gray-400">Tank: {row.actualLiters}L</div>
                            )}
                          </td>
                          <td className="px-4 py-3 text-right text-gray-700">
                            {row.distanceKm != null ? `${row.distanceKm} km` : '—'}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${AUDIT_PILL[row.auditStatus]}`}>
                              {row.auditStatus}
                            </span>
                          </td>
                          <td className="px-4 py-3 max-w-xs">
                            {row.flags.length === 0 ? (
                              <span className="text-gray-400">None</span>
                            ) : (
                              <div className="flex flex-wrap gap-1">
                                {row.flags.map((f) => (
                                  <span key={f.id} className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${SEVERITY_PILL[f.severity]}`}>
                                    {f.fraudType.replace(/_/g, ' ')}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Standard 17-Point Audit Checklist Table */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-gray-100">
                <h3 className="text-sm font-semibold text-gray-900">Standard 17-Case Fuel Log Audit Checklist</h3>
                <p className="text-xs text-gray-500">Ready-to-use audit criteria for weekly and monthly fleet fuel log reviews.</p>
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full text-xs text-left">
                  <thead className="bg-gray-50 text-gray-600 uppercase text-[11px]">
                    <tr>
                      <th className="px-4 py-3">#</th>
                      <th className="px-4 py-3">Fraud Scenario</th>
                      <th className="px-4 py-3">Log Fields to Check</th>
                      <th className="px-4 py-3">Pass Threshold</th>
                      <th className="px-4 py-3">Red Flag Trigger</th>
                      <th className="px-4 py-3">Action if Flagged</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {FRAUD_PLAYBOOK_CASES.map((c) => (
                      <tr key={c.id} className="hover:bg-gray-50/70">
                        <td className="px-4 py-3 font-semibold text-gray-500">{c.id}</td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-gray-900">{c.name}</div>
                          <div className="text-[11px] text-gray-400">{c.categoryLabel}</div>
                        </td>
                        <td className="px-4 py-3 font-mono text-[11px] text-gray-700">{c.auditChecklist.logFields}</td>
                        <td className="px-4 py-3 text-emerald-700">{c.auditChecklist.passThreshold}</td>
                        <td className="px-4 py-3 text-red-700">{c.auditChecklist.redFlagTrigger}</td>
                        <td className="px-4 py-3 text-gray-700">{c.auditChecklist.actionIfFlagged}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* ── TAB: STATIONS & RECEIPTS (PHASE 2) ───────────────────────────── */}
        {activeTab === 'stations' && (
          <StationsReceiptsPanel
            onNotify={(type, text) => setBanner({ type, text })}
            onAlertCreated={() => loadOverview()}
          />
        )}

        {/* ── TAB: APPROVALS & 2FA SECURITY (PHASE 3) ──────────────────────── */}
        {activeTab === 'approvals' && (
          <ApprovalsSecurityPanel onNotify={(type, text) => setBanner({ type, text })} />
        )}

        {/* ── TAB 3: 17-CASE FRAUD PLAYBOOK ─────────────────────────────────── */}
        {activeTab === 'playbook' && (
          <div className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {[
                { id: 'ALL', label: 'All 17 Scenarios' },
                { id: 'INTERNAL_DRIVER', label: 'Internal & Driver (8)' },
                { id: 'COLLUSION_STATION', label: 'Collusion & Station (4)' },
                { id: 'EXTERNAL_CYBER', label: 'External & Cyber (5)' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setPlaybookCategory(cat.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    playbookCategory === cat.id
                      ? 'bg-gray-900 text-white border-gray-900'
                      : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filteredPlaybook.map((item) => (
                <div key={item.id} className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-orange-600">
                        #{item.id} · {item.categoryLabel}
                      </span>
                      <h3 className="text-base font-bold text-gray-900 mt-0.5">{item.name}</h3>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold shrink-0 ${
                        item.automatedInFleetOS === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          : item.automatedInFleetOS === 'PARTIAL'
                            ? 'bg-amber-100 text-amber-800 border border-amber-200'
                            : 'bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {item.automatedInFleetOS === 'ACTIVE'
                        ? 'Auto-Detected'
                        : item.automatedInFleetOS === 'PARTIAL'
                          ? 'Assisted Check'
                          : 'Process Control'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-600">{item.summary}</p>

                  <div className="bg-red-50/60 border border-red-100 rounded-lg p-3">
                    <div className="text-xs font-semibold text-red-900 mb-1">Detection Red Flags</div>
                    <ul className="list-disc list-inside space-y-1 text-xs text-red-900/90">
                      {item.redFlags.map((rf, i) => (
                        <li key={i}>{rf}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 space-y-1.5 text-xs">
                    <div className="font-semibold text-gray-900">Prevention Controls</div>
                    <div><strong className="text-gray-700">Card Rules:</strong> <span className="text-gray-600">{item.prevention.cardRules}</span></div>
                    <div><strong className="text-gray-700">PIN Policy:</strong> <span className="text-gray-600">{item.prevention.pinPolicy}</span></div>
                    <div><strong className="text-gray-700">Telematics:</strong> <span className="text-gray-600">{item.prevention.telematicsChecks}</span></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── TAB 4: DETECTION RULES & CONTROLS ─────────────────────────────── */}
        {activeTab === 'rules' && rulesDraft && (
          <form onSubmit={handleSaveRules} className="bg-white rounded-xl border border-gray-200 p-6 shadow-sm space-y-6">
            <div>
              <h3 className="text-base font-semibold text-gray-900">Automated Fraud Detection Thresholds</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Customize how aggressively FleetOS flags transactions and whether critical alerts automatically lock the vehicle fuel card.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="block text-xs">
                <span className="font-medium text-gray-700">GPS Proximity Radius (meters)</span>
                <input
                  type="number"
                  min={100}
                  max={5000}
                  value={rulesDraft.proximityRadiusMeters}
                  onChange={(e) => setRulesDraft({ ...rulesDraft, proximityRadiusMeters: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                />
              </label>

              <label className="block text-xs">
                <span className="font-medium text-gray-700">Volume Shortfall Threshold (%)</span>
                <input
                  type="number"
                  min={5}
                  max={80}
                  value={rulesDraft.volumeVariancePct}
                  onChange={(e) => setRulesDraft({ ...rulesDraft, volumeVariancePct: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                />
              </label>

              <label className="block text-xs">
                <span className="font-medium text-gray-700">Tank Capacity Tolerance (%)</span>
                <input
                  type="number"
                  min={0}
                  max={30}
                  value={rulesDraft.tankCapacityTolerancePct}
                  onChange={(e) => setRulesDraft({ ...rulesDraft, tankCapacityTolerancePct: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                />
              </label>

              <label className="block text-xs">
                <span className="font-medium text-gray-700">Split Transaction Window (mins)</span>
                <input
                  type="number"
                  min={5}
                  max={120}
                  value={rulesDraft.splitWindowMinutes}
                  onChange={(e) => setRulesDraft({ ...rulesDraft, splitWindowMinutes: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                />
              </label>

              <label className="block text-xs">
                <span className="font-medium text-gray-700">Max Swipes / Hour (Velocity Burst)</span>
                <input
                  type="number"
                  min={2}
                  max={10}
                  value={rulesDraft.velocityMaxSwipesPerHour}
                  onChange={(e) => setRulesDraft({ ...rulesDraft, velocityMaxSwipesPerHour: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                />
              </label>

              <label className="block text-xs">
                <span className="font-medium text-gray-700">Impossible Travel Speed (km/h)</span>
                <input
                  type="number"
                  min={80}
                  max={300}
                  value={rulesDraft.impossibleTravelMaxKmh}
                  onChange={(e) => setRulesDraft({ ...rulesDraft, impossibleTravelMaxKmh: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                />
              </label>

              <label className="block text-xs">
                <span className="font-medium text-gray-700">Odometer GPS Divergence (%)</span>
                <input
                  type="number"
                  min={2}
                  max={40}
                  value={rulesDraft.odometerDivergencePct}
                  onChange={(e) => setRulesDraft({ ...rulesDraft, odometerDivergencePct: Number(e.target.value) })}
                  className="mt-1 w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              {[
                { key: 'flagOffHours', label: 'Flag Off-Hours & Curfew Refueling', desc: 'Triggers alerts for card spend inside company WAT curfew hours' },
                { key: 'flagNonFuelKeywords', label: 'Flag Non-Fuel Store Purchases', desc: 'Detects retail/mart/restaurant keywords and zero-fuel micro-spends' },
                { key: 'flagUnverifiedMerchants', label: 'Flag Unverified / Fictitious Merchants', desc: 'Checks merchant names against approved ESN filling stations' },
                { key: 'flagMaintenanceRefuel', label: 'Flag Refueling During Active Maintenance', desc: 'Alerts when a card is used while a vehicle has an open Work Order' },
                { key: 'autoFreezeOnCritical', label: 'Auto-Freeze Fuel Card on CRITICAL Fraud', desc: 'Automatically locks the Onafriq card on Phantom Refuel, Velocity Burst, Impossible Travel, or Zero-Fuel Theft' },
              ].map((toggle) => (
                <label
                  key={toggle.key}
                  className="flex items-start gap-3 p-3 rounded-lg border border-gray-200 hover:bg-gray-50 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean((rulesDraft as any)[toggle.key])}
                    onChange={(e) => setRulesDraft({ ...rulesDraft, [toggle.key]: e.target.checked })}
                    className="mt-1 h-4 w-4 accent-orange-600"
                  />
                  <div>
                    <div className="text-xs font-semibold text-gray-900">{toggle.label}</div>
                    <div className="text-[11px] text-gray-500">{toggle.desc}</div>
                  </div>
                </label>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingRules}
                className="px-5 py-2.5 rounded-lg bg-orange-600 hover:bg-orange-700 disabled:opacity-60 text-white text-sm font-semibold"
              >
                {savingRules ? 'Saving...' : 'Save Fraud Rules'}
              </button>
            </div>
          </form>
        )}
          </div>
        </main>
        <DashcamEvidenceModal
          data={dashcamModalData}
          loading={dashcamModalLoading}
          onClose={() => {
            setDashcamModalData(null);
            setDashcamModalLoading(false);
          }}
        />
      </>
    </DashboardLayout>
  );
};

export default FraudCenterPage;
