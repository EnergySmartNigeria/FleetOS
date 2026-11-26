import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Wrench,
  Plus,
  Search,
  MapPin,
  Phone,
  Mail,
  Globe,
  CheckCircle2,
  Edit2,
  Trash2,
  Upload,
  ShieldCheck,
  Building2,
  X,
  RefreshCw,
  KeyRound,
} from 'lucide-react';
import { apiService, type AdminMaintenanceVendorRecord } from '../../services/api';
import './MaintenanceVendorsPage.css';

const SPECIALTY_OPTIONS = [
  'Roadside Rescue & Towing',
  'Multi-Brand Auto Workshop',
  'Authorized Dealer',
  'General Mechanical & Fleet',
  'Oil, Lube & Preventive Service',
  'Diagnostics, AC & Electrical',
  'Heavy Duty & Commercial Fleet',
  'Authorized Dealer & Bodywork',
  'Authorized Dealer & Tyres',
  'Tyres, Alignment & Brakes',
  'Bodywork & Paint',
];

const API_BASE = 'https://api.energysmartng.com';

const resolveLogoSrc = (logoUrl: string | null): string | null => {
  if (!logoUrl) return null;
  if (logoUrl.startsWith('http://') || logoUrl.startsWith('https://') || logoUrl.startsWith('data:')) {
    return logoUrl;
  }
  return `${API_BASE}${logoUrl.startsWith('/') ? '' : '/'}${logoUrl}`;
};

interface VendorFormState {
  name: string;
  specialty: string;
  city: string;
  address: string;
  contactPerson: string;
  phone: string;
  email: string;
  website: string;
  notes: string;
  isActive: boolean;
  isVerified: boolean;
}

const EMPTY_FORM: VendorFormState = {
  name: '',
  specialty: 'General Mechanical & Fleet',
  city: 'Lagos',
  address: '',
  contactPerson: '',
  phone: '',
  email: '',
  website: '',
  notes: '',
  isActive: true,
  isVerified: true,
};

