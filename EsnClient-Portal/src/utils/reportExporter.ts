import html2pdf from 'html2pdf.js';
import type { Report } from '@/services/reportService';
import { exportTransactionReportCsv } from './transactionReportExport';

export type ExportFormat = 'PDF' | 'CSV' | 'EXCEL';

const safeFileBase = (report: Partial<Report>) => {
  const raw = (report.title || report.type || 'fleetos_report')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const stamp = new Date().toISOString().split('T')[0];
  return `${raw || 'fleetos_report'}_${stamp}`;
};

const escapeHtml = (val: any) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const triggerBlobDownload = (blob: Blob, filename: string) => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.visibility = 'hidden';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const exportReportAsCsv = (report: Partial<Report>, data: any) => {
  const isTransaction =
    report.type === 'transaction-history' ||
    report.title?.toLowerCase().includes('transaction');
  if (isTransaction && data?.rows) {
    exportTransactionReportCsv(report as any, data);
    return;
  }

  const rows: any[] = Array.isArray(data?.rows) ? data.rows : [];
  const summaryEntries = data?.summary ? Object.entries(data.summary) : [];
  if (rows.length === 0 && summaryEntries.length === 0) {
    alert('No data available to download.');
    return;
  }

  const lines: string[] = [];
  lines.push(`"${String(report.title || 'FleetOS Report').replace(/"/g, '""')}"`);
  if (report.dateFrom || report.dateTo) {
    lines.push(`"Period","${report.dateFrom || ''} to ${report.dateTo || ''}"`);
  }
  if (summaryEntries.length > 0) {
    lines.push('');
    lines.push('"Summary Metric","Value"');
    for (const [k, v] of summaryEntries) {
      const label = k.replace(/([A-Z])/g, ' $1').trim();
      lines.push(`"${label.replace(/"/g, '""')}","${String(v ?? '').replace(/"/g, '""')}"`);
    }
  }
  if (rows.length > 0) {
    lines.push('');
    const headers = Object.keys(rows[0]);
    lines.push(headers.map((h) => `"${String(h).replace(/"/g, '""')}"`).join(','));
    for (const row of rows) {
      lines.push(
        headers
          .map((h) => `"${String(row[h] ?? '').replace(/"/g, '""')}"`)
          .join(','),
      );
    }
  }

  // UTF-8 BOM so Excel renders ₦ and Unicode characters cleanly
  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  triggerBlobDownload(blob, `${safeFileBase(report)}.csv`);
};

