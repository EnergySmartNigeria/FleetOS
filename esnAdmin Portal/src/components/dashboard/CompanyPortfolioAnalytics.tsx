import React, { useState } from 'react';
import {
  BarChart3,
  PieChart,
  Flame,
  TrendingDown,
  Radio,
  CreditCard,
  Truck,
  Receipt,
  Wallet,
  ChevronDown,
  ChevronUp,
  ArrowUpRight,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import InfoTooltip from '../ui/InfoTooltip';
import type { CompanyPortfolioIntelligence, CompanyIntelligenceMetrics } from '../../services/api';

interface CompanyPortfolioAnalyticsProps {
  intel: CompanyPortfolioIntelligence;
  onSelectCompany: (companyId: string) => void;
  onSelectSegment: (segment: 'all' | 'churn' | 'runway' | 'upsell' | 'healthy' | 'dormant') => void;
}

type RankMetric = 'spend' | 'fleet' | 'cards' | 'txns' | 'iots' | 'balance';

const formatCompactNaira = (amount: number): string => {
  const abs = Math.abs(amount || 0);
  if (abs >= 1_000_000_000) return `₦${(amount / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `₦${(amount / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `₦${(amount / 1_000).toFixed(0)}K`;
  return `₦${Math.round(amount || 0).toLocaleString()}`;
};

const getExtremes = (
  list: CompanyIntelligenceMetrics[],
  selector: (c: CompanyIntelligenceMetrics) => number
) => {
  if (list.length === 0) return { highest: null, lowest: null, zeroCount: 0 };
  const sortedDesc = [...list].sort((a, b) => selector(b) - selector(a));
  const highest = sortedDesc[0];
  const nonZero = sortedDesc.filter((c) => selector(c) > 0);
  const lowest = nonZero.length > 0 ? nonZero[nonZero.length - 1] : sortedDesc[sortedDesc.length - 1];
  const zeroCount = list.length - nonZero.length;
  return { highest, lowest, zeroCount };
};

const METRIC_META: Record<
  RankMetric,
  {
    label: string;
    getValue: (c: CompanyIntelligenceMetrics) => number;
    format: (v: number) => string;
  }
> = {
  spend: {
    label: '30d Spend',
    getValue: (c) => c.spendLast30d || 0,
    format: (v) => formatCompactNaira(v),
  },
  fleet: {
    label: 'Fleet',
    getValue: (c) => c.vehicleCount || 0,
    format: (v) => `${v.toLocaleString()} veh`,
  },
  cards: {
    label: 'Cards',
    getValue: (c) => c.totalCards || 0,
    format: (v) => `${v.toLocaleString()} cards`,
  },
  txns: {
    label: 'Txns (30d)',
    getValue: (c) => c.txCount30d || 0,
    format: (v) => `${v.toLocaleString()} txns`,
  },
  iots: {
    label: 'IoTs',
    getValue: (c) => c.iotCount || 0,
    format: (v) => `${v.toLocaleString()} IoTs`,
  },
  balance: {
    label: 'Balance',
    getValue: (c) => c.balance || 0,
    format: (v) => formatCompactNaira(v),
  },
};

const CompanyPortfolioAnalytics: React.FC<CompanyPortfolioAnalyticsProps> = ({
  intel,
  onSelectCompany,
  onSelectSegment,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [rankMetric, setRankMetric] = useState<RankMetric>('spend');
  const [rankOrder, setRankOrder] = useState<'highest' | 'lowest'>('highest');

  const companies = intel.companies || [];
  const totalForecast = intel.summary.projected30dPlatformSpend || 0;

  // Highest vs Lowest Benchmarks across key dimensions
  const fleetExt = getExtremes(companies, (c) => c.vehicleCount || 0);
  const cardsExt = getExtremes(companies, (c) => c.totalCards || 0);
  const spendExt = getExtremes(companies, (c) => c.spendLast30d || 0);
  const txExt = getExtremes(companies, (c) => c.txCount30d || 0);
  const balExt = getExtremes(companies, (c) => c.balance || 0);

  // Interactive Ranked Bar Chart
  const activeMeta = METRIC_META[rankMetric];
  const rankedList = [...companies]
    .sort((a, b) =>
      rankOrder === 'highest'
        ? activeMeta.getValue(b) - activeMeta.getValue(a)
        : activeMeta.getValue(a) - activeMeta.getValue(b)
    )
    .slice(0, 6);
  const maxRankedVal = Math.max(...rankedList.map((c) => activeMeta.getValue(c)), 1);

  // Health tier counts for SVG Donut
  const healthy = companies.filter((c) => c.healthTier === 'Healthy').length;
  const watch = companies.filter((c) => c.healthTier === 'Watch').length;
  const atRisk = companies.filter((c) => c.healthTier === 'At Risk').length;
  const dormant = companies.filter((c) => c.healthTier === 'Dormant').length;
  const totalCos = Math.max(1, companies.length);
  const avgHealth = Math.round(companies.reduce((s, c) => s + c.healthScore, 0) / totalCos);

  const donutSegments = [
    { label: 'Healthy', count: healthy, color: '#10b981', segment: 'healthy' as const },
    { label: 'Watch', count: watch, color: '#f59e0b', segment: 'runway' as const },
    { label: 'At Risk', count: atRisk, color: '#ef4444', segment: 'churn' as const },
    { label: 'Dormant', count: dormant, color: '#94a3b8', segment: 'dormant' as const },
  ];

  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  let cumulativeOffset = 0;

  // Fleet Card Utilization & IoT Adoption totals
  const totalCards = companies.reduce((s, c) => s + c.totalCards, 0);
  const activeCards = companies.reduce((s, c) => s + c.activeCards30d, 0);
  const cardActivePct = totalCards > 0 ? Math.round((activeCards / totalCards) * 100) : 0;

  const totalVehicles = companies.reduce((s, c) => s + c.vehicleCount, 0);
  const totalIots = companies.reduce((s, c) => s + c.iotCount, 0);
  const iotPct = totalVehicles > 0 ? Math.round((totalIots / totalVehicles) * 100) : 0;

  // Dynamic Insights
  const urgentRunway = [...companies]
    .filter((c) => c.lowRunway && c.daysUntilDepletion !== null)
    .sort((a, b) => (a.daysUntilDepletion ?? 99) - (b.daysUntilDepletion ?? 99))
    .slice(0, 2);

  const churnAlerts = [...companies]
    .filter((c) => c.churnRisk)
    .sort((a, b) => a.trendPct - b.trendPct)
    .slice(0, 2);

  const topUpsell = [...companies]
    .filter((c) => c.iotUpsell)
    .sort((a, b) => (b.vehicleCount - b.iotCount) - (a.vehicleCount - a.iotCount))
    .slice(0, 2);

  const topDormant = [...companies]
    .filter((c) => c.dormantCards > 0)
    .sort((a, b) => b.dormantCards - a.dormantCards)[0];

  const extremeCards = [
    {
      title: 'Fleet Size',
      icon: <Truck size={14} />,
      ext: fleetExt,
      fmt: (c: CompanyIntelligenceMetrics) => `${c.vehicleCount.toLocaleString()} vehicles`,
    },
    {
      title: 'Fuel Cards',
      icon: <CreditCard size={14} />,
      ext: cardsExt,
      fmt: (c: CompanyIntelligenceMetrics) => `${c.totalCards.toLocaleString()} cards`,
    },
    {
      title: '30d Spend Volume',
      icon: <BarChart3 size={14} />,
      ext: spendExt,
      fmt: (c: CompanyIntelligenceMetrics) => formatCompactNaira(c.spendLast30d),
    },
    {
      title: 'Transactions (30d)',
      icon: <Receipt size={14} />,
      ext: txExt,
      fmt: (c: CompanyIntelligenceMetrics) => `${(c.txCount30d || 0).toLocaleString()} txns`,
    },
    {
      title: 'Total Balance',
      icon: <Wallet size={14} />,
      ext: balExt,
      fmt: (c: CompanyIntelligenceMetrics) => formatCompactNaira(c.balance),
    },
  ];

  return (
    <section className="cpa-wrapper">
      <div className="cpa-header">
        <div className="cpa-header-left">
          <i className="fi fi-rr-chart-line-up cpa-sparkle" style={{ fontSize: 16, lineHeight: 1 }} aria-hidden="true" />
          <h2>Portfolio Analysis, Rankings &amp; Insights</h2>
          <span className="cpa-pill">30d Forecast: {formatCompactNaira(totalForecast)}</span>
          <InfoTooltip
            align="left"
            title="Portfolio Intelligence Engine"
            description="Automatically analyzes live card transactions, balances, vehicles, and IoT trackers across all onboarded companies to surface growth, churn, funding runway, and upsell signals."
            formula="30d Forecast = ((14d spend ÷ 14) × 0.6 + (30d spend ÷ 30) × 0.4) × 30"
            actionTip="Click any company bar, donut tier, or highlighted fleet name to jump straight into its 360° profile."
          />
        </div>
        <button
          type="button"
          className="cpa-collapse-btn"
          onClick={() => setCollapsed((c) => !c)}
        >
          {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          <span>{collapsed ? 'Show Charts & Insights' : 'Hide'}</span>
        </button>
      </div>

      {!collapsed && (
        <>
          {/* Highest vs Lowest Portfolio Benchmarks Strip */}
          <div className="cpa-extremes-grid">
            {extremeCards.map((item) => (
              <div key={item.title} className="cpa-extreme-card">
                <div className="cpa-extreme-title">
                  {item.icon}
                  <span>{item.title}</span>
                </div>
                {item.ext.highest && (
                  <button
                    type="button"
                    className="cpa-extreme-row"
                    onClick={() => onSelectCompany(item.ext.highest!.companyId)}
                  >
                    <span className="cpa-ext-badge high">
                      <ArrowUp size={10} /> Highest
                    </span>
                    <div className="cpa-ext-info">
                      <strong title={item.ext.highest.legalName}>{item.ext.highest.legalName}</strong>
                      <span>{item.fmt(item.ext.highest)}</span>
                    </div>
                  </button>
                )}
                {item.ext.lowest && (
                  <button
                    type="button"
                    className="cpa-extreme-row"
                    onClick={() => onSelectCompany(item.ext.lowest!.companyId)}
                  >
                    <span className="cpa-ext-badge low">
                      <ArrowDown size={10} /> Lowest
                    </span>
                    <div className="cpa-ext-info">
                      <strong title={item.ext.lowest.legalName}>{item.ext.lowest.legalName}</strong>
                      <span>
                        {item.fmt(item.ext.lowest)}
                        {item.ext.zeroCount > 0 ? ` (${item.ext.zeroCount} at 0)` : ''}
                      </span>
                    </div>
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="cpa-grid">
            {/* Panel 1: Interactive Highest / Lowest Company Leaderboard */}
            <div className="cpa-card">
              <div className="cpa-card-head">
                <h3>
                  <BarChart3 size={15} /> Company Rankings
                  <InfoTooltip
                    align="left"
                    title="Company Leaderboard"
                    description="Ranks all corporate accounts from Highest to Lowest across 30-day fuel spend, fleet size, issued fuel cards, transaction count, connected IoTs, or total card/wallet balance."
                    actionTip="Switch to 'Lowest' to spot under-utilized or dormant accounts that need onboarding follow-up."
                  />
                </h3>
                <div className="cpa-order-toggle">
                  <button
                    type="button"
                    className={rankOrder === 'highest' ? 'active' : ''}
                    onClick={() => setRankOrder('highest')}
                  >
                    Highest
                  </button>
                  <button
                    type="button"
                    className={rankOrder === 'lowest' ? 'active' : ''}
                    onClick={() => setRankOrder('lowest')}
                  >
                    Lowest
                  </button>
                </div>
              </div>

              <div className="cpa-metric-pills">
                {(Object.keys(METRIC_META) as RankMetric[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    className={`cpa-metric-pill ${rankMetric === key ? 'active' : ''}`}
                    onClick={() => setRankMetric(key)}
                  >
                    {METRIC_META[key].label}
                  </button>
                ))}
              </div>

              <div className="cpa-hbar-list">
                {rankedList.map((c, idx) => {
                  const val = activeMeta.getValue(c);
                  const widthPct = val > 0 ? Math.max(6, Math.round((val / maxRankedVal) * 100)) : 2;
                  return (
                    <button
                      key={c.companyId}
                      type="button"
                      className="cpa-hbar-row"
                      onClick={() => onSelectCompany(c.companyId)}
                      title={`Inspect ${c.legalName} 360°`}
                    >
                      <div className="cpa-hbar-top">
                        <span className="cpa-hbar-name">
                          <span className="cpa-rank-num">{idx + 1}.</span> {c.legalName}
                        </span>
                        <span className="cpa-hbar-val">
                          <strong>{activeMeta.format(val)}</strong>
                        </span>
                      </div>
                      <div className="cpa-hbar-track">
                        <div
                          className={`cpa-hbar-fill ${rankOrder === 'lowest' ? 'slate' : ''}`}
                          style={{ width: `${widthPct}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Panel 2: Portfolio Health Donut + Adoption Ratios */}
            <div className="cpa-card">
              <div className="cpa-card-head">
                <h3>
                  <PieChart size={15} /> Portfolio Health &amp; Adoption
                  <InfoTooltip
                    align="center"
                    title="Account Health Score (0–100)"
                    description="Composite score measuring how active and well-funded each client fleet is, plus overall active card rate and IoT telemetry adoption."
                    formula="Spend Activity (40) + 14d Momentum (25) + Card Utilization (20) + Runway (15)"
                    actionTip="Click Healthy, Watch, At Risk, or Dormant in the legend to filter the company cards below."
                  />
                </h3>
                <span className="cpa-chip">Avg {avgHealth}/100</span>
              </div>

              <div className="cpa-donut-row">
                <div className="cpa-donut-wrap">
                  <svg viewBox="0 0 108 108" className="cpa-donut-svg">
                    <circle cx="54" cy="54" r={radius} fill="none" stroke="#f1f5f9" strokeWidth="11" />
                    {donutSegments.map((seg) => {
                      if (seg.count === 0) return null;
                      const segLen = (seg.count / totalCos) * circumference;
                      const dashOffset = -cumulativeOffset;
                      cumulativeOffset += segLen;
                      return (
                        <circle
                          key={seg.label}
                          cx="54"
                          cy="54"
                          r={radius}
                          fill="none"
                          stroke={seg.color}
                          strokeWidth="11"
                          strokeDasharray={`${Math.max(0, segLen - 2)} ${circumference}`}
                          strokeDashoffset={dashOffset}
                          transform="rotate(-90 54 54)"
                        />
                      );
                    })}
                  </svg>
                  <div className="cpa-donut-center">
                    <strong>{avgHealth}</strong>
                    <span>Health</span>
                  </div>
                </div>

                <div className="cpa-donut-legend">
                  {donutSegments.map((seg) => (
                    <button
                      key={seg.label}
                      type="button"
                      className="cpa-legend-item"
                      onClick={() => onSelectSegment(seg.segment)}
                    >
                      <span className="cpa-legend-dot" style={{ background: seg.color }} />
                      <span className="cpa-legend-label">{seg.label}</span>
                      <strong className="cpa-legend-count">{seg.count}</strong>
                    </button>
                  ))}
                </div>
              </div>

              <div className="cpa-adoption-bars">
                <div className="cpa-adopt-item">
                  <div className="cpa-adopt-top">
                    <span>Active Cards (30d)</span>
                    <strong>{activeCards.toLocaleString()} / {totalCards.toLocaleString()} ({cardActivePct}%)</strong>
                  </div>
                  <div className="cpa-hbar-track">
                    <div className="cpa-hbar-fill green" style={{ width: `${cardActivePct}%` }} />
                  </div>
                </div>

                <div className="cpa-adopt-item">
                  <div className="cpa-adopt-top">
                    <span>IoT Tracker Coverage</span>
                    <strong>{totalIots.toLocaleString()} / {totalVehicles.toLocaleString()} ({iotPct}%)</strong>
                  </div>
                  <div className="cpa-hbar-track">
                    <div className="cpa-hbar-fill purple" style={{ width: `${Math.max(2, iotPct)}%` }} />
                  </div>
                </div>
              </div>
            </div>

            {/* Panel 3: Actionable AI & Data Insights */}
            <div className="cpa-card">
              <div className="cpa-card-head">
                <h3>
                  <i className="fi fi-rr-bulb" style={{ fontSize: 15, lineHeight: 1 }} aria-hidden="true" /> Actionable Insights
                  <InfoTooltip
                    align="right"
                    title="Automated Commercial & Ops Signals"
                    description="Flags fleets needing immediate outreach: Low Runway (<7 days balance left), Churn Risk (>30% 14-day spend drop), IoT Upsell (5+ vehicles with <30% IoTs), and Dormant Cards (unused in 30 days)."
                    actionTip="Prioritize Low Runway accounts first to prevent card declines at the pump."
                  />
                </h3>
                <span className="cpa-chip">{companies.length} fleets</span>
              </div>

              <div className="cpa-insights-list">
                {urgentRunway.length > 0 && (
                  <div className="cpa-insight-item">
                    <div className="cpa-insight-icon red"><Flame size={15} /></div>
                    <div className="cpa-insight-body">
                      <div className="cpa-insight-title">Urgent Top-Up Runway ({intel.summary.lowRunwayCount} fleets &lt;7d)</div>
                      <p>
                        {urgentRunway.map((c, idx) => (
                          <React.Fragment key={c.companyId}>
                            {idx > 0 && ', '}
                            <button type="button" className="cpa-inline-link" onClick={() => onSelectCompany(c.companyId)}>
                              {c.legalName} (~{c.daysUntilDepletion}d)
                            </button>
                          </React.Fragment>
                        ))}{' '}
                        are projected to deplete balances soon.
                      </p>
                    </div>
                  </div>
                )}

                {churnAlerts.length > 0 && (
                  <div className="cpa-insight-item">
                    <div className="cpa-insight-icon amber"><TrendingDown size={15} /></div>
                    <div className="cpa-insight-body">
                      <div className="cpa-insight-title">Spend Contraction / Churn Signal</div>
                      <p>
                        {churnAlerts.map((c, idx) => (
                          <React.Fragment key={c.companyId}>
                            {idx > 0 && ', '}
                            <button type="button" className="cpa-inline-link" onClick={() => onSelectCompany(c.companyId)}>
                              {c.legalName} ({c.trendPct}%)
                            </button>
                          </React.Fragment>
                        ))}{' '}
                        dropped &gt;30% over the last 14 days.
                      </p>
                    </div>
                  </div>
                )}

                {topUpsell.length > 0 && (
                  <div className="cpa-insight-item">
                    <div className="cpa-insight-icon purple"><Radio size={15} /></div>
                    <div className="cpa-insight-body">
                      <div className="cpa-insight-title">Top IoT Expansion Targets ({intel.summary.iotUpsellCount} fleets)</div>
                      <p>
                        {topUpsell.map((c, idx) => (
                          <React.Fragment key={c.companyId}>
                            {idx > 0 && ' & '}
                            <button type="button" className="cpa-inline-link" onClick={() => onSelectCompany(c.companyId)}>
                              {c.legalName} ({c.vehicleCount - c.iotCount} untracked)
                            </button>
                          </React.Fragment>
                        ))}{' '}
                        have active fuel cards with minimal IoT coverage.
                      </p>
                    </div>
                  </div>
                )}

                {topDormant && (
                  <div className="cpa-insight-item">
                    <div className="cpa-insight-icon slate"><CreditCard size={15} /></div>
                    <div className="cpa-insight-body">
                      <div className="cpa-insight-title">Card Dormancy ({intel.summary.dormantCardsTotal.toLocaleString()} unused in 30d)</div>
                      <p>
                        Highest dormancy at{' '}
                        <button type="button" className="cpa-inline-link" onClick={() => onSelectCompany(topDormant.companyId)}>
                          {topDormant.legalName} ({topDormant.dormantCards} cards) <ArrowUpRight size={11} style={{ verticalAlign: 'middle' }} />
                        </button>
                        .
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
};

export default CompanyPortfolioAnalytics;
