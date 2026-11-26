import React, { useEffect, useState } from 'react';
import { ShieldAlert, Building2, CheckCircle2, XCircle, AlertTriangle, Lock, RefreshCw } from 'lucide-react';
import { apiService } from '../../services/api';

type AdminFraudTab = 'alerts' | 'stations' | 'kyb' | 'approvals';

const FraudOversightPage: React.FC = () => {
  const [tab, setTab] = useState<AdminFraudTab>('alerts');
  const [data, setData] = useState<any>(null);
  const [twoFa, setTwoFa] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [search, setSearch] = useState('');
  const [stationName, setStationName] = useState('');
  const [stationStatus, setStationStatus] = useState<'BLACKLISTED' | 'WHITELISTED' | 'WATCHLIST'>('BLACKLISTED');
  const [stationReason, setStationReason] = useState('');
  const [busy, setBusy] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [ov, sec] = await Promise.all([
        apiService.getAdminFraudOverview(search.trim() ? { search: search.trim() } : undefined),
        apiService.getAdmin2FA().catch(() => null),
      ]);
      setData(ov);
      setTwoFa(sec);
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to load Fraud Oversight data.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAlertStatus = async (companyId: string, alertId: string, status: string) => {
    setBusy(true);
    try {
      await apiService.updateAdminFraudAlert(companyId, alertId, status);
      await loadAll();
      setBanner({ type: 'success', text: `Alert updated to ${status.replace('_', ' ')}.` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to update alert.' });
    } finally {
      setBusy(false);
    }
  };

  const handleGlobalStation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stationName.trim()) return;
    setBusy(true);
    try {
      await apiService.upsertGlobalStationWatchlist({
        merchantName: stationName.trim(),
        status: stationStatus,
        reason: stationReason.trim() || undefined,
      });
      setStationName('');
      setStationReason('');
      await loadAll();
      setBanner({ type: 'success', text: `Station "${stationName.trim()}" added to ESN Global ${stationStatus} list.` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to save global station rule.' });
    } finally {
      setBusy(false);
    }
  };

  const handleKybUpdate = async (companyId: string, status: string) => {
    setBusy(true);
    try {
      await apiService.updateCompanyKyb(companyId, status);
      await loadAll();
      setBanner({ type: 'success', text: `Company KYB status marked as ${status}.` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to update KYB status.' });
    } finally {
      setBusy(false);
    }
  };

  const handleApproval = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setBusy(true);
    try {
      await apiService.reviewAdminApproval(id, decision);
      await loadAll();
      setBanner({ type: 'success', text: `Approval request ${decision.toLowerCase()}.` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to review request.' });
    } finally {
      setBusy(false);
    }
  };

  const handleToggle2FA = async () => {
    if (!twoFa) return;
    setBusy(true);
    try {
      const res = await apiService.toggleAdmin2FA(!twoFa.enabled);
      setTwoFa({ ...twoFa, enabled: res.enabled });
      setBanner({ type: 'success', text: `Admin Email 2FA ${res.enabled ? 'enabled' : 'disabled'}.` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Could not update 2FA.' });
    } finally {
      setBusy(false);
    }
  };

  const kpis = data?.kpis || {};

  const cardStyle: React.CSSProperties = {
    background: '#ffffff',
    border: '1px solid #e5e7eb',
    borderRadius: 12,
    padding: 18,
    boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
  };

  return (
    <div style={{ padding: '24px 28px', maxWidth: 1480, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: '#111827', margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
            <ShieldAlert size={22} color="#dc2626" /> Cross-Client Fraud Oversight & KYB Center
          </h1>
          <p style={{ fontSize: 13, color: '#6b7280', margin: '4px 0 0' }}>
            Network-wide fraud alerts, global station blacklists, KYB impersonation screening, Maker-Checker approvals, and Admin 2FA
          </p>
        </div>
        <button
          onClick={loadAll}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            padding: '8px 14px',
            borderRadius: 8,
            border: '1px solid #d1d5db',
            background: '#ffffff',
            color: '#111827',
            fontSize: 13,
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {banner && (
        <div
          style={{
            padding: '12px 16px',
            borderRadius: 10,
            fontSize: 13,
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: banner.type === 'success' ? '#ecfdf5' : '#fef2f2',
            border: `1px solid ${banner.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
            color: banner.type === 'success' ? '#065f46' : '#991b1b',
          }}
        >
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)} style={{ background: 'none', border: 'none', fontWeight: 600, cursor: 'pointer', color: 'inherit' }}>
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
        <div style={cardStyle}>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase' }}>Open Fraud Alerts</div>
          <div style={{ fontSize: 26, fontWeight: 700, color: '#111827', marginTop: 6 }}>{kpis.totalOpenAlerts ?? 0}</div>
          <div style={{ fontSize: 12, color: '#dc2626', marginTop: 2 }}>{kpis.criticalAlerts ?? 0} Critical · {kpis.affectedCompanies ?? 0} company(s)</div>
        </div>
        <div style={cardStyle}>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase' }}>Network Amount at Risk</div>
          <div style={{ fontSize: 26, fontWeight: 700, color: '#111827', marginTop: 6 }}>₦{(kpis.amountAtRisk ?? 0).toLocaleString()}</div>
          <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>{kpis.skimmingClusters ?? 0} skimming cluster(s)</div>
        </div>
        <div style={cardStyle}>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase' }}>KYB Risk Flagged</div>
          <div style={{ fontSize: 26, fontWeight: 700, color: '#111827', marginTop: 6 }}>{kpis.kybFlaggedCompanies ?? 0}</div>
          <div style={{ fontSize: 12, color: '#b45309', marginTop: 2 }}>Companies requiring KYB review</div>
        </div>
        <div style={cardStyle}>
          <div style={{ fontSize: 11, fontWeight: 600, color: '#6b7280', textTransform: 'uppercase' }}>Pending Approvals</div>
          <div style={{ fontSize: 26, fontWeight: 700, color: '#111827', marginTop: 6 }}>{kpis.pendingApprovals ?? 0}</div>
          <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>{kpis.blacklistedStations ?? 0} blacklisted station(s)</div>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', background: '#fff', padding: 6, borderRadius: 10, border: '1px solid #e5e7eb', width: 'fit-content' }}>
        {[
          { id: 'alerts', label: `Cross-Client Alerts (${data?.alerts?.length ?? 0})` },
          { id: 'stations', label: `Global Stations & Skimming (${data?.watchlists?.length ?? 0})` },
          { id: 'kyb', label: `KYB Impersonation Check (${data?.kybReviews?.length ?? 0})` },
          { id: 'approvals', label: `Approvals & 2FA (${kpis.pendingApprovals ?? 0})` },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as AdminFraudTab)}
            style={{
              padding: '8px 14px',
              borderRadius: 8,
              border: 'none',
              fontSize: 13,
              fontWeight: 600,
              cursor: 'pointer',
              background: tab === t.id ? '#ea580c' : 'transparent',
              color: tab === t.id ? '#ffffff' : '#4b5563',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Cross-Client Alerts */}
      {tab === 'alerts' && (
        <div style={cardStyle}>
          <div style={{ display: 'flex', gap: 10, marginBottom: 14 }}>
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && loadAll()}
              placeholder="Search company, plate, station, or alert title..."
              style={{ flex: 1, padding: '8px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
            />
            <button onClick={loadAll} style={{ padding: '8px 16px', borderRadius: 8, border: 'none', background: '#111827', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
              Search
            </button>
          </div>
          {loading ? (
            <div style={{ padding: 28, textAlign: 'center', color: '#6b7280', fontSize: 13 }}>Loading network fraud alerts...</div>
          ) : !data?.alerts?.length ? (
            <div style={{ padding: 28, textAlign: 'center', color: '#6b7280', fontSize: 13 }}>No fraud alerts recorded across client fleets.</div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
                <thead>
                  <tr style={{ background: '#f9fafb', textAlign: 'left', color: '#4b5563', borderBottom: '1px solid #e5e7eb' }}>
                    <th style={{ padding: '10px 12px' }}>Company / Vehicle</th>
                    <th style={{ padding: '10px 12px' }}>Alert</th>
                    <th style={{ padding: '10px 12px' }}>Station</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Amount</th>
                    <th style={{ padding: '10px 12px' }}>Risk</th>
                    <th style={{ padding: '10px 12px' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.alerts.map((a: any) => (
                    <tr key={a.id} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ fontWeight: 600, color: '#111827' }}>{a.companyName}</div>
                        <div style={{ color: '#6b7280', fontSize: 11.5 }}>{a.vehiclePlate || '—'} · {a.driverName || 'Unassigned'}</div>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <div style={{ fontWeight: 600, color: '#111827' }}>{a.title}</div>
                        <div style={{ color: '#6b7280', fontSize: 11.5 }}>{a.fraudType.replace(/_/g, ' ')}</div>
                      </td>
                      <td style={{ padding: '10px 12px', color: '#374151' }}>{a.merchantName || '—'}</td>
                      <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 600 }}>₦{Number(a.amount || 0).toLocaleString()}</td>
                      <td style={{ padding: '10px 12px' }}>
                        <span style={{ padding: '3px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: a.severity === 'CRITICAL' ? '#fee2e2' : '#fef3c7', color: a.severity === 'CRITICAL' ? '#991b1b' : '#92400e' }}>
                          {a.severity} · {a.riskScore}
                        </span>
                      </td>
                      <td style={{ padding: '10px 12px' }}>
                        <select
                          disabled={busy}
                          value={a.status}
                          onChange={(e) => handleAlertStatus(a.companyId, a.id, e.target.value)}
                          style={{ padding: '5px 8px', borderRadius: 6, border: '1px solid #d1d5db', fontSize: 12 }}
                        >
                          <option value="OPEN">Open</option>
                          <option value="INVESTIGATING">Investigating</option>
                          <option value="CONFIRMED_FRAUD">Confirmed Fraud</option>
                          <option value="FALSE_POSITIVE">False Positive</option>
                          <option value="RESOLVED">Resolved</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: Global Station Blacklist & Skimming Clusters */}
      {tab === 'stations' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16 }}>
          <div style={cardStyle}>
            <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 700, color: '#111827' }}>Global Station Blacklist / Whitelist</h3>
            <form onSubmit={handleGlobalStation} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
              <input
                type="text"
                required
                value={stationName}
                onChange={(e) => setStationName(e.target.value)}
                placeholder="Station / Merchant Name"
                style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                <select
                  value={stationStatus}
                  onChange={(e) => setStationStatus(e.target.value as any)}
                  style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
                >
                  <option value="BLACKLISTED">Global Blacklist</option>
                  <option value="WATCHLIST">Watchlist</option>
                  <option value="WHITELISTED">Approved Partner</option>
                </select>
                <input
                  type="text"
                  value={stationReason}
                  onChange={(e) => setStationReason(e.target.value)}
                  placeholder="Reason"
                  style={{ flex: 1, padding: '8px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
                />
                <button type="submit" disabled={busy} style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#111827', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}>
                  Add
                </button>
              </div>
            </form>
            {(data?.watchlists || []).map((w: any) => (
              <div key={w.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderTop: '1px solid #f3f4f6', fontSize: 12.5 }}>
                <div>
                  <div style={{ fontWeight: 600, color: '#111827' }}>{w.merchantName}</div>
                  <div style={{ color: '#6b7280', fontSize: 11.5 }}>{w.reason || 'No reason noted'}</div>
                </div>
                <span style={{ padding: '3px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: w.status === 'BLACKLISTED' ? '#fee2e2' : '#d1fae5', color: w.status === 'BLACKLISTED' ? '#991b1b' : '#065f46' }}>
                  {w.status}
                </span>
              </div>
            ))}
          </div>

          <div style={cardStyle}>
            <h3 style={{ margin: '0 0 10px', fontSize: 15, fontWeight: 700, color: '#111827' }}>14-Day Network Skimming Clusters</h3>
            {!(data?.skimmingClusters || []).length ? (
              <p style={{ fontSize: 13, color: '#059669' }}>No multi-vehicle skimming clusters detected across the ESN network.</p>
            ) : (
              data.skimmingClusters.map((c: any) => (
                <div key={c.merchantName} style={{ padding: 12, borderRadius: 10, background: '#fef2f2', border: '1px solid #fecaca', marginBottom: 10 }}>
                  <div style={{ fontWeight: 700, color: '#991b1b', fontSize: 13 }}>{c.merchantName}</div>
                  <div style={{ fontSize: 12, color: '#7f1d1d', marginTop: 2 }}>
                    {c.distinctVehicles} vehicles · {c.alertCount} alerts · ₦{Math.round(c.totalAmount).toLocaleString()}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 3: KYB Identity Impersonation Review */}
      {tab === 'kyb' && (
        <div style={cardStyle}>
          <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700, color: '#111827', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Building2 size={16} /> Company KYB & Identity Impersonation Screening
          </h3>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5 }}>
              <thead>
                <tr style={{ background: '#f9fafb', textAlign: 'left', color: '#4b5563', borderBottom: '1px solid #e5e7eb' }}>
                  <th style={{ padding: '10px 12px' }}>Company</th>
                  <th style={{ padding: '10px 12px' }}>Contact / Domain</th>
                  <th style={{ padding: '10px 12px' }}>KYB Score</th>
                  <th style={{ padding: '10px 12px' }}>Risk Flags</th>
                  <th style={{ padding: '10px 12px' }}>Status</th>
                  <th style={{ padding: '10px 12px' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {(data?.kybReviews || []).map((k: any) => (
                  <tr key={k.companyId} style={{ borderBottom: '1px solid #f3f4f6' }}>
                    <td style={{ padding: '10px 12px', fontWeight: 600, color: '#111827' }}>{k.legalName}</td>
                    <td style={{ padding: '10px 12px', color: '#4b5563' }}>{k.contactEmail || '—'}</td>
                    <td style={{ padding: '10px 12px', fontWeight: 700, color: k.kybScore >= 75 ? '#059669' : '#dc2626' }}>{k.kybScore}/100</td>
                    <td style={{ padding: '10px 12px' }}>
                      {k.riskFlags.length === 0 ? (
                        <span style={{ color: '#059669' }}>Clean</span>
                      ) : (
                        k.riskFlags.map((f: string, idx: number) => (
                          <div key={idx} style={{ color: '#b45309', fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 4 }}>
                            <AlertTriangle size={12} /> {f}
                          </div>
                        ))
                      )}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ padding: '3px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: k.kybStatus === 'VERIFIED' ? '#d1fae5' : k.kybStatus === 'SUSPENDED' ? '#fee2e2' : '#fef3c7', color: k.kybStatus === 'VERIFIED' ? '#065f46' : k.kybStatus === 'SUSPENDED' ? '#991b1b' : '#92400e' }}>
                        {k.kybStatus}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', display: 'flex', gap: 6 }}>
                      <button disabled={busy} onClick={() => handleKybUpdate(k.companyId, 'VERIFIED')} style={{ padding: '4px 8px', borderRadius: 6, border: 'none', background: '#059669', color: '#fff', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
                        Verify
                      </button>
                      <button disabled={busy} onClick={() => handleKybUpdate(k.companyId, 'FLAGGED')} style={{ padding: '4px 8px', borderRadius: 6, border: '1px solid #f59e0b', background: '#fffbeb', color: '#b45309', fontSize: 11, fontWeight: 600, cursor: 'pointer' }}>
                        Flag
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: Maker-Checker Approvals & Admin 2FA */}
      {tab === 'approvals' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16 }}>
          <div style={cardStyle}>
            <h3 style={{ margin: '0 0 12px', fontSize: 15, fontWeight: 700, color: '#111827' }}>Maker-Checker Approval Queue</h3>
            {!(data?.approvals || []).length ? (
              <p style={{ fontSize: 13, color: '#6b7280' }}>No pending or recent Maker-Checker requests.</p>
            ) : (
              data.approvals.map((req: any) => (
                <div key={req.id} style={{ padding: '12px 0', borderTop: '1px solid #f3f4f6', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 13, color: '#111827' }}>{req.targetLabel}</div>
                    <div style={{ fontSize: 11.5, color: '#6b7280' }}>{req.companyName || req.companyId} · {req.requestedByEmail}</div>
                  </div>
                  {req.status === 'PENDING' ? (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button disabled={busy} onClick={() => handleApproval(req.id, 'APPROVED')} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 10px', borderRadius: 6, border: 'none', background: '#059669', color: '#fff', fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}>
                        <CheckCircle2 size={13} /> Approve
                      </button>
                      <button disabled={busy} onClick={() => handleApproval(req.id, 'REJECTED')} style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '5px 10px', borderRadius: 6, border: '1px solid #d1d5db', background: '#fff', color: '#374151', fontSize: 11.5, fontWeight: 600, cursor: 'pointer' }}>
                        <XCircle size={13} /> Reject
                      </button>
                    </div>
                  ) : (
                    <span style={{ padding: '3px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700, background: req.status === 'APPROVED' ? '#d1fae5' : '#fee2e2', color: req.status === 'APPROVED' ? '#065f46' : '#991b1b' }}>
                      {req.status}
                    </span>
                  )}
                </div>
              ))
            )}
          </div>

          <div style={cardStyle}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#111827', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Lock size={16} /> Admin 2FA & Login Audit
              </h3>
              <button
                disabled={busy || !twoFa}
                onClick={handleToggle2FA}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: 'none',
                  background: twoFa?.enabled ? '#059669' : '#111827',
                  color: '#fff',
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {twoFa?.enabled ? '2FA Active (Disable)' : 'Enable Email 2FA'}
              </button>
            </div>
            <div style={{ maxHeight: 280, overflowY: 'auto' }}>
              {(data?.recentLogins || []).map((l: any) => (
                <div key={l.id} style={{ padding: '8px 0', borderTop: '1px solid #f3f4f6', display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <div>
                    <div style={{ fontWeight: 600, color: '#111827' }}>{l.email}</div>
                    <div style={{ color: '#6b7280', fontSize: 11 }}>{l.reason || l.status} · {new Date(l.createdAt).toLocaleString()}</div>
                  </div>
                  <span style={{ padding: '2px 8px', borderRadius: 99, height: 'fit-content', fontSize: 10.5, fontWeight: 700, background: l.status === 'SUCCESS' ? '#d1fae5' : '#fee2e2', color: l.status === 'SUCCESS' ? '#065f46' : '#991b1b' }}>
                    {l.status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default FraudOversightPage;
