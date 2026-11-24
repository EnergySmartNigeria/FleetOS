import React, { useEffect, useMemo, useState } from 'react';
import { ImagePlus, Plus, Puzzle, RefreshCw, Save, Trash2 } from 'lucide-react';
import { apiService, type AdminIntegrationProviderRecord } from '../../services/api';
import './RegionalFuelPricesPage.css';

const CATEGORY_LABELS: Record<string, string> = {
  erp: 'ERP & Accounting',
  alerts: 'Alerts & Messaging',
  bi: 'BI & Spreadsheets',
  developer: 'Developer & Automation',
};

const IntegrationsDirectoryPage: React.FC = () => {
  const [providers, setProviders] = useState<AdminIntegrationProviderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'all' | 'erp' | 'alerts' | 'bi' | 'developer'>('all');
  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<AdminIntegrationProviderRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    shortCode: '',
    brandColor: '#0F172A',
    logoUrl: '',
    category: 'erp' as 'erp' | 'alerts' | 'bi' | 'developer',
    tagline: '',
    description: '',
    supportsJournalExport: true,
    isActive: true,
  });

  const loadProviders = async () => {
    setLoading(true);
    try {
      const data = await apiService.getAdminIntegrationProviders();
      setProviders(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to load integrations directory.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProviders();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return providers.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (q) {
        const hay = `${p.name} ${p.providerKey} ${p.tagline} ${p.description} ${p.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [providers, search, categoryFilter]);

  const openAddModal = () => {
    setEditing(null);
    setForm({
      name: '',
      shortCode: '',
      brandColor: '#0F172A',
      logoUrl: '',
      category: 'erp',
      tagline: '',
      description: '',
      supportsJournalExport: true,
      isActive: true,
    });
    setShowModal(true);
  };

  const openEditModal = (p: AdminIntegrationProviderRecord) => {
    setEditing(p);
    setForm({
      name: p.name,
      shortCode: p.shortCode,
      brandColor: p.brandColor || '#0F172A',
      logoUrl: p.logoUrl || '',
      category: p.category,
      tagline: p.tagline || '',
      description: p.description || '',
      supportsJournalExport: Boolean(p.supportsJournalExport),
      isActive: Boolean(p.isActive),
    });
    setShowModal(true);
  };

  const handleLogoFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setBanner({ type: 'error', text: 'Please select an image file (PNG, JPG, WebP, or SVG).' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (file.type === 'image/svg+xml' || file.size < 60 * 1024) {
        setForm((prev) => ({ ...prev, logoUrl: dataUrl }));
        return;
      }
      const img = new Image();
      img.onload = () => {
        const maxDim = 240;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          setForm((prev) => ({ ...prev, logoUrl: canvas.toDataURL('image/png') }));
        } else {
          setForm((prev) => ({ ...prev, logoUrl: dataUrl }));
        }
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      setBanner({ type: 'error', text: 'Integration name is required.' });
      return;
    }
    setSaving(true);
    setBanner(null);
    try {
      const payload = {
        name: form.name.trim(),
        shortCode: form.shortCode.trim() || undefined,
        brandColor: form.brandColor || '#0F172A',
        logoUrl: form.logoUrl.trim() || null,
        category: form.category,
        tagline: form.tagline.trim(),
        description: form.description.trim(),
        supportsJournalExport: form.supportsJournalExport,
        isActive: form.isActive,
      };
      if (editing) {
        await apiService.updateAdminIntegrationProvider(editing.id, payload);
        setBanner({ type: 'success', text: `Updated "${payload.name}" — logo and details synced to the Client Portal.` });
      } else {
        await apiService.createAdminIntegrationProvider(payload);
        setBanner({ type: 'success', text: `Added "${payload.name}" to the Integrations Directory.` });
      }
      setShowModal(false);
      await loadProviders();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.response?.data?.message || err?.message || 'Failed to save integration.' });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p: AdminIntegrationProviderRecord) => {
    if (!window.confirm(`Delete "${p.name}" from the Integrations Directory?`)) return;
    try {
      await apiService.deleteAdminIntegrationProvider(p.id);
      setBanner({ type: 'success', text: `Removed "${p.name}" from the directory.` });
      await loadProviders();
    } catch (err: any) {
      setBanner({ type: 'error', text: err?.message || 'Failed to delete integration.' });
    }
  };

  const logosUploadedCount = providers.filter((p) => Boolean(p.logoUrl)).length;

  return (
    <div className="rfp-page">
      <div className="rfp-header">
        <div>
          <h1 className="rfp-title">
            <Puzzle size={24} style={{ color: '#f97316' }} />
            Integrations &amp; ERP Directory
          </h1>
          <p className="rfp-subtitle">
            Upload official ERP and app logos, edit descriptions, or add new integrations shown to clients on the FleetOS Integrations page.
          </p>
        </div>
        <div className="rfp-header-actions">
          <button className="rfp-btn-secondary" onClick={loadProviders} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
          <button className="rfp-btn-primary" onClick={openAddModal}>
            <Plus size={15} /> Add Integration
          </button>
        </div>
      </div>

      {banner && (
        <div className={`rfp-banner ${banner.type}`}>
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontWeight: 700 }}>
            ✕
          </button>
        </div>
      )}

      {/* KPI Cards */}
      <div className="rfp-kpi-grid">
        <div className="rfp-kpi-card">
          <span className="rfp-kpi-label">Total Integrations</span>
          <strong className="rfp-kpi-value">{providers.length}</strong>
        </div>
        <div className="rfp-kpi-card">
          <span className="rfp-kpi-label">Official Logos Uploaded</span>
          <strong className="rfp-kpi-value" style={{ color: '#16a34a' }}>
            {logosUploadedCount} / {providers.length}
          </strong>
        </div>
        <div className="rfp-kpi-card">
          <span className="rfp-kpi-label">ERP &amp; Accounting</span>
          <strong className="rfp-kpi-value">
            {providers.filter((p) => p.category === 'erp').length}
          </strong>
        </div>
        <div className="rfp-kpi-card">
          <span className="rfp-kpi-label">Active Client Connections</span>
          <strong className="rfp-kpi-value" style={{ color: '#f97316' }}>
            {providers.reduce((sum, p) => sum + (p.connectionCount || 0), 0)}
          </strong>
        </div>
      </div>

      {/* Filters */}
      <div className="rfp-toolbar">
        <input
          type="text"
          className="rfp-search"
          placeholder="Search Dynamics 365, SAP, Odoo, Slack, Power BI..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <select
          className="rfp-select"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as any)}
        >
          <option value="all">All Categories</option>
          <option value="erp">ERP &amp; Accounting</option>
          <option value="alerts">Alerts &amp; Messaging</option>
          <option value="bi">BI &amp; Spreadsheets</option>
          <option value="developer">Developer &amp; Automation</option>
        </select>
      </div>

      {/* Table */}
      <div className="rfp-table-card">
        <table className="rfp-table">
          <thead>
            <tr>
              <th>Logo</th>
              <th>Integration</th>
              <th>Category</th>
              <th>Clients Connected</th>
              <th>Status</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '36px', color: '#64748b' }}>
                  Loading integrations directory...
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '36px', color: '#64748b' }}>
                  No integrations match your filter.
                </td>
              </tr>
            ) : (
              filtered.map((p) => (
                <tr key={p.id}>
                  <td>
                    {p.logoUrl ? (
                      <div className="rfp-logo-thumb">
                        <img src={p.logoUrl} alt={p.name} />
                      </div>
                    ) : (
                      <div
                        className="rfp-logo-thumb"
                        style={{
                          backgroundColor: p.brandColor || '#0F172A',
                          color: '#ffffff',
                          fontWeight: 700,
                          fontSize: '11px',
                        }}
                      >
                        {p.shortCode}
                      </div>
                    )}
                  </td>
                  <td>
                    <div style={{ fontWeight: 700, color: '#0f172a' }}>{p.name}</div>
                    <div style={{ fontSize: '12px', color: '#64748b' }}>{p.tagline}</div>
                  </td>
                  <td>
                    <span className="rfp-source-badge">{CATEGORY_LABELS[p.category] || p.category}</span>
                  </td>
                  <td style={{ fontWeight: 600 }}>{p.connectionCount || 0}</td>
                  <td>
                    <span
                      className="rfp-fuel-badge"
                      style={{
                        backgroundColor: p.isActive ? '#dcfce7' : '#f1f5f9',
                        color: p.isActive ? '#166534' : '#64748b',
                      }}
                    >
                      {p.isActive ? 'Active' : 'Hidden'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <button
                      className="rfp-btn-secondary"
                      style={{ height: '32px', padding: '0 12px', fontSize: '12px', marginRight: '8px', verticalAlign: 'middle' }}
                      onClick={() => openEditModal(p)}
                    >
                      <ImagePlus size={13} /> Edit / Logo
                    </button>
                    <button
                      className="rfp-icon-btn danger"
                      title="Delete integration"
                      onClick={() => handleDelete(p)}
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="rfp-modal-overlay" onClick={() => setShowModal(false)}>
          <div className="rfp-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '540px' }}>
            <div className="rfp-modal-header">
              <h2>{editing ? `Edit ${editing.name}` : 'Add Integration Provider'}</h2>
              <button onClick={() => setShowModal(false)} className="rfp-close-btn">✕</button>
            </div>
            <form onSubmit={handleSave} className="rfp-modal-body">
              <div className="rfp-form-group">
                <label>Integration Name *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Microsoft Dynamics 365"
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                <div className="rfp-form-group">
                  <label>Category</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value as any })}
                  >
                    <option value="erp">ERP &amp; Accounting</option>
                    <option value="alerts">Alerts &amp; Messaging</option>
                    <option value="bi">BI &amp; Spreadsheets</option>
                    <option value="developer">Developer / Webhook</option>
                  </select>
                </div>
                <div className="rfp-form-group">
                  <label>Short Code</label>
                  <input
                    type="text"
                    maxLength={8}
                    value={form.shortCode}
                    onChange={(e) => setForm({ ...form, shortCode: e.target.value })}
                    placeholder="D365"
                  />
                </div>
                <div className="rfp-form-group">
                  <label>Fallback Color</label>
                  <input
                    type="color"
                    value={form.brandColor}
                    onChange={(e) => setForm({ ...form, brandColor: e.target.value })}
                    style={{ height: '38px', padding: '2px' }}
                  />
                </div>
              </div>

              {/* Logo Upload + URL */}
              <div className="rfp-form-group">
                <label>Official Brand Logo (PNG, JPG, WebP, or SVG)</label>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '8px' }}>
                  <div
                    className="rfp-logo-thumb"
                    style={{
                      width: '56px',
                      height: '56px',
                      backgroundColor: form.logoUrl ? '#ffffff' : form.brandColor,
                      color: '#ffffff',
                      fontWeight: 700,
                    }}
                  >
                    {form.logoUrl ? <img src={form.logoUrl} alt="Preview" /> : form.shortCode || 'ERP'}
                  </div>
                  <div style={{ flex: 1 }}>
                    <input type="file" accept="image/*" onChange={handleLogoFileUpload} />
                    {form.logoUrl && (
                      <button
                        type="button"
                        onClick={() => setForm({ ...form, logoUrl: '' })}
                        style={{
                          marginTop: '6px',
                          background: 'none',
                          border: 'none',
                          color: '#dc2626',
                          fontSize: '12px',
                          cursor: 'pointer',
                          padding: 0,
                          fontWeight: 600,
                        }}
                      >
                        Remove logo
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="text"
                  value={form.logoUrl}
                  onChange={(e) => setForm({ ...form, logoUrl: e.target.value })}
                  placeholder="Or paste direct image URL (https://...)"
                />
              </div>

              <div className="rfp-form-group">
                <label>Tagline</label>
                <input
                  type="text"
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  placeholder="e.g. Business Central & Finance/Operations"
                />
              </div>

              <div className="rfp-form-group">
                <label>Description</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Brief description shown to clients..."
                  style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                />
              </div>

              <div style={{ display: 'flex', gap: '20px', marginTop: '4px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                  />
                  Visible on Client Portal
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={form.supportsJournalExport}
                    onChange={(e) => setForm({ ...form, supportsJournalExport: e.target.checked })}
                  />
                  Enable ERP CSV Journal Export
                </label>
              </div>

              <div className="rfp-modal-footer">
                <button type="button" className="rfp-btn-secondary" onClick={() => setShowModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="rfp-btn-primary" disabled={saving}>
                  <Save size={15} /> {saving ? 'Saving...' : 'Save Integration'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default IntegrationsDirectoryPage;
