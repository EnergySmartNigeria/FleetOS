import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { useAppDispatch, useAppSelector } from '@/store';
import { fetchWalletBalance, fetchWalletTransactions, loadCardFromWallet } from '@/store/slices/walletSlice';
import {
  getWalletFundingConfig,
  getMyFundingRequests,
  topUpWalletApi,
  verifyPaystackTopUp,
  type WalletFundingConfig,
  type WalletFundingRequestRecord,
} from '@/services/walletService';

const WalletPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { balance, isLoading, stats, transactions } = useAppSelector((state) => state.wallet);

  const [fundingConfig, setFundingConfig] = useState<WalletFundingConfig | null>(null);
  const [fundingRequests, setFundingRequests] = useState<WalletFundingRequestRecord[]>([]);
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const [showAddFundsModal, setShowAddFundsModal] = useState(false);
  const [showLoadCardModal, setShowLoadCardModal] = useState(false);

  // Hybrid Top-Up Modal State
  const [fundingMethod, setFundingMethod] = useState<'BANK_TRANSFER' | 'PAYSTACK'>('BANK_TRANSFER');
  const [amount, setAmount] = useState('');
  const [transferReference, setTransferReference] = useState('');
  const [bankName, setBankName] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptDataUrl, setReceiptDataUrl] = useState<string | undefined>(undefined);
  const [receiptFileName, setReceiptFileName] = useState<string>('');
  const [submittingTopUp, setSubmittingTopUp] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [copiedAcct, setCopiedAcct] = useState(false);

  // Load Card Modal State
  const [loadCardAmount, setLoadCardAmount] = useState('');
  const [selectedVehicle, setSelectedVehicle] = useState('');

  const loadFundingData = useCallback(async () => {
    try {
      const [cfg, reqs] = await Promise.all([
        getWalletFundingConfig().catch(() => null),
        getMyFundingRequests().catch(() => []),
      ]);
      if (cfg) setFundingConfig(cfg);
      setFundingRequests(reqs);
    } catch (err) {
      console.error('Failed to load wallet funding data:', err);
    }
  }, []);

  useEffect(() => {
    dispatch(fetchWalletBalance());
    dispatch(fetchWalletTransactions({ page: 1, limit: 10 }));
    loadFundingData();
  }, [dispatch, loadFundingData]);

  // Auto-verify Paystack redirect callback (?paystack_ref=...)
  useEffect(() => {
    const psRef = searchParams.get('paystack_ref') || searchParams.get('reference');
    if (!psRef) return;

    let cancelled = false;
    (async () => {
      try {
        setBanner({ type: 'info', text: `Verifying Paystack payment (${psRef})...` });
        const res = await verifyPaystackTopUp(psRef);
        if (cancelled) return;
        dispatch(fetchWalletBalance());
        dispatch(fetchWalletTransactions({ page: 1, limit: 10 }));
        loadFundingData();
        setBanner({
          type: 'success',
          text: res.alreadyVerified
            ? `Payment ${psRef} was already verified and credited to your wallet.`
            : `Payment ${psRef} verified! Your wallet has been credited.`,
        });
      } catch (err: any) {
        if (cancelled) return;
        setBanner({
          type: 'error',
          text: err?.response?.data?.message || err?.message || 'Unable to verify Paystack payment.',
        });
      } finally {
        if (!cancelled) {
          const next = new URLSearchParams(searchParams);
          next.delete('paystack_ref');
          next.delete('reference');
          next.delete('trxref');
          setSearchParams(next, { replace: true });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [searchParams, setSearchParams, dispatch, loadFundingData]);

  const resetTopUpForm = () => {
    setAmount('');
    setTransferReference('');
    setBankName('');
    setNotes('');
    setReceiptDataUrl(undefined);
    setReceiptFileName('');
    setModalError(null);
  };

  const handleReceiptFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) {
      setReceiptDataUrl(undefined);
      setReceiptFileName('');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setModalError('Receipt file must be 5 MB or smaller (PDF, PNG, or JPG).');
      return;
    }
    setModalError(null);
    setReceiptFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setReceiptDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleCopyAccountNumber = () => {
    const acct = fundingConfig?.collectionBank?.accountNumber;
    if (!acct) return;
    navigator.clipboard?.writeText(acct);
    setCopiedAcct(true);
    setTimeout(() => setCopiedAcct(false), 2000);
  };

  const handleAddFunds = async () => {
    const parsedAmount = Number(String(amount).replace(/,/g, '').trim());
    if (!parsedAmount || isNaN(parsedAmount) || parsedAmount <= 0) {
      setModalError('Please enter a valid top-up amount greater than ₦0.');
      return;
    }
    if (fundingMethod === 'BANK_TRANSFER' && !transferReference.trim()) {
      setModalError('Please enter your bank transfer reference or NIP session ID.');
      return;
    }

    setSubmittingTopUp(true);
    setModalError(null);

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

      dispatch(fetchWalletBalance());
      dispatch(fetchWalletTransactions({ page: 1, limit: 10 }));
      await loadFundingData();

      setShowAddFundsModal(false);
      resetTopUpForm();
      setBanner({
        type: 'success',
        text: res.message || `Funding request ${res.reference} submitted for ESN Finance approval.`,
      });
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || 'Unable to submit funding request.';
      setModalError(Array.isArray(msg) ? msg.join(', ') : msg);
    } finally {
      setSubmittingTopUp(false);
    }
  };

  const handleLoadCard = async () => {
    if (!loadCardAmount || isNaN(Number(loadCardAmount)) || !selectedVehicle) return;

    try {
      const resultAction = await dispatch(
        loadCardFromWallet({
          vehicleId: selectedVehicle,
          amount: Number(loadCardAmount),
        })
      );
      if (loadCardFromWallet.fulfilled.match(resultAction)) {
        dispatch(fetchWalletBalance());
        dispatch(fetchWalletTransactions({ page: 1, limit: 10 }));

        setShowLoadCardModal(false);
        setLoadCardAmount('');
        setSelectedVehicle('');
        setBanner({ type: 'success', text: 'Funds loaded to card successfully!' });
      } else {
        setBanner({ type: 'error', text: String(resultAction.payload || 'Failed to load card') });
      }
    } catch (err) {
      console.error('Load card error:', err);
    }
  };

  const quickAmounts = [
    { label: '₦10k', value: '10000' },
    { label: '₦25k', value: '25000' },
    { label: '₦50k', value: '50000' },
    { label: '₦100k', value: '100000' },
    { label: '₦250k', value: '250000' },
    { label: '₦500k', value: '500000' },
  ];

  const pendingRequestsCount = fundingRequests.filter((r) => r.status === 'PENDING').length;

  return (
    <DashboardLayout>
      <PageHeader />

      {/* Wallet Content */}
      <main className='flex-1 overflow-auto py-6 px-10 bg-gray-50'>
        <div className='space-y-6'>
          {/* Wallet Management Header */}
          <div>
            <h2 className='text-xl font-semibold text-gray-900'>Wallet Management</h2>
            <p className='text-sm text-gray-500 mt-1'>Manage your corporate wallet balance, fund via bank transfer or Paystack, and load fuel cards</p>
          </div>

          {banner && (
            <div
              className={`rounded-xl px-4 py-3 text-sm font-medium flex items-center justify-between border ${
                banner.type === 'success'
                  ? 'bg-green-50 text-green-800 border-green-200'
                  : banner.type === 'error'
                    ? 'bg-red-50 text-red-800 border-red-200'
                    : 'bg-blue-50 text-blue-800 border-blue-200'
              }`}
            >
              <span>{banner.text}</span>
              <button
                onClick={() => setBanner(null)}
                className='text-xs underline opacity-75 hover:opacity-100 ml-4'
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Available Balance Card */}
          <div className='bg-gradient-to-r from-orange-500 to-orange-600 rounded-xl p-8 text-white shadow-lg'>
            <div className='flex items-start justify-between mb-6'>
              <div className='flex items-center space-x-2'>
                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                </svg>
                <span className='text-base font-medium'>Available Balance</span>
              </div>
              <div className='text-right'>
                <div className='text-xs opacity-90 mb-1'>Pending Top-Ups</div>
                <div className='text-lg font-bold'>{pendingRequestsCount}</div>
                <div className='text-xs opacity-90 mt-1'>Awaiting Verification</div>
              </div>
            </div>
            <div className='text-4xl font-bold mb-6'>
              {isLoading ? '...' : `₦${Number(balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}`}
            </div>
            <div className='flex space-x-3'>
              <button
                onClick={() => {
                  resetTopUpForm();
                  setShowAddFundsModal(true);
                }}
                className='bg-white text-orange-500 px-6 py-2.5 rounded-lg text-sm font-semibold hover:bg-gray-50 transition-colors flex items-center space-x-2'
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                </svg>
                <span>Add Funds</span>
              </button>
              <button
                onClick={() => setShowLoadCardModal(true)}
                className='bg-white/20 text-white px-6 py-2.5 rounded-lg text-sm font-semibold hover:bg-white/30 transition-colors backdrop-blur-sm'
              >
                Load Card
              </button>
            </div>
          </div>

          {/* Stats Cards */}
          <div className='grid grid-cols-1 md:grid-cols-3 gap-6'>
            <div className='bg-white rounded-xl p-6 border border-gray-200 shadow-sm'>
              <div className='flex items-center space-x-4'>
                <div className='w-12 h-12 bg-green-100 rounded-xl flex items-center justify-center'>
                  <svg className="w-6 h-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                  </svg>
                </div>
                <div>
                  <div className='text-sm text-gray-600 font-medium'>Total Credits</div>
                  <div className='text-2xl font-bold text-gray-900'>₦{stats.totalCredits.toLocaleString()}</div>
                </div>
              </div>
            </div>

            <div className='bg-white rounded-xl p-6 border border-gray-200 shadow-sm'>
              <div className='flex items-center space-x-4'>
                <div className='w-12 h-12 bg-red-100 rounded-xl flex items-center justify-center'>
                  <svg className="w-6 h-6 text-red-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 10l7-7m0 0l7 7m-7-7v18" />
                  </svg>
                </div>
                <div>
                  <div className='text-sm text-gray-600 font-medium'>Total Debits</div>
                  <div className='text-2xl font-bold text-gray-900'>₦{stats.totalDebits.toLocaleString()}</div>
                </div>
              </div>
            </div>

            <div className='bg-white rounded-xl p-6 border border-gray-200 shadow-sm'>
              <div className='flex items-center space-x-4'>
                <div className='w-12 h-12 bg-orange-100 rounded-xl flex items-center justify-center'>
                  <svg className="w-6 h-6 text-orange-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                  </svg>
                </div>
                <div>
                  <div className='text-sm text-gray-600 font-medium'>Cards Loaded</div>
                  <div className='text-2xl font-bold text-gray-900'>{stats.cardsLoaded}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Wallet Funding Requests Status Table */}
          {fundingRequests.length > 0 && (
            <div className='bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden'>
              <div className='px-6 py-4 border-b border-gray-200 flex items-center justify-between'>
                <div>
                  <h3 className='text-base font-semibold text-gray-900'>Recent Funding Requests</h3>
                  <p className='text-xs text-gray-500 mt-0.5'>Track corporate bank transfers awaiting ESN Finance verification and Paystack checkouts</p>
                </div>
                <span className='text-xs font-semibold px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 border border-orange-200'>
                  {fundingRequests.length} Request{fundingRequests.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className='overflow-x-auto'>
                <table className='w-full text-sm'>
                  <thead className='bg-gray-50 text-left text-xs uppercase text-gray-500 border-b border-gray-200'>
                    <tr>
                      <th className='px-6 py-3 font-semibold'>Reference</th>
                      <th className='px-6 py-3 font-semibold'>Method</th>
                      <th className='px-6 py-3 font-semibold'>Amount</th>
                      <th className='px-6 py-3 font-semibold'>Status</th>
                      <th className='px-6 py-3 font-semibold'>Submitted</th>
                    </tr>
                  </thead>
                  <tbody className='divide-y divide-gray-100'>
                    {fundingRequests.slice(0, 8).map((req) => (
                      <tr key={req.id} className='hover:bg-gray-50'>
                        <td className='px-6 py-3.5'>
                          <div className='font-mono text-xs font-semibold text-gray-900'>{req.reference}</div>
                          {req.transferReference && (
                            <div className='text-xs text-gray-500 mt-0.5'>
                              Transfer Ref: {req.transferReference}{req.bankName ? ` • ${req.bankName}` : ''}
                            </div>
                          )}
                          {req.status === 'REJECTED' && req.rejectionReason && (
                            <div className='text-xs text-red-600 mt-0.5'>Reason: {req.rejectionReason}</div>
                          )}
                        </td>
                        <td className='px-6 py-3.5'>
                          <span className='inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700'>
                            {req.method === 'PAYSTACK' ? 'Paystack Instant' : 'Corporate Bank Transfer'}
                          </span>
                        </td>
                        <td className='px-6 py-3.5 font-semibold text-gray-900'>
                          ₦{Number(req.amount || 0).toLocaleString()}
                        </td>
                        <td className='px-6 py-3.5'>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                              req.status === 'APPROVED'
                                ? 'bg-green-100 text-green-700'
                                : req.status === 'REJECTED'
                                  ? 'bg-red-100 text-red-700'
                                  : 'bg-amber-100 text-amber-700'
                            }`}
                          >
                            {req.status === 'PENDING' ? 'Pending Verification' : req.status}
                          </span>
                        </td>
                        <td className='px-6 py-3.5 text-xs text-gray-500'>
                          {new Date(req.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Transaction History */}
          <div className='bg-white rounded-xl shadow-sm border border-gray-200'>
            <div className='px-6 py-5 border-b border-gray-200 flex items-center justify-between'>
              <div>
                <h3 className='text-lg font-semibold text-gray-900'>Transaction History</h3>
                <p className='text-sm text-gray-500 mt-1'>Recent wallet transactions</p>
              </div>
              <button
                onClick={() => navigate('/transactions')}
                className='text-sm text-orange-500 font-semibold hover:text-orange-600 transition-colors'
              >
                View All
              </button>
            </div>

            <div className='divide-y divide-gray-100'>
              {isLoading && transactions.length === 0 ? (
                <div className="p-8 text-center text-gray-500">Loading transactions...</div>
              ) : transactions.length === 0 ? (
                <div className="p-8 text-center text-gray-500">No transactions found</div>
              ) : (
                transactions.map((transaction) => (
                  <div key={transaction.id} className='px-6 py-4 hover:bg-gray-50 transition-colors'>
                    <div className='flex items-center justify-between'>
                      <div className='flex items-center space-x-4'>
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${transaction.type === 'credit' ? 'bg-green-100' : 'bg-orange-100'}`}>
                          <svg className={`w-6 h-6 ${transaction.type === 'credit' ? 'text-green-600' : 'text-orange-600'}`} fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={transaction.type === 'credit' ? 'M19 14l-7 7m0 0l-7-7m7 7V3' : 'M5 10l7-7m0 0l7 7m-7-7v18'} />
                          </svg>
                        </div>
                        <div>
                          <div className='text-sm font-semibold text-gray-900'>{transaction.description}</div>
                          <div className='text-xs text-gray-500 flex items-center space-x-1 mt-1'>
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                            </svg>
                            <span>{new Date(transaction.createdAt).toLocaleString()}</span>
                          </div>
                        </div>
                      </div>
                      <div className='text-right'>
                        <div className={`text-lg font-bold ${transaction.type === 'credit' ? 'text-green-600' : 'text-orange-600'}`}>
                          {transaction.type === 'credit' ? '+' : '-'}₦{transaction.amount.toLocaleString()}
                        </div>
                        <div className={`text-xs font-medium mt-1 capitalize ${transaction.status === 'completed' ? 'text-green-600' :
                          transaction.status === 'pending' ? 'text-orange-500' : 'text-red-500'
                          }`}>
                          {transaction.status}
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Hybrid Add Funds Modal */}
      {showAddFundsModal && (
        <div className='fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4'>
          <div className='bg-white rounded-xl shadow-2xl max-w-lg w-full max-h-[92vh] flex flex-col overflow-hidden'>
            {/* Modal Header */}
            <div className='flex items-center justify-between px-6 py-4 border-b border-gray-200'>
              <div>
                <h3 className='text-lg font-semibold text-gray-900'>Fund Corporate Wallet</h3>
                <p className='text-xs text-gray-500 mt-0.5'>Choose zero-fee corporate bank transfer or instant Paystack checkout</p>
              </div>
              <button
                onClick={() => setShowAddFundsModal(false)}
                className='text-gray-400 hover:text-gray-600 transition-colors'
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Modal Body */}
            <div className='px-6 py-5 overflow-y-auto space-y-5'>
              {modalError && (
                <div className='rounded-lg bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700'>
                  {modalError}
                </div>
              )}

              {/* Hybrid Funding Method Selector */}
              <div className='grid grid-cols-2 gap-3'>
                <button
                  type='button'
                  onClick={() => {
                    setFundingMethod('BANK_TRANSFER');
                    setModalError(null);
                  }}
                  className={`text-left p-3.5 rounded-xl border transition-all ${
                    fundingMethod === 'BANK_TRANSFER'
                      ? 'border-orange-500 bg-orange-50/70 ring-1 ring-orange-500'
                      : 'border-gray-200 hover:border-gray-300 bg-white'
                  }`}
                >
                  <div className='flex items-center justify-between mb-1'>
                    <span className='text-sm font-semibold text-gray-900'>Bank Transfer</span>
                    <span className='text-[10px] font-semibold px-2 py-0.5 rounded-full bg-green-100 text-green-700'>
                      ₦0 Fee
                    </span>
                  </div>
                  <p className='text-xs text-gray-500'>Transfer to ESN collection account &amp; upload receipt</p>
                </button>

                <button
                  type='button'
                  onClick={() => {
                    setFundingMethod('PAYSTACK');
                    setModalError(null);
                  }}
                  className={`text-left p-3.5 rounded-xl border transition-all ${
                    fundingMethod === 'PAYSTACK'
                      ? 'border-orange-500 bg-orange-50/70 ring-1 ring-orange-500'
                      : 'border-gray-200 hover:border-gray-300 bg-white'
                  }`}
                >
                  <div className='flex items-center justify-between mb-1'>
                    <span className='text-sm font-semibold text-gray-900'>Instant Pay</span>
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
                  <p className='text-xs text-gray-500'>Instant wallet credit via Card, Bank or USSD</p>
                </button>
              </div>

              {/* Amount Input */}
              <div>
                <label className='block text-sm font-medium text-gray-700 mb-1.5'>
                  Amount (₦)
                </label>
                <input
                  type='number'
                  min='100'
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder='e.g. 250000'
                  className='w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none transition-all text-sm font-semibold'
                />
                <div className='grid grid-cols-3 gap-2 mt-2.5'>
                  {quickAmounts.map((quick) => (
                    <button
                      type='button'
                      key={quick.value}
                      onClick={() => setAmount(quick.value)}
                      className={`px-3 py-1.5 border rounded-lg text-xs font-semibold transition-colors ${
                        amount === quick.value
                          ? 'border-orange-500 bg-orange-50 text-orange-700'
                          : 'border-gray-200 text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      {quick.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Corporate Bank Transfer Details */}
              {fundingMethod === 'BANK_TRANSFER' && (
                <div className='space-y-4'>
                  <div className='rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-2'>
                    <div className='text-xs font-semibold uppercase tracking-wider text-slate-500'>
                      ESN Collection Account Details
                    </div>
                    <div className='flex items-center justify-between text-sm'>
                      <span className='text-slate-600'>Bank</span>
                      <span className='font-semibold text-slate-900'>
                        {fundingConfig?.collectionBank?.bankName || 'Providus Bank / GTBank'}
                      </span>
                    </div>
                    <div className='flex items-center justify-between text-sm'>
                      <span className='text-slate-600'>Account Name</span>
                      <span className='font-semibold text-slate-900'>
                        {fundingConfig?.collectionBank?.accountName || 'Energy Smart Nigeria Limited'}
                      </span>
                    </div>
                    <div className='flex items-center justify-between text-sm'>
                      <span className='text-slate-600'>Account Number</span>
                      <div className='flex items-center gap-2'>
                        <span className='font-mono font-bold text-slate-900'>
                          {fundingConfig?.collectionBank?.accountNumber || 'Contact ESN Finance'}
                        </span>
                        {fundingConfig?.collectionBank?.accountNumber && (
                          <button
                            type='button'
                            onClick={handleCopyAccountNumber}
                            className='text-xs font-semibold text-orange-600 hover:text-orange-700'
                          >
                            {copiedAcct ? 'Copied' : 'Copy'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className='grid grid-cols-1 sm:grid-cols-2 gap-3'>
                    <div>
                      <label className='block text-xs font-semibold text-gray-700 mb-1'>
                        Transfer Reference / NIP Session ID <span className='text-red-500'>*</span>
                      </label>
                      <input
                        type='text'
                        value={transferReference}
                        onChange={(e) => setTransferReference(e.target.value)}
                        placeholder='e.g. NIP-20261126-8821'
                        className='w-full px-3.5 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none text-sm'
                      />
                    </div>
                    <div>
                      <label className='block text-xs font-semibold text-gray-700 mb-1'>
                        Sender Bank Name
                      </label>
                      <input
                        type='text'
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder='e.g. Zenith Bank, GTBank'
                        className='w-full px-3.5 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none text-sm'
                      />
                    </div>
                  </div>

                  <div>
                    <label className='block text-xs font-semibold text-gray-700 mb-1'>
                      Upload Transfer Receipt (Optional — PDF, PNG, JPG up to 5 MB)
                    </label>
                    <input
                      type='file'
                      accept='.pdf,image/png,image/jpeg,image/webp'
                      onChange={handleReceiptFileChange}
                      className='block w-full text-xs text-gray-600 file:mr-3 file:py-2 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-orange-50 file:text-orange-700 hover:file:bg-orange-100 border border-gray-200 rounded-lg p-1.5'
                    />
                    {receiptFileName && (
                      <p className='text-xs text-green-700 mt-1'>Attached: {receiptFileName}</p>
                    )}
                  </div>

                  <div>
                    <label className='block text-xs font-semibold text-gray-700 mb-1'>
                      Notes for ESN Finance (Optional)
                    </label>
                    <input
                      type='text'
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder='e.g. November maintenance & fuel float'
                      className='w-full px-3.5 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none text-sm'
                    />
                  </div>
                </div>
              )}

              {/* Paystack Instant Checkout Panel */}
              {fundingMethod === 'PAYSTACK' && (
                <div className='space-y-3'>
                  {fundingConfig?.paystackEnabled ? (
                    <div className='rounded-xl bg-blue-50 border border-blue-200 p-4 text-xs text-blue-900 space-y-1'>
                      <div className='font-semibold text-sm'>Instant Paystack Checkout</div>
                      <p>
                        You will be redirected to Paystack&apos;s secure checkout page to pay via Card, Bank Transfer, or USSD. Your FleetOS wallet will be credited automatically upon confirmation.
                      </p>
                    </div>
                  ) : (
                    <div className='rounded-xl bg-amber-50 border border-amber-200 p-4 text-xs text-amber-900 space-y-1.5'>
                      <div className='font-semibold text-sm'>Paystack Gateway Not Yet Activated</div>
                      <p>
                        Instant Paystack checkout is ready in FleetOS, awaiting your live Paystack API key on this server. Please select <strong>Bank Transfer</strong> to fund your wallet immediately with zero gateway fees.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className='flex items-center justify-end space-x-3 px-6 py-4 bg-gray-50 border-t border-gray-200'>
              <button
                type='button'
                onClick={() => setShowAddFundsModal(false)}
                className='px-5 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors'
              >
                Cancel
              </button>
              <button
                type='button'
                onClick={handleAddFunds}
                disabled={
                  submittingTopUp ||
                  !amount ||
                  (fundingMethod === 'PAYSTACK' && !fundingConfig?.paystackEnabled)
                }
                className='px-5 py-2.5 bg-orange-500 text-white rounded-lg text-sm font-semibold hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
              >
                {submittingTopUp
                  ? 'Submitting...'
                  : fundingMethod === 'PAYSTACK'
                    ? 'Continue to Paystack'
                    : 'Submit Transfer for Approval'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Load Card Modal */}
      {showLoadCardModal && (
        <div className='fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50'>
          <div className='bg-white rounded-lg shadow-xl max-w-md w-full mx-4'>
            {/* Modal Header */}
            <div className='flex items-center justify-between px-6 py-4 border-b border-gray-200'>
              <h3 className='text-lg font-semibold text-gray-900'>Load Fuel Card</h3>
              <button
                onClick={() => setShowLoadCardModal(false)}
                className='text-gray-400 hover:text-gray-600 transition-colors'
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            {/* Modal Body */}
            <div className='px-6 py-5 space-y-5'>
              <p className='text-sm text-gray-600'>
                Select a vehicle to transfer funds from your wallet to its fuel card
              </p>

              {/* Available Wallet Balance */}
              <div className='bg-gray-50 rounded-lg p-4'>
                <p className='text-xs text-gray-500 mb-1'>Available Wallet Balance</p>
                <p className='text-xl font-bold text-gray-900'>₦{Number(balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</p>
              </div>

              {/* Select Vehicle */}
              <div>
                <label className='block text-sm font-medium text-gray-700 mb-2'>
                  Select Vehicle
                </label>
                <select
                  value={selectedVehicle}
                  onChange={(e) => setSelectedVehicle(e.target.value)}
                  className='w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent text-sm'
                >
                  <option value="">Choose a vehicle from your fleet</option>
                  <option value="ABC-123-XY">ABC-123-XY</option>
                  <option value="DEF-456-ZY">DEF-456-ZY</option>
                  <option value="GHI-789-XY">GHI-789-XY</option>
                </select>
              </div>

              {/* Amount to Load */}
              <div>
                <label className='block text-sm font-medium text-gray-700 mb-2'>
                  Amount to Load (₦)
                </label>
                <input
                  type="text"
                  value={loadCardAmount}
                  onChange={(e) => setLoadCardAmount(e.target.value)}
                  placeholder="Enter amount"
                  className='w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent text-sm'
                />
              </div>

              {/* Quick Amounts */}
              <div>
                <label className='block text-sm font-medium text-gray-700 mb-2'>
                  Quick Amounts
                </label>
                <div className='grid grid-cols-3 gap-2'>
                  {quickAmounts.map((qa) => (
                    <button
                      key={qa.value}
                      onClick={() => setLoadCardAmount(qa.value)}
                      className='px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors'
                    >
                      {qa.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className='flex items-center justify-end space-x-3 px-6 py-4 bg-gray-50 rounded-b-lg'>
              <button
                onClick={() => setShowLoadCardModal(false)}
                className='px-5 py-2.5 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100 transition-colors'
              >
                Cancel
              </button>
              <button
                onClick={handleLoadCard}
                disabled={!loadCardAmount || !selectedVehicle}
                className='px-5 py-2.5 bg-orange-500 text-white rounded-lg text-sm font-semibold hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed'
              >
                Load Card
              </button>
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default WalletPage;
