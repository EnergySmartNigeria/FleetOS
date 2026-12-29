import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import DashboardLayout from '@/layouts/DashboardLayout';
import MultimodalVisionPanel from '@/components/MultimodalVisionPanel';
import {
  approveProposal,
  askYourFleet,
  dismissProposal,
  generateBriefing,
  getActivityLog,
  getAiBillingStatus,
  getLatestBriefing,
  getProposals,
  purchaseAiCredits,
  runRuleAgents,
  type AiBillingStatus,
  type AiProposal,
  type AiUsageLogItem,
  type CreditPackCode,
  type CreditPaymentMethod,
} from '@/services/aiAgentsService';
import { format } from 'date-fns';

const renderInlineFormatting = (text: string): React.ReactNode[] => {
  const parts: React.ReactNode[] = [];
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-gray-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={`c-${keyIdx++}`} className="px-1.5 py-0.5 rounded bg-gray-200/70 text-gray-900 font-mono text-xs">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`i-${keyIdx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
};

const isTableRow = (line: string) => line.startsWith('|') && line.endsWith('|') && line.includes('|');
const isTableSeparator = (line: string) =>
  isTableRow(line) &&
  line
    .slice(1, -1)
    .split('|')
    .every((cell) => /^:?-{2,}:?$/.test(cell.trim()));
const parseTableCells = (line: string) =>
  line
    .slice(1, -1)
    .split('|')
    .map((c) => c.trim());

const FormattedAiText: React.FC<{ text: string }> = ({ text }) => {
  const lines = (text || '').split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listItems: { ordered: boolean; items: string[] } | null = null;
  let tableRows: string[][] | null = null;
  let keyIdx = 0;

  const flushList = () => {
    if (!listItems) return;
    if (listItems.ordered) {
      blocks.push(
        <ol key={`ol-${keyIdx++}`} className="list-decimal pl-5 space-y-1.5 text-sm text-gray-700 leading-relaxed">
          {listItems.items.map((it, idx) => (
            <li key={idx}>{renderInlineFormatting(it)}</li>
          ))}
        </ol>
      );
    } else {
      blocks.push(
        <ul key={`ul-${keyIdx++}`} className="list-disc pl-5 space-y-1.5 text-sm text-gray-700 leading-relaxed">
          {listItems.items.map((it, idx) => (
            <li key={idx}>{renderInlineFormatting(it)}</li>
          ))}
        </ul>
      );
    }
    listItems = null;
  };

  const flushTable = () => {
    if (!tableRows || tableRows.length === 0) {
      tableRows = null;
      return;
    }
    const [headerRow, ...bodyRows] = tableRows;
    blocks.push(
      <div
        key={`tbl-${keyIdx++}`}
        className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-2xs my-2"
      >
        <table className="min-w-full divide-y divide-gray-200 text-sm">
          <thead className="bg-gray-50/90">
            <tr>
              {headerRow.map((cell, cIdx) => (
                <th
                  key={cIdx}
                  className="px-4 py-2.5 text-left text-[11px] font-bold uppercase tracking-wider text-gray-500"
                >
                  {renderInlineFormatting(cell)}
                </th>
              ))}
            </tr>
          </thead>
          {bodyRows.length > 0 && (
            <tbody className="divide-y divide-gray-100 bg-white">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx} className="hover:bg-gray-50/60 transition-colors">
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-4 py-2.5 text-sm text-gray-700 whitespace-nowrap">
                      {renderInlineFormatting(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          )}
        </table>
      </div>
    );
    tableRows = null;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      flushTable();
      continue;
    }

    if (isTableRow(line)) {
      flushList();
      if (isTableSeparator(line)) {
        // Ignore markdown table delimiter row (|---|---|)
        continue;
      }
      if (!tableRows) tableRows = [];
      tableRows.push(parseTableCells(line));
      continue;
    }

    flushTable();

    if (/^[-*_]{3,}$/.test(line)) {
      flushList();
      blocks.push(<hr key={`hr-${keyIdx++}`} className="border-gray-200 my-2" />);
      continue;
    }

    const headingMatch = line.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushList();
      const level = headingMatch[1].length;
      const headingText = headingMatch[2].replace(/\*\*/g, '');
      const cls =
        level === 1
          ? 'text-base font-bold text-gray-900 pt-1'
          : level === 2
          ? 'text-sm font-bold text-gray-900 pt-2'
          : 'text-xs font-bold uppercase tracking-wide text-gray-700 pt-2';
      blocks.push(
        <h4 key={`h-${keyIdx++}`} className={cls}>
          {renderInlineFormatting(headingText)}
        </h4>
      );
      continue;
    }

    const unorderedMatch = line.match(/^[-*•]\s+(.+)$/);
    if (unorderedMatch) {
      if (listItems && listItems.ordered) flushList();
      if (!listItems) listItems = { ordered: false, items: [] };
      listItems.items.push(unorderedMatch[1]);
      continue;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.+)$/);
    if (orderedMatch) {
      if (listItems && !listItems.ordered) flushList();
      if (!listItems) listItems = { ordered: true, items: [] };
      listItems.items.push(orderedMatch[1]);
      continue;
    }

    flushList();
    blocks.push(
      <p key={`p-${keyIdx++}`} className="text-sm text-gray-700 leading-relaxed">
        {renderInlineFormatting(line)}
      </p>
    );
  }

  flushList();
  flushTable();

  return <div className="space-y-2">{blocks}</div>;
};

const EXECUTABLE_ACTIONS = new Set(['CREATE_WORK_ORDER', 'FREEZE_CARD', 'DRIVER_COACHING']);

const ACTION_ROUTE_MAP: Record<string, { label: string; path: string }> = {
  CARD_LOAD: { label: 'Open Cards', path: '/cards' },
  REVIEW_CAMERA_CLIP: { label: 'Open Driver Camera', path: '/driver-camera' },
  TRIP_COMPLIANCE_REVIEW: { label: 'Open Trips', path: '/trips' },
  FIELD_CHECK: { label: 'Open Vehicles', path: '/vehicles' },
  FUEL_CALIBRATION: { label: 'Open Fuel Monitor', path: '/fuel-sensor-monitor' },
  RECONCILE_TRANSACTIONS: { label: 'Open Transactions', path: '/transactions' },
  REPORT_EXPORT: { label: 'Open Reports', path: '/reports' },
};

const AiAgentsPage: React.FC = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<'queue' | 'ask' | 'vision' | 'activity'>('queue');
  const [proposals, setProposals] = useState<AiProposal[]>([]);
  const [briefing, setBriefing] = useState<AiProposal | null>(null);
  const [billing, setBilling] = useState<AiBillingStatus | null>(null);
  const [decisions, setDecisions] = useState<AiProposal[]>([]);
  const [usageLogs, setUsageLogs] = useState<AiUsageLogItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [runningRules, setRunningRules] = useState(false);
  const [generatingBriefing, setGeneratingBriefing] = useState(false);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerSuccess, setBannerSuccess] = useState<string | null>(null);

  // Ask Your Fleet state
  const [question, setQuestion] = useState('');
  const [asking, setAsking] = useState(false);
  const [qaHistory, setQaHistory] = useState<
    Array<{ q: string; a: string; tools: string[]; credits: number; byok: boolean }>
  >([]);

  // Buy Credits Modal
  const [showBuyModal, setShowBuyModal] = useState(false);
  const [selectedPack, setSelectedPack] = useState<CreditPackCode>('AI_BUSINESS');
  const [paymentMethod, setPaymentMethod] = useState<CreditPaymentMethod>('BANK_TRANSFER');
  const [transferRef, setTransferRef] = useState('');
  const [receiptUrl, setReceiptUrl] = useState('');
  const [purchasing, setPurchasing] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [propRes, briefRes, billRes, actRes] = await Promise.all([
        getProposals('PENDING'),
        getLatestBriefing(),
        getAiBillingStatus(),
        getActivityLog(),
      ]);
      setProposals(propRes);
      setBriefing(briefRes);
      setBilling(billRes);
      setDecisions(actRes.decisions || []);
      setUsageLogs(actRes.usageLogs || []);
    } catch (err: any) {
      setBannerError(err?.response?.data?.message || 'Failed to load AI Agents data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleRunRules = async () => {
    setRunningRules(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const res = await runRuleAgents();
      setBannerSuccess(`Rule-based agents completed (₦0 AI cost). ${res.proposalsCreated} new proposal(s) queued.`);
      await loadAll();
    } catch (err: any) {
      setBannerError(err?.response?.data?.message || 'Failed to run rule agents');
    } finally {
      setRunningRules(false);
    }
  };

  const handleGenerateBriefing = async () => {
    setGeneratingBriefing(true);
    setBannerError(null);
    setBannerSuccess(null);
    try {
      const b = await generateBriefing();
      setBriefing(b);
      setBannerSuccess('Fresh Daily Ops Briefing generated.');
      const bill = await getAiBillingStatus();
      setBilling(bill);
    } catch (err: any) {
      const code = err?.response?.data?.code;
      if (code === 'AI_CREDITS_EXHAUSTED' || err?.response?.status === 402) {
        setBannerError('AI Credits exhausted. Purchase an AI Credit Pack or configure BYOK in Settings.');
        setShowBuyModal(true);
      } else {
        setBannerError(err?.response?.data?.message || 'Could not generate briefing');
      }
    } finally {
      setGeneratingBriefing(false);
    }
  };

  const handleApprove = async (p: AiProposal) => {
    setActionBusyId(p.id);
    setBannerError(null);
    const actionType = String(p.proposedAction?.['type'] || '');
    const isAutoExecutable = EXECUTABLE_ACTIONS.has(actionType);
    try {
      await approveProposal(p.id);
      setBannerSuccess(
        isAutoExecutable
          ? 'Proposal approved and executed.'
          : 'Proposal approved and acknowledged. Follow up via the linked module if needed.',
      );
      await loadAll();
    } catch (err: any) {
      setBannerError(err?.response?.data?.message || 'Failed to approve proposal');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleDismiss = async (id: string) => {
    setActionBusyId(id);
    setBannerError(null);
    try {
      await dismissProposal(id);
      await loadAll();
    } catch (err: any) {
      setBannerError(err?.response?.data?.message || 'Failed to dismiss proposal');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleAsk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || asking) return;
    setAsking(true);
    setBannerError(null);
    const currentQ = question.trim();
    try {
      const res = await askYourFleet(currentQ);
      setQaHistory((prev) => [
        {
          q: currentQ,
          a: res.answer,
          tools: res.toolsUsed || [],
          credits: res.creditsDeducted,
          byok: res.usedByok,
        },
        ...prev,
      ]);
      setQuestion('');
      const bill = await getAiBillingStatus();
      setBilling(bill);
    } catch (err: any) {
      const code = err?.response?.data?.code;
      if (code === 'AI_CREDITS_EXHAUSTED' || err?.response?.status === 402) {
        setBannerError('AI Credits exhausted. Purchase an AI Credit Pack to use Ask Your Fleet.');
        setShowBuyModal(true);
      } else {
        setBannerError(err?.response?.data?.message || 'Ask Your Fleet failed');
      }
    } finally {
      setAsking(false);
    }
  };

  const handleBuyCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    setPurchasing(true);
    setBannerError(null);
    try {
      const res = await purchaseAiCredits({
        packCode: selectedPack,
        paymentMethod,
        ...(transferRef.trim() ? { reference: transferRef.trim() } : {}),
        ...(receiptUrl.trim() ? { receiptUrl: receiptUrl.trim() } : {}),
      });
      if (res.authorizationUrl) {
        window.open(res.authorizationUrl, '_blank', 'noopener,noreferrer');
      }
      setShowBuyModal(false);
      setTransferRef('');
      setReceiptUrl('');
      setBannerSuccess(
        paymentMethod === 'BANK_TRANSFER'
          ? 'Bank transfer credit request submitted for ESN Admin approval.'
          : 'Paystack checkout initialized. Complete payment to receive your AI credits.',
      );
      await loadAll();
    } catch (err: any) {
      setBannerError(err?.response?.data?.message || 'Failed to submit credit request');
    } finally {
      setPurchasing(false);
    }
  };

  const severityBadge = (sev: string) => {
    if (sev === 'HIGH') return 'bg-red-50 text-red-700 border-red-200';
    if (sev === 'MEDIUM') return 'bg-amber-50 text-amber-700 border-amber-200';
    return 'bg-gray-100 text-gray-700 border-gray-200';
  };

  const balancePct =
    billing && billing.aiCreditsTotalPurchased > 0
      ? Math.min(100, Math.round((billing.aiCreditsBalance / billing.aiCreditsTotalPurchased) * 100))
      : 0;

  return (
    <DashboardLayout>
      <main className="flex-1 overflow-auto bg-[#F9FAFB]">
        <div className="p-8 max-w-7xl mx-auto space-y-6">
          {/* Header & Credits Meter */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">FleetOS AI Agents</h1>
              <p className="text-sm text-gray-500 font-medium">
                Human-in-the-loop fleet automation, executive briefings, and interactive Q&amp;A
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Credits Pill */}
              {billing && (
                <div className="bg-white border border-gray-200 rounded-2xl px-4 py-2.5 flex items-center gap-4 shadow-xs">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">
                        {billing.byok.enabled ? 'Enterprise BYOK' : 'AI Credits'}
                      </span>
                      {billing.byok.enabled && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                          Active ({billing.byok.maskedKey})
                        </span>
                      )}
                    </div>
                    {!billing.byok.enabled && (
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-base font-extrabold text-gray-900">
                          {billing.aiCreditsBalance.toLocaleString()}
                        </span>
                        <span className="text-xs text-gray-400">
                          / {billing.aiCreditsTotalPurchased.toLocaleString()}
                        </span>
                        {billing.aiCreditsTotalPurchased > 0 && (
                          <div className="w-16 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                billing.isExhausted
                                  ? 'bg-red-500'
                                  : billing.isLowBalance
                                  ? 'bg-amber-500'
                                  : 'bg-orange-500'
                              }`}
                              style={{ width: `${balancePct}%` }}
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                  {!billing.byok.enabled && (
                    <button
                      onClick={() => setShowBuyModal(true)}
                      className="px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold transition-colors"
                    >
                      Buy AI Credits
                    </button>
                  )}
                </div>
              )}

              <button
                onClick={handleRunRules}
                disabled={runningRules}
                className="px-4 py-2.5 rounded-xl bg-white border border-gray-200 hover:bg-gray-50 text-xs font-bold text-gray-800 transition-colors disabled:opacity-50"
              >
                {runningRules ? 'Scanning Fleet...' : 'Run Free Rule Agents (₦0)'}
              </button>
            </div>
          </div>

          {/* Low Balance / Exhausted Warning */}
          {billing && !billing.byok.enabled && billing.isExhausted && (
            <div className="bg-red-50 border border-red-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs font-semibold text-red-800">
                AI Credits are at 0. The 6 rule-based agents continue running at ₦0 cost, while Claude briefings and Ask Your Fleet are paused until you top up.
              </p>
              <button
                onClick={() => setShowBuyModal(true)}
                className="px-3.5 py-1.5 rounded-xl bg-red-600 text-white text-xs font-bold shrink-0"
              >
                Top Up Credits
              </button>
            </div>
          )}

          {billing && !billing.byok.enabled && !billing.isExhausted && billing.isLowBalance && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs font-semibold text-amber-800">
                Low AI Credits warning: ≤ 20% of your purchased credits remain ({billing.aiCreditsBalance.toLocaleString()} left).
              </p>
              <button
                onClick={() => setShowBuyModal(true)}
                className="px-3.5 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold shrink-0"
              >
                Buy Credits
              </button>
            </div>
          )}

          {bannerError && (
            <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold rounded-2xl p-3.5">
              {bannerError}
            </div>
          )}
          {bannerSuccess && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold rounded-2xl p-3.5">
              {bannerSuccess}
            </div>
          )}

          {/* Daily Ops Briefing Card */}
          <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </span>
                <div>
                  <h2 className="text-base font-bold text-gray-900">
                    {briefing ? briefing.title : 'Daily Ops Briefing'}
                  </h2>
                  <p className="text-xs text-gray-400">
                    {briefing
                      ? `Generated ${format(new Date(briefing.createdAt), 'MMM d, yyyy HH:mm')}`
                      : 'Scheduled daily at 06:00 WAT (Claude Sonnet)'}
                  </p>
                </div>
              </div>
              <button
                onClick={handleGenerateBriefing}
                disabled={generatingBriefing}
                className="px-3.5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold transition-colors disabled:opacity-50"
              >
                {generatingBriefing ? 'Generating...' : 'Generate Briefing'}
              </button>
            </div>
            {briefing ? (
              <div className="bg-gray-50 rounded-xl p-5 border border-gray-100">
                <FormattedAiText text={briefing.summary} />
              </div>
            ) : (
              <p className="text-sm text-gray-500">
                No briefing generated yet. Click <strong>Generate Briefing</strong> to summarize the last 24 hours of trips, fuel, and safety alerts.
              </p>
            )}
          </div>

          {/* Navigation Tabs */}
          <div className="flex border-b border-gray-200 gap-6 text-sm font-bold">
            <button
              onClick={() => setActiveTab('queue')}
              className={`pb-3 relative transition-colors ${
                activeTab === 'queue' ? 'text-orange-600' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Approval Queue ({proposals.length})
              {activeTab === 'queue' && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500 rounded-full" />}
            </button>
            <button
              onClick={() => setActiveTab('ask')}
              className={`pb-3 relative transition-colors ${
                activeTab === 'ask' ? 'text-orange-600' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Ask Your Fleet
              {activeTab === 'ask' && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500 rounded-full" />}
            </button>
            <button
              onClick={() => setActiveTab('vision')}
              className={`pb-3 relative transition-colors ${
                activeTab === 'vision' ? 'text-orange-600' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Vision &amp; Multimodal
              {activeTab === 'vision' && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500 rounded-full" />}
            </button>
            <button
              onClick={() => setActiveTab('activity')}
              className={`pb-3 relative transition-colors ${
                activeTab === 'activity' ? 'text-orange-600' : 'text-gray-500 hover:text-gray-800'
              }`}
            >
              Activity &amp; Usage Log
              {activeTab === 'activity' && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-orange-500 rounded-full" />}
            </button>
          </div>

          {/* TAB 1: Approval Queue */}
          {activeTab === 'queue' && (
            <div className="space-y-4">
              {loading ? (
                <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-sm text-gray-400">
                  Loading pending proposals...
                </div>
              ) : proposals.length === 0 ? (
                <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center">
                  <p className="text-sm font-bold text-gray-800">No pending proposals</p>
                  <p className="text-xs text-gray-500 mt-1">
                    All agent proposals have been reviewed. Click &ldquo;Run Free Rule Agents (₦0)&rdquo; above to scan your fleet now.
                  </p>
                </div>
              ) : (
                proposals.map((p) => (
                  <div
                    key={p.id}
                    className="bg-white border border-gray-200 rounded-2xl p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${severityBadge(p.severity)}`}>
                          {p.severity}
                        </span>
                        <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-orange-50 text-orange-700 border border-orange-200">
                          {p.agentName}
                        </span>
                        <span className="text-xs text-gray-400">
                          {format(new Date(p.createdAt), 'MMM d, HH:mm')}
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-gray-900">{p.title}</h3>
                      <FormattedAiText text={p.summary} />
                      {p.proposedAction?.['type'] && (
                        <p className="text-xs font-semibold text-gray-500">
                          Proposed Action: <span className="text-gray-800">{String(p.proposedAction['type'])}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      {p.proposedAction?.['type'] && ACTION_ROUTE_MAP[String(p.proposedAction['type'])] && (
                        <button
                          onClick={() => navigate(ACTION_ROUTE_MAP[String(p.proposedAction!['type'])].path)}
                          className="px-3.5 py-2 rounded-xl border border-orange-200 bg-orange-50 text-xs font-bold text-orange-700 hover:bg-orange-100"
                        >
                          {ACTION_ROUTE_MAP[String(p.proposedAction['type'])].label}
                        </button>
                      )}
                      <button
                        onClick={() => handleDismiss(p.id)}
                        disabled={actionBusyId === p.id}
                        className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50 disabled:opacity-50"
                      >
                        Dismiss
                      </button>
                      <button
                        onClick={() => handleApprove(p)}
                        disabled={actionBusyId === p.id}
                        className="px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold disabled:opacity-50"
                      >
                        {actionBusyId === p.id
                          ? 'Processing...'
                          : EXECUTABLE_ACTIONS.has(String(p.proposedAction?.['type'] || ''))
                          ? 'Approve & Execute'
                          : 'Approve & Acknowledge'}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* TAB 2: Ask Your Fleet */}
          {activeTab === 'ask' && (
            <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-5">
              <form onSubmit={handleAsk} className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  placeholder="Ask anything about your fleet (e.g., Which vehicles have low fuel or pending maintenance?)"
                  className="flex-1 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <button
                  type="submit"
                  disabled={asking || !question.trim()}
                  className="px-6 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold disabled:opacity-50"
                >
                  {asking ? 'Thinking...' : 'Ask Fleet AI'}
                </button>
              </form>

              {qaHistory.length === 0 ? (
                <div className="text-center py-8 text-xs text-gray-400">
                  Answers are grounded in your company&apos;s live read-only fleet data and metered against AI credits.
                </div>
              ) : (
                <div className="space-y-4">
                  {qaHistory.map((item, idx) => (
                    <div key={idx} className="border border-gray-200 rounded-2xl p-4 space-y-2 bg-gray-50/50">
                      <p className="text-xs font-bold text-gray-500">Q: {item.q}</p>
                      <FormattedAiText text={item.a} />
                      <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-gray-400">
                        <span>{item.byok ? 'BYOK (0 ESN credits)' : `${item.credits} credit(s) used`}</span>
                        {item.tools.length > 0 && <span>• Tools: {item.tools.join(', ')}</span>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* TAB 2.5: Vision & Multimodal */}
          {activeTab === 'vision' && <MultimodalVisionPanel />}

          {/* TAB 3: Activity & Usage Log */}
          {activeTab === 'activity' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-gray-900">Human Approval Decisions</h3>
                {decisions.length === 0 ? (
                  <p className="text-xs text-gray-400">No decisions recorded yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {decisions.map((d) => (
                      <div key={d.id} className="border border-gray-100 rounded-xl p-3 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-gray-800">{d.title}</span>
                          <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 font-bold text-[10px]">
                            {d.status}
                          </span>
                        </div>
                        <p className="text-gray-500 mt-1">{d.agentName}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="bg-white border border-gray-200 rounded-2xl p-5 space-y-3">
                <h3 className="text-sm font-bold text-gray-900">Claude Token &amp; Credit Metering</h3>
                {usageLogs.length === 0 ? (
                  <p className="text-xs text-gray-400">No metered Claude calls recorded yet.</p>
                ) : (
                  <div className="space-y-2.5">
                    {usageLogs.map((u) => (
                      <div key={u.id} className="border border-gray-100 rounded-xl p-3 text-xs flex items-center justify-between">
                        <div>
                          <p className="font-bold text-gray-800">{u.agentName}</p>
                          <p className="text-gray-400">
                            {u.model} • {u.inputTokens + u.outputTokens} tokens
                          </p>
                        </div>
                        <span className="font-bold text-orange-600">
                          {u.usedByok ? 'BYOK' : `-${u.creditsDeducted} cr`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Buy AI Credits Modal */}
        {showBuyModal && billing && (
          <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-bold text-gray-900">Buy AI Credits</h3>
                <button
                  onClick={() => setShowBuyModal(false)}
                  className="text-gray-400 hover:text-gray-700 text-sm font-bold"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleBuyCredits} className="space-y-4">
                <div className="space-y-2">
                  {billing.packs.map((pack) => (
                    <label
                      key={pack.packCode}
                      className={`flex items-center justify-between p-3.5 rounded-xl border cursor-pointer transition-colors ${
                        selectedPack === pack.packCode
                          ? 'border-orange-500 bg-orange-50/50'
                          : 'border-gray-200 hover:bg-gray-50'
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <input
                          type="radio"
                          name="pack"
                          checked={selectedPack === pack.packCode}
                          onChange={() => setSelectedPack(pack.packCode)}
                        />
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-gray-900">{pack.displayName}</span>
                            {pack.mostPopular && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-orange-100 text-orange-700">
                                Most Popular
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-gray-500">
                            {pack.credits.toLocaleString()} Credits ({pack.tokenAllotment.toLocaleString()} tokens)
                          </p>
                        </div>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-extrabold text-gray-900">₦{pack.priceNgn.toLocaleString()}</p>
                        <p className="text-[11px] text-gray-400">₦{pack.effectiveRateNgn}/cr</p>
                      </div>
                    </label>
                  ))}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('PAYSTACK')}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold border ${
                      paymentMethod === 'PAYSTACK'
                        ? 'bg-orange-500 text-white border-orange-500'
                        : 'bg-white text-gray-700 border-gray-200'
                    }`}
                  >
                    Paystack Instant
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('BANK_TRANSFER')}
                    className={`flex-1 py-2 rounded-xl text-xs font-bold border ${
                      paymentMethod === 'BANK_TRANSFER'
                        ? 'bg-orange-500 text-white border-orange-500'
                        : 'bg-white text-gray-700 border-gray-200'
                    }`}
                  >
                    Corporate Bank Transfer
                  </button>
                </div>

                {paymentMethod === 'BANK_TRANSFER' && (
                  <div className="space-y-2.5 bg-gray-50 p-3.5 rounded-xl border border-gray-200">
                    <input
                      type="text"
                      value={transferRef}
                      onChange={(e) => setTransferRef(e.target.value)}
                      placeholder="Bank Transfer Reference (optional)"
                      className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs"
                    />
                    <input
                      type="text"
                      value={receiptUrl}
                      onChange={(e) => setReceiptUrl(e.target.value)}
                      placeholder="Receipt URL (optional)"
                      className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs"
                    />
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowBuyModal(false)}
                    className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-600"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={purchasing}
                    className="px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold disabled:opacity-50"
                  >
                    {purchasing ? 'Submitting...' : 'Confirm Purchase'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </DashboardLayout>
  );
};

export default AiAgentsPage;
