import React, { useState, useEffect } from 'react';
import {
  Shield,
  AlertTriangle,
  Eye,
  Clock,
  MapPin,
  TrendingUp,
  Search,
  Filter,
  RefreshCw,
  Download,
  Lock,
  CheckCircle2,
} from 'lucide-react';
import { StatsCard, Modal } from '../ui';
import Button from '../ui/Button';
import './SettingsPage.css';
import { apiService } from '../../services/api';

interface SuspiciousTransaction {
  id: string;
  transactionId: string;
  card: string;
  holder: string;
  amount: string;
  location: string;
  time: string;
  riskScore: string;
  reason: string;
}

interface FraudAlert {
  id: string;
  type: string;
  severity: 'Critical' | 'High' | 'Medium';
  description: string;
  cardNumber: string;
  time: string;
}

interface RiskLocation {
  location: string;
  riskLevel: 'High Risk' | 'Medium Risk' | 'Low Risk';
}

interface TimeRiskAnalysis {
  timeRange: string;
  fraudRate: string;
}

interface FraudData {
  fraudStats: {
    highRiskTransactions: string;
    highRiskTransactionsChange: string;
    highRiskTransactionsChangeType: 'increase' | 'decrease';
    blockedCards: string;
    blockedCardsChange: string;
    blockedCardsChangeType: 'increase' | 'decrease';
    falsePositives: string;
    falsePositivesChange: string;
    falsePositivesChangeType: 'increase' | 'decrease';
    responseTime: string;
    responseTimeChange: string;
    responseTimeChangeType: 'increase' | 'decrease';
  };
  suspiciousTransactions: SuspiciousTransaction[];
  fraudAlerts: FraudAlert[];
  riskLocations: RiskLocation[];
  timeRiskAnalysis: TimeRiskAnalysis[];
}

interface InvestigationContext {
  title: string;
  severity?: string;
  transactionId?: string;
  cardReference: string;
  holder?: string;
  amount?: string;
  location?: string;
  time: string;
  riskScore?: string;
  reason: string;
}

const SettingsPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState('live-alerts');
  const [searchTerm, setSearchTerm] = useState('');
  const [fraudData, setFraudData] = useState<FraudData | null>(null);
  const [loading, setLoading] = useState(true);
  const [showFilters, setShowFilters] = useState(false);
  const [filterRisk, setFilterRisk] = useState('All');

  const [reviewedAlertIds, setReviewedAlertIds] = useState<string[]>([]);
  const [investigating, setInvestigating] = useState<InvestigationContext | null>(null);
  const [blockingCardRef, setBlockingCardRef] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const fetchFraudData = async () => {
    try {
      setLoading(true);
      const data = await apiService.getFraudAnalytics();
      setFraudData(data);
    } catch (error) {
      console.error('Failed to load fraud data:', error);
      setBanner({ type: 'error', text: 'Failed to load fraud & security telemetry.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFraudData();
  }, []);

  const visibleAlerts = (fraudData?.fraudAlerts || []).filter(
    (a) => !reviewedAlertIds.includes(a.id)
  );

  const filteredTransactions = (fraudData?.suspiciousTransactions || []).filter((transaction) => {
    const matchesSearch =
      (transaction.transactionId || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (transaction.holder || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (transaction.card || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (transaction.location || '').toLowerCase().includes(searchTerm.toLowerCase());

    let matchesRisk = true;
    const score = parseInt(transaction.riskScore);
    if (filterRisk === 'High') matchesRisk = score > 80;
    else if (filterRisk === 'Medium') matchesRisk = score > 60 && score <= 80;
    else if (filterRisk === 'Low') matchesRisk = score <= 60;

    return matchesSearch && matchesRisk;
  });

  const handleExport = () => {
    const dataToExport =
      activeTab === 'suspicious-transactions'
        ? filteredTransactions
        : visibleAlerts;

    if (dataToExport.length === 0) {
      setBanner({ type: 'error', text: 'No data available to export.' });
      return;
    }

    const headers = Object.keys(dataToExport[0]).join(',');
    const rows = dataToExport.map((obj) =>
      Object.values(obj)
        .map((val) => `"${String(val ?? '').replace(/"/g, '""')}"`)
        .join(',')
    );
    const csvContent = [headers, ...rows].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv' });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeTab}-export-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  const handleBlockCard = async (cardReference: string) => {
    if (!cardReference || cardReference === 'Unknown Card') {
      setBanner({ type: 'error', text: 'No valid card reference is linked to this alert.' });
      return;
    }
    if (!window.confirm(`Lock card ${cardReference} immediately? The card will be blocked from further fuel purchases.`)) {
      return;
    }
    try {
      setBlockingCardRef(cardReference);
      setBanner(null);
      await apiService.toggleCardStatus(cardReference, 'LOCK');
      setBanner({ type: 'success', text: `Card ${cardReference} has been locked successfully.` });
      setInvestigating(null);
      fetchFraudData();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || `Failed to lock card ${cardReference}.` });
    } finally {
      setBlockingCardRef(null);
    }
  };

  const handleInvestigateAlert = (alert: FraudAlert) => {
    const rawId = alert.id.replace(/^alrt_/, '');
    const matchingTx = (fraudData?.suspiciousTransactions || []).find((t) => t.id === rawId);
    setInvestigating({
      title: alert.type,
      severity: alert.severity,
      transactionId: matchingTx?.transactionId,
      cardReference: alert.cardNumber,
      holder: matchingTx?.holder,
      amount: matchingTx?.amount,
      location: matchingTx?.location,
      time: matchingTx?.time || alert.time,
      riskScore: matchingTx?.riskScore,
      reason: alert.description,
    });
  };

  const handleInvestigateTransaction = (tx: SuspiciousTransaction) => {
    setInvestigating({
      title: 'Suspicious Transaction Review',
      severity: parseInt(tx.riskScore) > 80 ? 'High' : 'Medium',
      transactionId: tx.transactionId,
      cardReference: tx.card,
      holder: tx.holder,
      amount: tx.amount,
      location: tx.location,
      time: tx.time,
      riskScore: tx.riskScore,
      reason: tx.reason,
    });
  };

  const handleMarkAllReviewed = () => {
    const allIds = (fraudData?.fraudAlerts || []).map((a) => a.id);
    if (allIds.length === 0) return;
    setReviewedAlertIds(allIds);
    setBanner({ type: 'success', text: `Marked ${allIds.length} alert(s) as reviewed.` });
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'live-alerts':
        return (
          <div className="live-alerts-content">
            <div className="fraud-alerts-section">
              <div className="section-header">
                <h3>Active Fraud Alerts ({visibleAlerts.length})</h3>
                {visibleAlerts.length > 0 ? (
                  <button type="button" className="mark-all-reviewed" onClick={handleMarkAllReviewed}>
                    Mark All as Reviewed
                  </button>
                ) : reviewedAlertIds.length > 0 ? (
                  <button
                    type="button"
                    className="mark-all-reviewed"
                    onClick={() => setReviewedAlertIds([])}
                  >
                    Show Reviewed Alerts
                  </button>
                ) : null}
              </div>
              <div className="alerts-list">
                {visibleAlerts.length === 0 && (
                  <div style={{ padding: '32px 16px', textAlign: 'center', color: '#64748b', fontSize: '14px' }}>
                    <CheckCircle2 size={24} style={{ color: '#10b981', marginBottom: '8px' }} />
                    <p style={{ margin: 0 }}>No unreviewed alerts at this time.</p>
                  </div>
                )}
                {visibleAlerts.map((alert) => (
                  <div key={alert.id} className={`alert-card ${alert.severity.toLowerCase()}`}>
                    <div className="alert-icon">
                      <AlertTriangle size={18} />
                    </div>
                    <div className="alert-content">
                      <div className="alert-header">
                        <span className="alert-type">{alert.type}</span>
                        <span className={`alert-severity ${alert.severity.toLowerCase()}`}>
                          {alert.severity}
                        </span>
                      </div>
                      <p className="alert-description">{alert.description}</p>
                      <div className="alert-details">
                        <span>Card: {alert.cardNumber}</span>
                        <span>{alert.time}</span>
                      </div>
                    </div>
                    <div className="alert-actions">
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => handleInvestigateAlert(alert)}
                      >
                        <Eye size={14} />
                        Investigate
                      </Button>
                      <Button
                        variant="primary"
                        size="sm"
                        disabled={blockingCardRef === alert.cardNumber || alert.cardNumber === 'Unknown Card'}
                        onClick={() => handleBlockCard(alert.cardNumber)}
                      >
                        <Lock size={14} />
                        {blockingCardRef === alert.cardNumber ? 'Locking...' : 'Block Card'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case 'suspicious-transactions':
        return (
          <div className="suspicious-transactions-content">
            <div className="section-header">
              <h3>Suspicious Transactions Requiring Review ({filteredTransactions.length})</h3>
            </div>
            <div className="transactions-table" style={{ overflowX: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Transaction ID</th>
                    <th>Card</th>
                    <th>Holder</th>
                    <th>Amount</th>
                    <th>Location</th>
                    <th>Time</th>
                    <th>Risk Score</th>
                    <th>Reason</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ textAlign: 'center', padding: '32px', color: '#64748b' }}>
                        No suspicious transactions match your filter.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((transaction) => (
                      <tr key={transaction.id}>
                        <td>{transaction.transactionId}</td>
                        <td>{transaction.card}</td>
                        <td>{transaction.holder}</td>
                        <td><strong>{transaction.amount}</strong></td>
                        <td>{transaction.location}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{transaction.time}</td>
                        <td>
                          <span
                            className={`risk-score ${
                              parseInt(transaction.riskScore) > 80
                                ? 'high'
                                : parseInt(transaction.riskScore) > 60
                                  ? 'medium'
                                  : 'low'
                            }`}
                          >
                            {transaction.riskScore}
                          </span>
                        </td>
                        <td>{transaction.reason}</td>
                        <td>
                          <div className="transaction-actions">
                            <Button
                              variant="secondary"
                              size="sm"
                              onClick={() => handleInvestigateTransaction(transaction)}
                            >
                              <Eye size={14} />
                              Review
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        );

      case 'risk-patterns':
        return (
          <div className="risk-patterns-content">
            <div className="risk-sections">
              <div className="risk-by-location">
                <div className="section-header">
                  <h3>Risk Patterns by Location</h3>
                </div>
                <div className="risk-locations-list">
                  {(fraudData?.riskLocations || []).map((location, index) => (
                    <div key={index} className="risk-location-item">
                      <div className="location-info">
                        <MapPin size={16} />
                        <span className="location-name">{location.location}</span>
                      </div>
                      <span className={`risk-level ${location.riskLevel.toLowerCase().replace(' ', '-')}`}>
                        {location.riskLevel}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="time-based-analysis">
                <div className="section-header">
                  <h3>Time-based Risk Analysis</h3>
                </div>
                <div className="time-risk-list">
                  {(fraudData?.timeRiskAnalysis || []).map((timeRisk, index) => (
                    <div key={index} className="time-risk-item">
                      <div className="time-info">
                        <Clock size={16} />
                        <span className="time-range">{timeRisk.timeRange}</span>
                      </div>
                      <span className="fraud-rate">{timeRisk.fraudRate}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="settings-page">
      <div className="settings-header">
        <div className="settings-title">
          <Shield size={24} />
          <h1>Fraud Detection &amp; Security</h1>
        </div>
        <div className="header-actions">
          <Button variant="secondary" className="action-btn" onClick={fetchFraudData}>
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            Refresh
          </Button>
          <Button variant="primary" className="action-btn" onClick={handleExport}>
            <Download size={15} />
            Export CSV
          </Button>
        </div>
      </div>

      {banner && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            marginBottom: '18px',
            borderRadius: '12px',
            fontSize: '13.5px',
            fontWeight: 500,
            background: banner.type === 'success' ? '#f0fdf4' : '#fef2f2',
            color: banner.type === 'success' ? '#166534' : '#991b1b',
            border: `1px solid ${banner.type === 'success' ? '#bbf7d0' : '#fecaca'}`,
          }}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700, color: 'inherit' }}
          >
            ✕
          </button>
        </div>
      )}

      <div className="fraud-stats">
        <StatsCard
          title="Flagged Transactions"
          value={loading || !fraudData ? '...' : fraudData.fraudStats.highRiskTransactions}
          trend={{
            label: !fraudData ? '...' : fraudData.fraudStats.highRiskTransactionsChange,
            type: fraudData?.fraudStats.highRiskTransactionsChangeType || 'neutral',
          }}
          icon={<AlertTriangle size={20} />}
          color="orange"
        />
        <StatsCard
          title="Blocked Cards"
          value={loading || !fraudData ? '...' : fraudData.fraudStats.blockedCards}
          trend={{
            label: !fraudData ? '...' : fraudData.fraudStats.blockedCardsChange,
            type: fraudData?.fraudStats.blockedCardsChangeType || 'increase',
          }}
          icon={<Shield size={20} />}
          color="red"
        />
        <StatsCard
          title="Flag Rate"
          value={loading || !fraudData ? '...' : fraudData.fraudStats.falsePositives}
          trend={{
            label: !fraudData ? '...' : fraudData.fraudStats.falsePositivesChange,
            type: 'neutral',
          }}
          icon={<TrendingUp size={20} />}
          color="green"
        />
        <StatsCard
          title="Monitoring Status"
          value={loading || !fraudData ? '...' : fraudData.fraudStats.responseTime}
          trend={{
            label: !fraudData ? '...' : fraudData.fraudStats.responseTimeChange,
            type: 'increase',
          }}
          icon={<Clock size={20} />}
          color="blue"
        />
      </div>

      <div className="fraud-content">
        <div className="fraud-tabs">
          <button
            type="button"
            className={`tab-button ${activeTab === 'live-alerts' ? 'active' : ''}`}
            onClick={() => setActiveTab('live-alerts')}
          >
            Live Alerts ({visibleAlerts.length})
          </button>
          <button
            type="button"
            className={`tab-button ${activeTab === 'suspicious-transactions' ? 'active' : ''}`}
            onClick={() => setActiveTab('suspicious-transactions')}
          >
            Suspicious Transactions ({filteredTransactions.length})
          </button>
          <button
            type="button"
            className={`tab-button ${activeTab === 'risk-patterns' ? 'active' : ''}`}
            onClick={() => setActiveTab('risk-patterns')}
          >
            Risk Patterns
          </button>
        </div>

        {activeTab === 'suspicious-transactions' && (
          <div className="table-controls-wrapper">
            <div className="table-controls">
              <div className="search-container">
                <Search size={16} className="search-icon" />
                <input
                  type="text"
                  placeholder="Search transactions, cards, vehicles..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="search-input"
                />
              </div>
              <Button
                variant={showFilters || filterRisk !== 'All' ? 'outline' : 'secondary'}
                className={`filter-btn ${showFilters ? 'active' : ''}`}
                onClick={() => setShowFilters(!showFilters)}
              >
                <Filter size={15} />
                <span>Filter{filterRisk !== 'All' ? ` (${filterRisk})` : ''}</span>
              </Button>
            </div>

            {showFilters && (
              <div
                style={{
                  display: 'flex',
                  gap: '16px',
                  padding: '12px 24px',
                  background: '#f8fafc',
                  borderLeft: '1px solid #e2e8f0',
                  borderRight: '1px solid #e2e8f0',
                  borderBottom: '1px solid #e2e8f0',
                }}
              >
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: 600, color: '#475569' }}>
                  Risk Level:
                  <select
                    value={filterRisk}
                    onChange={(e) => setFilterRisk(e.target.value)}
                    style={{ height: '34px', padding: '0 10px', border: '1px solid #cbd5e1', borderRadius: '8px', fontSize: '13px', background: '#fff' }}
                  >
                    <option value="All">All Risks</option>
                    <option value="High">High Risk (&gt; 80%)</option>
                    <option value="Medium">Medium Risk (61–80%)</option>
                    <option value="Low">Low Risk (≤ 60%)</option>
                  </select>
                </label>
              </div>
            )}
          </div>
        )}

        <div className="tab-content">{renderTabContent()}</div>
      </div>

      {/* Investigation Detail Modal */}
      <Modal
        isOpen={!!investigating}
        onClose={() => setInvestigating(null)}
        title={investigating?.title || 'Fraud Investigation'}
        size="md"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setInvestigating(null)}>
              Close
            </Button>
            {investigating && investigating.cardReference && investigating.cardReference !== 'Unknown Card' && (
              <Button
                variant="primary"
                type="button"
                disabled={blockingCardRef === investigating.cardReference}
                onClick={() => handleBlockCard(investigating.cardReference)}
              >
                <Lock size={14} />
                {blockingCardRef === investigating.cardReference ? 'Locking Card...' : 'Block Card'}
              </Button>
            )}
          </>
        }
      >
        {investigating && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', fontSize: '14px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
              <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Card Reference</div>
                <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '3px', fontFamily: 'monospace' }}>
                  {investigating.cardReference}
                </div>
              </div>
              <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Timestamp</div>
                <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '3px' }}>{investigating.time}</div>
              </div>
              {investigating.amount && (
                <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Amount</div>
                  <div style={{ fontWeight: 700, color: '#0f172a', marginTop: '3px' }}>{investigating.amount}</div>
                </div>
              )}
              {investigating.riskScore && (
                <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Risk Score</div>
                  <div style={{ fontWeight: 700, color: '#ea580c', marginTop: '3px' }}>{investigating.riskScore}</div>
                </div>
              )}
              {investigating.holder && (
                <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Vehicle / Holder</div>
                  <div style={{ fontWeight: 600, color: '#0f172a', marginTop: '3px' }}>{investigating.holder}</div>
                </div>
              )}
              {investigating.location && (
                <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: 600 }}>Station / Location</div>
                  <div style={{ fontWeight: 600, color: '#0f172a', marginTop: '3px' }}>{investigating.location}</div>
                </div>
              )}
            </div>

            <div style={{ padding: '14px', background: '#fff7ed', borderRadius: '10px', border: '1px solid #fed7aa' }}>
              <div style={{ fontSize: '11.5px', color: '#9a3412', fontWeight: 700, textTransform: 'uppercase', marginBottom: '4px' }}>
                Flag Reason / Audit Notes
              </div>
              <div style={{ color: '#0f172a', lineHeight: 1.5 }}>{investigating.reason}</div>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default SettingsPage;
