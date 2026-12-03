import React, { useEffect, useState } from 'react';
import { Download, Globe, Laptop, RefreshCw, ShieldCheck, UserCheck, Users } from 'lucide-react';
import {
  apiService,
  type UserAuditLogRecord,
  type UserProvisioningSummary,
} from '../../services/api';
import './RegionalFuelPricesPage.css';

const SOURCE_LABELS: Record<string, string> = {
  ADMIN_PORTAL: 'Admin Portal',
  CORPORATE_ONBOARDING: 'Corporate Onboarding',
  COMPANY_SIGNUP: 'Company Signup',
  CLIENT_TEAM_INVITE: 'Client Team Invite',
  SELF_REGISTRATION: 'Self Registration',
  SYSTEM_PROCESS: 'System Process',
  LEGACY_PRE_AUDIT: 'Pre-Audit (Legacy)',
};

const ACTION_LABELS: Record<string, string> = {
  USER_CREATED: 'User Created',
  USER_APPROVED: 'Approved',
  USER_REJECTED: 'Rejected',
  USER_UPDATED: 'Updated',
  USER_DELETED: 'Deleted',
  LOGIN_SUCCESS: 'Login',
  LOGIN_FAILED: 'Failed Login',
};

const UserAuditTrailPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'directory' | 'timeline'>('directory');
  const [items, setItems] = useState<UserAuditLogRecord[]>([]);
  const [users, setUsers] = useState<UserProvisioningSummary[]>([]);
  const [stats, setStats] = useState({ totalEvents: 0, createdEvents: 0, loginEvents: 0, totalUsers: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sourceFilter, setSourceFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');

  const loadAudit = async () => {
    setLoading(true);
    try {
      const res = await apiService.getUserAuditTrail({
        search: search.trim() || undefined,
        source: sourceFilter !== 'ALL' ? sourceFilter : undefined,
        action: actionFilter !== 'ALL' ? actionFilter : undefined,
        limit: 200,
      });
      setItems(Array.isArray(res?.items) ? res.items : []);
      setUsers(Array.isArray(res?.users) ? res.users : []);
      if (res?.stats) setStats(res.stats);
    } catch {
      // Non-blocking
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAudit();
  }, [sourceFilter, actionFilter]);

  const filteredUsers = users.filter((u) => {
    if (sourceFilter !== 'ALL' && (u.registrationSource || 'LEGACY_PRE_AUDIT') !== sourceFilter) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return `${u.email} ${u.firstName || ''} ${u.lastName || ''} ${u.createdByEmail || ''} ${u.registrationIp || ''} ${u.registrationDevice || ''} ${u.registrationLocation || ''}`
      .toLowerCase()
      .includes(q);
  });

  const handleExportCsv = () => {
    const esc = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    let lines: string[] = [];
    if (activeTab === 'directory') {
      lines.push(
        ['Registered At', 'Email', 'Name', 'Role', 'Status', 'How Added (Process)', 'Added By', 'Initial IP', 'Device', 'Location', 'Last Login', 'Last Login IP']
          .map(esc)
          .join(','),
      );
      for (const u of filteredUsers) {
        lines.push(
          [
            u.createdAt ? new Date(u.createdAt).toISOString() : '',
            u.email,
            `${u.firstName || ''} ${u.lastName || ''}`.trim(),
            u.role,
            u.status,
            SOURCE_LABELS[u.registrationSource || 'LEGACY_PRE_AUDIT'] || u.registrationSource || '',
            u.createdByEmail || 'System / Legacy',
            u.registrationIp || '',
            u.registrationDevice || '',
            u.registrationLocation || '',
            u.lastLoginAt ? new Date(u.lastLoginAt).toISOString() : '',
            u.lastLoginIp || '',
          ]
            .map(esc)
            .join(','),
        );
      }
    } else {
      lines.push(
        ['Timestamp', 'Action', 'Target User', 'Role', 'Process / Source', 'Added / Triggered By', 'IP Address', 'Device', 'Location']
          .map(esc)
          .join(','),
      );
      for (const ev of items) {
        lines.push(
          [
            ev.createdAt ? new Date(ev.createdAt).toISOString() : '',
            ACTION_LABELS[ev.action] || ev.action,
            ev.targetEmail,
            ev.targetRole || '',
            SOURCE_LABELS[ev.registrationSource] || ev.registrationSource,
            ev.actorEmail || 'System',
            ev.ipAddress || '',
            ev.device || '',
            ev.location || '',
          ]
            .map(esc)
            .join(','),
        );
      }
    }
    const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fleetos_user_audit_${activeTab}_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="rfp-page">
      <div className="rfp-header">
        <div>
          <h1>User Provisioning &amp; Audit Trail</h1>
          <p>
            Track how every user was added, who or what process provisioned them, registration time, initial IP address, device, and location.
          </p>
        </div>
        <div className="rfp-header-actions">
          <button type="button" className="rfp-btn rfp-btn-secondary" onClick={handleExportCsv}>
            <Download size={15} />
            <span>Export CSV</span>
          </button>
          <button type="button" className="rfp-btn rfp-btn-primary" onClick={loadAudit} disabled={loading}>
            <RefreshCw size={15} />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>
      </div>

      {/* KPI Row */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: '14px',
          marginBottom: '18px',
        }}
      >
        <div className="rfp-card" style={{ padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>Total Accounts</div>
          <div style={{ fontSize: '24px', fontWeight: 700, color: '#111827', marginTop: '4px' }}>{stats.totalUsers}</div>
        </div>
        <div className="rfp-card" style={{ padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>Tracked Registrations</div>
          <div style={{ fontSize: '24px', fontWeight: 700, color: '#ea580c', marginTop: '4px' }}>{stats.createdEvents}</div>
        </div>
        <div className="rfp-card" style={{ padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>Audited Logins</div>
          <div style={{ fontSize: '24px', fontWeight: 700, color: '#15803d', marginTop: '4px' }}>{stats.loginEvents}</div>
        </div>
        <div className="rfp-card" style={{ padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6b7280', fontWeight: 600 }}>Total Audit Events</div>
          <div style={{ fontSize: '24px', fontWeight: 700, color: '#111827', marginTop: '4px' }}>{stats.totalEvents}</div>
        </div>
      </div>

      {/* Tabs */}
      <div className="rfp-tabs">
        <button
          type="button"
          className={`rfp-tab-btn ${activeTab === 'directory' ? 'active' : ''}`}
          onClick={() => setActiveTab('directory')}
        >
          <Users size={15} />
          <span>User Registration Origins ({filteredUsers.length})</span>
        </button>
        <button
          type="button"
          className={`rfp-tab-btn ${activeTab === 'timeline' ? 'active' : ''}`}
          onClick={() => setActiveTab('timeline')}
        >
          <ShieldCheck size={15} />
          <span>Full Event Timeline ({items.length})</span>
        </button>
      </div>

      <div className="rfp-card">
        <div className="rfp-toolbar">
          <div className="rfp-filters" style={{ flexWrap: 'wrap' }}>
            <input
              type="text"
              className="rfp-input"
              style={{ minWidth: '250px' }}
              placeholder="Search email, actor, IP, device, location..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') loadAudit();
              }}
            />
            <select
              className="rfp-input"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
            >
              <option value="ALL">All Processes / Sources</option>
              {Object.entries(SOURCE_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
            {activeTab === 'timeline' && (
              <select
                className="rfp-input"
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
              >
                <option value="ALL">All Actions</option>
                {Object.entries(ACTION_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            )}
          </div>
          <button type="button" className="rfp-btn rfp-btn-secondary" onClick={loadAudit}>
            Apply Filter
          </button>
        </div>

        <div className="rfp-table-wrap">
          {activeTab === 'directory' ? (
            <table className="rfp-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Registered At</th>
                  <th>How Added (Process)</th>
                  <th>Added By</th>
                  <th>Initial IP</th>
                  <th>Device</th>
                  <th>Location</th>
                  <th>Last Login</th>
                </tr>
              </thead>
              <tbody>
                {loading && filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '28px', color: '#6b7280' }}>
                      Loading user provisioning audit...
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '28px', color: '#6b7280' }}>
                      No users match the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div style={{ fontWeight: 600, color: '#111827' }}>{u.email}</div>
                        <div style={{ fontSize: '11px', color: '#6b7280' }}>
                          {`${u.firstName || ''} ${u.lastName || ''}`.trim() || '—'} • {u.role}
                        </div>
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '12px', color: '#4b5563' }}>
                        {u.createdAt ? new Date(u.createdAt).toLocaleString() : '—'}
                      </td>
                      <td style={{ fontWeight: 600, fontSize: '12px', color: '#ea580c' }}>
                        {SOURCE_LABELS[u.registrationSource || 'LEGACY_PRE_AUDIT'] || u.registrationSource}
                      </td>
                      <td style={{ fontSize: '12px', color: '#374151' }}>
                        {u.createdByEmail || 'Legacy / System'}
                      </td>
                      <td style={{ fontFamily: 'monospace', fontSize: '12px', color: '#374151' }}>
                        {u.registrationIp || '—'}
                      </td>
                      <td style={{ fontSize: '12px', color: '#374151' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <Laptop size={13} color="#6b7280" />
                          {u.registrationDevice || '—'}
                        </span>
                      </td>
                      <td style={{ fontSize: '12px', color: '#374151' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <Globe size={13} color="#6b7280" />
                          {u.registrationLocation || '—'}
                        </span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '12px', color: '#4b5563' }}>
                        {u.lastLoginAt ? (
                          <div>
                            <div>{new Date(u.lastLoginAt).toLocaleString()}</div>
                            {u.lastLoginIp && (
                              <div style={{ fontSize: '11px', fontFamily: 'monospace', color: '#6b7280' }}>
                                {u.lastLoginIp}
                              </div>
                            )}
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="rfp-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Action</th>
                  <th>Target User</th>
                  <th>Process / Source</th>
                  <th>Actor (Who)</th>
                  <th>IP Address</th>
                  <th>Device</th>
                  <th>Location</th>
                </tr>
              </thead>
              <tbody>
                {loading && items.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '28px', color: '#6b7280' }}>
                      Loading audit timeline...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '28px', color: '#6b7280' }}>
                      No audit events recorded yet. New user creations, approvals, and logins will appear here automatically.
                    </td>
                  </tr>
                ) : (
                  items.map((ev) => (
                    <tr key={ev.id}>
                      <td style={{ whiteSpace: 'nowrap', fontSize: '12px', color: '#4b5563' }}>
                        {new Date(ev.createdAt).toLocaleString()}
                      </td>
                      <td style={{ fontWeight: 600, fontSize: '12px', color: ev.action === 'USER_CREATED' ? '#ea580c' : ev.action === 'LOGIN_SUCCESS' ? '#15803d' : '#111827' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <UserCheck size={13} />
                          {ACTION_LABELS[ev.action] || ev.action}
                        </span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600, color: '#111827' }}>{ev.targetEmail}</div>
                        <div style={{ fontSize: '11px', color: '#6b7280' }}>{ev.targetRole || '—'}</div>
                      </td>
                      <td style={{ fontSize: '12px', color: '#374151', fontWeight: 500 }}>
                        {SOURCE_LABELS[ev.registrationSource] || ev.registrationSource}
                      </td>
                      <td style={{ fontSize: '12px', color: '#374151' }}>
                        {ev.actorEmail || 'System'}
                      </td>
                      <td style={{ fontFamily: 'monospace', fontSize: '12px', color: '#374151' }}>
                        {ev.ipAddress || '—'}
                      </td>
                      <td style={{ fontSize: '12px', color: '#374151' }}>{ev.device || '—'}</td>
                      <td style={{ fontSize: '12px', color: '#374151' }}>{ev.location || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

export default UserAuditTrailPage;
