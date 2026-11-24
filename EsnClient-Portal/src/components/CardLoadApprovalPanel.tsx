import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { FuelCard } from '@/store/slices/cardsSlice';
import {
  getCardLoadOverview,
  submitOneCardLoad,
  submitBatchCsvLoad,
  reviewCardLoadBatch,
  reviseCardLoadCsv,
  approveCardLoadBatch,
  runCardLoadReconciliation,
  type CardLoadBatch,
  type CardLoadOverviewResponse,
} from '@/services/cardLoadApi';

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
  const [overview, setOverview] = useState<CardLoadOverviewResponse | null>(null);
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
  const [reviewNotesMap, setReviewNotesMap] = useState<Record<string, string>>({});
  const [approvalCodeMap, setApprovalCodeMap] = useState<Record<string, string>>({});
  const [busyBatchId, setBusyBatchId] = useState<string | null>(null);
  const [reconciling, setReconciling] = useState(false);

  const notify = (type: 'success' | 'error', text: string) => {
    setToast({ type, text });
    window.setTimeout(() => setToast((prev) => (prev?.text === text ? null : prev)), 6500);
  };

  const loadOverview = useCallback(async () => {
    try {
      setLoading(true);
      const res = await getCardLoadOverview();
      setOverview(res);
    } catch {
      // keep silent on initial load if unconfigured
    } finally {
      setLoading(false);
    }
  }, []);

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

  return (
    <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-gray-100 pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-lg font-bold text-gray-900">Card Load</h3>
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold border bg-orange-50 text-orange-700 border-orange-200">
              3-level approval
            </span>
          </div>
          <p className="text-xs text-gray-500 mt-1">
            Initiator submits the schedule, Reviewer inspects &amp; adds notes, and Approver downloads, reviews/revises &amp; signs off.
          </p>
        </div>
      </div>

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

      {/* Submission Tabs: Batch CSV vs One Card */}
      <div className="space-y-4">
        <div className="inline-flex bg-gray-100 rounded-lg p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setSubmitTab('batch')}
            className={`px-3.5 py-1.5 rounded-md transition-colors ${
              submitTab === 'batch' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            Batch file (.csv)
          </button>
          <button
            type="button"
            onClick={() => setSubmitTab('one')}
            className={`px-3.5 py-1.5 rounded-md transition-colors ${
              submitTab === 'one' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            One card
          </button>
        </div>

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

      {/* Batches Queue & Reconciliation */}
      <div className="border-t border-gray-100 pt-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h4 className="text-sm font-bold text-gray-900">Card Load Batches</h4>
              {overview && (
                <div className="flex items-center gap-1.5 text-[11px]">
                  {overview.summary.pendingReview > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold">
                      {overview.summary.pendingReview} review
                    </span>
                  )}
                  {overview.summary.pendingApproval > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-800 border border-blue-200 font-semibold">
                      {overview.summary.pendingApproval} approval
                    </span>
                  )}
                </div>
              )}
            </div>
            <p className="text-xs text-gray-500 mt-0.5">
              Reconciliation compares loaded batch amounts against platform ledger records.{' '}
              {overview?.lastReconciledAt
                ? `Last run: ${new Date(overview.lastReconciledAt).toLocaleString()} (${overview.summary.discrepancies} discrepancies).`
                : 'Not yet run.'}
            </p>
          </div>

          <button
            type="button"
            disabled={reconciling}
            onClick={handleReconcile}
            className="px-3.5 py-1.5 bg-white border border-gray-300 hover:bg-gray-50 rounded-lg text-xs font-semibold text-gray-700 disabled:opacity-50"
          >
            {reconciling ? 'Reconciling...' : 'Run reconciliation'}
          </button>
        </div>

        {loading ? (
          <div className="h-20 bg-gray-100 animate-pulse rounded-xl" />
        ) : !overview || overview.batches.length === 0 ? (
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-5 text-xs text-gray-500 text-center">
            No card load batches yet. Upload a CSV schedule or submit a single card above to start.
          </div>
        ) : (
          <div className="space-y-3">
            {overview.batches.slice(0, 10).map((b) => {
              const badge = STATUS_BADGE[b.status];
              const isExpanded = expandedBatchId === b.id;
              return (
                <div key={b.id} className="border border-gray-200 rounded-xl p-4 space-y-3">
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
                        {b.reconciliationStatus === 'MATCHED' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            Reconciled
                          </span>
                        )}
                        {b.reconciliationStatus === 'DISCREPANCY' && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200">
                            Discrepancy
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-gray-500 mt-1">
                        <strong>₦{Number(b.totalAmount).toLocaleString()}</strong> across <strong>{b.totalCards}</strong> card(s)
                        {' • '}Initiated by {b.initiatedByEmail || 'User'} on{' '}
                        {new Date(b.createdAt).toLocaleString()}
                      </p>
                      {b.reviewNotes && (
                        <div className="mt-1.5 text-xs text-gray-700 bg-gray-50 border border-gray-200 rounded-lg px-2.5 py-1.5 whitespace-pre-line">
                          {b.reviewNotes}
                        </div>
                      )}
                      {b.rejectionReason && (
                        <p className="text-xs text-red-600 mt-1 font-medium">Reason: {b.rejectionReason}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => downloadBatchCsv(b)}
                        className="text-xs font-semibold text-gray-700 hover:text-gray-900 bg-white px-2.5 py-1 border border-gray-300 rounded-lg hover:bg-gray-50"
                      >
                        Download CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedBatchId(isExpanded ? null : b.id)}
                        className="text-xs font-semibold text-gray-600 hover:text-gray-900 px-2.5 py-1 border border-gray-200 rounded-lg"
                      >
                        {isExpanded ? 'Hide Rows' : `View Rows (${b.items.length})`}
                      </button>
                    </div>
                  </div>

                  {/* Level 2 Reviewer Controls */}
                  {b.status === 'PENDING_REVIEW' && (
                    <div className="bg-amber-50/60 border border-amber-200 rounded-xl p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900">
                        <span>
                          <strong>Level 2 Review:</strong> Download the CSV to inspect, optionally upload a revised sheet, and leave notes.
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
                          placeholder="Reviewer notes (optional)..."
                          value={reviewNotesMap[b.id] || ''}
                          onChange={(e) => setReviewNotesMap((prev) => ({ ...prev, [b.id]: e.target.value }))}
                          className="flex-1 px-3 py-1.5 bg-white border border-amber-200 rounded-lg text-xs"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyBatchId === b.id}
                            onClick={() => handleReview(b.id, 'APPROVE')}
                            className="px-3 py-1.5 bg-gray-900 hover:bg-gray-800 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                          >
                            {busyBatchId === b.id ? 'Processing...' : 'Approve to Level 3'}
                          </button>
                          <button
                            type="button"
                            disabled={busyBatchId === b.id}
                            onClick={() => handleReview(b.id, 'REJECT')}
                            className="px-3 py-1.5 bg-white border border-red-200 text-red-700 hover:bg-red-50 rounded-lg text-xs font-semibold disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Level 3 Approver Controls */}
                  {b.status === 'PENDING_APPROVAL' && (
                    <div className="bg-blue-50/70 border border-blue-200 rounded-xl p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-blue-900">
                        <span>
                          <strong>Level 3 Final Approval:</strong> Download the CSV to review, upload a revised sheet if needed, add notes, and approve.
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => downloadBatchCsv(b, 'for-approval')}
                            className="px-2.5 py-1 bg-white border border-blue-300 text-blue-800 hover:bg-blue-100 rounded-lg text-xs font-semibold"
                          >
                            Download CSV
                          </button>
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
                          placeholder="Approver notes (optional)..."
                          value={approvalCodeMap[b.id] || ''}
                          onChange={(e) => setApprovalCodeMap((prev) => ({ ...prev, [b.id]: e.target.value }))}
                          className="flex-1 px-3 py-1.5 bg-white border border-blue-300 rounded-lg text-xs"
                        />
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            disabled={busyBatchId === b.id}
                            onClick={() => handleApprove(b.id, 'APPROVE')}
                            className="px-3.5 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-semibold disabled:opacity-50"
                          >
                            {busyBatchId === b.id ? 'Approving...' : 'Approve Batch'}
                          </button>
                          <button
                            type="button"
                            disabled={busyBatchId === b.id}
                            onClick={() => handleApprove(b.id, 'REJECT')}
                            className="px-3 py-1.5 bg-white border border-red-200 text-red-700 hover:bg-red-50 rounded-lg text-xs font-semibold disabled:opacity-50"
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Approved Batch Actions */}
                  {b.status === 'COMPLETED' && (
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2.5">
                      <div className="text-xs text-emerald-900">
                        <strong>Approved</strong>
                        {b.approvedByEmail ? ` by ${b.approvedByEmail}` : ''}
                        {b.approvedAt ? ` on ${new Date(b.approvedAt).toLocaleString()}` : ''}. Ready for card platform loading.
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const csv = [
                              'Vehicle,CID,Last Four Digit,Amount',
                              ...b.items.map((it) => `${it.plateNumber},${it.cardReference},${it.lastFour},${it.amount}`),
                            ].join('\n');
                            const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                            const url = URL.createObjectURL(blob);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `${b.batchReference}-approved.csv`;
                            document.body.appendChild(a);
                            a.click();
                            document.body.removeChild(a);
                            URL.revokeObjectURL(url);
                          }}
                          className="px-3 py-1.5 bg-white border border-emerald-300 text-emerald-800 hover:bg-emerald-100 rounded-lg text-xs font-semibold"
                        >
                          Download Approved CSV
                        </button>
                        <a
                          href="https://cards.onafriqpartners.com/Visa/MerchantLite/UserLogin.aspx?ReturnUrl=%2fVisa%2fMerchantLite%2fLoadAuthApprove.aspx"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 bg-orange-500 hover:bg-orange-600 text-white rounded-lg text-xs font-semibold"
                        >
                          Open Card Load Portal ↗
                        </a>
                      </div>
                    </div>
                  )}

                  {/* Expanded Row Details */}
                  {isExpanded && (
                    <div className="border-t border-gray-100 pt-3 overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="text-[10px] uppercase text-gray-400 border-b border-gray-100">
                          <tr>
                            <th className="py-1.5 pr-3">Vehicle</th>
                            <th className="py-1.5 pr-3">Card Ref</th>
                            <th className="py-1.5 pr-3 text-right">Amount</th>
                            <th className="py-1.5 pr-3">Status</th>
                            <th className="py-1.5">Reference / Note</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                          {b.items.map((item, idx) => (
                            <tr key={idx}>
                              <td className="py-1.5 pr-3 font-semibold text-gray-900">{item.plateNumber}</td>
                              <td className="py-1.5 pr-3 text-gray-600">{item.cardReference} (••{item.lastFour})</td>
                              <td className="py-1.5 pr-3 text-right font-bold text-gray-900">
                                ₦{Number(item.amount).toLocaleString()}
                              </td>
                              <td className="py-1.5 pr-3">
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
                              <td className="py-1.5 text-gray-500">{item.reference || item.error || '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default CardLoadApprovalPanel;