const MaintenanceVendorsPage: React.FC = () => {
  const [vendors, setVendors] = useState<AdminMaintenanceVendorRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [specialtyFilter, setSpecialtyFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingVendor, setEditingVendor] = useState<AdminMaintenanceVendorRecord | null>(null);
  const [form, setForm] = useState<VendorFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [failedLogos, setFailedLogos] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState<string | null>(null);
  const [portalVendor, setPortalVendor] = useState<AdminMaintenanceVendorRecord | null>(null);
  const [portalAccounts, setPortalAccounts] = useState<any[]>([]);
  const [portalForm, setPortalForm] = useState({ email: '', password: '', contactName: '', branchCity: '' });
  const [portalSaving, setPortalSaving] = useState(false);
  const [viewMode, setViewMode] = useState<'vendors' | 'payouts'>('vendors');
  const [payouts, setPayouts] = useState<any[]>([]);
  const [payoutsLoading, setPayoutsLoading] = useState(false);

  const loadPayouts = async () => {
    setPayoutsLoading(true);
    try {
      const list = await apiService.listMaintenancePayouts();
      setPayouts(Array.isArray(list) ? list : []);
    } catch {
      setPayouts([]);
    } finally {
      setPayoutsLoading(false);
    }
  };

  const handleSettlePayout = async (workOrderId: string) => {
    const ref = window.prompt('Enter Bank Transfer / Payout Reference #:');
    if (!ref || !ref.trim()) return;
    try {
      await apiService.settleMaintenanceWorkOrder(workOrderId, ref.trim());
      await loadPayouts();
      setToast('Workshop payout marked as PAID.');
      setTimeout(() => setToast(null), 3500);
    } catch (err: any) {
      alert(err?.message || 'Settlement failed.');
    }
  };

  const openPortalModal = async (vendor: AdminMaintenanceVendorRecord) => {
    setPortalVendor(vendor);
    setPortalForm({
      email: vendor.email || '',
      password: '',
      contactName: vendor.contactPerson || vendor.name,
      branchCity: vendor.city || 'Lagos',
    });
    try {
      const list = await apiService.listVendorPortalAccounts(vendor.id);
      setPortalAccounts(Array.isArray(list) ? list : []);
    } catch {
      setPortalAccounts([]);
    }
  };

  const handleSavePortalAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portalVendor) return;
    if (!portalForm.email.trim() || portalForm.password.length < 8) {
      alert('Valid email and password (min 8 chars) are required.');
      return;
    }
    setPortalSaving(true);
    try {
      await apiService.provisionVendorPortalAccount(portalVendor.id, {
        email: portalForm.email.trim(),
        password: portalForm.password,
        contactName: portalForm.contactName.trim() || undefined,
        branchCity: portalForm.branchCity.trim() || undefined,
      });
      const list = await apiService.listVendorPortalAccounts(portalVendor.id);
      setPortalAccounts(Array.isArray(list) ? list : []);
      setPortalForm((prev) => ({ ...prev, password: '' }));
      setToast(`Vendor Portal login saved for ${portalVendor.name}`);
      setTimeout(() => setToast(null), 3500);
    } catch (err: any) {
      alert(err?.message || 'Could not provision vendor portal login.');
    } finally {
      setPortalSaving(false);
    }
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadTargetIdRef = useRef<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3500);
  };

  const loadVendors = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await apiService.getMaintenanceVendors();
      setVendors(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err?.message || 'Failed to load maintenance vendors');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadVendors();
  }, []);

  const specialties = useMemo(() => {
    const set = new Set<string>();
    vendors.forEach((v) => v.specialty && set.add(v.specialty));
    return Array.from(set).sort();
  }, [vendors]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vendors.filter((v) => {
      if (statusFilter === 'ACTIVE' && !v.isActive) return false;
      if (statusFilter === 'INACTIVE' && v.isActive) return false;
      if (specialtyFilter !== 'ALL' && v.specialty !== specialtyFilter) return false;
      if (!q) return true;
      return (
        v.name.toLowerCase().includes(q) ||
        (v.specialty || '').toLowerCase().includes(q) ||
        (v.city || '').toLowerCase().includes(q) ||
        (v.email || '').toLowerCase().includes(q) ||
        (v.phone || '').toLowerCase().includes(q)
      );
    });
  }, [vendors, search, specialtyFilter, statusFilter]);

  const activeCount = vendors.filter((v) => v.isActive).length;
  const verifiedCount = vendors.filter((v) => v.isVerified).length;
  const withEmailCount = vendors.filter((v) => Boolean(v.email)).length;

  const openCreateModal = () => {
    setEditingVendor(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (v: AdminMaintenanceVendorRecord) => {
    setEditingVendor(v);
    setForm({
      name: v.name,
      specialty: v.specialty || 'General Mechanical & Fleet',
      city: v.city || '',
      address: v.address || '',
      contactPerson: v.contactPerson || '',
      phone: v.phone || '',
      email: v.email || '',
      website: v.website || '',
      notes: v.notes || '',
      isActive: v.isActive,
      isVerified: v.isVerified,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    try {
      setSaving(true);
      if (editingVendor) {
        const updated = await apiService.updateMaintenanceVendor(editingVendor.id, form);
        setVendors((prev) => prev.map((v) => (v.id === updated.id ? updated : v)));
        showToast(`Updated ${updated.name} — synced to all client portals`);
      } else {
        const created = await apiService.createMaintenanceVendor(form);
        setVendors((prev) => [created, ...prev]);
        showToast(`Onboarded ${created.name} — now live in all client portals`);
      }
      setModalOpen(false);
    } catch (err: any) {
      alert(err?.message || 'Failed to save maintenance vendor');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (v: AdminMaintenanceVendorRecord) => {
    try {
      const updated = await apiService.updateMaintenanceVendor(v.id, { isActive: !v.isActive });
      setVendors((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      showToast(`${updated.name} is now ${updated.isActive ? 'active' : 'paused'} for clients`);
    } catch (err: any) {
      alert(err?.message || 'Failed to update vendor status');
    }
  };

  const handleDelete = async (v: AdminMaintenanceVendorRecord) => {
    if (!window.confirm(`Remove "${v.name}" from the ESN Maintenance Partner Directory?`)) return;
    try {
      await apiService.deleteMaintenanceVendor(v.id);
      setVendors((prev) => prev.filter((item) => item.id !== v.id));
      showToast(`Removed ${v.name}`);
    } catch (err: any) {
      alert(err?.message || 'Failed to delete vendor');
    }
  };

  const triggerLogoUpload = (vendorId: string) => {
    uploadTargetIdRef.current = vendorId;
    fileInputRef.current?.click();
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = uploadTargetIdRef.current;
    e.target.value = '';
    if (!file || !targetId) return;
    try {
      setUploadingId(targetId);
      const res = await apiService.uploadMaintenanceVendorLogo(targetId, file);
      setFailedLogos((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      setVendors((prev) => prev.map((v) => (v.id === targetId ? res.vendor : v)));
      showToast(`Updated logo for ${res.vendor.name}`);
    } catch (err: any) {
      alert(err?.message || 'Logo upload failed');
    } finally {
      setUploadingId(null);
    }
  };

  const getInitials = (name: string) =>
    name
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');

  return (
    <div className="mv-page">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        style={{ display: 'none' }}
        onChange={handleLogoFileChange}
      />

      {toast && (
        <div className="mv-toast">
          <CheckCircle2 size={16} />
          <span>{toast}</span>
        </div>
      )}

      {/* Header */}
      <div className="mv-header">
        <div>
          <h1 className="mv-title">Maintenance Vendors Directory</h1>
          <p className="mv-subtitle">
            Onboard official ESN workshop & roadside rescue partners (e.g. AA Rescue, Automedics). Active partners automatically sync to every client portal and support one-click Magic-Link Job Cards.
          </p>
        </div>
        <div className="mv-header-actions">
          <button type="button" className="mv-btn-secondary" onClick={() => { loadVendors(); if (viewMode === 'payouts') loadPayouts(); }} disabled={loading}>
            <RefreshCw size={15} className={loading ? 'mv-spin' : ''} />
            Refresh
          </button>
          <button type="button" className="mv-btn-primary" onClick={openCreateModal}>
            <Plus size={16} />
            Onboard Vendor
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="mv-kpi-grid">
        <div className="mv-kpi-card">
          <div className="mv-kpi-icon mv-kpi-orange">
            <Wrench size={18} />
          </div>
          <div>
            <div className="mv-kpi-label">Total Onboarded</div>
            <div className="mv-kpi-value">{vendors.length}</div>
          </div>
        </div>
        <div className="mv-kpi-card">
          <div className="mv-kpi-icon mv-kpi-green">
            <CheckCircle2 size={18} />
          </div>
          <div>
            <div className="mv-kpi-label">Active in Client Portals</div>
            <div className="mv-kpi-value">{activeCount}</div>
          </div>
        </div>
        <div className="mv-kpi-card">
          <div className="mv-kpi-icon mv-kpi-blue">
            <ShieldCheck size={18} />
          </div>
          <div>
            <div className="mv-kpi-label">ESN Verified Partners</div>
            <div className="mv-kpi-value">{verifiedCount}</div>
          </div>
        </div>
        <div className="mv-kpi-card">
          <div className="mv-kpi-icon mv-kpi-purple">
            <Mail size={18} />
          </div>
          <div>
            <div className="mv-kpi-label">Magic-Link Dispatch Ready</div>
            <div className="mv-kpi-value">{withEmailCount}</div>
          </div>
        </div>
      </div>

      {/* View Tabs */}
      <div className="mv-view-tabs">
        <button
          type="button"
          className={`mv-view-tab ${viewMode === 'vendors' ? 'active' : ''}`}
          onClick={() => setViewMode('vendors')}
        >
          Partner Workshops ({vendors.length})
        </button>
        <button
          type="button"
          className={`mv-view-tab ${viewMode === 'payouts' ? 'active' : ''}`}
          onClick={() => {
            setViewMode('payouts');
            loadPayouts();
          }}
        >
          ESN Wallet Payouts Queue
        </button>
      </div>

      {/* ESN Managed Maintenance Wallet Payouts Queue */}
      {viewMode === 'payouts' && (
        <div style={{ background: '#fff', border: '1px solid #e5e7eb', borderRadius: 14, padding: 20, marginBottom: 20 }}>
          <h2 style={{ fontSize: 16, fontWeight: 700, margin: '0 0 12px', color: '#111827' }}>
            ESN Managed Maintenance Escrow &amp; Workshop Payouts
          </h2>
          {payoutsLoading ? (
            <p style={{ fontSize: 13, color: '#6b7280' }}>Loading ESN-managed work orders...</p>
          ) : payouts.length === 0 ? (
            <p style={{ fontSize: 13, color: '#6b7280' }}>No ESN-managed maintenance work orders yet.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid #e5e7eb', textAlign: 'left', color: '#6b7280', fontSize: 11.5, textTransform: 'uppercase' }}>
                    <th style={{ padding: '10px 8px' }}>Client / Vehicle</th>
                    <th style={{ padding: '10px 8px' }}>Workshop &amp; Bank Details</th>
                    <th style={{ padding: '10px 8px' }}>Gross / ESN Fee / Net</th>
                    <th style={{ padding: '10px 8px' }}>Status</th>
                    <th style={{ padding: '10px 8px', textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {payouts.map((p) => (
                    <tr key={p.workOrderId} style={{ borderBottom: '1px solid #f3f4f6' }}>
                      <td style={{ padding: '12px 8px' }}>
                        <div style={{ fontWeight: 700, color: '#111827' }}>{p.companyName}</div>
                        <div style={{ fontSize: 12, color: '#6b7280' }}>{p.plateNumber} — {p.title}</div>
                      </td>
                      <td style={{ padding: '12px 8px' }}>
                        <div style={{ fontWeight: 600, color: '#111827' }}>{p.vendorName}</div>
                        <div style={{ fontSize: 11.5, color: '#6b7280' }}>
                          {p.bankName && p.bankAccountNumber
                            ? `${p.bankName} • ${p.bankAccountNumber} (${p.bankAccountName || ''})`
                            : 'Bank account not set yet'}
                        </div>
                      </td>
                      <td style={{ padding: '12px 8px' }}>
                        <div style={{ fontWeight: 700, color: '#059669' }}>Net: ₦{Number(p.vendorNetPayout || 0).toLocaleString()}</div>
                        <div style={{ fontSize: 11.5, color: '#6b7280' }}>
                          Gross: ₦{Number(p.grossAmount || 0).toLocaleString()} • ESN Fee: ₦{Number(p.esnServiceFee || 0).toLocaleString()}
                        </div>
                      </td>
                      <td style={{ padding: '12px 8px' }}>
                        <span style={{ fontSize: 11.5, fontWeight: 700, padding: '3px 9px', borderRadius: 999, background: p.paymentStatus === 'PAID' ? '#ecfdf5' : '#fff7ed', color: p.paymentStatus === 'PAID' ? '#047857' : '#c2410c' }}>
                          {p.paymentStatus}
                        </span>
                        {p.walletDebited && <div style={{ fontSize: 11, color: '#4f46e5', marginTop: 3 }}>Wallet Debited ({p.walletDebitRef})</div>}
                      </td>
                      <td style={{ padding: '12px 8px', textAlign: 'right' }}>
                        {p.paymentStatus !== 'PAID' ? (
                          <button type="button" className="mv-btn-primary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => handleSettlePayout(p.workOrderId)}>
                            Disburse &amp; Mark Paid
                          </button>
                        ) : (
                          <span style={{ fontSize: 11.5, color: '#6b7280' }}>Ref: {p.paymentReference}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Filters */}
      {viewMode === 'vendors' && <div className="mv-toolbar">
        <div className="mv-search-wrap">
          <Search size={16} className="mv-search-icon" />
          <input
            type="text"
            placeholder="Search partners by name, city, specialty, email, or phone..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="mv-search-input"
          />
        </div>
        <select
          value={specialtyFilter}
          onChange={(e) => setSpecialtyFilter(e.target.value)}
          className="mv-select"
        >
          <option value="ALL">All Specialties</option>
          {specialties.map((sp) => (
            <option key={sp} value={sp}>
              {sp}
            </option>
          ))}
        </select>
        <div className="mv-pill-group">
          {(['ALL', 'ACTIVE', 'INACTIVE'] as const).map((st) => (
            <button
              key={st}
              type="button"
              className={`mv-pill ${statusFilter === st ? 'active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === 'ALL' ? 'All' : st === 'ACTIVE' ? 'Active' : 'Paused'}
            </button>
          ))}
        </div>
      </div>}

      {/* Content */}
      {error && <div className="mv-error-box">{error}</div>}

      {viewMode === 'vendors' && (loading ? (
        <div className="mv-empty">Loading maintenance vendor network...</div>
      ) : filtered.length === 0 ? (
        <div className="mv-empty">
          <Building2 size={36} color="#94A3B8" />
          <p>No maintenance vendors match your filter.</p>
          <button type="button" className="mv-btn-primary" onClick={openCreateModal}>
            <Plus size={15} /> Onboard First Vendor
          </button>
        </div>
      ) : (
        <div className="mv-grid">
          {filtered.map((vendor) => {
            const logoSrc = resolveLogoSrc(vendor.logoUrl);
            return (
              <div key={vendor.id} className={`mv-card ${!vendor.isActive ? 'mv-card-inactive' : ''}`}>
                <div className="mv-card-top">
                  <div className="mv-brand-row">
                    <div className="mv-logo-box" onClick={() => triggerLogoUpload(vendor.id)} title="Click to upload partner logo">
                      {logoSrc && !failedLogos[vendor.id] ? (
                        <img
                          src={logoSrc}
                          alt={vendor.name}
                          className="mv-logo-img"
                          onError={() => setFailedLogos((prev) => ({ ...prev, [vendor.id]: true }))}
                        />
                      ) : (
                        <span className="mv-logo-initials">{getInitials(vendor.name)}</span>
                      )}
                      <span className="mv-logo-overlay">
                        <Upload size={12} />
                      </span>
                    </div>
                    <div className="mv-title-block">
                      <div className="mv-name-row">
                        <h3 className="mv-card-name">{vendor.name}</h3>
                        {vendor.isVerified && (
                          <span className="mv-verified-badge" title="ESN Verified Partner">
                            <ShieldCheck size={13} /> Verified
                          </span>
                        )}
                      </div>
                      <span className="mv-specialty-pill">{vendor.specialty}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className={`mv-status-toggle ${vendor.isActive ? 'on' : 'off'}`}
                    onClick={() => handleToggleActive(vendor)}
                    title={vendor.isActive ? 'Visible to clients (click to pause)' : 'Paused (click to activate)'}
                  >
                    {vendor.isActive ? 'Active' : 'Paused'}
                  </button>
                </div>

                <div className="mv-meta-list">
                  <div className="mv-meta-item">
                    <MapPin size={14} />
                    <span>{vendor.city}{vendor.address ? ` — ${vendor.address}` : ''}</span>
                  </div>
                  {vendor.phone && (
                    <div className="mv-meta-item">
                      <Phone size={14} />
                      <span>{vendor.phone}{vendor.contactPerson ? ` (${vendor.contactPerson})` : ''}</span>
                    </div>
                  )}
                  {vendor.email ? (
                    <div className="mv-meta-item">
                      <Mail size={14} />
                      <span className="mv-email-text">{vendor.email}</span>
                    </div>
                  ) : (
                    <div className="mv-meta-item mv-meta-muted">
                      <Mail size={14} />
                      <span>No dispatch email set yet</span>
                    </div>
                  )}
                  {vendor.website && (
                    <div className="mv-meta-item">
                      <Globe size={14} />
                      <a href={vendor.website} target="_blank" rel="noreferrer" className="mv-link">
                        {vendor.website.replace(/^https?:\/\//, '')}
                      </a>
                    </div>
                  )}
                </div>

                {vendor.notes && <p className="mv-notes">{vendor.notes}</p>}

                <div className="mv-card-footer">
                  <button
                    type="button"
                    className="mv-card-btn"
                    onClick={() => openPortalModal(vendor)}
                  >
                    <KeyRound size={13} />
                    Portal Login
                  </button>
                  <button
                    type="button"
                    className="mv-card-btn"
                    onClick={() => triggerLogoUpload(vendor.id)}
                    disabled={uploadingId === vendor.id}
                  >
                    <Upload size={13} />
                    {uploadingId === vendor.id ? 'Uploading...' : 'Logo'}
                  </button>
                  <button type="button" className="mv-card-btn" onClick={() => openEditModal(vendor)}>
                    <Edit2 size={13} />
                    Edit
                  </button>
                  <button
                    type="button"
                    className="mv-card-btn mv-card-btn-danger"
                    onClick={() => handleDelete(vendor)}
                  >
                    <Trash2 size={13} />
                    Remove
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ))}

      {/* Vendor Portal Login Provisioning Modal */}
      {portalVendor && (
        <div className="mv-modal-backdrop" onClick={() => setPortalVendor(null)}>
          <div className="mv-modal" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div className="mv-modal-header">
              <h2>Vendor Portal Login — {portalVendor.name}</h2>
              <button type="button" className="mv-modal-close" onClick={() => setPortalVendor(null)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSavePortalAccount} style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>
              <p style={{ margin: 0, fontSize: 12.5, color: '#6b7280' }}>
                Workshops sign in at <strong>https://vendor.energysmartng.com</strong> (Staging: <strong>https://staging-vendor.energysmartng.com</strong>) to view all assigned jobs, submit itemized quotes, upload before/after photos, and track payouts.
              </p>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Login Email *</label>
                <input
                  type="email"
                  required
                  value={portalForm.email}
                  onChange={(e) => setPortalForm({ ...portalForm, email: e.target.value })}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Password (min 8 chars) *</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={portalForm.password}
                  onChange={(e) => setPortalForm({ ...portalForm, password: e.target.value })}
                  placeholder="Create or reset password"
                  style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Service Advisor Name</label>
                  <input
                    type="text"
                    value={portalForm.contactName}
                    onChange={(e) => setPortalForm({ ...portalForm, contactName: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: 12, fontWeight: 600, marginBottom: 4 }}>Branch / City</label>
                  <input
                    type="text"
                    value={portalForm.branchCity}
                    onChange={(e) => setPortalForm({ ...portalForm, branchCity: e.target.value })}
                    style={{ width: '100%', padding: '9px 12px', borderRadius: 8, border: '1px solid #d1d5db', fontSize: 13 }}
                  />
                </div>
              </div>
              {portalAccounts.length > 0 && (
                <div style={{ padding: 12, borderRadius: 10, background: '#f9fafb', border: '1px solid #e5e7eb' }}>
                  <div style={{ fontSize: 11.5, fontWeight: 700, color: '#374151', marginBottom: 6 }}>Active Portal Logins ({portalAccounts.length})</div>
                  {portalAccounts.map((acc) => (
                    <div key={acc.id} style={{ fontSize: 12, color: '#4b5563', display: 'flex', justifyContent: 'space-between', padding: '3px 0' }}>
                      <span>{acc.email} ({acc.branchCity || 'HQ'})</span>
                      <span style={{ color: '#059669', fontWeight: 600 }}>{acc.isActive ? 'Active' : 'Disabled'}</span>
                    </div>
                  ))}
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 6 }}>
                <button type="button" className="mv-btn-secondary" onClick={() => setPortalVendor(null)}>Close</button>
                <button type="submit" className="mv-btn-primary" disabled={portalSaving}>
                  {portalSaving ? 'Saving...' : 'Save Portal Login'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div className="mv-modal-backdrop" onClick={() => setModalOpen(false)}>
          <div className="mv-modal" onClick={(e) => e.stopPropagation()}>
            <div className="mv-modal-header">
              <div>
                <h2>{editingVendor ? 'Edit Maintenance Vendor' : 'Onboard Maintenance Vendor'}</h2>
                <p>Active vendors immediately appear in all FleetOS Client Portals.</p>
              </div>
              <button type="button" className="mv-icon-close" onClick={() => setModalOpen(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSave} className="mv-modal-form">
              <div className="mv-form-grid">
                <div className="mv-field mv-span-2">
                  <label>Partner / Workshop Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. AA Rescue Nigeria, Automedics Limited"
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                  />
                </div>

                <div className="mv-field">
                  <label>Specialty *</label>
                  <select
                    value={SPECIALTY_OPTIONS.includes(form.specialty) ? form.specialty : SPECIALTY_OPTIONS[0]}
                    onChange={(e) => setForm({ ...form, specialty: e.target.value })}
                  >
                    {SPECIALTY_OPTIONS.map((sp) => (
                      <option key={sp} value={sp}>
                        {sp}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="mv-field">
                  <label>Coverage Cities *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Lagos / Abuja / Port Harcourt"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                  />
                </div>

                <div className="mv-field">
                  <label>Dispatch Email (for Magic-Link Job Cards)</label>
                  <input
                    type="email"
                    placeholder="dispatch@partnerworkshop.com"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>

                <div className="mv-field">
                  <label>Phone Number</label>
                  <input
                    type="text"
                    placeholder="+234 800 000 0000"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  />
                </div>

                <div className="mv-field">
                  <label>Contact Person / Desk</label>
                  <input
                    type="text"
                    placeholder="e.g. Corporate Fleet Desk"
                    value={form.contactPerson}
                    onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                  />
                </div>

                <div className="mv-field">
                  <label>Website</label>
                  <input
                    type="url"
                    placeholder="https://partnerworkshop.com"
                    value={form.website}
                    onChange={(e) => setForm({ ...form, website: e.target.value })}
                  />
                </div>

                <div className="mv-field mv-span-2">
                  <label>Headquarters / Workshop Address</label>
                  <input
                    type="text"
                    placeholder="Street address & industrial estate"
                    value={form.address}
                    onChange={(e) => setForm({ ...form, address: e.target.value })}
                  />
                </div>

                <div className="mv-field mv-span-2">
                  <label>SLA / Service Notes</label>
                  <textarea
                    rows={2}
                    placeholder="e.g. 24/7 towing, corporate SLA turnaround, OEM genuine parts"
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  />
                </div>

                <div className="mv-checkbox-row mv-span-2">
                  <label className="mv-checkbox">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    />
                    <span>Active (visible to all client portals)</span>
                  </label>
                  <label className="mv-checkbox">
                    <input
                      type="checkbox"
                      checked={form.isVerified}
                      onChange={(e) => setForm({ ...form, isVerified: e.target.checked })}
                    />
                    <span>ESN Verified Partner badge</span>
                  </label>
                </div>
              </div>

              <div className="mv-modal-actions">
                <button type="button" className="mv-btn-secondary" onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="mv-btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : editingVendor ? 'Save Changes' : 'Onboard Vendor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default MaintenanceVendorsPage;
