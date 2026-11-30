import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  getStationControls,
  upsertStationWatchlist,
  removeStationWatchlist,
  listReceiptReconciliations,
  submitReceiptReconciliation,
  uploadFraudReceiptPhoto,
  listApprovals,
  createApprovalRequest,
  reviewApprovalRequest,
  get2FAStatus,
  toggle2FA,
  type StationWatchlistItem,
  type SkimmingClusterItem,
  type ReceiptReconciliationItem,
  type ApprovalRequestItem,
  type TwoFactorStatusResponse,
  type AlertDashcamResponse,
} from '@/services/fraudApi';

export const StationsReceiptsPanel: React.FC<{
  onNotify: (type: 'success' | 'error', text: string) => void;
  onAlertCreated?: () => void;
}> = ({ onNotify, onAlertCreated }) => {
  const [watchlists, setWatchlists] = useState<StationWatchlistItem[]>([]);
  const [clusters, setClusters] = useState<SkimmingClusterItem[]>([]);
  const [receipts, setReceipts] = useState<ReceiptReconciliationItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [stationName, setStationName] = useState('');
  const [stationStatus, setStationStatus] = useState<'BLACKLISTED' | 'WHITELISTED' | 'WATCHLIST'>('BLACKLISTED');
  const [stationReason, setStationReason] = useState('');

  const [receiptNumber, setReceiptNumber] = useState('');
  const [receiptAmount, setReceiptAmount] = useState('');
  const [webhookAmount, setWebhookAmount] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [merchantName, setMerchantName] = useState('');
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const apiOrigin = ((import.meta.env['VITE_API_BASE_URL'] as string | undefined) || '').replace(/\/api\/v1\/?$/, '');
  const resolveReceiptHref = (url?: string | null) => {
    if (!url) return '';
    if (/^https?:\/\//i.test(url)) return url;
    return `${apiOrigin}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [sc, rc] = await Promise.all([getStationControls(), listReceiptReconciliations()]);
      setWatchlists(sc.watchlists || []);
      setClusters(sc.skimmingClusters || []);
      setReceipts(rc || []);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAddStation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stationName.trim()) return;
    setSubmitting(true);
    try {
      await upsertStationWatchlist({
        merchantName: stationName.trim(),
        status: stationStatus,
        ...(stationReason.trim() ? { reason: stationReason.trim() } : {}),
      });
      setStationName('');
      setStationReason('');
      await loadAll();
      onNotify('success', `Station "${stationName.trim()}" marked as ${stationStatus}.`);
    } catch (err: any) {
      onNotify('error', err?.response?.data?.message || 'Failed to update station watchlist.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemoveStation = async (id: string) => {
    try {
      await removeStationWatchlist(id);
      await loadAll();
      onNotify('success', 'Station removed from watchlist.');
    } catch {
      onNotify('error', 'Failed to remove station.');
    }
  };

  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) {
      setReceiptFile(null);
      setReceiptPreview(null);
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      onNotify('error', 'Receipt file must be 5 MB or smaller.');
      return;
    }
    setReceiptFile(file);
    if (file.type.startsWith('image/')) {
      setReceiptPreview(URL.createObjectURL(file));
    } else {
      setReceiptPreview(null);
    }
  };

  const handleSubmitReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptNumber.trim() || !receiptAmount) return;
    setSubmitting(true);
    try {
      let uploadedReceiptUrl: string | undefined;
      if (receiptFile) {
        const up = await uploadFraudReceiptPhoto(receiptFile);
        uploadedReceiptUrl = up.receiptUrl;
      }
      const res = await submitReceiptReconciliation({
        receiptNumber: receiptNumber.trim(),
        receiptAmount: Number(receiptAmount),
        ...(webhookAmount ? { webhookAmount: Number(webhookAmount) } : {}),
        ...(vehiclePlate.trim() ? { vehiclePlate: vehiclePlate.trim() } : {}),
        ...(merchantName.trim() ? { merchantName: merchantName.trim() } : {}),
        ...(uploadedReceiptUrl ? { receiptUrl: uploadedReceiptUrl } : {}),
      });
      setReceiptNumber('');
      setReceiptAmount('');
      setWebhookAmount('');
      setVehiclePlate('');
      setMerchantName('');
      setReceiptFile(null);
      setReceiptPreview(null);
      await loadAll();
      const st = res?.reconciliation?.status || 'SUBMITTED';
      if (st === 'DUPLICATE' || st === 'MISMATCH') {
        onNotify('error', `Receipt flagged as ${st} — RECEIPT_FORGERY alert raised automatically.`);
        onAlertCreated?.();
      } else {
        onNotify('success', `Receipt reconciled cleanly (${st}).`);
      }
    } catch (err: any) {
      onNotify('error', err?.response?.data?.message || 'Receipt reconciliation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Skimming Cluster Warnings */}
      <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">14-Day Card Skimming Cluster Detector</h3>
            <p className="text-xs text-gray-500">
              Automatically flags stations where 2+ distinct fleet vehicles experienced fraud alerts within 14 days.
            </p>
          </div>
          <span className="text-xs text-amber-700 font-semibold whitespace-nowrap">
            {clusters.length} Cluster(s)
          </span>
        </div>
        {clusters.length === 0 ? (
          <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-4 py-3">
            No multi-vehicle skimming clusters detected across your filling stations in the last 14 days.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {clusters.map((c) => (
              <div key={c.merchantName} className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-red-900">{c.merchantName}</div>
                  <div className="text-xs text-red-700">
                    {c.distinctVehicles} vehicles · {c.alertCount} alerts · ₦{Math.round(c.totalAmount).toLocaleString()}
                  </div>
                </div>
                <button
                  onClick={() => {
                    setStationName(c.merchantName);
                    setStationStatus('BLACKLISTED');
                    setStationReason(`Skimming cluster: ${c.distinctVehicles} vehicles flagged in 14d`);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shrink-0"
                >
                  Blacklist
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Station Blacklist / Whitelist */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Station Blacklist & Whitelist Controls</h3>
            <p className="text-xs text-gray-500">Flag compromised or over-billing stations, or approve trusted partners.</p>
          </div>
          <form onSubmit={handleAddStation} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                required
                value={stationName}
                onChange={(e) => setStationName(e.target.value)}
                placeholder="Station / Merchant name"
                className="sm:col-span-2 px-3 py-2 border border-gray-200 rounded-lg text-xs"
              />
              <select
                value={stationStatus}
                onChange={(e) => setStationStatus(e.target.value as any)}
                className="px-3 py-2 border border-gray-200 rounded-lg text-xs bg-white"
              >
                <option value="BLACKLISTED">Blacklisted</option>
                <option value="WATCHLIST">Watchlist</option>
                <option value="WHITELISTED">Whitelisted</option>
              </select>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={stationReason}
                onChange={(e) => setStationReason(e.target.value)}
                placeholder="Reason (e.g., Chronic short-filling / suspected skimmer)"
                className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-xs"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-gray-900 hover:bg-gray-800 text-white text-xs font-semibold shrink-0"
              >
                Save Station
              </button>
            </div>
          </form>

          <div className="divide-y divide-gray-100 max-h-64 overflow-y-auto">
            {loading ? (
              <div className="py-6 text-center text-xs text-gray-400">Loading watchlist...</div>
            ) : watchlists.length === 0 ? (
              <div className="py-6 text-center text-xs text-gray-400">No stations added to blacklist or whitelist yet.</div>
            ) : (
              watchlists.map((w) => (
                <div key={w.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-gray-900 truncate">
                      {w.merchantName}
                      {!w.companyId && <span className="ml-1.5 text-[10px] text-orange-700 font-semibold">(ESN Global)</span>}
                    </div>
                    {w.reason && <div className="text-gray-500 truncate">{w.reason}</div>}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[11px] font-semibold ${
                        w.status === 'BLACKLISTED'
                          ? 'text-red-700'
                          : w.status === 'WHITELISTED'
                            ? 'text-emerald-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {w.status}
                    </span>
                    {w.companyId && (
                      <button onClick={() => handleRemoveStation(w.id)} className="text-gray-400 hover:text-red-600 text-xs">
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Receipt Forgery Reconciliation */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Receipt Forgery & Webhook Reconciliation</h3>
            <p className="text-xs text-gray-500">
              Verify paper/POS receipts against live Onafriq debits. Duplicate numbers or mismatches auto-raise a <strong>RECEIPT_FORGERY</strong> alert.
            </p>
          </div>
          <form onSubmit={handleSubmitReceipt} className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                required
                value={receiptNumber}
                onChange={(e) => setReceiptNumber(e.target.value)}
                placeholder="Receipt # (e.g. RCP-88421)"
                className="px-3 py-2 border border-gray-200 rounded-lg text-xs"
              />
              <input
                type="text"
                value={vehiclePlate}
                onChange={(e) => setVehiclePlate(e.target.value)}
                placeholder="Vehicle Plate (optional)"
                className="px-3 py-2 border border-gray-200 rounded-lg text-xs"
              />
              <input
                type="number"
                required
                value={receiptAmount}
                onChange={(e) => setReceiptAmount(e.target.value)}
                placeholder="Receipt Amount (₦)"
                className="px-3 py-2 border border-gray-200 rounded-lg text-xs"
              />
              <input
                type="number"
                value={webhookAmount}
                onChange={(e) => setWebhookAmount(e.target.value)}
                placeholder="Onafriq Debit (₦)"
                className="px-3 py-2 border border-gray-200 rounded-lg text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 border border-dashed border-gray-300 rounded-lg bg-gray-50/60">
              <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer min-w-0">
                <svg className="w-4 h-4 text-orange-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                </svg>
                <span className="truncate font-medium">
                  {receiptFile ? receiptFile.name : 'Upload receipt photo or PDF (optional, max 5 MB)'}
                </span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={handleReceiptFileChange}
                  className="hidden"
                />
              </label>
              <div className="flex items-center gap-2 shrink-0">
                {receiptPreview && (
                  <img
                    src={receiptPreview}
                    alt="Receipt preview"
                    className="w-8 h-8 rounded object-cover border border-gray-200"
                  />
                )}
                {receiptFile && (
                  <button
                    type="button"
                    onClick={() => {
                      setReceiptFile(null);
                      setReceiptPreview(null);
                    }}
                    className="text-[11px] font-semibold text-red-600 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <input
                type="text"
                value={merchantName}
                onChange={(e) => setMerchantName(e.target.value)}
                placeholder="Station name"
                className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-xs"
              />
              <button
                type="submit"
                disabled={submitting}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold shrink-0 disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : 'Reconcile Receipt'}
              </button>
            </div>
          </form>

          <div className="divide-y divide-gray-100 max-h-64 overflow-y-auto">
            {receipts.length === 0 ? (
              <div className="py-6 text-center text-xs text-gray-400">No receipts reconciled yet.</div>
            ) : (
              receipts.map((r) => (
                <div key={r.id} className="py-2.5 flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-gray-900">
                      {r.receiptNumber} · ₦{Number(r.receiptAmount).toLocaleString()}
                      {r.vehiclePlate && <span className="text-gray-500 font-normal"> · {r.vehiclePlate}</span>}
                    </div>
                    <div className="text-gray-500">{r.discrepancyNotes}</div>
                    {r.receiptUrl && (
                      <a
                        href={resolveReceiptHref(r.receiptUrl)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-block mt-1 text-[11px] font-semibold text-orange-600 hover:underline"
                      >
                        View Receipt Photo
                      </a>
                    )}
                  </div>
                  <span
                    className={`text-[11px] font-semibold shrink-0 ${
                      r.status === 'MATCHED'
                        ? 'text-emerald-700'
                        : r.status === 'DUPLICATE' || r.status === 'MISMATCH'
                          ? 'text-red-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {r.status}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const ApprovalsSecurityPanel: React.FC<{
  onNotify: (type: 'success' | 'error', text: string) => void;
}> = ({ onNotify }) => {
  const [approvals, setApprovals] = useState<ApprovalRequestItem[]>([]);
  const [twoFa, setTwoFa] = useState<TwoFactorStatusResponse | null>(null);
  const [actionType, setActionType] = useState<ApprovalRequestItem['actionType']>('CARD_LIMIT_RAISE');
  const [targetLabel, setTargetLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const loadData = async () => {
    try {
      const [ap, sec] = await Promise.all([listApprovals(), get2FAStatus()]);
      setApprovals(ap || []);
      setTwoFa(sec);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateApproval = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetLabel.trim()) return;
    setBusy(true);
    try {
      await createApprovalRequest({
        actionType,
        targetLabel: targetLabel.trim(),
        ...(amount ? { amount: Number(amount) } : {}),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });
      setTargetLabel('');
      setAmount('');
      setReason('');
      await loadData();
      onNotify('success', 'Maker-Checker approval request submitted for secondary review.');
    } catch (err: any) {
      onNotify('error', err?.response?.data?.message || 'Could not submit approval request.');
    } finally {
      setBusy(false);
    }
  };

  const handleReview = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    setBusy(true);
    try {
      await reviewApprovalRequest(id, decision);
      await loadData();
      onNotify('success', `Request ${decision.toLowerCase()}.`);
    } catch (err: any) {
      onNotify('error', err?.response?.data?.message || 'Review failed (Maker-Checker enforces a different approver).');
    } finally {
      setBusy(false);
    }
  };

  const handleToggle2FA = async () => {
    if (!twoFa) return;
    setBusy(true);
    try {
      const res = await toggle2FA(!twoFa.enabled);
      setTwoFa({ ...twoFa, enabled: res.enabled });
      onNotify('success', `Email OTP Two-Factor Authentication ${res.enabled ? 'enabled' : 'disabled'}.`);
    } catch (err: any) {
      onNotify('error', err?.response?.data?.message || 'Failed to update 2FA setting.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Maker-Checker Dual Approval Queue */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-4">
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Maker-Checker Dual Approval Queue</h3>
            <p className="text-xs text-gray-500">
              Protects against Account Takeover by requiring a second manager or ESN Admin to approve limit raises, bulk loads, or new cards.
            </p>
          </div>
          <form onSubmit={handleCreateApproval} className="space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <select
                value={actionType}
                onChange={(e) => setActionType(e.target.value as any)}
                className="px-3 py-2 border border-gray-200 rounded-lg text-xs bg-white"
              >
                <option value="CARD_LIMIT_RAISE">Card Limit Raise</option>
                <option value="BULK_CARD_LOAD">Bulk Card Load</option>
                <option value="NEW_CARD_ORDER">New Card Order</option>
                <option value="CARD_UNLOCK">Card Unlock Override</option>
                <option value="POLICY_OVERRIDE">Security Policy Override</option>
              </select>
              <input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="Amount (₦, optional)"
                className="px-3 py-2 border border-gray-200 rounded-lg text-xs"
              />
            </div>
            <input
              type="text"
              required
              value={targetLabel}
              onChange={(e) => setTargetLabel(e.target.value)}
              placeholder="Target (e.g. Raise LKD 251 YH daily cap to ₦150,000)"
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-xs"
            />
            <div className="flex gap-2">
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Business justification"
                className="flex-1 px-3 py-2 border border-gray-200 rounded-lg text-xs"
              />
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold shrink-0"
              >
                Request Approval
              </button>
            </div>
          </form>

          <div className="divide-y divide-gray-100 max-h-72 overflow-y-auto">
            {approvals.length === 0 ? (
              <div className="py-6 text-center text-xs text-gray-400">No approval requests in queue.</div>
            ) : (
              approvals.map((req) => (
                <div key={req.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div>
                    <div className="font-semibold text-gray-900">
                      {req.targetLabel}
                      {Number(req.amount) > 0 && <span className="text-orange-700"> · ₦{Number(req.amount).toLocaleString()}</span>}
                    </div>
                    <div className="text-gray-500">
                      {req.actionType.replace(/_/g, ' ')} · Requested by {req.requestedByEmail}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {req.status === 'PENDING' ? (
                      <>
                        <button
                          disabled={busy}
                          onClick={() => handleReview(req.id, 'APPROVED')}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
                        >
                          Approve
                        </button>
                        <button
                          disabled={busy}
                          onClick={() => handleReview(req.id, 'REJECTED')}
                          className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold"
                        >
                          Reject
                        </button>
                      </>
                    ) : (
                      <span
                        className={`text-[11px] font-semibold ${
                          req.status === 'APPROVED' ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {req.status}
                      </span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Account 2FA & Login Security Audit */}
        <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Account 2FA & Brute-Force Protection</h3>
              <p className="text-xs text-gray-500 mt-0.5">
                Brute-force lockout (5 failed logins → 15m lock) is always active. Enable Email OTP 2FA for extra protection against phishing.
              </p>
            </div>
            <button
              disabled={busy || !twoFa}
              onClick={handleToggle2FA}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
                twoFa?.enabled
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  : 'bg-gray-900 hover:bg-gray-800 text-white'
              }`}
            >
              {twoFa?.enabled ? '2FA Enabled (Disable)' : 'Enable Email 2FA'}
            </button>
          </div>

          <div className="pt-2">
            <div className="text-xs font-semibold text-gray-700 mb-2">Recent Login Security Audit Trail</div>
            <div className="divide-y divide-gray-100 max-h-72 overflow-y-auto border border-gray-100 rounded-lg">
              {!twoFa?.recentLogins?.length ? (
                <div className="py-6 text-center text-xs text-gray-400">No login events recorded yet.</div>
              ) : (
                twoFa.recentLogins.map((l) => (
                  <div key={l.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <div>
                      <div className="font-medium text-gray-900">{l.reason || l.status}</div>
                      <div className="text-[11px] text-gray-400">{new Date(l.createdAt).toLocaleString()}</div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold ${
                        l.status === 'SUCCESS'
                          ? 'text-emerald-700'
                          : l.status === 'LOCKED' || l.status === 'FAILED'
                            ? 'text-red-700'
                            : 'text-amber-700'
                      }`}
                    >
                      {l.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const DashcamEvidenceModal: React.FC<{
  data: AlertDashcamResponse | null;
  loading: boolean;
  onClose: () => void;
}> = ({ data, loading, onClose }) => {
  const navigate = useNavigate();
  if (!loading && !data) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-gray-200 max-w-xl w-full p-6 shadow-xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-gray-900">JC181 Dashcam Transaction Evidence</h3>
            <p className="text-xs text-gray-500">
              {data?.plateNumber ? `${data.plateNumber} · ${data.driverName || 'Unassigned'}` : 'Querying Tracksolid Pro media events (±15 mins)...'}
            </p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-700 text-sm font-semibold">
            ✕
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-gray-500">Fetching JC181 CH1 Road & CH2 Cabin clips...</div>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-gray-50 border border-gray-200 space-y-1">
              <div><strong>Camera IMEI:</strong> {data?.cameraImei || 'Not paired'}</div>
              {data?.windowStart && (
                <div>
                  <strong>Window:</strong> {new Date(data.windowStart).toLocaleTimeString()} –{' '}
                  {new Date(data.windowEnd || data.windowStart).toLocaleTimeString()}
                </div>
              )}
              <div className="text-gray-600">{data?.message}</div>
            </div>

            {data?.events && data.events.length > 0 ? (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {data.events.map((ev: any, idx: number) => (
                  <div key={idx} className="p-2.5 rounded-lg border border-gray-200 flex items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-gray-900">{ev.fileName || ev.eventType || `Clip #${idx + 1}`}</div>
                      <div className="text-gray-500">{ev.captureTime || ev.time || 'Recorded event'}</div>
                    </div>
                    {(ev.url || ev.mediaUrl) && (
                      <a
                        href={ev.url || ev.mediaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-1 rounded-lg bg-orange-600 text-white font-semibold"
                      >
                        Open Clip
                      </a>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-4 text-center text-gray-500 bg-gray-50 rounded-lg border border-dashed border-gray-200">
                No archived media clips returned for this 30-minute window. You can open the live CH1 Road / CH2 Cabin feed in Driver Camera.
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => {
                  onClose();
                  navigate('/driver-camera');
                }}
                className="px-4 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
              >
                Open Live Driver Camera
              </button>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
