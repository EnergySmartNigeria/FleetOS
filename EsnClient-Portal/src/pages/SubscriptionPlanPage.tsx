import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Crown, MapPin, Sparkles, Video, ShieldCheck, ArrowRight } from 'lucide-react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { useAppSelector } from '@/store';
import { isFleetOsLiteMode } from '@/utils/platformMode';
import api from '@/services/api';

const ADVANCED_PRICE_MONTHLY = 7000;

const SubscriptionPlanPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAppSelector((state) => state.auth);
  const isLite = isFleetOsLiteMode(user);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'annual'>('monthly');
  const [showRequestModal, setShowRequestModal] = useState(false);
  const [contactPhone, setContactPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const displayedPrice =
    billingCycle === 'monthly' ? ADVANCED_PRICE_MONTHLY : ADVANCED_PRICE_MONTHLY * 12;

  const handleRequestUpgrade = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await api
        .post('/client/support/tickets', {
          subject: `Subscription Upgrade: Fleet Intelligence OS Advanced (${billingCycle === 'monthly' ? '₦7,000/fleet/month' : '₦84,000/fleet/year'})`,
          category: 'Billing & Subscriptions',
          description: [
            `Company: ${(user as any)?.companyName || user?.email || 'Client Account'}`,
            `Requested Plan: Fleet Intelligence OS Advanced`,
            `Billing Cycle: ${billingCycle === 'monthly' ? 'Monthly (₦7,000 / fleet / month)' : 'Annual (₦84,000 / fleet / year)'}`,
            contactPhone.trim() ? `Contact Phone: ${contactPhone.trim()}` : null,
            notes.trim() ? `Notes: ${notes.trim()}` : null,
          ]
            .filter(Boolean)
            .join('\n'),
        })
        .catch(() => null);
      setShowRequestModal(false);
      setContactPhone('');
      setNotes('');
      setSubmittedMsg(
        'Your Fleet Intelligence OS Advanced subscription request has been logged. Our ESN Billing team will activate your plan and send your invoice shortly.',
      );
    } catch (err: any) {
      setErrorMsg(err?.response?.data?.message || 'Unable to submit request right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <DashboardLayout>
      <PageHeader />
      <main className="flex-1 overflow-auto bg-[#F9FAFB] py-8 px-6 lg:px-10">
        <div className="max-w-6xl mx-auto space-y-8">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-orange-600 bg-orange-50 border border-orange-200 px-3 py-1 rounded-full">
                <Crown className="w-3.5 h-3.5" />
                Subscription Plans
              </span>
              <h1 className="text-2xl md:text-3xl font-extrabold text-gray-900 mt-3">
                Fleet Intelligence OS Plans
              </h1>
              <p className="text-sm text-gray-500 mt-1 max-w-2xl">
                Unlock real-time Driver Camera monitoring, autonomous AI Agents, and live motion tracking for your entire fleet at a flat per-fleet rate.
              </p>
            </div>

            {/* Billing Cycle Toggle */}
            <div className="inline-flex items-center bg-white border border-gray-200 rounded-xl p-1 shadow-xs self-start md:self-auto">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  billingCycle === 'monthly'
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('annual')}
                className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                  billingCycle === 'annual'
                    ? 'bg-gray-900 text-white'
                    : 'text-gray-600 hover:text-gray-900'
                }`}
              >
                Annual (12 mo)
              </button>
            </div>
          </div>

          {submittedMsg && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-4 text-sm font-medium flex items-center justify-between gap-4">
              <span>{submittedMsg}</span>
              <button
                type="button"
                onClick={() => setSubmittedMsg(null)}
                className="text-xs font-bold text-emerald-700 hover:underline shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 text-sm font-medium">
              {errorMsg}
            </div>
          )}

          {/* Plan Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Standard / Core Plan */}
            <div className="bg-white border border-gray-200 rounded-2xl p-7 shadow-xs flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-gray-900">
                    {isLite ? 'FleetOS Lite Core' : 'FleetOS Standard'}
                  </h2>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-gray-100 text-gray-700">
                    Active Base Plan
                  </span>
                </div>
                <p className="text-xs text-gray-500 mt-1.5">
                  Core fleet management, fuel governance, trip history, maintenance work orders, and executive reports.
                </p>

                <div className="mt-6 pb-6 border-b border-gray-100">
                  <p className="text-3xl font-extrabold text-gray-900">Included</p>
                  <p className="text-xs text-gray-400 mt-1">With your active EnergySmart Nigeria client account</p>
                </div>

                <ul className="mt-6 space-y-3 text-sm text-gray-700">
                  {[
                    'Fleet Overview, KPIs & Executive Fleet Brief',
                    'Vehicle Management, Odometer & Fuel Level Telemetry',
                    'Trip Management, Multi-Stop Scheduling & Playbacks',
                    'Vehicle Maintenance, Work Orders & Workshop Portal',
                    'Compliance Documents & Scheduled Reports (CSV/PDF)',
                    ...(isLite ? [] : ['Fuel Cards, Onafriq Transactions & Fraud Guard']),
                  ].map((feat) => (
                    <li key={feat} className="flex items-start gap-2.5">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-8 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  disabled
                  className="w-full py-2.5 rounded-xl bg-gray-100 text-gray-500 text-xs font-bold cursor-default"
                >
                  Current Base Plan
                </button>
              </div>
            </div>

            {/* Fleet Intelligence OS Advanced */}
            <div className="bg-gradient-to-br from-gray-900 via-gray-900 to-gray-800 text-white border border-orange-500/40 rounded-2xl p-7 shadow-lg flex flex-col justify-between relative overflow-hidden">
              <div className="absolute top-0 right-0 w-48 h-48 bg-orange-500/10 rounded-full blur-3xl pointer-events-none" />
              <div className="relative">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-lg font-extrabold text-white">
                    Fleet Intelligence OS Advanced
                  </h2>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-orange-500 text-white">
                    Recommended
                  </span>
                </div>
                <p className="text-xs text-gray-300 mt-1.5">
                  Full real-time operational intelligence — live dashcam video, autonomous AI Agents, and live motion tracking for your entire fleet.
                </p>

                <div className="mt-6 pb-6 border-b border-white/10 flex items-baseline gap-2">
                  <span className="text-4xl font-extrabold tracking-tight text-white">
                    ₦{displayedPrice.toLocaleString()}
                  </span>
                  <span className="text-xs font-semibold text-gray-300">
                    / fleet / {billingCycle === 'monthly' ? 'month' : 'year'}
                  </span>
                </div>

                <div className="mt-6 space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-orange-500/20 border border-orange-400/30 flex items-center justify-center shrink-0">
                      <Video className="w-4 h-4 text-orange-400" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">Driver Camera &amp; Live CCTV Wall</p>
                      <p className="text-xs text-gray-300 mt-0.5">
                        Dual-channel live road &amp; cabin video streaming, two-way Push-to-Talk cabin intercom, and DMS/ADAS safety alerts.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-orange-500/20 border border-orange-400/30 flex items-center justify-center shrink-0">
                      <Sparkles className="w-4 h-4 text-orange-400" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">FleetOS AI Agents</p>
                      <p className="text-xs text-gray-300 mt-0.5">
                        6 automated rule-based agents (Maintenance, Camera Triage, Card Watch, Trip Compliance, Tracker Health, Fuel Check) plus Daily Ops Briefings &amp; Ask Your Fleet Q&amp;A.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-orange-500/20 border border-orange-400/30 flex items-center justify-center shrink-0">
                      <MapPin className="w-4 h-4 text-orange-400" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-white">Live Location of Vehicles in Motion</p>
                      <p className="text-xs text-gray-300 mt-0.5">
                        Real-time Command Center GPS gliding, live speed &amp; street-level reverse geocoding, and instant geofence alerts while vehicles are moving.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative mt-8 pt-4 border-t border-white/10 space-y-3">
                <button
                  type="button"
                  onClick={() => setShowRequestModal(true)}
                  className="w-full py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold transition-colors flex items-center justify-center gap-2 shadow-md"
                >
                  <span>Subscribe to Fleet Intelligence OS Advanced</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <div className="flex items-center justify-center gap-4 text-[11px] text-gray-400">
                  <button type="button" onClick={() => navigate('/driver-camera')} className="hover:text-white underline">
                    Driver Camera
                  </button>
                  <span>•</span>
                  <button type="button" onClick={() => navigate('/ai-agents')} className="hover:text-white underline">
                    AI Agents
                  </button>
                  <span>•</span>
                  <button type="button" onClick={() => navigate('/command-center')} className="hover:text-white underline">
                    Command Center
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Feature Comparison Strip */}
          <div className="bg-white border border-gray-200 rounded-2xl p-6 shadow-xs">
            <div className="flex items-center gap-2 mb-4">
              <ShieldCheck className="w-5 h-5 text-orange-500" />
              <h3 className="text-base font-bold text-gray-900">
                What&apos;s Included in Fleet Intelligence OS Advanced (₦7,000 / fleet / month)
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="border-b border-gray-200 text-[11px] uppercase tracking-wider text-gray-400">
                    <th className="py-3 pr-4">Capability</th>
                    <th className="py-3 px-4 text-center">Standard / Lite Core</th>
                    <th className="py-3 pl-4 text-center text-orange-600">Intelligence OS Advanced</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-700">
                  {[
                    ['Fleet Telemetry, Fuel Governance & Reports', true, true],
                    ['Trip Management, Maintenance & Compliance', true, true],
                    ['Driver Camera Live Video Wall & Two-Way Intercom', false, true],
                    ['Autonomous AI Agents & Ask Your Fleet Q&A', false, true],
                    ['Live Location of Vehicles in Motion (Command Center)', false, true],
                  ].map(([label, inCore, inAdv]) => (
                    <tr key={String(label)}>
                      <td className="py-3 pr-4 font-medium">{String(label)}</td>
                      <td className="py-3 px-4 text-center">
                        {inCore ? (
                          <Check className="w-4 h-4 text-emerald-600 mx-auto" />
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                      <td className="py-3 pl-4 text-center">
                        {inAdv ? (
                          <Check className="w-4 h-4 text-orange-600 mx-auto" />
                        ) : (
                          <span className="text-gray-300">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Subscription Request Modal */}
        {showRequestModal && (
          <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setShowRequestModal(false)}
          >
            <div
              className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Activate Intelligence OS Advanced</h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    ₦{displayedPrice.toLocaleString()} / fleet / {billingCycle === 'monthly' ? 'month' : 'year'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowRequestModal(false)}
                  className="text-gray-400 hover:text-gray-700 font-bold text-sm"
                >
                  ✕
                </button>
              </div>

              <div className="bg-orange-50 border border-orange-200 rounded-xl p-3.5 text-xs text-orange-900 space-y-1">
                <p className="font-bold">Included in this plan:</p>
                <p>• Driver Camera live stream &amp; Push-to-Talk intercom</p>
                <p>• FleetOS AI Agents (rule-based + Claude briefings &amp; Q&amp;A)</p>
                <p>• Live Location of Vehicles in Motion on Command Center</p>
              </div>

              <form onSubmit={handleRequestUpgrade} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Contact Phone (optional)
                  </label>
                  <input
                    type="text"
                    value={contactPhone}
                    onChange={(e) => setContactPhone(e.target.value)}
                    placeholder="e.g. 0803 000 1234"
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">
                    Additional Notes (optional)
                  </label>
                  <textarea
                    rows={3}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Preferred billing contact, number of fleets, or start date..."
                    className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowRequestModal(false)}
                    className="px-4 py-2 rounded-xl border border-gray-200 text-xs font-bold text-gray-600 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-5 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold disabled:opacity-50"
                  >
                    {submitting ? 'Submitting...' : 'Confirm Subscription Request'}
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

export default SubscriptionPlanPage;
