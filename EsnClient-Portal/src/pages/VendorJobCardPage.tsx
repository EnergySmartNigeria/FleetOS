import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';

interface PublicVendorJob {
  id: string;
  title: string;
  type: string;
  description: string | null;
  status: string;
  serviceCenter: string | null;
  scheduledDate: string | null;
  completedDate: string | null;
  cost: number | null;
  odometer: number | null;
  vendorStatus: string;
  vendorQuotedCost: number | null;
  vendorNotes: string | null;
  vendorInvoiceRef: string | null;
  vendorDispatchedAt: string | null;
  vendorRespondedAt: string | null;
  isExpired: boolean;
  expiresAt: string | null;
  isBreakdown?: boolean;
  breakdownCategory?: string | null;
  breakdownLat?: number | null;
  breakdownLng?: number | null;
  breakdownAddress?: string | null;
  googleMapsPickupUrl?: string | null;
  requiresTowing?: boolean;
  towStatus?: string | null;
  dropoffWorkshop?: string | null;
  dropoffAddress?: string | null;
  driverPhone?: string | null;
  towDeliveredAt?: string | null;
  linkedRepairWorkOrderId?: string | null;
  vehicle: {
    plateNumber: string;
    make?: string;
    model?: string;
    year?: number;
    fuelType?: string | null;
  } | null;
  company: {
    name: string;
    logoUrl: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
  } | null;
}

const API_BASE = ((import.meta.env['VITE_API_BASE_URL'] as string | undefined) || 'https://api.energysmartng.com/api/v1').replace(/\/$/, '');
const API_ORIGIN = API_BASE.replace(/\/api\/v1$/, '');

const resolveLogo = (logoUrl: string | null | undefined): string | null => {
  if (!logoUrl) return null;
  if (logoUrl.startsWith('http://') || logoUrl.startsWith('https://') || logoUrl.startsWith('data:')) {
    return logoUrl;
  }
  return `${API_ORIGIN}${logoUrl.startsWith('/') ? '' : '/'}${logoUrl}`;
};

const VendorJobCardPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const [job, setJob] = useState<PublicVendorJob | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeAction, setActiveAction] = useState<'ACCEPT' | 'COMPLETE' | 'DECLINE' | 'TOW_DELIVERED' | null>(null);
  const [quotedCost, setQuotedCost] = useState('');
  const [finalCost, setFinalCost] = useState('');
  const [invoiceRef, setInvoiceRef] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const loadJob = async () => {
    if (!token) {
      setError('Missing job card token.');
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      setError(null);
      const res = await fetch(`${API_BASE}/public/vendor-jobs/${encodeURIComponent(token)}`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.message || 'Job card not found or link expired');
      }
      const data: PublicVendorJob = await res.json();
      setJob(data);
      if (data.vendorQuotedCost != null) setQuotedCost(String(data.vendorQuotedCost));
      if (data.cost != null) setFinalCost(String(data.cost));
      if (data.vendorInvoiceRef) setInvoiceRef(data.vendorInvoiceRef);
      if (data.vendorNotes) setNotes(data.vendorNotes);
    } catch (err: any) {
      setError(err?.message || 'Unable to load job card');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadJob();
  }, [token]);

  const submitAction = async (
    action: 'ACCEPT' | 'START' | 'COMPLETE' | 'DECLINE' | 'TOW_EN_ROUTE' | 'TOW_ARRIVED' | 'TOW_LOADED' | 'TOW_DELIVERED',
    e?: React.FormEvent
  ) => {
    if (e) e.preventDefault();
    if (!token) return;
    try {
      setSubmitting(true);
      setError(null);
      setSuccessMsg(null);
      const body: {
        action: 'ACCEPT' | 'START' | 'COMPLETE' | 'DECLINE' | 'TOW_EN_ROUTE' | 'TOW_ARRIVED' | 'TOW_LOADED' | 'TOW_DELIVERED';
        quotedCost?: number;
        finalCost?: number;
        invoiceRef?: string;
        notes?: string;
      } = { action };
      if (action === 'ACCEPT' && quotedCost.trim()) body.quotedCost = Number(quotedCost);
      if ((action === 'COMPLETE' || action === 'TOW_DELIVERED') && finalCost.trim()) body.finalCost = Number(finalCost);
      if (invoiceRef.trim()) body.invoiceRef = invoiceRef.trim();
      if (notes.trim()) body.notes = notes.trim();

      const res = await fetch(`${API_BASE}/public/vendor-jobs/${encodeURIComponent(token)}/respond`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData?.message || 'Failed to update job card');
      }
      const updated: PublicVendorJob = await res.json();
      setJob(updated);
      setActiveAction(null);

      const labels: Record<string, string> = {
        ACCEPT: 'Work order accepted! The fleet manager has been notified.',
        START: 'Work order marked as In Progress.',
        COMPLETE: 'Work order marked as Completed! The client has been notified.',
        DECLINE: 'Work order declined. The fleet manager has been notified.',
        TOW_EN_ROUTE: 'Status updated: Tow Truck En Route to breakdown.',
        TOW_ARRIVED: 'Status updated: Tow Truck Arrived at vehicle location.',
        TOW_LOADED: 'Status updated: Vehicle Loaded on Tow Truck.',
        TOW_DELIVERED: 'Vehicle Delivered to Workshop! Repair handoff logged & fleet manager notified.',
      };
      setSuccessMsg(labels[action] || 'Updated successfully.');
    } catch (err: any) {
      setError(err?.message || 'Failed to submit update');
    } finally {
      setSubmitting(false);
    }
  };

  const steps = ['DISPATCHED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED'];
  const currentStepIdx = job ? steps.indexOf(job.vendorStatus || 'DISPATCHED') : 0;
  const companyLogo = resolveLogo(job?.company?.logoUrl);

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4">
      <div className="max-w-2xl mx-auto">
        {/* Top Brand Bar */}
        <div className="flex items-center justify-between mb-5">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-orange-600 text-white font-extrabold flex items-center justify-center text-sm shadow-sm">
              ESN
            </div>
            <div>
              <div className="text-sm font-bold text-slate-900">ESN FleetOS</div>
              <div className="text-xs text-slate-500">Digital Maintenance Job Card</div>
            </div>
          </div>
          {job && (
            <span className="text-xs font-semibold px-3 py-1 rounded-full bg-white border border-slate-200 text-slate-700">
              Job #{job.id.slice(0, 8).toUpperCase()}
            </span>
          )}
        </div>

        {loading ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center shadow-sm">
            <div className="w-9 h-9 border-2 border-orange-500 border-t-transparent rounded-full animate-spin mx-auto mb-3" />
            <p className="text-sm text-slate-600">Loading work order details...</p>
          </div>
        ) : error && !job ? (
          <div className="bg-white border border-red-200 rounded-2xl p-8 text-center shadow-sm">
            <div className="w-12 h-12 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto mb-3">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h2 className="text-lg font-bold text-slate-900 mb-1">Job Card Unavailable</h2>
            <p className="text-sm text-slate-600">{error}</p>
          </div>
        ) : job ? (
          <div className="space-y-4">
            {successMsg && (
              <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl text-sm font-medium flex items-center gap-2">
                <svg className="w-5 h-5 text-emerald-600 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <span>{successMsg}</span>
              </div>
            )}

            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm">
                {error}
              </div>
            )}

            {job.isExpired && (
              <div className="bg-amber-50 border border-amber-200 text-amber-800 px-4 py-3 rounded-xl text-sm">
                This magic link has expired. Please contact the fleet manager to re-dispatch this work order.
              </div>
            )}

            {/* Main Card */}
            <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
              {/* Header */}
              <div className="bg-slate-900 text-white p-6">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-orange-500/20 text-orange-300 border border-orange-500/30">
                        {job.type}
                      </span>
                      <span
                        className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                          job.vendorStatus === 'COMPLETED'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : job.vendorStatus === 'DECLINED'
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-sky-500/20 text-sky-300'
                        }`}
                      >
                        {job.vendorStatus.replace('_', ' ')}
                      </span>
                    </div>
                    <h1 className="text-xl font-bold leading-snug">{job.title}</h1>
                    <p className="text-sm text-slate-300 mt-1">
                      Assigned to <span className="font-semibold text-white">{job.serviceCenter || 'Workshop Partner'}</span>
                    </p>
                  </div>
                  {companyLogo && (
                    <img
                      src={companyLogo}
                      alt={job.company?.name || 'Client'}
                      className="w-12 h-12 rounded-xl bg-white object-contain p-1 shrink-0"
                    />
                  )}
                </div>
              </div>

              {/* Status Stepper */}
              {job.vendorStatus !== 'DECLINED' && (
                <div className="px-6 py-4 bg-slate-50 border-b border-slate-200">
                  <div className="grid grid-cols-4 gap-2 text-center">
                    {[
                      { key: 'DISPATCHED', label: 'Dispatched' },
                      { key: 'ACCEPTED', label: 'Accepted' },
                      { key: 'IN_PROGRESS', label: 'In Progress' },
                      { key: 'COMPLETED', label: 'Completed' },
                    ].map((step, idx) => {
                      const done = idx <= currentStepIdx;
                      return (
                        <div key={step.key} className="flex flex-col items-center gap-1">
                          <div
                            className={`w-6 h-6 rounded-full text-xs font-bold flex items-center justify-center ${
                              done ? 'bg-orange-600 text-white' : 'bg-slate-200 text-slate-500'
                            }`}
                          >
                            {done ? '✓' : idx + 1}
                          </div>
                          <span className={`text-[11px] font-semibold ${done ? 'text-slate-900' : 'text-slate-400'}`}>
                            {step.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Details Body */}
              <div className="p-6 space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Vehicle</div>
                    <div className="text-base font-bold text-slate-900">
                      {job.vehicle?.plateNumber || 'Fleet Vehicle'}
                    </div>
                    <div className="text-xs text-slate-600 mt-0.5">
                      {[job.vehicle?.make, job.vehicle?.model, job.vehicle?.year].filter(Boolean).join(' ') || 'Standard Fleet Asset'}
                    </div>
                    {job.odometer != null && (
                      <div className="text-xs text-slate-500 mt-1">
                        Odometer: {Number(job.odometer).toLocaleString()} km
                      </div>
                    )}
                  </div>

                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-4">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Client Company</div>
                    <div className="text-base font-bold text-slate-900">{job.company?.name || 'ESN Fleet Client'}</div>
                    {job.company?.contactPhone && (
                      <div className="text-xs text-slate-600 mt-0.5">{job.company.contactPhone}</div>
                    )}
                    {job.company?.contactEmail && (
                      <div className="text-xs text-slate-500 mt-0.5 break-all">{job.company.contactEmail}</div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pt-1">
                  <div>
                    <div className="text-xs text-slate-500">Scheduled Date</div>
                    <div className="text-sm font-semibold text-slate-900">
                      {job.scheduledDate
                        ? new Date(job.scheduledDate).toLocaleDateString('en-NG', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                          })
                        : 'ASAP'}
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Quoted / Final Cost</div>
                    <div className="text-sm font-semibold text-slate-900">
                      {job.cost || job.vendorQuotedCost
                        ? `₦${Number(job.cost || job.vendorQuotedCost).toLocaleString()}`
                        : 'Pending Quote'}
                    </div>
                  </div>
                  {job.vendorInvoiceRef && (
                    <div>
                      <div className="text-xs text-slate-500">Invoice / Job Ref</div>
                      <div className="text-sm font-semibold text-slate-900">{job.vendorInvoiceRef}</div>
                    </div>
                  )}
                </div>

                {job.isBreakdown && (
                  <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-[11px] font-bold uppercase tracking-wider text-red-700">
                          {job.requiresTowing ? 'Emergency Tow Dispatch' : 'Roadside Breakdown'}
                        </div>
                        <div className="text-sm font-bold text-slate-900 mt-0.5">
                          {job.breakdownAddress ||
                            (job.breakdownLat != null
                              ? `GPS: ${job.breakdownLat.toFixed(5)}, ${job.breakdownLng?.toFixed(5)}`
                              : 'Location provided by fleet manager')}
                        </div>
                      </div>
                      {job.towStatus && (
                        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-red-600 text-white">
                          Tow: {job.towStatus.replace('_', ' ')}
                        </span>
                      )}
                    </div>

                    {job.dropoffWorkshop && (
                      <div className="rounded-lg bg-white border border-red-200/70 px-3 py-2 text-xs text-slate-700">
                        <strong className="text-slate-900">Drop-off Workshop:</strong> {job.dropoffWorkshop}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2">
                      {job.googleMapsPickupUrl && (
                        <a
                          href={job.googleMapsPickupUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold shadow-sm"
                        >
                          Navigate to Breakdown (Google Maps) ↗
                        </a>
                      )}
                      {job.driverPhone && (
                        <a
                          href={`tel:${job.driverPhone}`}
                          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-slate-800 text-xs font-bold"
                        >
                          Call Driver ({job.driverPhone})
                        </a>
                      )}
                    </div>
                  </div>
                )}

                {job.description && (
                  <div className="border-t border-slate-100 pt-4">
                    <div className="text-xs font-semibold text-slate-500 mb-1">Work Scope & Instructions</div>
                    <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">{job.description}</p>
                  </div>
                )}

                {job.vendorNotes && (
                  <div className="bg-orange-50/60 border border-orange-200/70 rounded-xl p-3.5">
                    <div className="text-xs font-semibold text-orange-800 mb-1">Workshop Notes</div>
                    <p className="text-sm text-slate-700">{job.vendorNotes}</p>
                  </div>
                )}

                {/* Action Panel */}
                {!job.isExpired && job.vendorStatus !== 'COMPLETED' && (
                  <div className="border-t border-slate-200 pt-5 space-y-4">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Workshop Actions (No Login Required)
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      {job.requiresTowing ? (
                        <>
                          {(!job.towStatus || job.towStatus === 'REQUESTED' || job.towStatus === 'DISPATCHED') && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => submitAction('TOW_EN_ROUTE')}
                              className="px-4 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 transition-colors disabled:opacity-50"
                            >
                              1. En Route to Vehicle
                            </button>
                          )}
                          {job.towStatus === 'EN_ROUTE' && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => submitAction('TOW_ARRIVED')}
                              className="px-4 py-2.5 rounded-xl bg-amber-600 text-white text-sm font-semibold hover:bg-amber-700 transition-colors disabled:opacity-50"
                            >
                              2. Arrived at Breakdown
                            </button>
                          )}
                          {job.towStatus === 'ARRIVED' && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => submitAction('TOW_LOADED')}
                              className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-semibold hover:bg-blue-700 transition-colors disabled:opacity-50"
                            >
                              3. Vehicle Loaded on Flatbed
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setActiveAction(activeAction === 'TOW_DELIVERED' ? null : 'TOW_DELIVERED')}
                            className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors"
                          >
                            4. Delivered to Workshop
                          </button>
                        </>
                      ) : (
                        <>
                          {(job.vendorStatus === 'DISPATCHED' || job.vendorStatus === 'DECLINED') && (
                            <button
                              type="button"
                              onClick={() => setActiveAction(activeAction === 'ACCEPT' ? null : 'ACCEPT')}
                              className="px-4 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 transition-colors"
                            >
                              Accept &amp; Quote Job
                            </button>
                          )}

                          {(job.vendorStatus === 'DISPATCHED' || job.vendorStatus === 'ACCEPTED') && (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => submitAction('START')}
                              className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors disabled:opacity-50"
                            >
                              Mark In Progress
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setActiveAction(activeAction === 'COMPLETE' ? null : 'COMPLETE')}
                            className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors"
                          >
                            Mark Completed
                          </button>
                        </>
                      )}

                      {job.vendorStatus !== 'DECLINED' && (
                        <button
                          type="button"
                          onClick={() => setActiveAction(activeAction === 'DECLINE' ? null : 'DECLINE')}
                          className="px-4 py-2.5 rounded-xl border border-red-200 bg-white text-red-600 text-sm font-semibold hover:bg-red-50 transition-colors"
                        >
                          Decline
                        </button>
                      )}
                    </div>

                    {/* Accept Form */}
                    {activeAction === 'ACCEPT' && (
                      <form
                        onSubmit={(e) => submitAction('ACCEPT', e)}
                        className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
                      >
                        <div className="text-sm font-bold text-slate-900">Accept Work Order & Submit Quote</div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Estimated Cost (₦) — Optional
                          </label>
                          <input
                            type="number"
                            min="0"
                            step="100"
                            placeholder="e.g. 45000"
                            value={quotedCost}
                            onChange={(e) => setQuotedCost(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Notes / Expected Turnaround
                          </label>
                          <textarea
                            rows={2}
                            placeholder="e.g. Ready to receive vehicle tomorrow at 9 AM. Est. 3 hours."
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveAction(null)}
                            className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={submitting}
                            className="px-4 py-2 text-xs font-semibold text-white bg-orange-600 rounded-lg hover:bg-orange-700 disabled:opacity-50"
                          >
                            {submitting ? 'Submitting...' : 'Confirm Acceptance'}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Complete / Tow Delivered Form */}
                    {(activeAction === 'COMPLETE' || activeAction === 'TOW_DELIVERED') && (
                      <form
                        onSubmit={(e) => submitAction(activeAction === 'TOW_DELIVERED' ? 'TOW_DELIVERED' : 'COMPLETE', e)}
                        className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-4 space-y-3"
                      >
                        <div className="text-sm font-bold text-emerald-950">
                          {activeAction === 'TOW_DELIVERED'
                            ? 'Confirm Tow Delivery to Workshop'
                            : 'Complete Work Order'}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Final Cost (₦)</label>
                            <input
                              type="number"
                              min="0"
                              step="100"
                              placeholder="e.g. 48500"
                              value={finalCost}
                              onChange={(e) => setFinalCost(e.target.value)}
                              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              Invoice / Job Card Ref
                            </label>
                            <input
                              type="text"
                              placeholder="e.g. INV-2026-0412"
                              value={invoiceRef}
                              onChange={(e) => setInvoiceRef(e.target.value)}
                              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            Work Performed / Parts Replaced
                          </label>
                          <textarea
                            rows={2}
                            placeholder="Summary of repairs, parts replaced, and next service recommendation"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveAction(null)}
                            className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={submitting}
                            className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 disabled:opacity-50"
                          >
                            {submitting ? 'Submitting...' : 'Submit Completion'}
                          </button>
                        </div>
                      </form>
                    )}

                    {/* Decline Form */}
                    {activeAction === 'DECLINE' && (
                      <form
                        onSubmit={(e) => submitAction('DECLINE', e)}
                        className="bg-red-50/60 border border-red-200 rounded-xl p-4 space-y-3"
                      >
                        <div className="text-sm font-bold text-red-900">Decline Work Order</div>
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">Reason for declining</label>
                          <textarea
                            rows={2}
                            required
                            placeholder="e.g. Fully booked until next week / parts unavailable"
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm"
                          />
                        </div>
                        <div className="flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveAction(null)}
                            className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-300 rounded-lg"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={submitting}
                            className="px-4 py-2 text-xs font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
                          >
                            {submitting ? 'Submitting...' : 'Confirm Decline'}
                          </button>
                        </div>
                      </form>
                    )}
                  </div>
                )}

                {job.vendorStatus === 'COMPLETED' && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center">
                    <div className="text-sm font-bold text-emerald-900">Job Completed</div>
                    <p className="text-xs text-emerald-700 mt-0.5">
                      Thank you — this work order has been closed and synced to {job.company?.name || 'the client'}'s FleetOS dashboard.
                    </p>
                  </div>
                )}
              </div>
            </div>

            <p className="text-center text-xs text-slate-400">
              Powered by Energy Smart Nigeria (ESN FleetOS) • Secure Single-Job Magic Link
            </p>
          </div>
        ) : null}
      </div>
    </div>
  );
};

export default VendorJobCardPage;
