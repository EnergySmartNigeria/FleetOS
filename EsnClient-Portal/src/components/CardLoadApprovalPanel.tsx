import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  Mail,
  RefreshCw,
  Search,
  Users,
  XCircle,
} from 'lucide-react';
import { useAppSelector } from '@/store';
import { Button } from '@/components/ui/shadcn-button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { FuelCard } from '@/store/slices/cardsSlice';
import {
  getCardLoadOverview,
  submitOneCardLoad,
  submitBatchCsvLoad,
  reviewCardLoadBatch,
  reviseCardLoadCsv,
  approveCardLoadBatch,
  runCardLoadReconciliation,
  createApprovalTeamMember,
  removeApprovalTeamMember,
  downloadBatchCorrespondence,
  type ApprovalTeamMember,
  type CardLoadAccessRole,
  type CardLoadBatch,
  type CardLoadOverviewResponse,
  type CardLoadViewerRole,
} from '@/services/cardLoadApi';

const ROLE_META: Record<
  CardLoadViewerRole,
  { badge: string; badgeCls: string; subtitle: string; queueTitle: string; emptyText: string }
> = {
  INITIATOR: {
    badge: 'Level 1 — Initiator',
    badgeCls: 'bg-indigo-50 text-indigo-700 border-indigo-200',
    subtitle:
      'Submit card load schedules for Level 2 Review. Once Level 3 Approved, schedules circle back here so you can load the cards on MerchantLite.',
    queueTitle: 'Submitted & Approved Schedules',
    emptyText: 'No schedules submitted yet. Upload a CSV schedule or submit a single card above.',
  },
  REVIEWER: {
    badge: 'Level 2 — Reviewer',
    badgeCls: 'bg-amber-50 text-amber-800 border-amber-200',
    subtitle:
      'Inspect submitted schedules directly on-site, add notes or upload a revised sheet if needed, and approve to Level 3 or reject.',
    queueTitle: 'Level 2 Review Queue',
    emptyText: 'No schedules are awaiting your Level 2 review right now.',
  },
  APPROVER: {
    badge: 'Level 3 — Final Approver',
    badgeCls: 'bg-blue-50 text-blue-800 border-blue-200',
    subtitle:
      'Inspect Reviewer-verified schedules on-site and give final sign-off. Approved schedules circle back to the Initiator to load on MerchantLite.',
    queueTitle: 'Level 3 Approval Queue & History',
    emptyText: 'No reviewed schedules are awaiting your Level 3 final approval right now.',
  },
  HQ_ADMIN: {
    badge: 'HQ Admin — 3-Level Governance',
    badgeCls: 'bg-orange-50 text-orange-700 border-orange-200',
    subtitle:
      'Configure 2 Initiators, 2 Reviewers, and 2 Approvers (Primary & Backup) and oversee the full 3-level card load approval pipeline.',
    queueTitle: 'All Card Load Batches',
    emptyText: 'No card load batches yet. Upload a CSV schedule or submit a single card above to start.',
  },
};

