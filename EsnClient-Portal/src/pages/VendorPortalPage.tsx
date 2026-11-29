import React, { useEffect, useMemo, useState } from 'react';
import esnLogo from '@/assets/esn.jpeg';

interface QuoteItem {
  description: string;
  category: 'PARTS' | 'LABOR';
  qty: number;
  unitPrice: number;
}

interface JobPhoto {
  url: string;
  label: string;
  stage: 'CHECK_IN' | 'DIAGNOSTIC' | 'COMPLETED';
  uploadedAt: string;
}

interface VendorWorkOrder {
  id: string;
  title: string;
  type: string;
  description?: string | null;
  status: string;
  vendorStatus?: string | null;
  companyName: string;
  companyPhone?: string | null;
  companyEmail?: string | null;
  scheduledDate?: string | null;
  completedDate?: string | null;
  cost?: number | null;
  vendorQuotedCost?: number | null;
  quoteItems?: QuoteItem[] | null;
  quoteStatus?: string | null;
  quoteRevisionNote?: string | null;
  photos?: JobPhoto[] | null;
  vendorInvoiceRef?: string | null;
  invoiceFileUrl?: string | null;
  vendorNotes?: string | null;
  settlementMode?: string;
  paymentStatus?: string;
  paymentReference?: string | null;
  walletDebited?: boolean;
  esnServiceFee?: number | null;
  vendorNetPayout?: number | null;
  vehicle?: {
    plateNumber: string;
    make?: string;
    model?: string;
    year?: number;
    region?: string | null;
    currentMileage?: number;
  } | null;
}

interface VendorDashboardData {
  vendor: {
    id: string;
    name: string;
    specialty: string;
    city: string;
    email?: string | null;
    phone?: string | null;
    logoUrl?: string | null;
    bankName?: string | null;
    bankAccountNumber?: string | null;
    bankAccountName?: string | null;
    esnCommissionRate?: number | null;
  };
  summary: {
    totalJobs: number;
    newJobs: number;
    pendingQuoteApproval: number;
    inProgress: number;
    completed: number;
    escrowAmount?: number;
    unpaidAmount: number;
    paidAmount: number;
  };
  jobs: VendorWorkOrder[];
}

const DEFAULT_API_BASE =
  typeof window !== 'undefined' && /^staging-/i.test(window.location.hostname)
    ? 'https://staging-api.energysmartng.com/api/v1'
    : 'https://api.energysmartng.com/api/v1';
const API_BASE = ((import.meta.env['VITE_API_BASE_URL'] as string | undefined) || DEFAULT_API_BASE).replace(/\/$/, '');
const API_ORIGIN = API_BASE.replace(/\/api\/v1$/, '');
const TOKEN_KEY = 'esn_vendor_portal_token';

