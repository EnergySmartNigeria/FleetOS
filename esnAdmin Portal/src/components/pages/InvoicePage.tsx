import React, { useState, useEffect, useCallback } from 'react';
import { FileText, Download, Plus, Search, MoreVertical, Calendar, DollarSign, Clock, TrendingUp, RefreshCw, Printer, FileDown, Wallet, CheckCircle2, XCircle, ExternalLink } from 'lucide-react';
import { StatsCard, Modal } from '../ui';
import Button from '../ui/Button';
import apiService from '../../services/api';
import type { AdminCompanyRecord } from '../../services/api';
import './InvoicePage.css';

interface WalletFundingRequestRow {
  id: string;
  userId: string;
  companyId?: string | null;
  companyName?: string | null;
  userEmail?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  amount: number | string;
  method: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  reference: string;
  transferReference?: string | null;
  bankName?: string | null;
  receiptUrl?: string | null;
  receiptFileName?: string | null;
  notes?: string | null;
  rejectionReason?: string | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  createdAt: string;
}

interface Invoice {
  id: string;
  invoiceId: string;
  companyId: string;
  company: {
    legalName: string;
  };
  period: string;
  amount: number | string;
  transactionCount: number;
  dueDate: string;
  status: 'PENDING' | 'PAID' | 'OVERDUE';
  createdAt: string;
}

interface BillingStats {
  monthlyRevenue: number;
  outstanding: number;
  paidThisMonth: number;
  avgPaymentTimeDays: number;
}

