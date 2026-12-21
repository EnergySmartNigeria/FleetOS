import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import type { WorkOrder } from '@/services/vehicleService';
import { downloadWorkOrderPdf } from '@/utils/workOrderExport';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  workOrder: WorkOrder | null;
}

interface ActivityEntry {
  id: string;
  timestamp: string;
  actor: string;
  actorRole: 'VENDOR' | 'CLIENT' | 'SYSTEM';
  type: string;
  title: string;
  details?: string | undefined;
  amount?: number | null | undefined;
}

const API_ORIGIN = (import.meta.env['VITE_API_URL'] || '').replace(/\/api\/v1\/?$/, '');

const resolveAssetUrl = (url?: string | null) => {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) return url;
  return `${API_ORIGIN}${url.startsWith('/') ? '' : '/'}${url}`;
};

const formatNaira = (val?: number | string | null) => {
  const n = Number(val || 0);
  return `₦${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
};

const WorkOrderDetailsModal: React.FC<Props> = ({ isOpen, onClose, workOrder }) => {
  if (!isOpen || !workOrder) return null;

  const wo: any = workOrder;
  const quoteItems: Array<{ description: string; category: string; qty: number; unitPrice: number }> =
    Array.isArray(wo.quoteItems) ? wo.quoteItems : [];
  const photos: Array<{ url: string; label: string; stage: string; uploadedAt?: string }> =
    Array.isArray(wo.photos) ? wo.photos : [];
  const rawActivityLog: ActivityEntry[] = Array.isArray(wo.activityLog) ? wo.activityLog : [];

  const quoteTotal = quoteItems.reduce(
    (sum, item) => sum + Number(item.qty || 1) * Number(item.unitPrice || 0),
    0,
  );
  const quotedCost = wo.vendorQuotedCost != null ? Number(wo.vendorQuotedCost) : quoteTotal > 0 ? quoteTotal : null;
  const finalCost = wo.cost != null ? Number(wo.cost) : null;

  // Build unified chronological timeline (explicit activityLog + fallback derived milestones for older work orders)
  const timeline: ActivityEntry[] = [...rawActivityLog];
  const hasType = (t: string) => timeline.some((e) => e.type === t);

  if (wo.createdAt && !hasType('CREATED')) {
    timeline.push({
      id: 'sys-created',
      timestamp: wo.createdAt,
      actor: 'Fleet Manager',
      actorRole: 'CLIENT',
      type: 'CREATED',
      title: 'Work order created',
      details: wo.title || undefined,
    });
  }
  if (wo.vendorDispatchedAt && !hasType('DISPATCHED')) {
    timeline.push({
      id: 'sys-dispatched',
      timestamp: wo.vendorDispatchedAt,
      actor: 'FleetOS',
      actorRole: 'SYSTEM',
      type: 'DISPATCHED',
      title: `Assigned to ${wo.serviceCenter || 'Maintenance Workshop'}`,
      details: wo.vendorPhone || wo.vendorEmail || undefined,
    });
  }
  if (wo.quoteApprovedAt && !hasType('QUOTE_APPROVED')) {
    timeline.push({
      id: 'sys-quote-approved',
      timestamp: wo.quoteApprovedAt,
      actor: wo.quoteApprovedBy || 'Client Approver',
      actorRole: 'CLIENT',
      type: 'QUOTE_APPROVED',
      title: `Quote approved (${wo.settlementMode === 'ESN_MANAGED' ? 'ESN Managed Escrow' : 'Direct Client Pay'})`,
      amount: quotedCost,
    });
  }
  if (wo.completedDate && !hasType('JOB_COMPLETED')) {
    timeline.push({
      id: 'sys-completed',
      timestamp: wo.completedDate,
      actor: wo.serviceCenter || 'Workshop',
      actorRole: 'VENDOR',
      type: 'JOB_COMPLETED',
      title: 'Work order marked completed',
      details: wo.vendorInvoiceRef ? `Invoice Ref: ${wo.vendorInvoiceRef}` : wo.vendorNotes || undefined,
      amount: finalCost ?? quotedCost,
    });
  }
  if (wo.paidAt && !hasType('PAID')) {
    timeline.push({
      id: 'sys-paid',
      timestamp: wo.paidAt,
      actor: 'ESN Finance',
      actorRole: 'SYSTEM',
      type: 'PAID',
      title: 'Workshop payout settled',
      details: wo.paymentReference ? `Ref: ${wo.paymentReference}` : undefined,
      amount: finalCost ?? quotedCost,
    });
  }

  timeline.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());

  const partsTotal = quoteItems
    .filter((i) => String(i.category || 'PARTS').toUpperCase() === 'PARTS')
    .reduce((s, i) => s + Number(i.qty || 1) * Number(i.unitPrice || 0), 0);
  const laborTotal = quoteItems
    .filter((i) => String(i.category || '').toUpperCase() === 'LABOR')
    .reduce((s, i) => s + Number(i.qty || 1) * Number(i.unitPrice || 0), 0);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/50 backdrop-blur-sm"
        />
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          className="relative w-full max-w-3xl bg-white rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between bg-gray-50/70">
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h2 className="text-lg font-bold text-gray-900">{workOrder.title}</h2>
                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-gray-200/80 text-gray-700">
                  #{workOrder.id.substring(0, 8).toUpperCase()}
                </span>
                <span
                  className={`px-2.5 py-0.5 text-[11px] font-bold rounded-full uppercase ${
                    workOrder.status === 'COMPLETED'
                      ? 'bg-emerald-100 text-emerald-700'
                      : workOrder.status === 'IN_PROGRESS'
                        ? 'bg-blue-100 text-blue-700'
                        : workOrder.status === 'CANCELLED'
                          ? 'bg-red-100 text-red-700'
                          : 'bg-orange-100 text-orange-700'
                  }`}
                >
                  {workOrder.status.replace('_', ' ')}
                </span>
              </div>
              <p className="text-xs text-gray-500 mt-0.5">
                {wo.vehicle?.plateNumber ? `${wo.vehicle.plateNumber} • ` : ''}
                {workOrder.type} • Workshop: <strong>{workOrder.serviceCenter || 'Unassigned'}</strong>
                {wo.vendorStatus ? ` • Vendor Stage: ${String(wo.vendorStatus).replace(/_/g, ' ')}` : ''}
              </p>
            </div>
            <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-200/70 text-gray-500">
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Body */}
          <div className="p-6 overflow-y-auto custom-scrollbar space-y-6">
            {/* Cost & Settlement Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Quoted Cost</p>
                <p className="text-lg font-bold text-gray-900 mt-0.5">
                  {quotedCost != null ? formatNaira(quotedCost) : 'Pending'}
                </p>
                {wo.quoteStatus && (
                  <p className="text-[11px] text-gray-500 mt-0.5 capitalize">
                    {String(wo.quoteStatus).replace(/_/g, ' ').toLowerCase()}
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Final / Billed Cost</p>
                <p className="text-lg font-bold text-emerald-700 mt-0.5">
                  {finalCost != null ? formatNaira(finalCost) : quotedCost != null ? formatNaira(quotedCost) : '—'}
                </p>
                {wo.vendorInvoiceRef && (
                  <p className="text-[11px] font-mono text-gray-500 mt-0.5 truncate" title={wo.vendorInvoiceRef}>
                    Inv: {wo.vendorInvoiceRef}
                  </p>
                )}
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Items Changed</p>
                <p className="text-lg font-bold text-gray-900 mt-0.5">{quoteItems.length}</p>
                <p className="text-[11px] text-gray-500 mt-0.5">
                  {photos.length} photo{photos.length === 1 ? '' : 's'} attached
                </p>
              </div>
              <div className="rounded-xl border border-gray-200 bg-gray-50/70 p-3.5">
                <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Settlement</p>
                <p className="text-sm font-bold text-gray-900 mt-1">
                  {wo.settlementMode === 'ESN_MANAGED' ? 'ESN Wallet Escrow' : 'Direct Client'}
                </p>
                <p className="text-[11px] font-semibold text-indigo-600 mt-0.5">
                  {wo.paymentStatus || (wo.walletDebited ? 'ESCROW_FUNDED' : 'UNPAID')}
                </p>
              </div>
            </div>

            {/* Description & Vendor Notes */}
            {(workOrder.description || wo.vendorNotes || wo.invoiceFileUrl) && (
              <div className="rounded-xl border border-gray-200 p-4 space-y-2.5 bg-white">
                {workOrder.description && (
                  <div>
                    <p className="text-[11px] font-bold text-gray-400 uppercase tracking-wider">Work Scope / Description</p>
                    <p className="text-sm text-gray-700 mt-0.5 whitespace-pre-wrap">{workOrder.description}</p>
                  </div>
                )}
                {wo.vendorNotes && (
                  <div className="pt-2 border-t border-gray-100">
                    <p className="text-[11px] font-bold text-orange-500 uppercase tracking-wider">Latest Workshop Mechanic Notes</p>
                    <p className="text-sm text-gray-800 mt-0.5 whitespace-pre-wrap">{wo.vendorNotes}</p>
                  </div>
                )}
                {wo.invoiceFileUrl && (
                  <div className="pt-2 border-t border-gray-100">
                    <a
                      href={resolveAssetUrl(wo.invoiceFileUrl)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-600 hover:text-orange-700"
                    >
                      View Uploaded Workshop Invoice ↗
                    </a>
                  </div>
                )}
              </div>
            )}

            {/* Items Changed / Parts & Labor Breakdown */}
            <div>
              <div className="flex items-center justify-between mb-2.5">
                <h3 className="text-sm font-bold text-gray-900">Items Changed &amp; Cost Breakdown</h3>
                {quoteItems.length > 0 && (
                  <span className="text-xs text-gray-500">
                    Parts: <strong>{formatNaira(partsTotal)}</strong> • Labor: <strong>{formatNaira(laborTotal)}</strong>
                  </span>
                )}
              </div>
              {quoteItems.length === 0 ? (
                <div className="rounded-xl border border-dashed border-gray-200 p-5 text-center text-xs text-gray-500">
                  No itemized parts or labor have been submitted by the workshop yet.
                </div>
              ) : (
                <div className="rounded-xl border border-gray-200 overflow-hidden">
                  <table className="w-full text-xs">
                    <thead className="bg-gray-50 text-left text-[11px] uppercase text-gray-500 border-b border-gray-200">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Category</th>
                        <th className="px-4 py-2.5 font-semibold">Item / Part Changed</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Qty</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Unit Cost</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Line Total</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {quoteItems.map((item, idx) => {
                        const lineTotal = Number(item.qty || 1) * Number(item.unitPrice || 0);
                        return (
                          <tr key={idx} className="hover:bg-gray-50/70">
                            <td className="px-4 py-2.5">
                              <span
                                className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  String(item.category).toUpperCase() === 'LABOR'
                                    ? 'bg-blue-50 text-blue-700'
                                    : 'bg-orange-50 text-orange-700'
                                }`}
                              >
                                {item.category || 'PARTS'}
                              </span>
                            </td>
                            <td className="px-4 py-2.5 font-medium text-gray-900">{item.description}</td>
                            <td className="px-4 py-2.5 text-right text-gray-700">{item.qty}</td>
                            <td className="px-4 py-2.5 text-right text-gray-700">{formatNaira(item.unitPrice)}</td>
                            <td className="px-4 py-2.5 text-right font-semibold text-gray-900">{formatNaira(lineTotal)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                    <tfoot className="bg-gray-50 border-t border-gray-200">
                      <tr>
                        <td colSpan={4} className="px-4 py-2.5 text-right font-bold text-gray-700">
                          Total Itemized Cost
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-gray-900 text-sm">
                          {formatNaira(quoteTotal)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </div>

            {/* Inspection & Completion Photos */}
            {photos.length > 0 && (
              <div>
                <h3 className="text-sm font-bold text-gray-900 mb-2.5">
                  Workshop Inspection &amp; Completion Photos ({photos.length})
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {photos.map((photo, idx) => (
                    <a
                      key={idx}
                      href={resolveAssetUrl(photo.url)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group rounded-xl border border-gray-200 overflow-hidden bg-gray-50 hover:border-orange-300 transition-colors"
                    >
                      <div className="aspect-[4/3] bg-gray-100 overflow-hidden">
                        <img
                          src={resolveAssetUrl(photo.url)}
                          alt={photo.label || 'Workshop photo'}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                        />
                      </div>
                      <div className="p-2.5">
                        <span className="inline-block text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-gray-200 text-gray-700">
                          {String(photo.stage || 'DIAGNOSTIC').replace('_', ' ')}
                        </span>
                        <p className="text-xs font-medium text-gray-800 mt-1 truncate">{photo.label || 'Inspection Photo'}</p>
                      </div>
                    </a>
                  ))}
                </div>
              </div>
            )}

            {/* Complete Chronological Vendor Activity Log */}
            <div>
              <h3 className="text-sm font-bold text-gray-900 mb-3">
                Workshop Activity Timeline ({timeline.length})
              </h3>
              {timeline.length === 0 ? (
                <div className="rounded-xl border border-dashed border-gray-200 p-5 text-center text-xs text-gray-500">
                  No workshop activity logged yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {timeline.map((act) => (
                    <div
                      key={act.id}
                      className="rounded-xl border border-gray-200 bg-white p-3.5 flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <span
                          className={`mt-0.5 shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            act.actorRole === 'VENDOR'
                              ? 'bg-orange-100 text-orange-700'
                              : act.actorRole === 'CLIENT'
                                ? 'bg-blue-100 text-blue-700'
                                : 'bg-gray-100 text-gray-700'
                          }`}
                        >
                          {act.actorRole === 'VENDOR' ? 'Workshop' : act.actorRole === 'CLIENT' ? 'Client' : 'System'}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-gray-900">{act.title}</div>
                          {act.details && (
                            <div className="text-xs text-gray-600 mt-0.5 whitespace-pre-wrap">{act.details}</div>
                          )}
                          <div className="text-[11px] text-gray-400 mt-1">
                            {act.actor} • {new Date(act.timestamp).toLocaleString()}
                          </div>
                        </div>
                      </div>
                      {act.amount != null && Number(act.amount) > 0 && (
                        <span className="shrink-0 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg">
                          {formatNaira(act.amount)}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Footer */}
          <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 flex items-center justify-between gap-3">
            <span className="text-xs text-gray-500">
              Created {new Date(workOrder.createdAt).toLocaleDateString()}
            </span>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => downloadWorkOrderPdf(workOrder, wo.vehicle?.plateNumber)}
                className="inline-flex items-center gap-1.5 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold rounded-xl transition-colors"
              >
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Download PDF
              </button>
              <button
                onClick={onClose}
                className="px-6 py-2 bg-white border border-gray-200 text-gray-700 text-sm font-bold rounded-xl hover:bg-gray-100 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default WorkOrderDetailsModal;