const VendorPortalPage: React.FC = () => {
  useEffect(() => {
    document.title = 'ESN Vendor Portal';
  }, []);

  const [token, setToken] = useState<string>(() => localStorage.getItem(TOKEN_KEY) || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');

  const [data, setData] = useState<VendorDashboardData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState<'jobs' | 'payouts'>('jobs');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const [activeJob, setActiveJob] = useState<VendorWorkOrder | null>(null);
  const [quoteItems, setQuoteItems] = useState<QuoteItem[]>([{ description: '', category: 'PARTS', qty: 1, unitPrice: 0 }]);
  const [quoteNotes, setQuoteNotes] = useState('');
  const [settlementMode, setSettlementMode] = useState<'DIRECT_CLIENT' | 'ESN_MANAGED'>('DIRECT_CLIENT');
  const [photoStage, setPhotoStage] = useState<'CHECK_IN' | 'DIAGNOSTIC' | 'COMPLETED'>('DIAGNOSTIC');
  const [photoLabel, setPhotoLabel] = useState('');
  const [finalCost, setFinalCost] = useState('');
  const [invoiceRef, setInvoiceRef] = useState('');
  const [invoiceFileDataUrl, setInvoiceFileDataUrl] = useState('');
  const [actionBusy, setActionBusy] = useState(false);
  const [actionMsg, setActionMsg] = useState('');
  const [bankForm, setBankForm] = useState({ bankName: '', bankAccountNumber: '', bankAccountName: '' });
  const [bankSaving, setBankSaving] = useState(false);
  const [bankMsg, setBankMsg] = useState('');

  const loadDashboard = async (tok: string) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`${API_BASE}/vendor/dashboard`, {
        headers: { Authorization: `Bearer ${tok}` },
      });
      if (res.status === 401) {
        localStorage.removeItem(TOKEN_KEY);
        setToken('');
        return;
      }
      const json = await res.json();
      if (!res.ok) throw new Error(json?.message || 'Failed to load vendor dashboard.');
      setData(json);
      setBankForm({
        bankName: json?.vendor?.bankName || '',
        bankAccountNumber: json?.vendor?.bankAccountNumber || '',
        bankAccountName: json?.vendor?.bankAccountName || '',
      });
    } catch (err: any) {
      setError(err?.message || 'Could not reach FleetOS Vendor Portal API.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (token) {
      loadDashboard(token);
    }
  }, [token]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    setLoginLoading(true);
    try {
      const res = await fetch(`${API_BASE}/vendor/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim(), password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.access_token) {
        throw new Error(json?.message || 'Invalid vendor portal credentials.');
      }
      localStorage.setItem(TOKEN_KEY, json.access_token);
      setToken(json.access_token);
      setPassword('');
    } catch (err: any) {
      setLoginError(err?.message || 'Login failed.');
    } finally {
      setLoginLoading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem(TOKEN_KEY);
    setToken('');
    setData(null);
    setActiveJob(null);
  };

  const openJob = (job: VendorWorkOrder) => {
    setActiveJob(job);
    setQuoteItems(
      Array.isArray(job.quoteItems) && job.quoteItems.length > 0
        ? job.quoteItems
        : [{ description: '', category: 'PARTS', qty: 1, unitPrice: 0 }],
    );
    setQuoteNotes(job.vendorNotes || '');
    setSettlementMode(job.settlementMode === 'ESN_MANAGED' ? 'ESN_MANAGED' : 'DIRECT_CLIENT');
    setFinalCost(String(job.cost ?? job.vendorQuotedCost ?? ''));
    setInvoiceRef(job.vendorInvoiceRef || '');
    setInvoiceFileDataUrl('');
    setActionMsg('');
  };

  const refreshAndReselect = async (jobId: string) => {
    const res = await fetch(`${API_BASE}/vendor/dashboard`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const json: VendorDashboardData = await res.json();
      setData(json);
      const updated = json.jobs.find((j) => j.id === jobId) || null;
      if (updated) setActiveJob(updated);
    }
  };

  const handleSubmitQuote = async () => {
    if (!activeJob) return;
    setActionBusy(true);
    setActionMsg('');
    try {
      const res = await fetch(`${API_BASE}/vendor/jobs/${activeJob.id}/quote`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ quoteItems, notes: quoteNotes, settlementMode }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.message || 'Quote submission failed.');
      await refreshAndReselect(activeJob.id);
      setActionMsg('Itemized quote submitted for client approval.');
    } catch (err: any) {
      setActionMsg(err?.message || 'Quote submission failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleUploadPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeJob) return;
    const reader = new FileReader();
    reader.onload = async () => {
      setActionBusy(true);
      try {
        const res = await fetch(`${API_BASE}/vendor/jobs/${activeJob.id}/photos`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileDataUrl: String(reader.result || ''),
            label: photoLabel.trim() || file.name,
            stage: photoStage,
          }),
        });
        if (!res.ok) throw new Error('Photo upload failed.');
        setPhotoLabel('');
        await refreshAndReselect(activeJob.id);
        setActionMsg('Inspection photo uploaded.');
      } catch (err: any) {
        setActionMsg(err?.message || 'Photo upload failed.');
      } finally {
        setActionBusy(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const [activityTitle, setActivityTitle] = useState('');
  const [activityPart, setActivityPart] = useState('');
  const [activityCost, setActivityCost] = useState('');
  const [activityDetails, setActivityDetails] = useState('');

  const handleLogActivity = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeJob || !activityTitle.trim()) return;
    setActionBusy(true);
    setActionMsg('');
    try {
      const res = await fetch(`${API_BASE}/vendor/jobs/${activeJob.id}/activity`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: activityTitle.trim(),
          partChanged: activityPart.trim() || undefined,
          cost: activityCost ? Number(activityCost) : undefined,
          details: activityDetails.trim() || undefined,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.message || 'Failed to log activity.');
      setActivityTitle('');
      setActivityPart('');
      setActivityCost('');
      setActivityDetails('');
      await refreshAndReselect(activeJob.id);
      setActionMsg('Repair activity logged and visible to the client.');
    } catch (err: any) {
      setActionMsg(err?.message || 'Failed to log activity.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleStatusAction = async (action: 'ACCEPT' | 'START' | 'READY_FOR_PICKUP' | 'COMPLETE' | 'DECLINE') => {
    if (!activeJob) return;
    setActionBusy(true);
    setActionMsg('');
    try {
      const payload: Record<string, any> = { action, notes: quoteNotes };
      if (action === 'COMPLETE') {
        if (finalCost) payload['finalCost'] = Number(finalCost);
        if (invoiceRef.trim()) payload['invoiceRef'] = invoiceRef.trim();
        if (invoiceFileDataUrl) payload['invoiceFileDataUrl'] = invoiceFileDataUrl;
      }
      const res = await fetch(`${API_BASE}/vendor/jobs/${activeJob.id}/status`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.message || 'Status update failed.');
      await refreshAndReselect(activeJob.id);
      setActionMsg(`Work order marked as ${action.replace(/_/g, ' ')}.`);
    } catch (err: any) {
      setActionMsg(err?.message || 'Status update failed.');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSaveBankDetails = async (e: React.FormEvent) => {
    e.preventDefault();
    setBankSaving(true);
    setBankMsg('');
    try {
      const res = await fetch(`${API_BASE}/vendor/bank-details`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(bankForm),
      });
      if (!res.ok) throw new Error('Could not save bank details.');
      setBankMsg('Settlement bank account saved.');
      await loadDashboard(token);
    } catch (err: any) {
      setBankMsg(err?.message || 'Save failed.');
    } finally {
      setBankSaving(false);
    }
  };

  const filteredJobs = useMemo(() => {
    const list = data?.jobs || [];
    if (statusFilter === 'ALL') return list;
    return list.filter((j) => j.status === statusFilter);
  }, [data, statusFilter]);

  const quoteTotal = useMemo(
    () => quoteItems.reduce((sum, it) => sum + Number(it.qty || 0) * Number(it.unitPrice || 0), 0),
    [quoteItems],
  );

  // ── Split-Screen Login ────────────────────────────────────────────────────
  if (!token) {
    return (
      <div className="min-h-screen flex flex-col lg:flex-row bg-white">
        {/* Left Brand / Value Showcase Panel */}
        <div
          className="relative lg:w-1/2 bg-[#0b0e14] text-white flex flex-col justify-between gap-10 p-8 sm:p-12 lg:p-16 overflow-hidden"
          style={{
            backgroundImage:
              'radial-gradient(640px 480px at 12% 8%, rgba(234, 88, 12, 0.22), transparent 62%), radial-gradient(560px 460px at 90% 92%, rgba(226, 181, 80, 0.16), transparent 60%)',
          }}
        >
          {/* Top Brand Lockup */}
          <div className="relative z-10 flex items-center gap-3.5">
            <img
              src={esnLogo}
              alt="Energy Smart Nigeria"
              className="h-11 w-auto rounded-lg bg-white p-1.5 shadow-md object-contain"
            />
            <div>
              <div className="text-sm font-bold tracking-tight text-white">Energy Smart Nigeria</div>
              <div className="text-xs text-amber-300 font-medium tracking-wide uppercase">
                FleetOS Partner Network
              </div>
            </div>
          </div>

          {/* Center Pitch & Pillars */}
          <div className="relative z-10 my-6 lg:my-auto py-4 max-w-lg">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-white/10 text-amber-300 border border-white/15 mb-5">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              Verified Maintenance Service Provider Portal
            </span>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-white">
              Manage Corporate Fleet Repairs &amp; Settlements in One Place.
            </h1>
            <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed">
              Receive dispatched work orders from Nigeria&apos;s leading corporate fleets, submit transparent itemized quotes, upload bay inspection photos, and track payouts effortlessly.
            </p>

            <div className="mt-8 space-y-4">
              <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                <div className="w-9 h-9 rounded-lg bg-orange-500/20 border border-orange-400/30 text-orange-300 flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">Digital Job Cards &amp; Itemized Quoting</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Build transparent Parts &amp; Labor quotes and get 1-click approval from client fleet managers.
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                <div className="w-9 h-9 rounded-lg bg-amber-500/20 border border-amber-400/30 text-amber-300 flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z" />
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M15 13a3 3 0 11-6 0 3 3 0 016 0z" />
                  </svg>
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">Inspection Photos &amp; Odometer Proof</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Attach check-in, diagnostic, and completed-repair photos directly from your workshop bay.
                  </div>
                </div>
              </div>

              <div className="flex items-start gap-3.5 p-3.5 rounded-xl bg-white/[0.04] border border-white/10">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M17 9V7a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2m2 4h10a2 2 0 002-2v-6a2 2 0 00-2-2H9a2 2 0 00-2 2v6a2 2 0 002 2zm7-5a2 2 0 11-4 0 2 2 0 014 0z" />
                  </svg>
                </div>
                <div>
                  <div className="text-sm font-semibold text-white">Fast Hybrid Payout Tracking</div>
                  <div className="text-xs text-slate-400 mt-0.5">
                    Real-time invoice status across both Direct Client and ESN Managed corporate settlements.
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Bottom Trust Footer */}
          <div className="relative z-10 pt-6 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>ESN Certified Workshop Network</span>
            <span>Lagos • Abuja • Port Harcourt • Nationwide</span>
          </div>
        </div>

        {/* Right Glassmorphism Sign-In Form Panel */}
        <div
          className="relative lg:w-1/2 flex items-start justify-center p-6 pt-6 sm:p-10 sm:pt-8 lg:px-16 lg:pt-10 overflow-hidden bg-slate-100"
          style={{
            backgroundImage:
              'radial-gradient(520px 420px at 18% 12%, rgba(234, 88, 12, 0.16), transparent 60%), radial-gradient(480px 400px at 88% 82%, rgba(226, 181, 80, 0.22), transparent 62%), linear-gradient(145deg, #f8fafc 0%, #eef2f7 55%, #f1f5f9 100%)',
          }}
        >
          <div
            className="relative z-10 w-full max-w-md rounded-3xl p-8 sm:p-10 backdrop-blur-2xl border border-white/75"
            style={{
              background:
                'linear-gradient(145deg, rgba(255, 255, 255, 0.78) 0%, rgba(255, 255, 255, 0.56) 100%)',
              boxShadow:
                '0 28px 64px -24px rgba(15, 23, 42, 0.18), inset 0 1px 0 rgba(255, 255, 255, 0.92)',
            }}
          >
            <div className="mb-7">
              <h2 className="text-2xl font-bold text-gray-900">Sign in to your account</h2>
              <p className="text-sm text-gray-600 mt-1.5">
                Enter the credentials provisioned by Energy Smart Nigeria.
              </p>
            </div>

            {loginError && (
              <div className="mb-5 p-3.5 rounded-xl bg-red-500/10 backdrop-blur-md border border-red-300/60 text-xs font-medium text-red-700">
                {loginError}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-5">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">
                  Workshop Email Address
                </label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="fleet@workshop.com"
                  className="w-full px-4 py-3 text-sm text-gray-900 bg-white/65 backdrop-blur-md border border-white/90 shadow-inner rounded-xl focus:outline-none focus:bg-white/90 focus:ring-2 focus:ring-orange-500/50 focus:border-orange-400 transition"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-semibold text-gray-700">Password</label>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-4 py-3 pr-11 text-sm text-gray-900 bg-white/65 backdrop-blur-md border border-white/90 shadow-inner rounded-xl focus:outline-none focus:bg-white/90 focus:ring-2 focus:ring-orange-500/50 focus:border-orange-400 transition"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-800 p-1"
                  >
                    {showPassword ? (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21" />
                      </svg>
                    ) : (
                      <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loginLoading}
                className="w-full py-3.5 rounded-xl text-white text-sm font-semibold backdrop-blur-xl border border-white/35 disabled:opacity-60 transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
                style={{
                  background:
                    'linear-gradient(135deg, rgba(234, 88, 12, 0.88) 0%, rgba(220, 38, 38, 0.84) 100%)',
                  boxShadow:
                    '0 14px 32px -10px rgba(234, 88, 12, 0.58), inset 0 1px 0 rgba(255, 255, 255, 0.45)',
                }}
              >
                {loginLoading ? 'Signing In...' : 'Sign In to Partner Portal'}
              </button>
            </form>

            <div className="mt-7 pt-6 border-t border-slate-200/70 text-center">
              <p className="text-xs text-gray-600">
                Not yet a verified ESN maintenance partner?{' '}
                <a
                  href="mailto:support@energysmartng.com?subject=ESN%20Maintenance%20Partner%20Portal%20Access"
                  className="font-semibold text-orange-600 hover:text-orange-700"
                >
                  Contact ESN Operations
                </a>
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const summary = data?.summary;
  const vendorLogoSrc = data?.vendor?.logoUrl
    ? data.vendor.logoUrl.startsWith('http') || data.vendor.logoUrl.startsWith('data:')
      ? data.vendor.logoUrl
      : `${API_ORIGIN}${data.vendor.logoUrl.startsWith('/') ? '' : '/'}${data.vendor.logoUrl}`
    : esnLogo;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Top Bar */}
      <header className="bg-slate-900 text-white px-6 py-3.5 flex items-center justify-between gap-4 border-b border-slate-800">
        <div className="flex items-center gap-3.5 min-w-0">
          <img
            src={vendorLogoSrc}
            alt={data?.vendor?.name || 'Workshop Logo'}
            onError={(e) => {
              (e.currentTarget as HTMLImageElement).src = esnLogo;
            }}
            className="h-10 w-auto max-w-[160px] object-contain rounded-lg bg-white p-1 shadow-sm shrink-0"
          />
          <div className="min-w-0">
            <div className="text-[11px] text-orange-400 font-semibold uppercase tracking-wider truncate">
              FleetOS Maintenance Partner Portal
            </div>
            <div className="text-base sm:text-lg font-bold truncate">{data?.vendor?.name || 'Loading Workshop...'}</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => loadDashboard(token)}
            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold"
          >
            Refresh
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-xs font-semibold"
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {error && <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">{error}</div>}

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <div className="text-xs text-gray-500 font-medium uppercase">New Requests</div>
            <div className="mt-1.5 text-2xl font-bold text-gray-900">{summary?.newJobs ?? 0}</div>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <div className="text-xs text-gray-500 font-medium uppercase">Vehicles In Bay</div>
            <div className="mt-1.5 text-2xl font-bold text-blue-600">{summary?.inProgress ?? 0}</div>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <div className="text-xs text-gray-500 font-medium uppercase">Funded in ESN Escrow</div>
            <div className="mt-1.5 text-2xl font-bold text-indigo-600">₦{(summary?.escrowAmount ?? 0).toLocaleString()}</div>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <div className="text-xs text-gray-500 font-medium uppercase">Ready for Payout</div>
            <div className="mt-1.5 text-2xl font-bold text-orange-600">₦{(summary?.unpaidAmount ?? 0).toLocaleString()}</div>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <div className="text-xs text-gray-500 font-medium uppercase">Total Settled</div>
            <div className="mt-1.5 text-2xl font-bold text-emerald-700">₦{(summary?.paidAmount ?? 0).toLocaleString()}</div>
          </div>
        </div>

        {/* Tabs */}
        <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setTab('jobs')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'jobs' ? 'bg-orange-600 text-white' : 'bg-gray-100 text-gray-700'}`}
            >
              Work Order Queue ({data?.jobs?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setTab('payouts')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold ${tab === 'payouts' ? 'bg-orange-600 text-white' : 'bg-gray-100 text-gray-700'}`}
            >
              Invoices &amp; Payouts
            </button>
          </div>
          {tab === 'jobs' && (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending / Dispatched</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
            </select>
          )}
        </div>

        {/* Jobs Table */}
        {tab === 'jobs' && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-10 text-center text-sm text-gray-500">Loading dispatched work orders...</div>
            ) : filteredJobs.length === 0 ? (
              <div className="p-10 text-center text-sm text-gray-500">No work orders assigned yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Vehicle &amp; Client</th>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Work Order</th>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Quote Status</th>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Job Status</th>
                      <th className="px-5 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredJobs.map((j) => (
                      <tr key={j.id} className="hover:bg-gray-50">
                        <td className="px-5 py-3.5">
                          <div className="text-sm font-bold text-gray-900">{j.vehicle?.plateNumber || 'Vehicle'}</div>
                          <div className="text-xs text-gray-500">{j.companyName} {j.vehicle?.region ? `• ${j.vehicle.region}` : ''}</div>
                        </td>
                        <td className="px-5 py-3.5">
                          <div className="text-sm font-semibold text-gray-800">{j.title}</div>
                          <div className="text-xs text-gray-500">{j.type}</div>
                        </td>
                        <td className="px-5 py-3.5">
                          {j.vendorQuotedCost ? (
                            <div>
                              <div className="text-sm font-semibold text-gray-900">₦{Number(j.vendorQuotedCost).toLocaleString()}</div>
                              <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                j.quoteStatus === 'APPROVED' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                j.quoteStatus === 'REVISION_REQUESTED' ? 'bg-red-50 text-red-700 border border-red-200' :
                                'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}>
                                {j.quoteStatus || 'QUOTED'}
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs text-gray-400">No quote yet</span>
                          )}
                        </td>
                        <td className="px-5 py-3.5">
                          <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                            {j.vendorStatus || j.status}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => openJob(j)}
                            className="px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700"
                          >
                            Open Job Card
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* Payouts & Settlement Bank Account Tab */}
        {tab === 'payouts' && (
          <div className="space-y-6">
            <form onSubmit={handleSaveBankDetails} className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div>
                  <h3 className="text-sm font-bold text-gray-900">Workshop Settlement Bank Account</h3>
                  <p className="text-xs text-gray-500">ESN Finance disburses ESN-Managed Maintenance Escrow payouts to this account.</p>
                </div>
                {bankMsg && <span className="text-xs font-semibold text-emerald-700">{bankMsg}</span>}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Bank Name</label>
                  <input
                    type="text"
                    required
                    value={bankForm.bankName}
                    onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })}
                    placeholder="e.g. GTBank, Zenith, Access"
                    className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Account Number (NUBAN)</label>
                  <input
                    type="text"
                    required
                    value={bankForm.bankAccountNumber}
                    onChange={(e) => setBankForm({ ...bankForm, bankAccountNumber: e.target.value })}
                    placeholder="10-digit account number"
                    className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Account Name</label>
                  <input
                    type="text"
                    required
                    value={bankForm.bankAccountName}
                    onChange={(e) => setBankForm({ ...bankForm, bankAccountName: e.target.value })}
                    placeholder="Registered business account name"
                    className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={bankSaving}
                  className="px-4 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 disabled:opacity-60"
                >
                  {bankSaving ? 'Saving...' : 'Save Bank Details'}
                </button>
              </div>
            </form>

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Invoice / Vehicle</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Client</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Settlement Mode</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Net Payout</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Payment Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(data?.jobs || []).filter((j) => j.status === 'COMPLETED' || j.walletDebited || j.vendorInvoiceRef).map((j) => (
                    <tr key={j.id}>
                      <td className="px-5 py-3.5">
                        <div className="text-sm font-bold text-gray-900">{j.vendorInvoiceRef || 'Pending Ref'}</div>
                        <div className="text-xs text-gray-500">{j.vehicle?.plateNumber} — {j.title}</div>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-gray-700">{j.companyName}</td>
                      <td className="px-5 py-3.5 text-xs font-semibold text-gray-700">
                        {j.settlementMode === 'ESN_MANAGED' ? 'ESN Managed Wallet' : 'Direct Client'}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="text-sm font-bold text-gray-900">₦{Number(j.vendorNetPayout || j.cost || j.vendorQuotedCost || 0).toLocaleString()}</div>
                        {j.esnServiceFee ? <div className="text-[11px] text-gray-500">ESN Fee: ₦{Number(j.esnServiceFee).toLocaleString()}</div> : null}
                      </td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          j.paymentStatus === 'PAID'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : j.paymentStatus === 'ESCROW_FUNDED'
                            ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}>
                          {j.paymentStatus || 'UNPAID'}{j.paymentReference ? ` (${j.paymentReference})` : ''}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          </div>
        )}
      </main>

      {/* Job Card Detail, Quote Builder & Photos Modal */}
      {activeJob && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-gray-200 w-full max-w-3xl max-h-[92vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between sticky top-0 bg-white z-10">
              <div>
                <h2 className="text-lg font-bold text-gray-900">
                  {activeJob.vehicle?.plateNumber} — {activeJob.title}
                </h2>
                <p className="text-xs text-gray-500">{activeJob.companyName} • Status: {activeJob.vendorStatus || activeJob.status}</p>
              </div>
              <button type="button" onClick={() => setActiveJob(null)} className="text-gray-400 hover:text-gray-700 text-2xl font-bold px-2">×</button>
            </div>

            <div className="p-6 space-y-6">
              {actionMsg && (
                <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800">{actionMsg}</div>
              )}
              {activeJob.quoteRevisionNote && (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  <strong>Client Revision Request:</strong> {activeJob.quoteRevisionNote}
                </div>
              )}

              {/* 1. Itemized Quote Builder */}
              <div className="p-4 rounded-xl border border-gray-200 bg-gray-50 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-gray-900">1. Itemized Quote (Parts &amp; Labor)</h3>
                  <span className="text-sm font-bold text-orange-700">Total: ₦{quoteTotal.toLocaleString()}</span>
                </div>
                {quoteItems.map((it, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                    <input
                      type="text"
                      value={it.description}
                      onChange={(e) => {
                        const next = [...quoteItems];
                        next[idx] = { ...it, description: e.target.value };
                        setQuoteItems(next);
                      }}
                      placeholder="Part or labor description"
                      className="col-span-5 px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
                    />
                    <select
                      value={it.category}
                      onChange={(e) => {
                        const next = [...quoteItems];
                        next[idx] = { ...it, category: e.target.value as 'PARTS' | 'LABOR' };
                        setQuoteItems(next);
                      }}
                      className="col-span-2 px-2 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
                    >
                      <option value="PARTS">Parts</option>
                      <option value="LABOR">Labor</option>
                    </select>
                    <input
                      type="number"
                      min={1}
                      value={it.qty}
                      onChange={(e) => {
                        const next = [...quoteItems];
                        next[idx] = { ...it, qty: Number(e.target.value || 1) };
                        setQuoteItems(next);
                      }}
                      className="col-span-2 px-2 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
                    />
                    <input
                      type="number"
                      min={0}
                      value={it.unitPrice}
                      onChange={(e) => {
                        const next = [...quoteItems];
                        next[idx] = { ...it, unitPrice: Number(e.target.value || 0) };
                        setQuoteItems(next);
                      }}
                      placeholder="Unit ₦"
                      className="col-span-2 px-2 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => setQuoteItems(quoteItems.filter((_, i) => i !== idx))}
                      className="col-span-1 text-red-500 text-xs font-bold"
                    >
                      ×
                    </button>
                  </div>
                ))}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setQuoteItems([...quoteItems, { description: '', category: 'PARTS', qty: 1, unitPrice: 0 }])}
                    className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-semibold text-gray-700"
                  >
                    + Add Line Item
                  </button>
                  <div className="flex items-center gap-2">
                    <select
                      value={settlementMode}
                      onChange={(e) => setSettlementMode(e.target.value as 'DIRECT_CLIENT' | 'ESN_MANAGED')}
                      className="px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
                    >
                      <option value="DIRECT_CLIENT">Direct Client Settlement</option>
                      <option value="ESN_MANAGED">ESN Managed Settlement</option>
                    </select>
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={handleSubmitQuote}
                      className="px-4 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 disabled:opacity-60"
                    >
                      Submit Quote for Approval
                    </button>
                  </div>
                </div>
              </div>

              {/* 2. Inspection & Before/After Photos */}
              <div className="p-4 rounded-xl border border-gray-200 space-y-3">
                <h3 className="text-sm font-bold text-gray-900">2. Inspection &amp; Odometer Photos</h3>
                <div className="flex flex-wrap gap-2 items-center">
                  <select
                    value={photoStage}
                    onChange={(e) => setPhotoStage(e.target.value as 'CHECK_IN' | 'DIAGNOSTIC' | 'COMPLETED')}
                    className="px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg bg-white"
                  >
                    <option value="CHECK_IN">Check-In / Odometer</option>
                    <option value="DIAGNOSTIC">Worn Part / Diagnostic</option>
                    <option value="COMPLETED">Replaced Part / Completed</option>
                  </select>
                  <input
                    type="text"
                    value={photoLabel}
                    onChange={(e) => setPhotoLabel(e.target.value)}
                    placeholder="Photo caption (e.g. Front Brake Pads)"
                    className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs border border-gray-300 rounded-lg"
                  />
                  <label className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-semibold cursor-pointer">
                    Upload Photo
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleUploadPhoto} />
                  </label>
                </div>
                {Array.isArray(activeJob.photos) && activeJob.photos.length > 0 && (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-2">
                    {activeJob.photos.map((p, idx) => (
                      <a key={idx} href={`${API_ORIGIN}${p.url}`} target="_blank" rel="noopener noreferrer" className="block border border-gray-200 rounded-lg overflow-hidden">
                        <img src={`${API_ORIGIN}${p.url}`} alt={p.label} className="w-full h-24 object-cover" />
                        <div className="p-1.5 text-[11px] text-gray-700 truncate">{p.stage}: {p.label}</div>
                      </a>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Log Repair Activity / Part Changed (Visible to Client) */}
              <form onSubmit={handleLogActivity} className="p-4 rounded-xl border border-gray-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-gray-900">3. Log Repair Activity / Item Changed</h3>
                  <span className="text-[11px] text-gray-500">Shown live to the client</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    value={activityTitle}
                    onChange={(e) => setActivityTitle(e.target.value)}
                    placeholder="Activity (e.g. Replaced brake pads)"
                    className="px-3 py-2 text-xs border border-gray-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={activityPart}
                    onChange={(e) => setActivityPart(e.target.value)}
                    placeholder="Part / Item Changed (optional)"
                    className="px-3 py-2 text-xs border border-gray-300 rounded-lg"
                  />
                  <input
                    type="number"
                    value={activityCost}
                    onChange={(e) => setActivityCost(e.target.value)}
                    placeholder="Cost ₦ (optional)"
                    className="px-3 py-2 text-xs border border-gray-300 rounded-lg"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={activityDetails}
                    onChange={(e) => setActivityDetails(e.target.value)}
                    placeholder="Additional technician notes (optional)"
                    className="flex-1 px-3 py-2 text-xs border border-gray-300 rounded-lg"
                  />
                  <button
                    type="submit"
                    disabled={actionBusy || !activityTitle.trim()}
                    className="px-3.5 py-2 rounded-lg bg-orange-600 text-white text-xs font-semibold hover:bg-orange-700 disabled:opacity-50 shrink-0"
                  >
                    + Log Activity
                  </button>
                </div>
                {Array.isArray((activeJob as any).activityLog) && (activeJob as any).activityLog.length > 0 && (
                  <div className="pt-2 border-t border-gray-100 space-y-1.5 max-h-40 overflow-y-auto">
                    {((activeJob as any).activityLog as any[]).slice().reverse().map((act: any) => (
                      <div key={act.id} className="text-xs bg-gray-50 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-semibold text-gray-900">{act.title}</span>
                          {act.details && <span className="text-gray-600"> — {act.details}</span>}
                          <div className="text-[10px] text-gray-400">{new Date(act.timestamp).toLocaleString()}</div>
                        </div>
                        {act.amount != null && Number(act.amount) > 0 && (
                          <span className="font-bold text-emerald-700 shrink-0">₦{Number(act.amount).toLocaleString()}</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </form>

              {/* 4. Progress & Completion */}
              <div className="p-4 rounded-xl border border-gray-200 space-y-3">
                <h3 className="text-sm font-bold text-gray-900">4. Job Progress &amp; Invoice Completion</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    type="number"
                    value={finalCost}
                    onChange={(e) => setFinalCost(e.target.value)}
                    placeholder="Final Invoice Amount (₦)"
                    className="px-3 py-2 text-xs border border-gray-300 rounded-lg"
                  />
                  <input
                    type="text"
                    value={invoiceRef}
                    onChange={(e) => setInvoiceRef(e.target.value)}
                    placeholder="Invoice Reference # (e.g. INV-2026-0091)"
                    className="px-3 py-2 text-xs border border-gray-300 rounded-lg"
                  />
                </div>
                <textarea
                  rows={2}
                  value={quoteNotes}
                  onChange={(e) => setQuoteNotes(e.target.value)}
                  placeholder="Mechanic notes / handover remarks..."
                  className="w-full px-3 py-2 text-xs border border-gray-300 rounded-lg"
                />
                <div className="flex flex-wrap gap-2">
                  {(!activeJob.vendorStatus || activeJob.vendorStatus === 'DISPATCHED' || activeJob.vendorStatus === 'DECLINED') && (
                    <button type="button" disabled={actionBusy} onClick={() => handleStatusAction('ACCEPT')} className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">
                      Accept Job
                    </button>
                  )}
                  <button type="button" disabled={actionBusy} onClick={() => handleStatusAction('START')} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700">
                    Start Repair
                  </button>
                  <button type="button" disabled={actionBusy} onClick={() => handleStatusAction('READY_FOR_PICKUP')} className="px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700">
                    Ready for Pickup
                  </button>
                  <button type="button" disabled={actionBusy} onClick={() => handleStatusAction('COMPLETE')} className="px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800">
                    Mark Completed &amp; Submit Invoice
                  </button>
                  <button type="button" disabled={actionBusy} onClick={() => handleStatusAction('DECLINE')} className="px-3.5 py-2 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50">
                    Reject Job
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default VendorPortalPage;
