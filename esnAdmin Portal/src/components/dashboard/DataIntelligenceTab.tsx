import React, { useEffect, useState } from 'react';
import { apiService, type ExecutiveIntelligence } from '../../services/api';
import { AlertTriangle, Flame, Radio, Clock, CreditCard } from 'lucide-react';
import InfoTooltip from '../ui/InfoTooltip';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const HOURS = Array.from({ length: 24 }, (_, i) => i);

const formatCurrency = (n: number) =>
  new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n || 0);

const DataIntelligenceTab: React.FC = () => {
  const [data, setData] = useState<ExecutiveIntelligence | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        setLoading(true);
        const res = await apiService.getExecutiveIntelligence();
        if (active) setData(res);
      } catch (err: any) {
        if (active) setError(err?.message || 'Failed to load executive data intelligence.');
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <div style={{ padding: '48px', textAlign: 'center', color: '#64748b' }}>
        <div className="spinner" style={{ margin: '0 auto 12px' }} />
        <p style={{ margin: 0 }}>Computing portfolio forecasts, heatmaps, and anomaly signals...</p>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div style={{ padding: '36px', textAlign: 'center', color: '#dc2626' }}>
        {error || 'No intelligence data available.'}
      </div>
    );
  }

  const { portfolioSummary: ps, monthlyForecast, heatmap, normalizedBrands, companyRadar } = data;

  const heatLookup = new Map<string, { txCount: number; spend: number }>();
  let maxHeatTx = 1;
  for (const h of heatmap) {
    heatLookup.set(`${h.dow}-${h.hour}`, { txCount: h.txCount, spend: h.spend });
    if (h.txCount > maxHeatTx) maxHeatTx = h.txCount;
  }

  const maxForecastSpend = Math.max(...monthlyForecast.map((m) => m.spend), 1);

  return (
    <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* Executive DS Summary Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '14px' }}>
        <div style={{ padding: '16px', borderRadius: '14px', border: '1px solid #e2e8f0', background: '#fff' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#64748b' }}>
            <i className="fi fi-rr-chart-line-up" style={{ fontSize: 14, color: '#f97316', lineHeight: 1 }} aria-hidden="true" /> 30-Day Forecast
          </div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>
            {formatCurrency(ps.projected30dPlatformSpend)}
          </div>
          <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '3px' }}>Projected card spend</div>
        </div>

        <div style={{ padding: '16px', borderRadius: '14px', border: '1px solid #e2e8f0', background: '#fff' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#64748b' }}>
            <AlertTriangle size={14} color="#dc2626" /> Churn / At Risk
          </div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>
            {ps.atRiskCount} <span style={{ fontSize: '13px', fontWeight: 600, color: '#64748b' }}>/ {ps.totalCompanies}</span>
          </div>
          <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '3px' }}>{ps.lowRunwayCount} low runway (&lt;7d)</div>
        </div>

        <div style={{ padding: '16px', borderRadius: '14px', border: '1px solid #e2e8f0', background: '#fff' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#64748b' }}>
            <Radio size={14} color="#7c3aed" /> IoT Upsell Targets
          </div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>
            {ps.iotUpsellCount} fleets
          </div>
          <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '3px' }}>&lt;30% IoT tracker coverage</div>
        </div>

        <div style={{ padding: '16px', borderRadius: '14px', border: '1px solid #e2e8f0', background: '#fff' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#64748b' }}>
            <CreditCard size={14} color="#d97706" /> Dormant Cards (30d)
          </div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>
            {ps.dormantCardsTotal.toLocaleString()}
          </div>
          <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '3px' }}>No swipe in last 30 days</div>
        </div>

        <div style={{ padding: '16px', borderRadius: '14px', border: '1px solid #e2e8f0', background: '#fff' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 600, color: '#64748b' }}>
            <Clock size={14} color="#2563eb" /> Off-Hours / Weekend
          </div>
          <div style={{ fontSize: '20px', fontWeight: 800, color: '#0f172a', marginTop: '6px' }}>
            {ps.offHoursSpendPct}% / {ps.weekendSpendPct}%
          </div>
          <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '3px' }}>Of 60-day spend volume</div>
        </div>
      </div>

      {/* Forecast & Brand Share */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '18px' }}>
        <div style={{ padding: '20px', borderRadius: '14px', border: '1px solid #e2e8f0', background: '#f8fafc' }}>
          <h3 style={{ margin: '0 0 14px', fontSize: '15px', fontWeight: 700, color: '#0f172a' }}>
            Platform Spend Trend &amp; Next 30-Day Forecast
          </h3>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: '12px', height: '190px', paddingTop: '14px' }}>
            {monthlyForecast.map((m) => (
              <div key={m.label} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', height: '100%', minWidth: 0 }}>
                <span style={{ fontSize: '10px', fontWeight: 700, color: '#475569', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '100%' }}>
                  {formatCurrency(m.spend)}
                </span>
                <div style={{ flex: 1, width: '100%', maxWidth: '46px', background: '#e2e8f0', borderRadius: '8px', display: 'flex', alignItems: 'flex-end', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: '100%',
                      height: `${Math.max(8, Math.round((m.spend / maxForecastSpend) * 100))}%`,
                      background: m.isForecast ? '#f97316' : '#0f172a',
                      borderRadius: '8px 8px 0 0',
                    }}
                  />
                </div>
                <span style={{ fontSize: '11px', fontWeight: m.isForecast ? 700 : 600, color: m.isForecast ? '#ea580c' : '#64748b', textAlign: 'center' }}>
                  {m.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div style={{ padding: '20px', borderRadius: '14px', border: '1px solid #e2e8f0', background: '#f8fafc' }}>
          <h3 style={{ margin: '0 0 14px', fontSize: '15px', fontWeight: 700, color: '#0f172a' }}>
            Entity-Resolved Station Brand Share (60d)
          </h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
            {normalizedBrands.map((b) => (
              <div key={b.brand} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12.5px', color: '#475569' }}>
                  <strong style={{ color: '#0f172a' }}>{b.brand}</strong>
                  <span>{formatCurrency(b.spend)} ({b.sharePct}%) • {b.txCount.toLocaleString()} txns</span>
                </div>
                <div style={{ height: '7px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${Math.max(3, b.sharePct)}%`, background: '#f97316', borderRadius: '999px' }} />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Day x Hour Heatmap */}
      <div style={{ padding: '20px', borderRadius: '14px', border: '1px solid #e2e8f0', background: '#ffffff' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#0f172a', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            Day-of-Week × Hour-of-Day Refueling Intensity Heatmap (60d)
            <InfoTooltip
              align="left"
              title="Refueling Time-of-Day Heatmap"
              description="Visualizes when fleet card swipes happen across all 7 days and 24 hours. Darker orange cells indicate peak refueling windows."
              actionTip="Watch for bright cells between 10 PM and 5 AM (Off-Hours) or Sundays to spot unauthorized personal refueling."
            />
          </h3>
          <span style={{ fontSize: '12px', color: '#64748b' }}>Hover any cell for exact swipes &amp; spend</span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '48px repeat(24, minmax(22px, 1fr))', gap: '4px', alignItems: 'center', minWidth: '640px' }}>
            <div />
            {HOURS.map((h) => (
              <div key={h} style={{ fontSize: '10px', color: '#94a3b8', textAlign: 'center', fontWeight: 600 }}>
                {h}h
              </div>
            ))}
            {DAYS.map((dayLabel, dow) => (
              <React.Fragment key={dayLabel}>
                <div style={{ fontSize: '11.5px', fontWeight: 600, color: '#475569' }}>{dayLabel}</div>
                {HOURS.map((hour) => {
                  const cell = heatLookup.get(`${dow}-${hour}`);
                  const intensity = cell ? cell.txCount / maxHeatTx : 0;
                  const bg =
                    intensity === 0
                      ? '#f1f5f9'
                      : intensity < 0.25
                        ? '#ffedd5'
                        : intensity < 0.55
                          ? '#fdba74'
                          : intensity < 0.8
                            ? '#f97316'
                            : '#c2410c';
                  return (
                    <div
                      key={`${dow}-${hour}`}
                      title={`${dayLabel} ${hour}:00 — ${cell?.txCount || 0} txns (${formatCurrency(cell?.spend || 0)})`}
                      style={{
                        height: '22px',
                        borderRadius: '4px',
                        background: bg,
                        transition: 'transform 0.12s ease',
                      }}
                    />
                  );
                })}
              </React.Fragment>
            ))}
          </div>
        </div>
      </div>

      {/* Portfolio Churn, Runway & Upsell Radar */}
      <div style={{ borderRadius: '14px', border: '1px solid #e2e8f0', background: '#ffffff', overflow: 'hidden' }}>
        <div style={{ padding: '16px 20px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h3 style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Flame size={16} color="#f97316" /> Client Health, Churn &amp; IoT Upsell Radar
          </h3>
          <span style={{ fontSize: '12px', color: '#64748b' }}>Ranked by 30-day fuel spend</span>
        </div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#64748b', fontSize: '11.5px', textTransform: 'uppercase' }}>
                <th style={{ textAlign: 'left', padding: '12px 16px' }}>Company</th>
                <th style={{ textAlign: 'left', padding: '12px 16px' }}>Health</th>
                <th style={{ textAlign: 'left', padding: '12px 16px' }}>14d Trend</th>
                <th style={{ textAlign: 'left', padding: '12px 16px' }}>30d Forecast</th>
                <th style={{ textAlign: 'left', padding: '12px 16px' }}>Runway</th>
                <th style={{ textAlign: 'left', padding: '12px 16px' }}>IoT Coverage</th>
                <th style={{ textAlign: 'left', padding: '12px 16px' }}>Primary Signal</th>
              </tr>
            </thead>
            <tbody>
              {companyRadar.map((c) => (
                <tr key={c.companyId} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '12px 16px', fontWeight: 700, color: '#0f172a' }}>{c.legalName}</td>
                  <td style={{ padding: '12px 16px' }}>
                    <span style={{ fontWeight: 700, color: c.healthScore >= 70 ? '#059669' : c.healthScore >= 45 ? '#d97706' : '#dc2626' }}>
                      {c.healthScore}/100
                    </span>
                  </td>
                  <td style={{ padding: '12px 16px', fontWeight: 600, color: c.trendPct >= 0 ? '#059669' : '#dc2626' }}>
                    {c.spendLast14d > 0 || c.spendPrev14d > 0 ? `${c.trendPct >= 0 ? '+' : ''}${c.trendPct}%` : '—'}
                  </td>
                  <td style={{ padding: '12px 16px', fontWeight: 700, color: '#0f172a' }}>{formatCurrency(c.projected30dSpend)}</td>
                  <td style={{ padding: '12px 16px', color: c.lowRunway ? '#dc2626' : '#475569', fontWeight: c.lowRunway ? 700 : 500 }}>
                    {c.daysUntilDepletion !== null ? `${c.daysUntilDepletion} days` : '—'}
                  </td>
                  <td style={{ padding: '12px 16px', color: '#475569' }}>
                    {c.iotCount}/{c.vehicleCount} ({c.iotCoveragePct}%)
                  </td>
                  <td style={{ padding: '12px 16px' }}>
                    <span
                      style={{
                        display: 'inline-block',
                        padding: '3px 9px',
                        borderRadius: '999px',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        background:
                          c.primarySignal === 'Churn Risk' || c.primarySignal === 'Low Runway'
                            ? '#fef2f2'
                            : c.primarySignal === 'IoT Upsell'
                              ? '#f5f3ff'
                              : c.primarySignal === 'Dormant'
                                ? '#f1f5f9'
                                : '#ecfdf5',
                        color:
                          c.primarySignal === 'Churn Risk' || c.primarySignal === 'Low Runway'
                            ? '#dc2626'
                            : c.primarySignal === 'IoT Upsell'
                              ? '#7c3aed'
                              : c.primarySignal === 'Dormant'
                                ? '#64748b'
                                : '#059669',
                      }}
                    >
                      {c.primarySignal}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default DataIntelligenceTab;