const TEAM_ROLE_LABELS: Record<CardLoadAccessRole, { label: string; cls: string }> = {
  CARD_LOAD_INITIATOR: { label: 'Level 1 Initiator', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  CARD_LOAD_REVIEWER: { label: 'Level 2 Reviewer', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  CARD_LOAD_APPROVER: { label: 'Level 3 Approver', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
};

interface CardLoadApprovalPanelProps {
  cards: FuelCard[];
  walletBalance: number;
  onBatchExecuted: () => void;
}

const STATUS_BADGE: Record<CardLoadBatch['status'], { label: string; cls: string }> = {
  PENDING_REVIEW: {
    label: 'Level 2: Pending Review',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  PENDING_APPROVAL: {
    label: 'Level 3: Pending Final Approval',
    cls: 'bg-blue-50 text-blue-800 border-blue-200',
  },
  COMPLETED: {
    label: 'Approved',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  PARTIAL: {
    label: 'Partially Loaded',
    cls: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  REJECTED: {
    label: 'Rejected',
    cls: 'bg-red-50 text-red-700 border-red-200',
  },
};

const CardLoadApprovalPanel: React.FC<CardLoadApprovalPanelProps> = ({
  cards,
  onBatchExecuted,
}) => {
  const authUser = useAppSelector((state) => state.auth.user);
  const [overview, setOverview] = useState<CardLoadOverviewResponse | null>(null);
  const [downloadingEmailId, setDownloadingEmailId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitTab, setSubmitTab] = useState<'batch' | 'one'>('batch');
  const [toast, setToast] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // One-card form
  const [selectedCardId, setSelectedCardId] = useState('');
  const [oneAmount, setOneAmount] = useState('');
  const [oneNotes, setOneNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // CSV upload
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadingCsv, setUploadingCsv] = useState(false);

  // Batch interaction state
  const [expandedBatchId, setExpandedBatchId] = useState<string | null>(null);
  const [modalBatch, setModalBatch] = useState<CardLoadBatch | null>(null);
  const [rowSearchMap, setRowSearchMap] = useState<Record<string, string>>({});
  const [reviewNotesMap, setReviewNotesMap] = useState<Record<string, string>>({});
  const [approvalCodeMap, setApprovalCodeMap] = useState<Record<string, string>>({});
  const [busyBatchId, setBusyBatchId] = useState<string | null>(null);
  const [reconciling, setReconciling] = useState(false);

  // HQ Admin: 3-Level Approval Team Login Management
  const [showTeamPanel, setShowTeamPanel] = useState(false);
  const [newMemberName, setNewMemberName] = useState('');
  const [newMemberEmail, setNewMemberEmail] = useState('');
  const [newMemberPassword, setNewMemberPassword] = useState('');
  const [newMemberRole, setNewMemberRole] = useState<CardLoadAccessRole>('CARD_LOAD_INITIATOR');
  const [creatingMember, setCreatingMember] = useState(false);
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);

  const deepLinkBatchId = useMemo(() => {
    try {
      return new URLSearchParams(window.location.search).get('batch');
    } catch {
      return null;
    }
  }, []);

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 6500);
  };

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getCardLoadOverview();
      setOverview(res);
      if (deepLinkBatchId && res.batches.some((b) => b.id === deepLinkBatchId)) {
        setExpandedBatchId(deepLinkBatchId);
      } else if (
        (res.viewerRole === 'REVIEWER' || res.viewerRole === 'APPROVER') &&
        res.batches.length > 0
      ) {
        setExpandedBatchId((prev) => prev || res.batches[0].id);
      }
    } catch {
      // keep silent on initial load if unconfigured
    } finally {
      setLoading(false);
    }
  }, [deepLinkBatchId]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const assignedCards = useMemo(
    () => (cards || []).filter((c) => Boolean(c.vehicleId)),
    [cards]
  );

  const handleDownloadSample = () => {
    const fmtAmt = (n: number) =>
      `"${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}"`;

    let sampleRows: string[];
    let total = 0;

    if (assignedCards.length > 0) {
      const subset = assignedCards.slice(0, 4);
      sampleRows = subset.map((c) => {
        const plate = c.vehiclePlateNumber || 'KRD 298 JA';
        const cid = c.cardReference || '';
        const last4 = (c.cardNumber || c.cardReference || '0000').slice(-4);
        const amt = 120000;
        total += amt;
        return `${plate},${cid},${last4},${fmtAmt(amt)}`;
      });
    } else {
      sampleRows = [
        'KRD 298 JA,21946829,1086,"120,000.00"',
        'APP 201 HZ,21946830,4593,"120,000.00"',
        'JJJ945JY,,0154,"120,000.00"',
        'BDG 166 CW - Lagos,21946833,4964,"120,000.00"',
      ];
      total = 480000;
    }

    const csv = [
      'Vehicle,CID,Last Four Digit,Amount',
      ...sampleRows,
      `,,,${fmtAmt(total)}`,
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'fueling-schedule-sample.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCsvFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setUploadingCsv(true);
      const csvText = await file.text();
      const res = await submitBatchCsvLoad({ csvText, fileName: file.name });
      notify('success', res.message);
      await loadOverview();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'CSV upload failed validation');
    } finally {
      setUploadingCsv(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleOneCardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(oneAmount);
    if (!selectedCardId) {
      notify('error', 'Please select an assigned fuel card.');
      return;
    }
    if (!Number.isFinite(amt) || amt < 100 || amt > 5000000) {
      notify('error', 'Amount must be between ₦100 and ₦5,000,000.');
      return;
    }
    try {
      setSubmitting(true);
      const res = await submitOneCardLoad({
        cardId: selectedCardId,
        amount: amt,
        ...(oneNotes.trim() ? { notes: oneNotes.trim() } : {}),
      });
      notify('success', res.message);
      setOneAmount('');
      setOneNotes('');
      await loadOverview();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Failed to submit card load');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReview = async (batchId: string, decision: 'APPROVE' | 'REJECT') => {
    try {
      setBusyBatchId(batchId);
      const note = reviewNotesMap[batchId]?.trim();
      const res = await reviewCardLoadBatch(batchId, {
        decision,
        ...(note ? { notes: note } : {}),
      });
      notify('success', res.message);
      await loadOverview();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Review action failed');
    } finally {
      setBusyBatchId(null);
    }
  };

  const downloadBatchCsv = (b: CardLoadBatch, suffix = 'schedule') => {
    const fmtAmt = (n: number) =>
      `"${Number(n || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}"`;
    const csv = [
      'Vehicle,CID,Last Four Digit,Amount',
      ...b.items.map((it) => `${it.plateNumber},${it.cardReference},${it.lastFour},${fmtAmt(it.amount)}`),
      `,,,${fmtAmt(b.totalAmount)}`,
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${b.batchReference}-${suffix}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleReviseCsv = async (batchId: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      setBusyBatchId(batchId);
      const csvText = await file.text();
      const note = (reviewNotesMap[batchId] || approvalCodeMap[batchId] || '').trim();
      const res = await reviseCardLoadCsv(batchId, {
        csvText,
        fileName: file.name,
        ...(note ? { notes: note } : {}),
      });
      notify('success', res.message);
      await loadOverview();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Revised CSV failed validation');
    } finally {
      setBusyBatchId(null);
      e.target.value = '';
    }
  };

  const handleApprove = async (batchId: string, decision: 'APPROVE' | 'REJECT' = 'APPROVE') => {
    try {
      setBusyBatchId(batchId);
      const note = approvalCodeMap[batchId]?.trim();
      const res = await approveCardLoadBatch(batchId, {
        decision,
        ...(note ? { notes: note } : {}),
      });
      notify('success', res.message);
      setApprovalCodeMap((prev) => ({ ...prev, [batchId]: '' }));
      await loadOverview();
      onBatchExecuted();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Approval action failed');
    } finally {
      setBusyBatchId(null);
    }
  };

  const handleReconcile = async () => {
    try {
      setReconciling(true);
      const res = await runCardLoadReconciliation();
      notify(res.discrepancies === 0 ? 'success' : 'error', res.message);
      await loadOverview();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Reconciliation failed');
    } finally {
      setReconciling(false);
    }
  };

  const handleCreateTeamMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemberName.trim() || !newMemberEmail.trim() || newMemberPassword.length < 8) {
      notify('error', 'Enter full name, valid email, and password (min 8 characters).');
      return;
    }
    try {
      setCreatingMember(true);
      const res = await createApprovalTeamMember({
        fullName: newMemberName.trim(),
        email: newMemberEmail.trim(),
        password: newMemberPassword,
        accessRole: newMemberRole,
      });
      notify('success', res.message);
      setNewMemberName('');
      setNewMemberEmail('');
      setNewMemberPassword('');
      await loadOverview();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Failed to create team login');
    } finally {
      setCreatingMember(false);
    }
  };

  const handleRemoveTeamMember = async (member: ApprovalTeamMember) => {
    if (!window.confirm(`Deactivate login for ${member.email}?`)) return;
    try {
      setRemovingMemberId(member.id);
      const res = await removeApprovalTeamMember(member.id);
      notify('success', res.message);
      await loadOverview();
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Failed to deactivate login');
    } finally {
      setRemovingMemberId(null);
    }
  };

  const handleDownloadEmailCopy = async (b: CardLoadBatch) => {
    try {
      setDownloadingEmailId(b.id);
      await downloadBatchCorrespondence(b.id, b.batchReference);
      notify('success', `Downloaded correspondence copy for ${b.batchReference}.`);
    } catch (err: any) {
      notify('error', err?.response?.data?.message || 'Failed to download correspondence copy');
    } finally {
      setDownloadingEmailId(null);
    }
  };

  const viewerRole: CardLoadViewerRole = overview?.viewerRole || 'HQ_ADMIN';
  const roleMeta = ROLE_META[viewerRole];
  const canInitiate = viewerRole === 'INITIATOR' || viewerRole === 'HQ_ADMIN';
  const canReview = viewerRole === 'REVIEWER' || viewerRole === 'HQ_ADMIN';
  const canApprove = viewerRole === 'APPROVER' || viewerRole === 'HQ_ADMIN';
  // Approved schedules circle back to the Initiator (and HQ Admin) to execute on MerchantLite
  const canSeeApprovedExecutionLink = viewerRole === 'INITIATOR' || viewerRole === 'HQ_ADMIN';
  const isHqAdmin = viewerRole === 'HQ_ADMIN';

  const companyLogoUrl =
    overview?.company?.logoUrl ||
    (authUser?.companyLogoUrl
      ? authUser.companyLogoUrl.startsWith('http')
        ? authUser.companyLogoUrl
        : `https://api.energysmartng.com${authUser.companyLogoUrl}`
      : null);
  const companyDisplayName = overview?.company?.name || authUser?.companyName || '';

  const roleCountMap: Record<CardLoadAccessRole, number> = {
    CARD_LOAD_INITIATOR: overview?.teamSummary?.initiatorCount || 0,
    CARD_LOAD_REVIEWER: overview?.teamSummary?.reviewerCount || 0,
    CARD_LOAD_APPROVER: overview?.teamSummary?.approverCount || 0,
  };
  const selectedRoleFull = roleCountMap[newMemberRole] >= 2;

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-6">
      {/* Header with Client Logo */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div className="flex items-start gap-3.5">
          {companyLogoUrl && (
            <div className="shrink-0 rounded-xl border border-gray-200 bg-white p-1.5 shadow-2xs">
              <img
                src={companyLogoUrl}
                alt={companyDisplayName || 'Company Logo'}
                className="h-10 w-auto max-w-[110px] object-contain"
              />
            </div>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-lg font-bold text-gray-900">
                Card Load{companyDisplayName ? ` — ${companyDisplayName}` : ''}
              </h3>
              <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${roleMeta.badgeCls}`}>
                {roleMeta.badge}
              </span>
            </div>
            <p className="text-xs text-gray-500 mt-1">{roleMeta.subtitle}</p>
          </div>
        </div>

        {isHqAdmin && (
          <Button
            type="button"
            variant="dark"
            onClick={() => setShowTeamPanel((prev) => !prev)}
            className="shrink-0 rounded-xl"
          >
            <Users className="h-3.5 w-3.5" />
            <span>{showTeamPanel ? 'Hide Approval Logins' : 'Manage 3-Level Logins'}</span>
            {overview?.teamSummary && (
              <span className="px-1.5 py-0.5 rounded bg-white/15 text-[10px]">
                {overview.teamSummary.initiatorCount +
                  overview.teamSummary.reviewerCount +
                  overview.teamSummary.approverCount}
                /6
              </span>
            )}
          </Button>
        )}
      </div>

      {/* HQ Admin: Distinct 3-Level Approval Team Login Management (2 per stage: Primary & Backup) */}
      {isHqAdmin && showTeamPanel && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-gray-900">Distinct 3-Level Approval Logins (2 Per Stage)</h4>
              <p className="text-xs text-gray-500">
                Configure 2 Initiators, 2 Reviewers, and 2 Approvers (Primary &amp; Backup) so the alternate can step in if the primary is not on seat. Both receive identical email notifications.
              </p>
            </div>
            {overview?.teamSummary && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
                <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                  Initiators: {overview.teamSummary.initiatorCount}/2
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  Reviewers: {overview.teamSummary.reviewerCount}/2
                </span>
                <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200">
                  Approvers: {overview.teamSummary.approverCount}/2
                </span>
              </div>
            )}
          </div>

          <form onSubmit={handleCreateTeamMember} className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
            <div className="md:col-span-3">
              <label className="block text-[10px] font-semibold text-gray-500 uppercase mb-1">Full Name</label>
              <input
                type="text"
                placeholder="e.g. Chidi Okafor"
                value={newMemberName}
                onChange={(e) => setNewMemberName(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs"
              />
            </div>
            <div className="md:col-span-3">
              <label className="block text-[10px] font-semibold text-gray-500 uppercase mb-1">Login Email</label>
              <input
                type="email"
                placeholder="reviewer@company.com"
                value={newMemberEmail}
                onChange={(e) => setNewMemberEmail(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[10px] font-semibold text-gray-500 uppercase mb-1">Password</label>
              <input
                type="password"
                placeholder="Min 8 chars"
                value={newMemberPassword}
                onChange={(e) => setNewMemberPassword(e.target.value)}
                className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[10px] font-semibold text-gray-500 uppercase mb-1">Approval Stage</label>
              <select
                value={newMemberRole}
                onChange={(e) => setNewMemberRole(e.target.value as CardLoadAccessRole)}
                className="w-full px-2.5 py-2 bg-white border border-gray-300 rounded-lg text-xs"
              >
                <option value="CARD_LOAD_INITIATOR">
                  Level 1 — Initiator ({roleCountMap.CARD_LOAD_INITIATOR}/2)
                </option>
                <option value="CARD_LOAD_REVIEWER">
                  Level 2 — Reviewer ({roleCountMap.CARD_LOAD_REVIEWER}/2)
                </option>
                <option value="CARD_LOAD_APPROVER">
                  Level 3 — Approver ({roleCountMap.CARD_LOAD_APPROVER}/2)
                </option>
              </select>
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={creatingMember || selectedRoleFull}
                className="w-full px-3 py-2 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {selectedRoleFull ? 'Stage Full (2/2)' : creatingMember ? 'Creating...' : 'Create Login'}
              </button>
            </div>
          </form>

          {overview?.team && overview.team.length > 0 ? (
            <div className="divide-y divide-slate-200 bg-white border border-slate-200 rounded-lg">
              {overview.team.map((m) => {
                const meta = TEAM_ROLE_LABELS[m.accessRole];
                const sameRoleList = (overview.team || []).filter((x) => x.accessRole === m.accessRole);
                const slotIdx = sameRoleList.findIndex((x) => x.id === m.id);
                const slotLabel = slotIdx === 0 ? 'Primary' : 'Backup';
                return (
                  <div key={m.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${meta?.cls || 'bg-gray-100 text-gray-700'}`}>
                        {meta?.label || m.accessRole}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600">
                        {slotLabel}
                      </span>
                      <span className="font-semibold text-gray-900">
                        {m.firstName} {m.lastName}
                      </span>
                      <span className="text-gray-500">{m.email}</span>
                    </div>
                    <button
                      type="button"
                      disabled={removingMemberId === m.id}
                      onClick={() => handleRemoveTeamMember(m)}
                      className="text-red-600 hover:text-red-800 font-semibold text-[11px] disabled:opacity-50"
                    >
                      {removingMemberId === m.id ? 'Removing...' : 'Deactivate'}
                    </button>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-gray-500 italic">
              No dedicated Initiator, Reviewer, or Approver logins created yet. Add one above to enable distinct logins and stage-specific email alerts.
            </p>
          )}
        </div>
      )}

      {/* Toast */}
      {toast && (
        <div
          className={`px-4 py-3 rounded-xl border text-xs font-semibold flex items-center justify-between ${
            toast.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <span>{toast.text}</span>
          <button type="button" onClick={() => setToast(null)} className="opacity-70 hover:opacity-100 ml-3">
            Dismiss
          </button>
        </div>
      )}

      {/* Submission Tabs: Batch CSV vs One Card (Initiator & HQ Admin only) */}
      {canInitiate && (
      <div className="space-y-4">
        <Tabs value={submitTab} onValueChange={(v) => setSubmitTab(v as 'batch' | 'one')}>
          <TabsList>
            <TabsTrigger value="batch" className="gap-1.5">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Batch file (.csv)
            </TabsTrigger>
            <TabsTrigger value="one" className="gap-1.5">
              <CreditCard className="h-3.5 w-3.5" />
              One card
            </TabsTrigger>
          </TabsList>
        </Tabs>

        {submitTab === 'batch' ? (
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept=".csv,.txt"
              onChange={handleCsvFileChange}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingCsv}
              onClick={() => fileInputRef.current?.click()}
              className="flex-1 text-left px-4 py-3.5 border-2 border-dashed border-gray-300 hover:border-orange-400 rounded-xl bg-gray-50/70 hover:bg-orange-50/30 transition-colors disabled:opacity-50"
            >
              <div className="text-sm font-semibold text-gray-900">
                {uploadingCsv ? 'Validating & uploading schedule...' : 'Upload card load schedule (.csv)'}
              </div>
              <div className="text-xs text-gray-500 mt-0.5">
                Columns: <strong>Vehicle, CID, Last Four Digit, Amount</strong>. Atomic check: one invalid row rejects the entire sheet.
              </div>
            </button>
            <button
              type="button"
              onClick={handleDownloadSample}
              className="px-4 py-3 bg-white border border-gray-300 hover:bg-gray-50 rounded-xl text-xs font-semibold text-gray-700 shrink-0"
            >
              Download sample CSV
            </button>
          </div>
        ) : (
          <form onSubmit={handleOneCardSubmit} className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
            <div className="md:col-span-5">
              <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1">
                Assigned Fuel Card
              </label>
              <select
                value={selectedCardId}
                onChange={(e) => setSelectedCardId(e.target.value)}
                className="w-full px-3 py-2.5 bg-white border border-gray-300 rounded-lg text-sm"
              >
                <option value="">Select vehicle / card...</option>
                {assignedCards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.vehiclePlateNumber || 'Vehicle'} • {c.cardReference || c.cardNumber} (Bal: ₦{Number(c.balance || 0).toLocaleString()})
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-3">
              <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1">
                Amount (₦)
              </label>
              <input
                type="number"
                min={100}
                max={5000000}
                step="100"
                placeholder="e.g. 25000"
                value={oneAmount}
                onChange={(e) => setOneAmount(e.target.value)}
                className="w-full px-3 py-2.5 bg-white border border-gray-300 rounded-lg text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1">
                Note (optional)
              </label>
              <input
                type="text"
                placeholder="Weekly fuel"
                value={oneNotes}
                onChange={(e) => setOneNotes(e.target.value)}
                className="w-full px-3 py-2.5 bg-white border border-gray-300 rounded-lg text-sm"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="submit"
                disabled={submitting}
                className="w-full px-4 py-2.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-sm font-semibold disabled:opacity-50"
              >
                {submitting ? 'Submitting...' : 'Submit for review'}
              </button>
            </div>
          </form>
        )}
      </div>
      )}

      {/* Batches Queue & Reconciliation */}
      <div className={`${canInitiate ? 'border-t border-gray-100 pt-5' : ''} space-y-3`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-bold text-gray-900">{roleMeta.queueTitle}</h4>
              {overview && (
                <div className="flex items-center gap-1.5 text-[11px]">
                  {(viewerRole === 'REVIEWER' || isHqAdmin) && overview.summary.pendingReview > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                      {overview.summary.pendingReview} awaiting review
                    </span>
                  )}
                  {(viewerRole === 'APPROVER' || isHqAdmin) && overview.summary.pendingApproval > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 font-semibold">
                      {overview.summary.pendingApproval} awaiting approval
                    </span>
                  )}
                  {(viewerRole === 'INITIATOR' || isHqAdmin) && overview.summary.completedCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-semibold">
                      {overview.summary.completedCount} approved
                    </span>
                  )}
                </div>
              )}
            </div>
            {isHqAdmin && (
              <p className="text-xs text-gray-500 mt-0.5">
                Reconciliation compares loaded batch amounts against platform ledger records.{' '}
                {overview?.lastReconciledAt
                  ? `Last run: ${new Date(overview.lastReconciledAt).toLocaleString()} (${overview.summary.discrepancies} discrepancies).`
                  : 'Not yet run.'}
              </p>
            )}
          </div>

          {isHqAdmin && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={reconciling}
              onClick={handleReconcile}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${reconciling ? 'animate-spin' : ''}`} />
              {reconciling ? 'Reconciling...' : 'Run reconciliation'}
            </Button>
          )}
        </div>

        {loading ? (
          <div className="h-20 bg-gray-100 animate-pulse rounded-xl" />
        ) : !overview || overview.batches.length === 0 ? (
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-5 text-xs text-gray-500 text-center">
            {roleMeta.emptyText}
          </div>
        ) : (
          <div className="space-y-3">
            {overview.batches.slice(0, 15).map((b) => {
              const badge =
                viewerRole === 'INITIATOR' &&
                (b.status === 'PENDING_REVIEW' || b.status === 'PENDING_APPROVAL')
                  ? {
                      label: 'Submitted — In Approval Pipeline',
                      cls: 'bg-slate-100 text-slate-700 border-slate-200',
                    }
                  : STATUS_BADGE[b.status];
              const isHighlighted = deepLinkBatchId === b.id;
              const isExpanded = expandedBatchId === b.id;
              const rowSearch = (rowSearchMap[b.id] || '').trim().toLowerCase();
              const filteredItems = rowSearch
                ? b.items.filter(
                    (it) =>
                      (it.plateNumber || '').toLowerCase().includes(rowSearch) ||
                      (it.cardReference || '').toLowerCase().includes(rowSearch) ||
                      (it.lastFour || '').toLowerCase().includes(rowSearch)
                  )
                : b.items;
              return (
                <div
                  key={b.id}
                  className={`border rounded-xl p-4 space-y-3 ${
                    isHighlighted ? 'border-orange-400 ring-2 ring-orange-100' : 'border-gray-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-gray-900">{b.batchReference}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-gray-100 text-gray-600">
                          {b.source === 'BATCH_CSV' ? `CSV • ${b.fileName || 'schedule.csv'}` : 'One Card'}
                        </span>
                        {isHqAdmin && b.reconciliationStatus === 'MATCHED' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Reconciled
                          </span>
                        )}
                        {isHqAdmin && b.reconciliationStatus === 'DISCREPANCY' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200">
                            Discrepancy
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        <strong>₦{Number(b.totalAmount).toLocaleString()}</strong> across <strong>{b.totalCards}</strong> card(s)
                        {' • '}Initiated by {b.initiatedByEmail || 'Initiator'} on{' '}
                        {new Date(b.createdAt).toLocaleString()}
                        {b.reviewedByEmail && viewerRole !== 'INITIATOR' && (
                          <>
                            {' • '}Reviewed by <strong>{b.reviewedByEmail}</strong>
                          </>
                        )}
                      </p>
                      {b.reviewNotes && viewerRole !== 'INITIATOR' && (
                        <div className="mt-1.5 text-xs text-gray-700 bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 whitespace-pre-line">
                          {b.reviewNotes}
                        </div>
                      )}
                      {b.rejectionReason && (
                        <p className="text-xs text-red-600 mt-1 font-medium">Rejection Reason: {b.rejectionReason}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        type="button"
                        variant="soft"
                        size="sm"
                        onClick={() => setModalBatch(b)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View Full Schedule ({b.items.length})
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setExpandedBatchId(isExpanded ? null : b.id)}
                      >
                        {isExpanded ? 'Hide Table' : 'Preview Inline'}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => downloadBatchCsv(b)}
                      >
                        <Download className="h-3.5 w-3.5" />
                        CSV
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={downloadingEmailId === b.id}
                        onClick={() => handleDownloadEmailCopy(b)}
                        title="Download branded email correspondence copy for filing or audit"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        {downloadingEmailId === b.id ? 'Saving...' : 'Email Copy'}
                      </Button>
                    </div>
                  </div>

                  {/* Level 2 Reviewer Controls (Reviewer & HQ Admin only) */}
                  {canReview && b.status === 'PENDING_REVIEW' && (
                    <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                        <span>
                          <strong>Level 2 Review:</strong> Inspect the schedule directly below on-site (or download CSV), optionally upload a revised sheet, then approve to Level 3 or reject.
                        </span>
                        <label className="cursor-pointer px-2.5 py-1 bg-white border border-amber-300 text-amber-900 hover:bg-amber-100 rounded-lg text-xs font-semibold">
                          Upload Revised CSV
                          <input
                            type="file"
                            accept=".csv,.txt"
                            className="hidden"
                            disabled={busyBatchId === b.id}
                            onChange={(e) => handleReviseCsv(b.id, e)}
                          />
                        </label>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <input
                          type="text"
                          placeholder="Reviewer notes for Approver (optional)..."
                          value={reviewNotesMap[b.id] || ''}
                          onChange={(e) => setReviewNotesMap((prev) => ({ ...prev, [b.id]: e.target.value }))}
                          className="flex-1 px-3 py-1.5 bg-white border border-amber-200 rounded-lg text-xs"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            type="button"
                            variant="dark"
                            size="sm"
                            disabled={busyBatchId === b.id}
                            onClick={() => handleReview(b.id, 'APPROVE')}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {busyBatchId === b.id ? 'Processing...' : 'Approve & Notify Approver'}
                          </Button>
                          <Button
                            type="button"
                            variant="destructiveOutline"
                            size="sm"
                            disabled={busyBatchId === b.id}
                            onClick={() => handleReview(b.id, 'REJECT')}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Level 3 Approver Controls (Approver & HQ Admin only) */}
                  {canApprove && b.status === 'PENDING_APPROVAL' && (
                    <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-blue-900">
                        <span>
                          <strong>Level 3 Final Approval:</strong> Inspect the Reviewer-approved schedule on-site below, add notes if needed, and sign off to route it back to the Initiator to load on MerchantLite.
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <label className="cursor-pointer px-2.5 py-1 bg-white border border-blue-300 text-blue-800 hover:bg-blue-100 rounded-lg text-xs font-semibold">
                            Upload Revised CSV
                            <input
                              type="file"
                              accept=".csv,.txt"
                              className="hidden"
                              disabled={busyBatchId === b.id}
                              onChange={(e) => handleReviseCsv(b.id, e)}
                            />
                          </label>
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                        <input
                          type="text"
                          placeholder="Final approval notes (optional)..."
                          value={approvalCodeMap[b.id] || ''}
                          onChange={(e) => setApprovalCodeMap((prev) => ({ ...prev, [b.id]: e.target.value }))}
                          className="flex-1 px-3 py-1.5 bg-white border border-blue-300 rounded-lg text-xs"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <Button
                            type="button"
                            size="sm"
                            disabled={busyBatchId === b.id}
                            onClick={() => handleApprove(b.id, 'APPROVE')}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {busyBatchId === b.id ? 'Approving...' : 'Final Approve Schedule'}
                          </Button>
                          <Button
                            type="button"
                            variant="destructiveOutline"
                            size="sm"
                            disabled={busyBatchId === b.id}
                            onClick={() => handleApprove(b.id, 'REJECT')}
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            Reject
                          </Button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Approved Batch Actions (Circles back to Level 1 Initiator & HQ Admin to load on MerchantLite) */}
                  {canSeeApprovedExecutionLink && b.status === 'COMPLETED' && (
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="text-xs text-emerald-900">
                        <strong>Final Approved — Ready to Load on MerchantLite</strong>
                        {b.approvedAt ? ` (${new Date(b.approvedAt).toLocaleString()})` : ''}. Download the approved CSV and proceed to MerchantLite to execute the card load.
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => downloadBatchCsv(b, 'approved')}
                          className="border-emerald-300 text-emerald-800 hover:bg-emerald-100"
                        >
                          <Download className="h-3.5 w-3.5" />
                          Download Approved CSV
                        </Button>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={downloadingEmailId === b.id}
                          onClick={() => handleDownloadEmailCopy(b)}
                          className="border-emerald-300 text-emerald-800 hover:bg-emerald-100"
                        >
                          <Mail className="h-3.5 w-3.5" />
                          {downloadingEmailId === b.id ? 'Saving...' : 'Download Email Copy'}
                        </Button>
                        <Button asChild size="sm">
                          <a
                            href="https://cards.onafriqpartners.com/Visa/MerchantLite/UserLogin.aspx?ReturnUrl=%2fVisa%2fMerchantLite%2fLoadAuthApprove.aspx"
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            Open MerchantLite Portal
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Inline On-Site Schedule Viewer */}
                  {isExpanded && (
                    <div className="border-t border-gray-100 pt-3 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-gray-600">
                          On-Site Schedule Preview ({filteredItems.length} of {b.items.length} row{b.items.length === 1 ? '' : 's'})
                        </span>
                        {b.items.length > 5 && (
                          <div className="relative w-60">
                            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <Input
                              type="text"
                              placeholder="Filter by plate, CID, or last 4..."
                              value={rowSearchMap[b.id] || ''}
                              onChange={(e) =>
                                setRowSearchMap((prev) => ({ ...prev, [b.id]: e.target.value }))
                              }
                              className="h-8 pl-8 text-xs"
                            />
                          </div>
                        )}
                      </div>
                      <div className="overflow-x-auto max-h-80 overflow-y-auto border border-gray-100 rounded-lg">
                        <table className="w-full text-xs text-left">
                          <thead className="text-[10px] uppercase text-gray-500 bg-gray-50 border-b border-gray-100 sticky top-0">
                            <tr>
                              <th className="py-2 px-3">#</th>
                              <th className="py-2 px-3">Vehicle</th>
                              <th className="py-2 px-3">Card Ref / Last 4</th>
                              <th className="py-2 px-3 text-right">Amount (₦)</th>
                              <th className="py-2 px-3">Status</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-50">
                            {filteredItems.map((item, idx) => (
                              <tr key={idx} className="hover:bg-gray-50/70">
                                <td className="py-1.5 px-3 text-gray-400">{item.rowNumber || idx + 1}</td>
                                <td className="py-1.5 px-3 font-semibold text-gray-900">{item.plateNumber}</td>
                                <td className="py-1.5 px-3 text-gray-600">
                                  {item.cardReference} <span className="text-gray-400">(••{item.lastFour})</span>
                                </td>
                                <td className="py-1.5 px-3 text-right font-bold text-gray-900">
                                  ₦{Number(item.amount).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                </td>
                                <td className="py-1.5 px-3">
                                  <span
                                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                      item.status === 'LOADED'
                                        ? 'bg-emerald-50 text-emerald-700'
                                        : item.status === 'FAILED'
                                          ? 'bg-red-50 text-red-700'
                                          : 'bg-gray-100 text-gray-600'
                                    }`}
                                  >
                                    {item.status === 'LOADED' ? 'APPROVED' : item.status}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot className="bg-gray-50 border-t border-gray-200 font-bold text-gray-900">
                            <tr>
                              <td colSpan={3} className="py-2 px-3 text-right text-[11px] uppercase text-gray-500">
                                Total ({b.totalCards} cards)
                              </td>
                              <td className="py-2 px-3 text-right">
                                ₦{Number(b.totalAmount).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </td>
                              <td />
                            </tr>
                          </tfoot>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Full-Screen On-Site Schedule Viewer Modal (shadcn/ui Dialog) */}
      <Dialog open={Boolean(modalBatch)} onOpenChange={(open) => { if (!open) setModalBatch(null); }}>
        <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col p-0 overflow-hidden">
          {modalBatch && (
            <>
              <div className="px-6 py-4 pr-12 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <DialogHeader>
                  <DialogTitle className="flex items-center gap-2">
                    <span>Schedule Preview — {modalBatch.batchReference}</span>
                    <Badge variant="secondary">{modalBatch.totalCards} cards</Badge>
                  </DialogTitle>
                  <DialogDescription>
                    Total{' '}
                    <strong className="text-slate-900">
                      ₦{Number(modalBatch.totalAmount).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </strong>
                    {modalBatch.fileName ? ` • ${modalBatch.fileName}` : ''}
                  </DialogDescription>
                </DialogHeader>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => downloadBatchCsv(modalBatch)}
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download CSV
                  </Button>
                </div>
              </div>
              <div className="p-5 overflow-y-auto flex-1">
                <table className="w-full text-xs text-left border border-slate-200 rounded-lg overflow-hidden">
                  <thead className="text-[10px] uppercase text-slate-500 bg-slate-50 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">#</th>
                      <th className="py-2.5 px-3">Vehicle Plate</th>
                      <th className="py-2.5 px-3">Card Reference (CID)</th>
                      <th className="py-2.5 px-3">Last 4</th>
                      <th className="py-2.5 px-3 text-right">Amount (₦)</th>
                      <th className="py-2.5 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {modalBatch.items.map((item, idx) => (
                      <tr key={idx} className="hover:bg-slate-50">
                        <td className="py-2 px-3 text-slate-400">{item.rowNumber || idx + 1}</td>
                        <td className="py-2 px-3 font-semibold text-slate-900">{item.plateNumber}</td>
                        <td className="py-2 px-3 text-slate-700">{item.cardReference}</td>
                        <td className="py-2 px-3 text-slate-600">••{item.lastFour}</td>
                        <td className="py-2 px-3 text-right font-bold text-slate-900">
                          ₦{Number(item.amount).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="py-2 px-3">
                          <Badge
                            variant={
                              item.status === 'LOADED'
                                ? 'success'
                                : item.status === 'FAILED'
                                  ? 'destructive'
                                  : 'secondary'
                            }
                            className="text-[10px]"
                          >
                            {item.status === 'LOADED' ? 'APPROVED' : item.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 border-t border-slate-200 font-bold text-slate-900">
                    <tr>
                      <td colSpan={4} className="py-2.5 px-3 text-right uppercase text-[11px] text-slate-500">
                        Grand Total ({modalBatch.totalCards} cards)
                      </td>
                      <td className="py-2.5 px-3 text-right text-sm text-emerald-700">
                        ₦{Number(modalBatch.totalAmount).toLocaleString('en-NG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CardLoadApprovalPanel;
