import type { WorkOrder } from '@/services/vehicleService';

const esc = (val: unknown): string =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const fmtNaira = (val?: number | string | null): string => {
  const n = Number(val || 0);
  return `₦${n.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
};

/**
 * Opens a clean, print-ready Work Order document (Save as PDF / Print)
 * containing full scope, vehicle, workshop, cost/quote items, and mechanic notes.
 */
export function downloadWorkOrderPdf(order: WorkOrder, vehiclePlate?: string) {
  const wo: any = order;
  const code = `WO-${order.id.substring(0, 8).toUpperCase()}`;
  const plate = vehiclePlate || wo.vehicle?.plateNumber || wo.vehiclePlate || 'N/A';
  const quoteItems: Array<{ description: string; category?: string; qty?: number; unitPrice?: number }> =
    Array.isArray(wo.quoteItems) ? wo.quoteItems : [];
  const quoteTotal = quoteItems.reduce(
    (sum, item) => sum + Number(item.qty || 1) * Number(item.unitPrice || 0),
    0,
  );
  const quotedCost = wo.vendorQuotedCost != null ? Number(wo.vendorQuotedCost) : quoteTotal > 0 ? quoteTotal : null;
  const finalCost = wo.cost != null ? Number(wo.cost) : quotedCost;

  const itemsHtml =
    quoteItems.length > 0
      ? `
        <h3>Parts &amp; Labor Breakdown</h3>
        <table>
          <thead>
            <tr>
              <th>Description</th>
              <th>Category</th>
              <th class="num">Qty</th>
              <th class="num">Unit Price</th>
              <th class="num">Total</th>
            </tr>
          </thead>
          <tbody>
            ${quoteItems
              .map((it) => {
                const qty = Number(it.qty || 1);
                const unit = Number(it.unitPrice || 0);
                return `<tr>
                  <td>${esc(it.description)}</td>
                  <td>${esc(it.category || 'PARTS')}</td>
                  <td class="num">${qty}</td>
                  <td class="num">${fmtNaira(unit)}</td>
                  <td class="num">${fmtNaira(qty * unit)}</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>
      `
      : '';

  const html = `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(code)} — ${esc(order.title)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #111827; margin: 0; padding: 32px; background: #fff; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #F97316; padding-bottom: 16px; margin-bottom: 24px; }
    .brand { font-size: 20px; font-weight: 800; color: #111827; }
    .brand span { color: #F97316; }
    .meta { text-align: right; font-size: 12px; color: #6B7280; }
    .badge { display: inline-block; padding: 3px 10px; border-radius: 999px; font-size: 11px; font-weight: 700; background: #FFF7ED; color: #C2410C; border: 1px solid #FED7AA; }
    h1 { font-size: 20px; margin: 0 0 6px; }
    h3 { font-size: 13px; text-transform: uppercase; letter-spacing: 0.05em; color: #6B7280; margin: 22px 0 8px; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
    .card { border: 1px solid #E5E7EB; border-radius: 10px; padding: 12px; background: #F9FAFB; }
    .card .lbl { font-size: 10px; text-transform: uppercase; font-weight: 700; color: #6B7280; }
    .card .val { font-size: 14px; font-weight: 700; color: #111827; margin-top: 4px; }
    .box { border: 1px solid #E5E7EB; border-radius: 10px; padding: 14px; font-size: 13px; line-height: 1.5; white-space: pre-wrap; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #E5E7EB; padding: 8px 10px; text-align: left; }
    th { background: #F9FAFB; font-size: 11px; text-transform: uppercase; color: #6B7280; }
    .num { text-align: right; font-variant-numeric: tabular-nums; }
    .footer { margin-top: 32px; padding-top: 12px; border-top: 1px solid #E5E7EB; font-size: 11px; color: #9CA3AF; display: flex; justify-content: space-between; }
    @media print { body { padding: 12px; } }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">EnergySmart <span>FleetOS</span></div>
      <div style="font-size:12px;color:#6B7280;margin-top:2px;">Maintenance Work Order Document</div>
    </div>
    <div class="meta">
      <div style="font-size:15px;font-weight:800;color:#111827;">${esc(code)}</div>
      <div style="margin-top:4px;"><span class="badge">${esc(String(order.status || '').replace(/_/g, ' '))}</span></div>
      <div style="margin-top:4px;">Generated: ${esc(new Date().toLocaleString())}</div>
    </div>
  </div>

  <h1>${esc(order.title)}</h1>
  <div style="font-size:12px;color:#6B7280;margin-bottom:18px;">
    Type: <strong>${esc(order.type)}</strong>
    ${wo.vendorInvoiceRef ? ` &bull; Invoice Ref: <strong>${esc(wo.vendorInvoiceRef)}</strong>` : ''}
    ${wo.odometer ? ` &bull; Odometer: <strong>${Number(wo.odometer).toLocaleString()} km</strong>` : ''}
  </div>

  <div class="grid">
    <div class="card"><div class="lbl">Vehicle Plate</div><div class="val">${esc(plate)}</div></div>
    <div class="card"><div class="lbl">Service Center</div><div class="val">${esc(order.serviceCenter || 'Internal Workshop')}</div></div>
    <div class="card"><div class="lbl">Scheduled / Completed</div><div class="val">${esc(order.completedDate ? new Date(order.completedDate).toLocaleDateString() : order.scheduledDate ? new Date(order.scheduledDate).toLocaleDateString() : '—')}</div></div>
    <div class="card"><div class="lbl">Cost</div><div class="val">${finalCost != null ? fmtNaira(finalCost) : 'Pending'}</div></div>
  </div>

  ${order.description ? `<h3>Work Scope / Description</h3><div class="box">${esc(order.description)}</div>` : ''}
  ${wo.vendorNotes ? `<h3>Workshop Mechanic Notes</h3><div class="box">${esc(wo.vendorNotes)}</div>` : ''}
  ${itemsHtml}

  <div class="footer">
    <span>FleetOS Maintenance &amp; Workshop Management</span>
    <span>Work Order ${esc(code)}</span>
  </div>
  <script>window.onload = function(){ setTimeout(function(){ window.print(); }, 250); };</script>
</body>
</html>`;

  const win = window.open('', '_blank', 'width=900,height=720');
  if (!win) {
    alert('Please allow pop-ups in your browser to download the Work Order PDF.');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
}

/**
 * Exports a list of work orders as a downloadable CSV file.
 */
export function exportWorkOrdersCsv(orders: WorkOrder[], fleetVehicles: Array<{ id: string; plateNumber?: string }>) {
  const plateById = new Map(fleetVehicles.map((v) => [v.id, v.plateNumber || '']));
  const headers = [
    'Work Order Code',
    'Title',
    'Vehicle Plate',
    'Type',
    'Status',
    'Service Center',
    'Cost (NGN)',
    'Created Date',
    'Scheduled Date',
    'Completed Date',
    'Description',
  ];
  const rows = orders.map((o: any) => [
    `"WO-${o.id.substring(0, 8).toUpperCase()}"`,
    `"${String(o.title || '').replace(/"/g, '""')}"`,
    `"${plateById.get(o.vehicleId) || o.vehiclePlate || o.vehicle?.plateNumber || 'N/A'}"`,
    `"${o.type || ''}"`,
    `"${o.status || ''}"`,
    `"${String(o.serviceCenter || 'Internal Workshop').replace(/"/g, '""')}"`,
    Number(o.cost ?? o.vendorQuotedCost ?? 0),
    `"${o.createdAt ? new Date(o.createdAt).toLocaleDateString() : ''}"`,
    `"${o.scheduledDate ? new Date(o.scheduledDate).toLocaleDateString() : ''}"`,
    `"${o.completedDate ? new Date(o.completedDate).toLocaleDateString() : ''}"`,
    `"${String(o.description || '').replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`,
  ]);

  const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `fleetos_work_orders_${new Date().toISOString().split('T')[0]}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