const InvoiceActionDropdown: React.FC<{
  invoice: Invoice;
  onDownload: (inv: Invoice) => void;
  onSendReminder: (inv: Invoice) => void;
  onMarkPaid: (inv: Invoice) => void;
}> = ({ invoice, onDownload, onSendReminder, onMarkPaid }) => {
  const [isOpen, setIsOpen] = useState(false);

  const handleAction = (action: 'download' | 'send-reminder' | 'process-payment') => {
    setIsOpen(false);
    if (action === 'download') onDownload(invoice);
    if (action === 'send-reminder') onSendReminder(invoice);
    if (action === 'process-payment') onMarkPaid(invoice);
  };

  return (
    <div className="invoice-action-dropdown">
      <button type="button" className="action-trigger" onClick={() => setIsOpen(!isOpen)} aria-label="More actions">
        <MoreVertical size={16} />
      </button>

      {isOpen && (
        <>
          <div className="dropdown-overlay" onClick={() => setIsOpen(false)} />
          <div className="dropdown-menu">
            <button type="button" className="dropdown-item" onClick={() => handleAction('download')}>
              <Download size={14} /> Download PDF
            </button>
            {invoice.status !== 'PAID' && (
              <button type="button" className="dropdown-item" onClick={() => handleAction('send-reminder')}>
                <FileText size={14} /> Send Reminder
              </button>
            )}
            {invoice.status !== 'PAID' && (
              <button type="button" className="dropdown-item" onClick={() => handleAction('process-payment')}>
                <DollarSign size={14} /> Mark as Paid
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
};

const InvoicePage: React.FC = () => {
  // State for data
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [stats, setStats] = useState<BillingStats | null>(null);
  const [companies, setCompanies] = useState<AdminCompanyRecord[]>([]);

  // State for UI
  const [activeTab, setActiveTab] = useState<'invoices' | 'funding'>('invoices');
  const [fundingRequests, setFundingRequests] = useState<WalletFundingRequestRow[]>([]);
  const [loadingFunding, setLoadingFunding] = useState(false);
  const [processingFundingId, setProcessingFundingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingStats, setLoadingStats] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // State for filters & pagination
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [companyFilter, setCompanyFilter] = useState('All');
  const [periodFilter, setPeriodFilter] = useState('');
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [total, setTotal] = useState(0);

  // Form state for generation
  const [genPeriod, setGenPeriod] = useState('');
  const [genStartDate, setGenStartDate] = useState('');
  const [genEndDate, setGenEndDate] = useState('');

  const formatCurrency = (amount: number | string) => {
    const val = typeof amount === 'string' ? parseFloat(amount) : amount;
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 0
    }).format(val || 0);
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString('en-GB', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const fetchStats = useCallback(async () => {
    try {
      setLoadingStats(true);
      const data = await apiService.getBillingDashboard();
      setStats(data);
    } catch (error) {
      console.error('Failed to fetch billing stats:', error);
    } finally {
      setLoadingStats(false);
    }
  }, []);

  const fetchInvoices = useCallback(async () => {
    try {
      setLoading(true);
      const query: any = {
        page,
        limit,
        status: statusFilter !== 'All' ? statusFilter : undefined,
        companyId: companyFilter !== 'All' ? companyFilter : undefined,
        period: periodFilter || undefined
      };
      const response = await apiService.getInvoices(query);
      setInvoices(response.data);
      setTotal(response.total);
    } catch (error) {
      console.error('Failed to fetch invoices:', error);
    } finally {
      setLoading(false);
    }
  }, [page, limit, statusFilter, companyFilter, periodFilter]);

  const fetchCompanies = useCallback(async () => {
    try {
      const data = await apiService.getAdminCompanies();
      setCompanies(data);
    } catch (error) {
      console.error('Failed to fetch companies:', error);
    }
  }, []);

  const fetchFundingRequests = useCallback(async () => {
    try {
      setLoadingFunding(true);
      const data = await apiService.listWalletFundingRequests();
      setFundingRequests(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Failed to fetch wallet funding requests:', error);
    } finally {
      setLoadingFunding(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
    fetchCompanies();
    fetchFundingRequests();
  }, [fetchStats, fetchCompanies, fetchFundingRequests]);

  useEffect(() => {
    fetchInvoices();
  }, [fetchInvoices]);

  const handleApproveFunding = async (req: WalletFundingRequestRow) => {
    const label = `${req.companyName || req.userEmail || 'Client'} — ${formatCurrency(req.amount)}`;
    if (!window.confirm(`Approve and credit wallet for ${label}?\nRef: ${req.transferReference || req.reference}`)) return;
    try {
      setProcessingFundingId(req.id);
      setBanner(null);
      const res = await apiService.approveWalletFundingRequest(req.id);
      setBanner({
        type: 'success',
        text: `Approved ${req.reference} (${formatCurrency(req.amount)}). Client wallet credited (New balance: ${formatCurrency(res.balance)}).`,
      });
      await fetchFundingRequests();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to approve wallet funding request.' });
    } finally {
      setProcessingFundingId(null);
    }
  };

  const handleRejectFunding = async (req: WalletFundingRequestRow) => {
    const reason = window.prompt(`Reason for rejecting funding request ${req.reference}:`, 'Bank transfer not found in ESN collection account');
    if (reason === null) return;
    try {
      setProcessingFundingId(req.id);
      setBanner(null);
      await apiService.rejectWalletFundingRequest(req.id, reason || 'Transfer could not be verified.');
      setBanner({ type: 'success', text: `Rejected funding request ${req.reference}.` });
      await fetchFundingRequests();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to reject wallet funding request.' });
    } finally {
      setProcessingFundingId(null);
    }
  };

  const handleGenerateInvoices = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      setIsGenerating(true);
      setBanner(null);
      const created = await apiService.generateInvoices({
        period: genPeriod,
        startDate: genStartDate,
        endDate: genEndDate
      });
      setIsModalOpen(false);
      fetchInvoices();
      fetchStats();
      setGenPeriod('');
      setGenStartDate('');
      setGenEndDate('');
      setBanner({
        type: 'success',
        text: `Generated ${Array.isArray(created) ? created.length : 0} invoice(s) for ${genPeriod}.`,
      });
    } catch (error: any) {
      setBanner({ type: 'error', text: error?.message || 'Failed to generate invoices. Please try again.' });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadInvoicePdf = (inv: Invoice) => {
    const win = window.open('', '_blank', 'width=820,height=900');
    if (!win) {
      alert('Please allow pop-ups to download the invoice PDF.');
      return;
    }
    const amt = formatCurrency(inv.amount);
    const due = formatDate(inv.dueDate);
    const issued = formatDate(inv.createdAt);
    win.document.write(`<!doctype html>
<html>
<head>
  <title>Invoice ${inv.invoiceId}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #0f172a; margin: 40px; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #f97316; padding-bottom: 20px; margin-bottom: 28px; }
    .brand h1 { margin: 0; font-size: 22px; color: #0f172a; }
    .brand p { margin: 4px 0 0; color: #64748b; font-size: 13px; }
    .meta { text-align: right; font-size: 13px; color: #475569; }
    .meta strong { display: block; font-size: 18px; color: #0f172a; margin-bottom: 4px; }
    .bill-box { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 18px 20px; margin-bottom: 28px; display: flex; justify-content: space-between; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 28px; }
    th { text-align: left; font-size: 12px; text-transform: uppercase; letter-spacing: 0.05em; color: #64748b; background: #f8fafc; padding: 12px 14px; border-bottom: 1px solid #e2e8f0; }
    td { padding: 14px; border-bottom: 1px solid #f1f5f9; font-size: 14px; }
    .total-row { display: flex; justify-content: flex-end; }
    .total-box { min-width: 260px; background: #0f172a; color: #fff; border-radius: 10px; padding: 16px 20px; display: flex; justify-content: space-between; align-items: center; }
    .total-box span { font-size: 13px; color: #cbd5e1; }
    .total-box strong { font-size: 20px; color: #fb923c; }
    .footer { margin-top: 48px; font-size: 12px; color: #94a3b8; text-align: center; border-top: 1px solid #e2e8f0; padding-top: 16px; }
  </style>
</head>
<body>
  <div class="top">
    <div class="brand">
      <h1>Energy Smart NG</h1>
      <p>FleetOS Corporate Fuel Card Billing • contact@energysmartng.com</p>
    </div>
    <div class="meta">
      <strong>${inv.invoiceId}</strong>
      Issued: ${issued}<br/>
      Due Date: ${due}<br/>
      Status: ${inv.status}
    </div>
  </div>
  <div class="bill-box">
    <div>
      <div style="font-size:11px;text-transform:uppercase;color:#64748b;font-weight:700;margin-bottom:4px;">Billed To</div>
      <div style="font-size:16px;font-weight:700;">${inv.company?.legalName || 'Client Company'}</div>
    </div>
    <div style="text-align:right;">
      <div style="font-size:11px;text-transform:uppercase;color:#64748b;font-weight:700;margin-bottom:4px;">Billing Period</div>
      <div style="font-size:15px;font-weight:600;">${inv.period}</div>
    </div>
  </div>
  <table>
    <thead>
      <tr>
        <th>Description</th>
        <th>Period</th>
        <th>Transactions</th>
        <th style="text-align:right;">Amount</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td>FleetOS Fuel Card Operations &amp; Spend Summary</td>
        <td>${inv.period}</td>
        <td>${inv.transactionCount}</td>
        <td style="text-align:right;font-weight:700;">${amt}</td>
      </tr>
    </tbody>
  </table>
  <div class="total-row">
    <div class="total-box">
      <span>Total Amount</span>
      <strong>${amt}</strong>
    </div>
  </div>
  <div class="footer">Generated by ESN FleetOS Admin Console • Energy Smart Nigeria</div>
</body>
</html>`);
    win.document.close();
    win.focus();
    setTimeout(() => win.print(), 250);
  };

  const handleMarkInvoicePaid = async (inv: Invoice) => {
    if (!window.confirm(`Mark invoice ${inv.invoiceId} (${formatCurrency(inv.amount)}) as PAID?`)) return;
    try {
      setBanner(null);
      await apiService.markInvoicePaid(inv.id);
      setBanner({ type: 'success', text: `Invoice ${inv.invoiceId} marked as PAID.` });
      fetchInvoices();
      fetchStats();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to mark invoice as paid.' });
    }
  };

  const handleSendInvoiceReminder = async (inv: Invoice) => {
    try {
      setBanner(null);
      const res = await apiService.sendInvoiceReminder(inv.id);
      setBanner({ type: 'success', text: `Payment reminder sent to ${res.to} for invoice ${res.invoiceId}.` });
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to send reminder email.' });
    }
  };

  const handleRefresh = () => {
    fetchInvoices();
    fetchStats();
    fetchFundingRequests();
  };

  const pendingFundingCount = fundingRequests.filter((r) => r.status === 'PENDING').length;
  const apiOrigin = (import.meta.env.VITE_API_URL || '').replace(/\/api\/v1\/?$/, '');

  const handlePrint = () => {
    window.print();
  };

  const handleExportCSV = () => {
    if (invoices.length === 0) return;

    // Define headers
    const headers = ['Invoice ID', 'Company', 'Period', 'Amount', 'Transaction Count', 'Due Date', 'Status'];

    // Map data to CSV rows
    const rows = invoices.map(inv => [
      `"${inv.invoiceId}"`,
      `"${inv.company?.legalName || 'N/A'}"`,
      `"${inv.period}"`,
      inv.amount,
      inv.transactionCount,
      `"${new Date(inv.dueDate).toLocaleDateString()}"`,
      `"${inv.status}"`
    ]);

    // Create CSV string
    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');

    // Create and trigger download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', `invoices_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="invoice-page">
      <div className="invoice-header">
        <div className="invoice-title">
          <FileText size={24} />
          <h1>Billing & Invoices</h1>
        </div>
        <div className="header-actions">
          <Button variant="secondary" className="action-btn" onClick={handleRefresh}>
            <RefreshCw size={16} />
            Refresh
          </Button>
          <Button variant="secondary" className="action-btn" onClick={handlePrint}>
            <Printer size={16} />
            Print
          </Button>
          <Button variant="secondary" className="action-btn" onClick={handleExportCSV}>
            <FileDown size={16} />
            Export CSV
          </Button>
          <Button variant="primary" className="action-btn" onClick={() => setIsModalOpen(true)}>
            <Plus size={16} />
            Generate Invoices
          </Button>
        </div>
      </div>

      {banner && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 16px',
            marginBottom: '18px',
            borderRadius: '12px',
            fontSize: '13.5px',
            fontWeight: 500,
            background: banner.type === 'success' ? '#f0fdf4' : '#fef2f2',
            color: banner.type === 'success' ? '#166534' : '#991b1b',
            border: `1px solid ${banner.type === 'success' ? '#bbf7d0' : '#fecaca'}`,
          }}
        >
          <span>{banner.text}</span>
          <button
            type="button"
            onClick={() => setBanner(null)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700, color: 'inherit' }}
          >
            ✕
          </button>
        </div>
      )}

      <div className="invoice-stats">
        <StatsCard
          title="Monthly Revenue"
          value={loadingStats ? '...' : formatCurrency(stats?.monthlyRevenue || 0)}
          trend={{ label: '0%', type: 'neutral' }}
          icon={<DollarSign size={24} />}
          color="green"
        />
        <StatsCard
          title="Outstanding"
          value={loadingStats ? '...' : formatCurrency(stats?.outstanding || 0)}
          trend={{ label: '0%', type: 'neutral' }}
          icon={<TrendingUp size={24} />}
          color="orange"
        />
        <StatsCard
          title="Paid This Month"
          value={loadingStats ? '...' : formatCurrency(stats?.paidThisMonth || 0)}
          trend={{ label: '0%', type: 'neutral' }}
          icon={<Calendar size={24} />}
          color="blue"
        />
        <StatsCard
          title="Avg Payment Time"
          value={loadingStats ? '...' : `${stats?.avgPaymentTimeDays || 0} days`}
          trend={{ label: '0%', type: 'neutral' }}
          icon={<Clock size={24} />}
          color="purple"
        />
      </div>

      <div style={{ display: 'flex', gap: '10px', marginBottom: '18px' }}>
        <button
          type="button"
          onClick={() => setActiveTab('invoices')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 18px',
            borderRadius: '10px',
            fontSize: '13.5px',
            fontWeight: 600,
            cursor: 'pointer',
            border: activeTab === 'invoices' ? '1px solid #f97316' : '1px solid #e2e8f0',
            background: activeTab === 'invoices' ? '#fff7ed' : '#ffffff',
            color: activeTab === 'invoices' ? '#c2410c' : '#475569',
          }}
        >
          <FileText size={16} />
          Invoices ({total})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('funding')}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            padding: '10px 18px',
            borderRadius: '10px',
            fontSize: '13.5px',
            fontWeight: 600,
            cursor: 'pointer',
            border: activeTab === 'funding' ? '1px solid #f97316' : '1px solid #e2e8f0',
            background: activeTab === 'funding' ? '#fff7ed' : '#ffffff',
            color: activeTab === 'funding' ? '#c2410c' : '#475569',
          }}
        >
          <Wallet size={16} />
          Wallet Funding Approvals
          {pendingFundingCount > 0 && (
            <span
              style={{
                background: '#f97316',
                color: '#ffffff',
                borderRadius: '999px',
                padding: '1px 8px',
                fontSize: '11px',
                fontWeight: 700,
              }}
            >
              {pendingFundingCount} Pending
            </span>
          )}
        </button>
      </div>

      {activeTab === 'funding' ? (
        <div className="invoice-content">
          <div className="invoice-management-section">
            <div className="section-header">
              <div className="section-title">
                <h2>Corporate Wallet Funding Queue</h2>
              </div>
              <Button variant="secondary" size="sm" onClick={fetchFundingRequests}>
                <RefreshCw size={14} /> Refresh Queue
              </Button>
            </div>

            <div className="invoices-table">
              <table>
                <thead>
                  <tr>
                    <th>Reference</th>
                    <th>Company / Client</th>
                    <th>Method</th>
                    <th>Transfer Details</th>
                    <th>Amount</th>
                    <th>Receipt</th>
                    <th>Status</th>
                    <th>Submitted</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingFunding ? (
                    <tr><td colSpan={9} className="empty-table">Loading wallet funding requests...</td></tr>
                  ) : fundingRequests.length === 0 ? (
                    <tr><td colSpan={9} className="empty-table">No wallet funding requests yet.</td></tr>
                  ) : (
                    fundingRequests.map((req) => (
                      <tr key={req.id}>
                        <td><span className="invoice-id">{req.reference}</span></td>
                        <td>
                          <div className="company-name">{req.companyName || 'Corporate Client'}</div>
                          <div style={{ fontSize: '12px', color: '#64748b' }}>
                            {[req.firstName, req.lastName].filter(Boolean).join(' ') || req.userEmail || ''}
                          </div>
                        </td>
                        <td>
                          <span style={{ fontSize: '12px', fontWeight: 600, color: '#334155' }}>
                            {req.method === 'PAYSTACK' ? 'Paystack Instant' : 'Bank Transfer'}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontSize: '12.5px', fontWeight: 600, color: '#0f172a' }}>
                            {req.transferReference || '—'}
                          </div>
                          {req.bankName && (
                            <div style={{ fontSize: '11.5px', color: '#64748b' }}>{req.bankName}</div>
                          )}
                          {req.notes && (
                            <div style={{ fontSize: '11.5px', color: '#64748b' }}>{req.notes}</div>
                          )}
                        </td>
                        <td><span className="amount-value">{formatCurrency(req.amount)}</span></td>
                        <td>
                          {req.receiptUrl ? (
                            <a
                              href={`${apiOrigin}${req.receiptUrl}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', color: '#ea580c', fontWeight: 600, fontSize: '12.5px', textDecoration: 'none' }}
                            >
                              View <ExternalLink size={12} />
                            </a>
                          ) : (
                            <span style={{ fontSize: '12px', color: '#94a3b8' }}>None</span>
                          )}
                        </td>
                        <td>
                          <span
                            className={`status-badge ${
                              req.status === 'APPROVED' ? 'paid' : req.status === 'REJECTED' ? 'overdue' : 'pending'
                            }`}
                          >
                            {req.status}
                          </span>
                          {req.status === 'REJECTED' && req.rejectionReason && (
                            <div style={{ fontSize: '11px', color: '#b91c1c', marginTop: '3px' }}>{req.rejectionReason}</div>
                          )}
                        </td>
                        <td><span className="due-date">{formatDate(req.createdAt)}</span></td>
                        <td>
                          {req.status === 'PENDING' ? (
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <button
                                type="button"
                                disabled={processingFundingId === req.id}
                                onClick={() => handleApproveFunding(req)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '6px 10px',
                                  borderRadius: '8px',
                                  border: 'none',
                                  background: '#16a34a',
                                  color: '#ffffff',
                                  fontSize: '12px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  opacity: processingFundingId === req.id ? 0.6 : 1,
                                }}
                              >
                                <CheckCircle2 size={13} />
                                Approve &amp; Credit
                              </button>
                              <button
                                type="button"
                                disabled={processingFundingId === req.id}
                                onClick={() => handleRejectFunding(req)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '6px 10px',
                                  borderRadius: '8px',
                                  border: '1px solid #fecaca',
                                  background: '#fef2f2',
                                  color: '#b91c1c',
                                  fontSize: '12px',
                                  fontWeight: 600,
                                  cursor: 'pointer',
                                  opacity: processingFundingId === req.id ? 0.6 : 1,
                                }}
                              >
                                <XCircle size={13} />
                                Reject
                              </button>
                            </div>
                          ) : (
                            <span style={{ fontSize: '11.5px', color: '#64748b' }}>
                              {req.reviewedBy ? `By ${req.reviewedBy}` : 'Processed'}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : (
      <div className="invoice-content">
        <div className="invoice-management-section">
          <div className="section-header">
            <div className="section-title">
              <h2>Invoice Management</h2>
            </div>
            <div className="filters-container">
              <div className="search-container">
                <Search size={16} className="search-icon" />
                <input
                  type="text"
                  placeholder="Search..."
                  value={searchTerm}
                  onChange={(e) => { setSearchTerm(e.target.value); setPage(1); }}
                  className="search-input"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}
                className="status-filter"
              >
                <option value="All">All Status</option>
                <option value="PAID">Paid</option>
                <option value="PENDING">Pending</option>
                <option value="OVERDUE">Overdue</option>
              </select>
              <select
                value={companyFilter}
                onChange={(e) => { setCompanyFilter(e.target.value); setPage(1); }}
                className="company-filter"
              >
                <option value="All">All Companies</option>
                {companies.map(c => (
                  <option key={c.id} value={c.id}>{c.legalName}</option>
                ))}
              </select>
              <input
                type="text"
                placeholder="Period (e.g. July 2024)"
                value={periodFilter}
                onChange={(e) => { setPeriodFilter(e.target.value); setPage(1); }}
                className="period-filter-input"
              />
            </div>
          </div>

          <div className="invoices-table">
            <table>
              <thead>
                <tr>
                  <th>Invoice ID</th>
                  <th>Company</th>
                  <th>Period</th>
                  <th>Amount</th>
                  <th>TX Count</th>
                  <th>Due Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={8} className="empty-table">Loading invoices...</td></tr>
                ) : invoices.filter(inv =>
                  inv.invoiceId.toLowerCase().includes(searchTerm.toLowerCase()) ||
                  inv.company?.legalName?.toLowerCase().includes(searchTerm.toLowerCase())
                ).length === 0 ? (
                  <tr><td colSpan={8} className="empty-table">No invoices found</td></tr>
                ) : (
                  invoices.filter(inv =>
                    inv.invoiceId.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    inv.company?.legalName?.toLowerCase().includes(searchTerm.toLowerCase())
                  ).map((inv) => (
                    <tr key={inv.id}>
                      <td><span className="invoice-id">{inv.invoiceId}</span></td>
                      <td><span className="company-name">{inv.company?.legalName || 'N/A'}</span></td>
                      <td><span className="period-value">{inv.period}</span></td>
                      <td><span className="amount-value">{formatCurrency(inv.amount)}</span></td>
                      <td><span className="transactions-count">{inv.transactionCount}</span></td>
                      <td><span className="due-date">{formatDate(inv.dueDate)}</span></td>
                      <td>
                        <span className={`status-badge ${inv.status.toLowerCase()}`}>
                          {inv.status}
                        </span>
                      </td>
                      <td>
                        <div className="invoice-actions">
                          <button
                            type="button"
                            className="download-btn"
                            title="Download PDF Invoice"
                            onClick={() => handleDownloadInvoicePdf(inv)}
                          >
                            <Download size={14} />
                          </button>
                          <InvoiceActionDropdown
                            invoice={inv}
                            onDownload={handleDownloadInvoicePdf}
                            onSendReminder={handleSendInvoiceReminder}
                            onMarkPaid={handleMarkInvoicePaid}
                          />
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="pagination-container">
            <div className="pagination-info">
              Showing {Math.min((page - 1) * limit + 1, total)} to {Math.min(page * limit, total)} of {total} entries
            </div>
            <div className="pagination-controls">
              <Button
                variant="secondary"
                size="sm"
                disabled={page === 1 || loading}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={page * limit >= total || loading}
                onClick={() => setPage(page + 1)}
              >
                Next
              </Button>
            </div>
          </div>
        </div>
      </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Generate Monthly Invoices"
        size="md"
        footer={
          <div className="modal-footer-btns">
            <Button variant="secondary" onClick={() => setIsModalOpen(false)} type="button">
              Cancel
            </Button>
            <Button
              variant="primary"
              type="submit"
              form="generate-invoice-form"
              loading={isGenerating}
            >
              Generate Invoices
            </Button>
          </div>
        }
      >
        <form id="generate-invoice-form" onSubmit={handleGenerateInvoices} className="modal-form">
          <div className="form-grid">
            <div className="form-group full-width">
              <label>
                <FileText size={16} />
                Period Label
              </label>
              <input
                type="text"
                placeholder="e.g. July 2024"
                value={genPeriod}
                onChange={(e) => setGenPeriod(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>
                <Calendar size={16} />
                Start Date
              </label>
              <input
                type="date"
                value={genStartDate}
                onChange={(e) => setGenStartDate(e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label>
                <Calendar size={16} />
                End Date
              </label>
              <input
                type="date"
                value={genEndDate}
                onChange={(e) => setGenEndDate(e.target.value)}
                required
              />
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default InvoicePage;
