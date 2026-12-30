import React, { useEffect, useState, useCallback } from 'react';
import { Camera, Fuel, Wrench, RefreshCw, Sparkles, CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';
import {
  getMultimodalPipelineFeed,
  runDashcamAutoSweep,
} from '@/services/aiAgentsService';

const MultimodalVisionPanel: React.FC = () => {
  const [feed, setFeed] = useState<any[]>([]);
  const [stats, setStats] = useState({
    total: 0,
    verified_count: 0,
    fraud_count: 0,
    dashcam_count: 0,
    work_orders_count: 0,
    dataset_feeds_count: 0,
  });
  const [loading, setLoading] = useState(true);
  const [sweeping, setSweeping] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const data = await getMultimodalPipelineFeed();
      setStats(data.stats);
      setFeed(Array.isArray(data.events) ? data.events : []);
    } catch (err: any) {
      setBanner({ type: 'err', text: err?.response?.data?.message || 'Could not load multimodal pipeline feed.' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const handleDashcamSweep = async () => {
    setSweeping(true);
    setBanner(null);
    try {
      const res = await runDashcamAutoSweep();
      setBanner({
        type: 'ok',
        text: `JC181 auto-sweep complete: inspected ${res.processed} of ${res.candidatesFound} recent dashcam alarm frame(s).`,
      });
      await loadFeed();
    } catch (err: any) {
      setBanner({ type: 'err', text: err?.response?.data?.message || 'Dashcam sweep failed.' });
    } finally {
      setSweeping(false);
    }
  };

  const sourceLabel = (src: string) => {
    if (src === 'DRIVER_REFUEL_SNAP') return 'Driver App · Pump & Receipt';
    if (src === 'JC181_DASHCAM_AUTO') return 'JC181 Dashcam · Auto-Frame';
    return 'Workshop / Driver · Damage & Invoice';
  };

  const verdictColor = (v: string) => {
    if (v === 'AUTO_VERIFIED' || v === 'FALSE_ALARM' || v === 'WORK_ORDER_CREATED') return 'text-emerald-600';
    if (v === 'FRAUD_FLAGGED' || v === 'DUPLICATE_BLOCKED' || v === 'TRUE_SAFETY_RISK') return 'text-red-600';
    return 'text-orange-600';
  };

  return (
    <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="text-[11px] font-bold uppercase tracking-wider text-orange-600">
            Zero-Upload Automated Vision Pipeline
          </div>
          <h2 className="text-lg font-extrabold text-gray-900 mt-0.5">
            Automated Multimodal Source → Destination Pipeline
          </h2>
          <p className="text-xs text-gray-500 mt-0.5 max-w-2xl">
            Photos and dashcam frames flow automatically from source (Driver App, JC181 Dashcams, Vendor Workshops) through Claude Vision directly into Fraud Center, Maintenance Work Orders, Driver Intelligence, and the National Datasets.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleDashcamSweep}
            disabled={sweeping}
            className="px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <Sparkles className="w-3.5 h-3.5" />
            {sweeping ? 'Sweeping JC181 Frames...' : 'Sweep JC181 Alarms Now'}
          </button>
          <button
            type="button"
            onClick={loadFeed}
            disabled={loading}
            className="px-3 py-2 rounded-xl border border-gray-200 bg-white hover:bg-gray-50 text-gray-700 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`p-3 rounded-xl text-xs font-semibold flex items-center justify-between gap-3 border ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {banner.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
            {banner.text}
          </span>
          <button type="button" onClick={() => setBanner(null)} className="font-bold hover:underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Executive Summary / Brief (Plain-English Overview) */}
      <div className="rounded-xl border border-orange-200 bg-orange-50/70 p-4 space-y-1.5">
        <div className="text-[11px] font-extrabold uppercase tracking-wider text-orange-700">
          Executive Brief · What Is Multimodal Vision Analysis?
        </div>
        <p className="text-xs text-gray-800 leading-relaxed">
          <strong>Multimodal Analysis</strong> combines <strong>visual evidence</strong> (filling station pump meters, POS receipts, JC181 road/cabin dashcam frames, and workshop/damage photos) with your <strong>live GPS telemetry and Onafriq card ledger</strong> automatically. Instead of manual uploads or guesswork, FleetOS verifies fuel purchases against the pump, separates real driving risks from false camera alarms, and converts mechanic bills or damage snaps into Maintenance Work Orders — while feeding verified pump prices straight into ESN&apos;s National Datasets.
        </p>
      </div>

      {/* 3 Automated Pipeline Lanes */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl border border-gray-200 bg-gray-50 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-orange-600">
              <Fuel className="w-4 h-4" /> Lane 1 · Refuel Proof
            </span>
            <span className="text-[11px] font-bold text-emerald-600">Auto-Active</span>
          </div>
          <div className="text-xs font-bold text-gray-800 flex items-center gap-1 flex-wrap">
            Driver App Snap <ArrowRight className="w-3 h-3" /> Onafriq Card Check <ArrowRight className="w-3 h-3" /> National Datasets &amp; Fraud
          </div>
          <p className="text-[11px] text-gray-500 leading-relaxed">
            Blocks duplicate photos (SHA-256), verifies litres &amp; ₦/L, auto-feeds verified pump prices to National Datasets, and raises Fraud Center alerts on mismatch.
          </p>
        </div>

        <div className="p-4 rounded-xl border border-gray-200 bg-gray-50 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-orange-600">
              <Camera className="w-4 h-4" /> Lane 2 · JC181 Vision
            </span>
            <span className="text-[11px] font-bold text-emerald-600">Every 30 min</span>
          </div>
          <div className="text-xs font-bold text-gray-800 flex items-center gap-1 flex-wrap">
            JC181 Hardware Alarm <ArrowRight className="w-3 h-3" /> Keyframe Triage <ArrowRight className="w-3 h-3" /> Driver Coaching
          </div>
          <p className="text-[11px] text-gray-500 leading-relaxed">
            Automatically pulls DMS/ADAS &amp; harsh-event keyframes from Tracksolid Pro to separate genuine risks from false alarms and visually verify filling station stops.
          </p>
        </div>

        <div className="p-4 rounded-xl border border-gray-200 bg-gray-50 space-y-2">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-orange-600">
              <Wrench className="w-4 h-4" /> Lane 3 · Maintenance
            </span>
            <span className="text-[11px] font-bold text-emerald-600">Auto-Active</span>
          </div>
          <div className="text-xs font-bold text-gray-800 flex items-center gap-1 flex-wrap">
            Vendor / Damage Snap <ArrowRight className="w-3 h-3" /> OCR &amp; Cost Audit <ArrowRight className="w-3 h-3" /> Work Order
          </div>
          <p className="text-[11px] text-gray-500 leading-relaxed">
            Extracts parts, labour, and severity from mechanic invoices or damage snaps, auto-creates a pending Work Order, and feeds real repair costs to Dataset 5.
          </p>
        </div>
      </div>

      {/* Pipeline KPI Row */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {[
          { label: 'Total Processed', val: stats.total, color: 'text-gray-900' },
          { label: 'Auto-Verified', val: stats.verified_count, color: 'text-emerald-600' },
          { label: 'Fraud / Blocked', val: stats.fraud_count, color: 'text-red-600' },
          { label: 'JC181 Triaged', val: stats.dashcam_count, color: 'text-blue-600' },
          { label: 'Work Orders Created', val: stats.work_orders_count, color: 'text-orange-600' },
          { label: 'Fed to Datasets', val: stats.dataset_feeds_count, color: 'text-purple-600' },
        ].map((k) => (
          <div key={k.label} className="p-3 rounded-xl border border-gray-200 bg-gray-50">
            <div className="text-[11px] text-gray-500 font-semibold">{k.label}</div>
            <div className={`text-xl font-extrabold mt-0.5 ${k.color}`}>{k.val}</div>
          </div>
        ))}
      </div>

      {/* Live Automated Feed Table */}
      <div className="border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 bg-gray-50 border-b border-gray-200 flex items-center justify-between">
          <span className="text-xs font-extrabold text-gray-800 uppercase tracking-wider">
            Live Automated Multimodal Stream
          </span>
          <span className="text-[11px] text-gray-500">
            Zero manual uploads · Automatically synced from Driver App, JC181 &amp; Workshops
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-gray-50 border-b border-gray-200 text-gray-500">
              <tr>
                <th className="px-4 py-2.5">Source Pipeline</th>
                <th className="px-4 py-2.5">Vehicle / Driver</th>
                <th className="px-4 py-2.5">AI Verdict</th>
                <th className="px-4 py-2.5">Destination Action &amp; Summary</th>
                <th className="px-4 py-2.5 text-right">Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-8 text-center text-gray-400">
                    Loading live automated multimodal stream...
                  </td>
                </tr>
              ) : feed.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-gray-500">
                    <p className="font-bold text-gray-800">Pipeline armed and listening</p>
                    <p className="text-xs text-gray-500 mt-1">
                      Events will appear here automatically as drivers snap pump meters/receipts in ESN Driver App, JC181 dashcams trigger alarms, or workshops submit job cards.
                    </p>
                  </td>
                </tr>
              ) : (
                feed.map((ev: any) => (
                  <tr key={ev.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 font-bold text-gray-800 whitespace-nowrap">
                      {sourceLabel(ev.source_type)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold text-gray-900">{ev.vehicle_plate || 'Unlinked'}</div>
                      {ev.driver_name && <div className="text-[11px] text-gray-500">{ev.driver_name}</div>}
                    </td>
                    <td className={`px-4 py-3 font-extrabold whitespace-nowrap ${verdictColor(ev.verdict)}`}>
                      {String(ev.verdict || '').replace(/_/g, ' ')}
                    </td>
                    <td className="px-4 py-3 text-gray-700 max-w-md">
                      <div>{ev.summary}</div>
                      <div className="text-[11px] text-gray-400 mt-0.5 space-x-2">
                        {ev.linked_price_obs_id && <span>• Fed to National Datasets</span>}
                        {ev.linked_fraud_alert_id && <span>• Logged in Fraud Center</span>}
                        {ev.linked_work_order_id && <span>• Work Order Auto-Created</span>}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right text-gray-500 whitespace-nowrap">
                      {ev.created_at ? new Date(ev.created_at).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default MultimodalVisionPanel;
