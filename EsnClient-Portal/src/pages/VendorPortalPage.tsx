import React, { useEffect, useMemo, useState } from 'react';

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
  };
  summary: {
    totalJobs: number;
    newJobs: number;
    pendingQuoteApproval: number;
    inProgress: number;
    completed: number;
    unpaidAmount: number;
    paidAmount: number;
  };
  jobs: VendorWorkOrder[];
}

const API_BASE = ((import.meta.env['VITE_API_BASE_URL'] as string | undefined) || 'https://staging-api.energysmartng.com/api/v1').replace(/\/$/, '');
const API_ORIGIN = API_BASE.replace(/\/api\/v1$/, '');
const TOKEN_KEY = 'esn_vendor_portal_token';

const VendorPortalPage: React.FC = () => {
  const [token, setToken] = useState<string>(() => localStorage.getItem(TOKEN_KEY) || '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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

  const filteredJobs = useMemo(() => {
    const list = data?.jobs || [];
    if (statusFilter === 'ALL') return list;
    return list.filter((j) => j.status === statusFilter);
  }, [data, statusFilter]);

  const quoteTotal = useMemo(
    () => quoteItems.reduce((sum, it) => sum + Number(it.qty || 0) * Number(it.unitPrice || 0), 0),
    [quoteItems],
  );

  // ── Login Screen ──────────────────────────────────────────────────────────
  if (!token) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-gray-200 p-8">
          <div className="mb-6">
            <span className="inline-flex px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-50 text-orange-700 border border-orange-200">
              Energy Smart Nigeria • Partner Workshop Portal
            </span>
            <h1 className="text-2xl font-bold text-gray-900 mt-3">Maintenance Service Provider Sign In</h1>
            <p className="text-sm text-gray-500 mt-1">
              Manage dispatched fleet work orders, submit itemized quotes, upload inspection photos, and track payouts.
            </p>
          </div>
          {loginError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{loginError}</div>
          )}
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Workshop Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="fleet@workshop.com"
                className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your ESN-provisioned password"
                className="w-full px-3.5 py-2.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
            <button
              type="submit"
              disabled={loginLoading}
              className="w-full py-2.5 rounded-lg bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 disabled:opacity-60 transition"
            >
              {loginLoading ? 'Signing In...' : 'Sign In to Vendor Portal'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const summary = data?.summary;

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      {/* Top Bar */}
      <header className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
        <div>
          <div className="text-xs text-orange-400 font-semibold uppercase tracking-wider">FleetOS Maintenance Partner Portal</div>
          <div className="text-lg font-bold">{data?.vendor?.name || 'Loading Workshop...'}</div>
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
            <div className="text-xs text-gray-500 font-medium uppercase">Awaiting Quote Approval</div>
            <div className="mt-1.5 text-2xl font-bold text-amber-600">{summary?.pendingQuoteApproval ?? 0}</div>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <div className="text-xs text-gray-500 font-medium uppercase">Vehicles In Bay</div>
            <div className="mt-1.5 text-2xl font-bold text-blue-600">{summary?.inProgress ?? 0}</div>
          </div>
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm">
            <div className="text-xs text-gray-500 font-medium uppercase">Unpaid Invoices</div>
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

        {/* Payouts Tab */}
        {tab === 'payouts' && (
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-gray-200">
                <thead className="bg-gray-50">
                  <tr>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Invoice / Vehicle</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Client</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Settlement Mode</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Amount</th>
                    <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Payment Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(data?.jobs || []).filter((j) => j.status === 'COMPLETED' || j.vendorInvoiceRef).map((j) => (
                    <tr key={j.id}>
                      <td className="px-5 py-3.5">
                        <div className="text-sm font-bold text-gray-900">{j.vendorInvoiceRef || 'Pending Ref'}</div>
                        <div className="text-xs text-gray-500">{j.vehicle?.plateNumber} — {j.title}</div>
                      </td>
                      <td className="px-5 py-3.5 text-sm text-gray-700">{j.companyName}</td>
                      <td className="px-5 py-3.5 text-xs font-semibold text-gray-700">
                        {j.settlementMode === 'ESN_MANAGED' ? 'ESN Managed Wallet' : 'Direct Client'}
                      </td>
                      <td className="px-5 py-3.5 text-sm font-bold text-gray-900">₦{Number(j.cost || j.vendorQuotedCost || 0).toLocaleString()}</td>
                      <td className="px-5 py-3.5">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                          j.paymentStatus === 'PAID'
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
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

              {/* 3. Progress & Completion */}
              <div className="p-4 rounded-xl border border-gray-200 space-y-3">
                <h3 className="text-sm font-bold text-gray-900">3. Job Progress &amp; Invoice Completion</h3>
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
                  <button type="button" disabled={actionBusy} onClick={() => handleStatusAction('START')} className="px-3.5 py-2 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700">
                    Start Repair
                  </button>
                  <button type="button" disabled={actionBusy} onClick={() => handleStatusAction('READY_FOR_PICKUP')} className="px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700">
                    Ready for Pickup
                  </button>
                  <button type="button" disabled={actionBusy} onClick={() => handleStatusAction('COMPLETE')} className="px-3.5 py-2 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700">
                    Mark Completed &amp; Submit Invoice
                  </button>
                  <button type="button" disabled={actionBusy} onClick={() => handleStatusAction('DECLINE')} className="px-3.5 py-2 rounded-lg border border-red-200 text-red-600 text-xs font-semibold hover:bg-red-50">
                    Decline Job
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
