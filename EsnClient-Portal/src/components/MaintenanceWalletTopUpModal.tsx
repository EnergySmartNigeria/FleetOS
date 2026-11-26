import React, { useState, useEffect, useCallback } from 'react';
import {
  getWalletFundingConfig,
  getMyFundingRequests,
  topUpWalletApi,
  type WalletFundingConfig,
  type WalletFundingRequestRecord,
} from '@/services/walletService';

interface MaintenanceWalletTopUpModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

const QUICK_AMOUNTS = [
  { label: '₦25k', value: '25000' },
  { label: '₦50k', value: '50000' },
  { label: '₦100k', value: '100000' },
  { label: '₦250k', value: '250000' },
  { label: '₦500k', value: '500000' },
  { label: '₦1M', value: '1000000' },
];

const MaintenanceWalletTopUpModal: React.FC<MaintenanceWalletTopUpModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
}) => {
  const [modalTab, setModalTab] = useState<'fund' | 'history'>('fund');
  const [fundingConfig, setFundingConfig] = useState<WalletFundingConfig | null>(null);
  const [fundingRequests, setFundingRequests] = useState<WalletFundingRequestRecord[]>([]);
  const [fundingMethod, setFundingMethod] = useState<'BANK_TRANSFER' | 'PAYSTACK'>('BANK_TRANSFER');
  const [amount, setAmount] = useState('');
  const [transferReference, setTransferReference] = useState('');
  const [bankName, setBankName] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | undefined>(undefined);
  const [receiptFileName, setReceiptFileName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedAcct, setCopiedAcct] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [cfg, reqs] = await Promise.all([
        getWalletFundingConfig().catch(() => null),
        getMyFundingRequests().catch(() => []),
      ]);
      if (cfg) setFundingConfig(cfg);
      setFundingRequests(reqs);
    } catch {
      // ignore transient load error
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setError(null);
      loadData();
    }
  }, [isOpen, loadData]);

  if (!isOpen) return null;

  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setReceiptDataUrl(undefined);
      setReceiptFileName('');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Receipt file must be 5 MB or smaller (PDF, PNG, or JPG).');
      return;
    }
    setError(null);
    setReceiptFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReceiptDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCopyAccount = () => {
    const acct = fundingConfig?.collectionBank?.accountNumber;
    if (!acct) return;
    navigator.clipboard?.writeText(acct);
    setCopiedAcct(true);
    setTimeout(() => setCopiedAcct(false), 2000);
  };

  const handleSubmit = async () => {
    const parsedAmount = Number(String(amount).replace(/,/g, '').trim());
    if (!parsedAmount || isNaN(parsedAmount) || parsedAmount <= 0) {
      setError('Please enter a valid top-up amount greater than ₦0.');
      return;
    }
    if (fundingMethod === 'BANK_TRANSFER' && !transferReference.trim()) {
      setError('Please enter your bank transfer reference or NIP session ID.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await topUpWalletApi({
        amount: parsedAmount,
        method: fundingMethod,
        transferReference: fundingMethod === 'BANK_TRANSFER' ? transferReference.trim() : undefined,
        bankName: fundingMethod === 'BANK_TRANSFER' ? bankName.trim() || undefined : undefined,
        receiptDataUrl: fundingMethod === 'BANK_TRANSFER' ? receiptDataUrl : undefined,
        receiptFileName: fundingMethod === 'BANK_TRANSFER' ? receiptFileName || undefined : undefined,
        notes: notes.trim() || undefined,
      });

      if (res.mode === 'PAYSTACK' && res.authorizationUrl) {
        window.location.href = res.authorizationUrl;
        return;
      }

      setAmount('');
      setTransferReference('');
      setBankName('');
      setNotes('');
      setReceiptDataUrl(undefined);
      setReceiptFileName('');
      await loadData();
      onSuccess(
        res.message || `Bank transfer funding request (${res.reference}) submitted for ESN Finance approval.`
      );
      onClose();
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Unable to submit funding request.';
      setError(Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setSubmitting(false);
    }
  };

  const pendingCount = fundingRequests.filter((r) => r.status === 'PENDING').length;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl shadow-2xl max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-200">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">Top Up Maintenance Wallet</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Fund ESN-Managed repairs via zero-fee corporate bank transfer or Paystack
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 transition-colors"
          >
            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* Sub-tabs: Fund Wallet vs Funding History */}
        <div className="px-6 pt-3 pb-2 border-b border-gray-100 flex items-center gap-2 bg-gray-50/70">
          <button
            type="button"
            onClick={() => setModalTab('fund')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              modalTab === 'fund'
                ? 'bg-orange-600 text-white'
                : 'text-gray-600 hover:bg-gray-200/70'
            }`}
          >
            Add Funds
          </button>
          <button
            type="button"
            onClick={() => setModalTab('history')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 ${
              modalTab === 'history'
                ? 'bg-orange-600 text-white'
                : 'text-gray-600 hover:bg-gray-200/70'
            }`}
          >
            <span>Funding Requests ({fundingRequests.length})</span>
            {pendingCount > 0 && (
              <span className={`px-1.5 py-0.2 rounded-full text-[10px] font-bold ${
                modalTab === 'history' ? 'bg-white text-orange-600' : 'bg-amber-100 text-amber-800'
              }`}>
                {pendingCount} Pending
              </span>
            )}
          </button>
        </div>

        {/* Body */}
        <div className="px-6 py-5 overflow-y-auto space-y-5">
          {modalTab === 'history' ? (
            fundingRequests.length === 0 ? (
              <div className="py-10 text-center text-sm text-gray-500">
                No wallet funding requests submitted yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {fundingRequests.slice(0, 10).map((req) => (
                  <div
                    key={req.id}
                    className="rounded-lg border border-gray-200 p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-mono text-xs font-semibold text-gray-900">{req.reference}</div>
                      <div className="text-xs text-gray-500 mt-0.5">
                        {req.method === 'PAYSTACK' ? 'Paystack Instant' : 'Corporate Bank Transfer'}
                        {req.transferReference ? ` • Ref: ${req.transferReference}` : ''}
                      </div>
                      {req.status === 'REJECTED' && req.rejectionReason && (
                        <div className="text-xs text-red-600 mt-0.5">Reason: {req.rejectionReason}</div>
                      )}
                      <div className="text-[11px] text-gray-400 mt-0.5">
                        {new Date(req.createdAt).toLocaleString()}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-gray-900">
                        ₦{Number(req.amount || 0).toLocaleString()}
                      </div>
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          req.status === 'APPROVED'
                            ? 'bg-green-100 text-green-700'
                            : req.status === 'REJECTED'
                              ? 'bg-red-100 text-red-700'
                              : 'bg-amber-100 text-amber-700'
                        }`}
                      >
                        {req.status === 'PENDING' ? 'Pending Verification' : req.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )
          ) : (
            <>
              {error && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
                  {error}
                </div>
              )}

              {/* Hybrid Funding Method Selector */}
              <div className="grid grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setFundingMethod('BANK_TRANSFER');
                    setError(null);
                  }}
                  className={`text-left p-3.5 rounded-xl border transition-all ${
                    fundingMethod === 'BANK_TRANSFER'
                      ? 'border-orange-500 bg-orange-50/70 ring-1 ring-orange-500'
                      : 'border-gray-200 hover:border-gray-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-semibold text-gray-900">Bank Transfer</span>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700">
                      ₦0 Fee
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">Transfer to ESN collection account &amp; upload receipt</p>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFundingMethod('PAYSTACK');
                    setError(null);
                  }}
                  className={`text-left p-3.5 rounded-xl border transition-all ${
                    fundingMethod === 'PAYSTACK'
                      ? 'border-orange-500 bg-orange-50/70 ring-1 ring-orange-500'
                      : 'border-gray-200 hover:border-gray-300 bg-white'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-sm font-semibold text-gray-900">Instant Pay</span>
                    <span
                      className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                        fundingConfig?.paystackEnabled
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-gray-100 text-gray-600'
                      }`}
                    >
                      {fundingConfig?.paystackEnabled ? 'Paystack' : 'Setup Pending'}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500">Instant wallet credit via Card, Bank or USSD</p>
                </button>
              </div>

              {/* Amount Input */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1.5">Amount (₦)</label>
                <input
                  type="number"
                  min="100"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="e.g. 250000"
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none text-sm font-semibold"
                />
                <div className="grid grid-cols-3 gap-2 mt-2.5">
                  {QUICK_AMOUNTS.map((q) => (
                    <button
                      type="button"
                      key={q.value}
                      onClick={() => setAmount(q.value)}
                      className={`px-3 py-1.5 border rounded-lg text-xs font-semibold transition-colors ${
                        amount === q.value
                          ? 'border-orange-500 bg-orange-50 text-orange-700'
                          : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      {q.label}
                    </button>
                  ))}
                </div>
              </div>

              {fundingMethod === 'BANK_TRANSFER' ? (
                <div className="space-y-4">
                  <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                      ESN Collection Account Details
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-600">Bank</span>
                      <span className="font-semibold text-slate-900">
                        {fundingConfig?.collectionBank?.bankName || 'Providus Bank / GTBank'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-600">Account Name</span>
                      <span className="font-semibold text-slate-900">
                        {fundingConfig?.collectionBank?.accountName || 'Energy Smart Nigeria Limited'}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-slate-600">Account Number</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-slate-900">
                          {fundingConfig?.collectionBank?.accountNumber || 'Contact ESN Finance'}
                        </span>
                        {fundingConfig?.collectionBank?.accountNumber && (
                          <button
                            type="button"
                            onClick={handleCopyAccount}
                            className="text-xs font-semibold text-orange-600 hover:text-orange-700"
                          >
                            {copiedAcct ? 'Copied' : 'Copy'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Transfer Reference / NIP ID <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={transferReference}
                        onChange={(e) => setTransferReference(e.target.value)}
                        placeholder="e.g. NIP-20261126-8821"
                        className="w-full px-3.5 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-gray-700 mb-1">
                        Sender Bank Name
                      </label>
                      <input
                        type="text"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="e.g. Zenith Bank, GTBank"
                        className="w-full px-3.5 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Upload Transfer Receipt (Optional — PDF, PNG, JPG up to 5 MB)
                    </label>
                    <input
                      type="file"
                      accept=".pdf,image/png,image/jpeg,image/webp"
                      onChange={handleReceiptFileChange}
                      className="block w-full text-xs text-gray-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-orange-50 file:text-orange-700 hover:file:bg-orange-100 border border-gray-200 rounded-lg p-1.5"
                    />
                    {receiptFileName && (
                      <p className="text-xs text-green-700 mt-1">Attached: {receiptFileName}</p>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Notes for ESN Finance (Optional)
                    </label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g. Fleet maintenance escrow float"
                      className="w-full px-3.5 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none text-sm"
                    />
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {fundingConfig?.paystackEnabled ? (
                    <div className="rounded-xl bg-blue-50 border border-blue-200 p-4 text-xs text-blue-900 space-y-1">
                      <div className="font-semibold text-sm">Instant Paystack Checkout</div>
                      <p>
                        You will be redirected to Paystack&apos;s secure checkout page and returned directly to Vehicle Maintenance once confirmed.
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-1.5">
                      <div className="font-semibold text-sm">Paystack Gateway Not Yet Activated</div>
                      <p>
                        Instant Paystack checkout is ready in FleetOS, awaiting your Paystack API key on this server. Please select <strong>Bank Transfer</strong> to fund your maintenance wallet immediately with zero fees.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 px-6 py-4 bg-gray-50 border-t border-gray-200">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100"
          >
            Close
          </button>
          {modalTab === 'fund' && (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={
                submitting ||
                !amount ||
                (fundingMethod === 'PAYSTACK' && !fundingConfig?.paystackEnabled)
              }
              className="px-5 py-2 bg-orange-600 text-white rounded-lg text-sm font-semibold hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting
                ? 'Submitting...'
                : fundingMethod === 'PAYSTACK'
                  ? 'Continue to Paystack'
                  : 'Submit Transfer for Approval'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default MaintenanceWalletTopUpModal;