export const exportReportAsExcel = (report: Partial<Report>, data: any) => {
  const rows: any[] = Array.isArray(data?.rows) ? data.rows : [];
  const summaryEntries = data?.summary ? Object.entries(data.summary) : [];
  if (rows.length === 0 && summaryEntries.length === 0) {
    alert('No data available to download.');
    return;
  }

  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  const summaryRowsHtml = summaryEntries
    .map(([k, v]) => {
      const label = k.replace(/([A-Z])/g, ' $1').trim();
      return `<tr><td style="font-weight:bold;background:#fff7ed;border:1px solid #e5e7eb;padding:6px 10px;">${escapeHtml(label)}</td><td style="border:1px solid #e5e7eb;padding:6px 10px;">${escapeHtml(v)}</td></tr>`;
    })
    .join('');

  const tableHeaderHtml = headers
    .map(
      (h) =>
        `<th style="background:#ea580c;color:#ffffff;font-weight:bold;border:1px solid #d1d5db;padding:8px 10px;text-align:left;">${escapeHtml(h)}</th>`,
    )
    .join('');

  const tableBodyHtml = rows
    .map(
      (row) =>
        `<tr>${headers
          .map(
            (h) =>
              `<td style="border:1px solid #e5e7eb;padding:6px 10px;">${escapeHtml(row[h])}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('');

  const html = `<!DOCTYPE html>
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
<meta charset="UTF-8" />
<!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Report</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
</head>
<body style="font-family:Calibri,Arial,sans-serif;font-size:11pt;">
  <h2 style="color:#ea580c;margin-bottom:4px;">${escapeHtml(report.title || 'FleetOS Report')}</h2>
  <p style="color:#6b7280;margin-top:0;">Generated: ${escapeHtml(new Date().toLocaleString())}${report.dateFrom || report.dateTo ? ` | Period: ${escapeHtml(report.dateFrom || '')} to ${escapeHtml(report.dateTo || '')}` : ''}</p>
  ${summaryEntries.length > 0 ? `<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;margin-bottom:16px;">${summaryRowsHtml}</table>` : ''}
  ${rows.length > 0 ? `<table cellspacing="0" cellpadding="0" style="border-collapse:collapse;"><thead><tr>${tableHeaderHtml}</tr></thead><tbody>${tableBodyHtml}</tbody></table>` : ''}
</body>
</html>`;

  const blob = new Blob(['\uFEFF' + html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  triggerBlobDownload(blob, `${safeFileBase(report)}.xls`);
};

export const exportReportAsPdf = async (report: Partial<Report>, data: any) => {
  const rows: any[] = Array.isArray(data?.rows) ? data.rows : [];
  const summaryEntries = data?.summary ? Object.entries(data.summary) : [];
  if (rows.length === 0 && summaryEntries.length === 0) {
    alert('No data available to download.');
    return;
  }

  const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
  const container = document.createElement('div');
  container.style.padding = '20px';
  container.style.fontFamily = 'Inter, Arial, sans-serif';
  container.style.color = '#111827';
  container.style.background = '#ffffff';
  container.style.width = '100%';

  const summaryCards = summaryEntries
    .map(([k, v]) => {
      const label = k.replace(/([A-Z])/g, ' $1').trim();
      return `<div style="border:1px solid #e5e7eb;border-radius:8px;padding:10px 12px;background:#f9fafb;">
        <div style="font-size:10px;color:#6b7280;text-transform:uppercase;font-weight:700;">${escapeHtml(label)}</div>
        <div style="font-size:15px;font-weight:800;color:#111827;margin-top:4px;">${escapeHtml(v)}</div>
      </div>`;
    })
    .join('');

  const ths = headers
    .map(
      (h) =>
        `<th style="background:#1f2937;color:#ffffff;font-size:9px;padding:6px 8px;text-align:left;text-transform:uppercase;border:1px solid #374151;">${escapeHtml(h)}</th>`,
    )
    .join('');

  const trs = rows
    .slice(0, 500)
    .map(
      (row, idx) =>
        `<tr style="background:${idx % 2 === 0 ? '#ffffff' : '#f9fafb'};">${headers
          .map(
            (h) =>
              `<td style="font-size:9px;padding:5px 8px;border:1px solid #e5e7eb;word-break:break-word;">${escapeHtml(row[h])}</td>`,
          )
          .join('')}</tr>`,
    )
    .join('');

  container.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #ea580c;padding-bottom:12px;margin-bottom:16px;">
      <div>
        <div style="font-size:11px;font-weight:800;color:#ea580c;letter-spacing:1px;text-transform:uppercase;">Energy Smart Nigeria • FleetOS</div>
        <h1 style="font-size:20px;font-weight:800;margin:4px 0 0 0;color:#111827;">${escapeHtml(report.title || 'FleetOS Report')}</h1>
      </div>
      <div style="text-align:right;font-size:10px;color:#6b7280;">
        <div>Generated: ${escapeHtml(new Date().toLocaleString())}</div>
        ${report.dateFrom || report.dateTo ? `<div>Period: ${escapeHtml(report.dateFrom || '')} to ${escapeHtml(report.dateTo || '')}</div>` : ''}
      </div>
    </div>
    ${summaryEntries.length > 0 ? `<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:16px;">${summaryCards}</div>` : ''}
    ${rows.length > 0 ? `<table style="width:100%;border-collapse:collapse;"><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>` : ''}
    ${rows.length > 500 ? `<p style="font-size:9px;color:#6b7280;margin-top:8px;">Showing first 500 of ${rows.length} records in PDF. Download CSV or Excel for full dataset.</p>` : ''}
  `;

  await (html2pdf() as any)
    .set({
      margin: [8, 8, 8, 8],
      filename: `${safeFileBase(report)}.pdf`,
      image: { type: 'jpeg', quality: 0.96 },
      html2canvas: { scale: 2, useCORS: true },
      jsPDF: { unit: 'mm', format: 'a4', orientation: headers.length > 6 ? 'landscape' : 'portrait' },
    })
    .from(container)
    .save();
};

export const exportReportByFormat = async (
  report: Partial<Report>,
  data: any,
  overrideFormat?: string,
) => {
  const fmt = String(overrideFormat || report.format || 'PDF').toUpperCase();
  if (fmt.includes('XLS') || fmt.includes('EXCEL')) {
    exportReportAsExcel(report, data);
    return;
  }
  if (fmt.includes('CSV')) {
    exportReportAsCsv(report, data);
    return;
  }
  await exportReportAsPdf(report, data);
};
