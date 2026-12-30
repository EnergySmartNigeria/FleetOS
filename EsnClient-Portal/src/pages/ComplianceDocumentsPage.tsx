import React, { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { useAppSelector } from '@/store';
import api from '@/services/api';

interface DocumentCatalogItem {
  type: string;
  label: string;
  core: boolean;
  hasExpiry: boolean;
}

interface VehicleDocumentRecord {
  id: string;
  vehicleId: string;
  documentType: string;
  customTitle?: string | null;
  documentNumber?: string | null;
  issueDate?: string | null;
  expiryDate?: string | null;
  fileUrl?: string | null;
  fileName?: string | null;
  renewalCost?: number | null;
  notes?: string | null;
  status?: string;
  daysRemaining?: number | null;
}

interface VehicleComplianceRow {
  vehicleId: string;
  plateNumber: string;
  make: string;
  model: string;
  year: number | null;
  region: string | null;
  assignedDriver: string | null;
  overallStatus: 'COMPLIANT' | 'INCOMPLETE' | 'EXPIRING_SOON' | 'EXPIRED';
  documents: Record<string, { status: string; daysRemaining: number | null; document: VehicleDocumentRecord | null }>;
  customDocuments: VehicleDocumentRecord[];
  coreTotal: number;
  corePresent: number;
}

interface DriverLicenseRow {
  driverId: string;
  fullName: string;
  staffId: string | null;
  phoneNumber: string | null;
  region: string | null;
  licenseNumber: string | null;
  licenseExpiry: string | null;
  assignedVehicle: string | null;
  status: string;
  daysRemaining: number | null;
}

interface ComplianceOverviewResponse {
  catalog: DocumentCatalogItem[];
  summary: {
    totalVehicles: number;
    compliantVehicles: number;
    expiring30Days: number;
    expiredCount: number;
    missingDocsCount: number;
    totalDrivers: number;
  };
  vehicles: VehicleComplianceRow[];
  driverLicenses: DriverLicenseRow[];
}

const CORE_COLUMNS = [
  { type: 'VEHICLE_LICENSE', short: 'Veh. License' },
  { type: 'INSURANCE', short: 'Insurance' },
  { type: 'ROADWORTHINESS', short: 'Roadworthiness' },
  { type: 'HACKNEY_PERMIT', short: 'Hackney' },
  { type: 'CMR', short: 'CMR' },
];

const EXTRA_COLUMNS = [
  { type: 'PROOF_OF_OWNERSHIP', short: 'Ownership' },
  { type: 'HEAVY_DUTY_PERMIT', short: 'Heavy Duty' },
  { type: 'TINTED_PERMIT', short: 'Tinted' },
  { type: 'TRACKER_CERT', short: 'Tracker Cert' },
];

function statusPill(status: string, daysRemaining: number | null): { label: string; cls: string } {
  if (status === 'EXPIRED') {
    return {
      label: daysRemaining != null ? `Expired (${Math.abs(daysRemaining)}d)` : 'Expired',
      cls: 'bg-red-50 text-red-700 border border-red-200',
    };
  }
  if (status === 'EXPIRING_SOON') {
    return {
      label: daysRemaining != null ? `${daysRemaining}d left` : 'Expiring',
      cls: 'bg-amber-50 text-amber-700 border border-amber-200',
    };
  }
  if (status === 'VALID') {
    return {
      label: daysRemaining != null ? `Valid (${daysRemaining}d)` : 'Valid',
      cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    };
  }
  if (status === 'NO_EXPIRY') {
    return {
      label: 'On File',
      cls: 'bg-blue-50 text-blue-700 border border-blue-200',
    };
  }
  return {
    label: 'Missing',
    cls: 'bg-gray-100 text-gray-500 border border-gray-200',
  };
}

const ComplianceDocumentsPage: React.FC = () => {
  const user = useAppSelector((state) => state.auth.user) as any;
  const userRegion: string | null = user?.region || null;
  const accessRole: string | null = user?.accessRole || null;
  const isReadOnly = accessRole === 'EXECUTIVE_VIEWER';
  const companyRegions: string[] = Array.isArray(user?.companyRegions) ? user.companyRegions : [];

  const [data, setData] = useState<ComplianceOverviewResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [activeTab, setActiveTab] = useState<'vehicles' | 'drivers'>('vehicles');
  const [search, setSearch] = useState<string>('');
  const [regionFilter, setRegionFilter] = useState<string>(userRegion || 'ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  // Upload / Renew Modal state
  const [showModal, setShowModal] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [modalError, setModalError] = useState<string>('');
  const [selectedExistingDoc, setSelectedExistingDoc] = useState<VehicleDocumentRecord | null>(null);
  const [form, setForm] = useState({
    vehicleId: '',
    documentType: 'VEHICLE_LICENSE',
    customTitle: '',
    documentNumber: '',
    issueDate: '',
    expiryDate: '',
    renewalCost: '',
    notes: '',
    fileDataUrl: '',
    fileName: '',
  });

  const apiOrigin = (import.meta.env['VITE_API_BASE_URL'] || 'https://staging-api.energysmartng.com/api/v1').replace(/\/api\/v1\/?$/, '');

  const loadOverview = async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string> = {};
      if (!userRegion && regionFilter !== 'ALL') params['region'] = regionFilter;
      const res = await api.get('/client/compliance/overview', { params });
      setData(res.data);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load compliance overview.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regionFilter]);

  const availableRegions = useMemo(() => {
    const s = new Set<string>(companyRegions);
    (data?.vehicles || []).forEach((v) => { if (v.region) s.add(v.region); });
    return Array.from(s).sort();
  }, [companyRegions, data]);

  const filteredVehicles = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.vehicles || []).filter((v) => {
      if (statusFilter !== 'ALL' && v.overallStatus !== statusFilter) return false;
      if (!q) return true;
      return (
        v.plateNumber.toLowerCase().includes(q) ||
        `${v.make} ${v.model}`.toLowerCase().includes(q) ||
        (v.region || '').toLowerCase().includes(q) ||
        (v.assignedDriver || '').toLowerCase().includes(q)
      );
    });
  }, [data, search, statusFilter]);

  const filteredDrivers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data?.driverLicenses || []).filter((d) => {
      if (statusFilter !== 'ALL') {
        if (statusFilter === 'COMPLIANT' && d.status !== 'VALID') return false;
        if (statusFilter === 'EXPIRED' && d.status !== 'EXPIRED') return false;
        if (statusFilter === 'EXPIRING_SOON' && d.status !== 'EXPIRING_SOON') return false;
        if (statusFilter === 'INCOMPLETE' && d.status !== 'MISSING') return false;
      }
      if (!q) return true;
      return (
        d.fullName.toLowerCase().includes(q) ||
        (d.licenseNumber || '').toLowerCase().includes(q) ||
        (d.region || '').toLowerCase().includes(q) ||
        (d.assignedVehicle || '').toLowerCase().includes(q)
      );
    });
  }, [data, search, statusFilter]);

  const openDocumentModal = (vehicleId: string, documentType: string, existing?: VehicleDocumentRecord | null) => {
    setSelectedExistingDoc(existing || null);
    setForm({
      vehicleId,
      documentType,
      customTitle: existing?.customTitle || '',
      documentNumber: existing?.documentNumber || '',
      issueDate: existing?.issueDate || '',
      expiryDate: existing?.expiryDate || '',
      renewalCost: existing?.renewalCost != null ? String(existing.renewalCost) : '',
      notes: existing?.notes || '',
      fileDataUrl: '',
      fileName: existing?.fileName || '',
    });
    setModalError('');
    setShowModal(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setModalError('File must be under 5 MB (PDF, PNG, JPG, WEBP).');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((prev) => ({
        ...prev,
        fileDataUrl: String(reader.result || ''),
        fileName: file.name,
      }));
    };
    reader.readAsDataURL(file);
  };

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    setModalError('');
    if (!form.vehicleId || !form.documentType) {
      setModalError('Please select a vehicle and document type.');
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, any> = {
        vehicleId: form.vehicleId,
        documentType: form.documentType,
      };
      if (form.customTitle.trim()) payload['customTitle'] = form.customTitle.trim();
      if (form.documentNumber.trim()) payload['documentNumber'] = form.documentNumber.trim();
      if (form.issueDate.trim()) payload['issueDate'] = form.issueDate.trim();
      if (form.expiryDate.trim()) payload['expiryDate'] = form.expiryDate.trim();
      if (form.renewalCost.trim()) payload['renewalCost'] = Number(form.renewalCost);
      if (form.notes.trim()) payload['notes'] = form.notes.trim();
      if (form.fileDataUrl) {
        payload['fileDataUrl'] = form.fileDataUrl;
        payload['fileName'] = form.fileName;
      }
      await api.post('/client/compliance/documents', payload);
      setShowModal(false);
      await loadOverview();
    } catch (err: any) {
      setModalError(err?.response?.data?.message || err?.message || 'Failed to save document.');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    if (!window.confirm('Delete this document record?')) return;
    try {
      await api.delete(`/client/compliance/documents/${docId}`);
      setShowModal(false);
      await loadOverview();
    } catch (err: any) {
      setModalError(err?.response?.data?.message || 'Could not delete document.');
    }
  };

  const summary = data?.summary || {
    totalVehicles: 0,
    compliantVehicles: 0,
    expiring30Days: 0,
    expiredCount: 0,
    missingDocsCount: 0,
    totalDrivers: 0,
  };

  return (
    <DashboardLayout>
      <PageHeader />

      <main className="flex-1 overflow-y-auto bg-gray-50">
        <div className="px-4 sm:px-6 lg:px-8 py-8 max-w-7xl mx-auto space-y-6">
          {/* Header */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-2xl font-bold text-gray-900">Compliance &amp; Documents</h1>
                {isReadOnly && (
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                    Read-Only View
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-500 mt-1">
                {userRegion
                  ? `Statutory vehicle particulars and driver license status for ${userRegion} region`
                  : 'Track Nigerian statutory vehicle particulars (License, Insurance, Roadworthiness, Hackney, CMR) and driver licenses'}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              {!isReadOnly && (
                <button
                  type="button"
                  onClick={() => openDocumentModal(data?.vehicles?.[0]?.vehicleId || '', 'VEHICLE_LICENSE', null)}
                  className="px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold hover:bg-green-700 transition"
                >
                  + Record / Update Document
                </button>
              )}
            </div>
          </div>

          {/* Expiry Tracking Notice */}
          <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            <strong>Expiry Monitoring &amp; Alerts Only:</strong> FleetOS tracks your statutory vehicle documents and driver&apos;s licenses and notifies you ahead of expiry — it does not renew government documents directly. Once renewed externally, update the new expiry date here to keep compliance status current.
          </div>

          {error && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">Compliant Vehicles</div>
              <div className="mt-2 text-2xl font-bold text-emerald-700">
                {summary.compliantVehicles} <span className="text-sm font-normal text-gray-400">/ {summary.totalVehicles}</span>
              </div>
              <div className="mt-1 text-xs text-gray-500">All 5 core particulars valid</div>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">Expiring ≤ 30 Days</div>
              <div className="mt-2 text-2xl font-bold text-amber-600">{summary.expiring30Days}</div>
              <div className="mt-1 text-xs text-gray-500">Vehicles &amp; driver licenses due soon</div>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">Expired (Action Needed)</div>
              <div className="mt-2 text-2xl font-bold text-red-600">{summary.expiredCount}</div>
              <div className="mt-1 text-xs text-gray-500">Expired — renew externally &amp; update date</div>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">Missing Core Docs</div>
              <div className="mt-2 text-2xl font-bold text-gray-900">{summary.missingDocsCount}</div>
              <div className="mt-1 text-xs text-gray-500">Statutory records not yet uploaded</div>
            </div>
          </div>

          {/* Tabs & Filters */}
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('vehicles')}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                  activeTab === 'vehicles' ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Vehicle Particulars ({data?.vehicles?.length || 0})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('drivers')}
                className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
                  activeTab === 'drivers' ? 'bg-green-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Driver Licenses ({data?.driverLicenses?.length || 0})
              </button>
            </div>

            <div className="flex flex-wrap gap-2 flex-1 lg:justify-end">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search plate, make, driver, region..."
                className="flex-1 min-w-[200px] max-w-xs px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
              />
              <select
                value={userRegion || regionFilter}
                disabled={Boolean(userRegion)}
                onChange={(e) => setRegionFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white disabled:bg-gray-100"
              >
                {!userRegion && <option value="ALL">All Regions</option>}
                {availableRegions.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="EXPIRED">Expired</option>
                <option value="EXPIRING_SOON">Expiring Soon</option>
                <option value="INCOMPLETE">Missing Docs</option>
                <option value="COMPLIANT">Compliant</option>
              </select>
            </div>
          </div>

          {/* Vehicle Compliance Matrix */}
          {activeTab === 'vehicles' && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              {loading ? (
                <div className="p-12 text-center text-sm text-gray-500">Loading compliance matrix...</div>
              ) : filteredVehicles.length === 0 ? (
                <div className="p-12 text-center text-sm text-gray-500">No vehicles match the selected filters.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Vehicle</th>
                        {CORE_COLUMNS.map((c) => (
                          <th key={c.type} className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase">{c.short}</th>
                        ))}
                        <th className="px-3 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Other Permits</th>
                        {!isReadOnly && <th className="px-4 py-3 text-right text-xs font-semibold text-gray-500 uppercase">Action</th>}
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-100">
                      {filteredVehicles.map((v) => {
                        const extrasPresent = EXTRA_COLUMNS.filter((ex) => v.documents[ex.type]?.document).length + v.customDocuments.length;
                        return (
                          <tr key={v.vehicleId} className="hover:bg-gray-50 transition">
                            <td className="px-4 py-3.5 whitespace-nowrap">
                              <div className="text-sm font-bold text-gray-900">{v.plateNumber}</div>
                              <div className="text-xs text-gray-500">
                                {[v.make, v.model, v.year].filter(Boolean).join(' ') || 'Vehicle'}
                                {v.region ? ` • ${v.region}` : ''}
                              </div>
                            </td>
                            {CORE_COLUMNS.map((col) => {
                              const cell = v.documents[col.type] || { status: 'MISSING', daysRemaining: null, document: null };
                              const pill = statusPill(cell.status, cell.daysRemaining);
                              return (
                                <td key={col.type} className="px-3 py-3.5 whitespace-nowrap">
                                  <button
                                    type="button"
                                    disabled={isReadOnly && !cell.document}
                                    onClick={() => openDocumentModal(v.vehicleId, col.type, cell.document)}
                                    className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold transition hover:opacity-80 ${pill.cls}`}
                                    title={cell.document?.expiryDate ? `Expires ${cell.document.expiryDate}` : 'Click to upload'}
                                  >
                                    {pill.label}
                                  </button>
                                </td>
                              );
                            })}
                            <td className="px-3 py-3.5 whitespace-nowrap">
                              <div className="flex flex-wrap gap-1">
                                {EXTRA_COLUMNS.map((ex) => {
                                  const cell = v.documents[ex.type];
                                  if (!cell?.document) return null;
                                  const pill = statusPill(cell.status, cell.daysRemaining);
                                  return (
                                    <button
                                      key={ex.type}
                                      type="button"
                                      onClick={() => openDocumentModal(v.vehicleId, ex.type, cell.document)}
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${pill.cls}`}
                                    >
                                      {ex.short}
                                    </button>
                                  );
                                })}
                                {v.customDocuments.map((cd) => (
                                  <button
                                    key={cd.id}
                                    type="button"
                                    onClick={() => openDocumentModal(v.vehicleId, 'CUSTOM', cd)}
                                    className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200"
                                  >
                                    {cd.customTitle || 'Custom'}
                                  </button>
                                ))}
                                {extrasPresent === 0 && <span className="text-xs text-gray-400">—</span>}
                              </div>
                            </td>
                            {!isReadOnly && (
                              <td className="px-4 py-3.5 whitespace-nowrap text-right">
                                <button
                                  type="button"
                                  onClick={() => openDocumentModal(v.vehicleId, 'VEHICLE_LICENSE', v.documents['VEHICLE_LICENSE']?.document || null)}
                                  className="px-3 py-1.5 rounded-lg border border-gray-300 text-xs font-semibold text-gray-700 hover:bg-gray-100"
                                >
                                  + Record / Update
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Driver Licenses Tab */}
          {activeTab === 'drivers' && (
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
              {loading ? (
                <div className="p-12 text-center text-sm text-gray-500">Loading driver licenses...</div>
              ) : filteredDrivers.length === 0 ? (
                <div className="p-12 text-center text-sm text-gray-500">No drivers match the selected filters.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-gray-200">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Driver</th>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Region &amp; Vehicle</th>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">License Number</th>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Expiry Date</th>
                        <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Status</th>
                      </tr>
                    </thead>
                    <tbody className="bg-white divide-y divide-gray-100">
                      {filteredDrivers.map((d) => {
                        const pill = statusPill(d.status, d.daysRemaining);
                        return (
                          <tr key={d.driverId} className="hover:bg-gray-50">
                            <td className="px-5 py-3.5">
                              <div className="text-sm font-semibold text-gray-900">{d.fullName}</div>
                              <div className="text-xs text-gray-500">{d.staffId || d.phoneNumber || '—'}</div>
                            </td>
                            <td className="px-5 py-3.5 text-sm text-gray-700">
                              <div>{d.region || 'Unassigned'}</div>
                              <div className="text-xs text-gray-500">{d.assignedVehicle || 'No vehicle assigned'}</div>
                            </td>
                            <td className="px-5 py-3.5 text-xs font-mono text-gray-800">{d.licenseNumber || '—'}</td>
                            <td className="px-5 py-3.5 text-sm text-gray-700">{d.licenseExpiry || 'Not Set'}</td>
                            <td className="px-5 py-3.5">
                              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold ${pill.cls}`}>
                                {pill.label}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Upload / Renew Document Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">
                {isReadOnly ? 'Document Details' : selectedExistingDoc ? 'Update Document Expiry Record' : 'Record Vehicle Document'}
              </h3>
              <button type="button" onClick={() => setShowModal(false)} className="text-gray-400 hover:text-gray-700 text-xl font-bold px-2">×</button>
            </div>
            <form onSubmit={handleSaveDocument} className="p-6 space-y-4">
              {modalError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">{modalError}</div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Vehicle *</label>
                  <select
                    required
                    disabled={isReadOnly}
                    value={form.vehicleId}
                    onChange={(e) => setForm({ ...form, vehicleId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white disabled:bg-gray-100"
                  >
                    <option value="">Select Vehicle</option>
                    {(data?.vehicles || []).map((v) => (
                      <option key={v.vehicleId} value={v.vehicleId}>{v.plateNumber} ({v.region || 'HQ'})</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Document Type *</label>
                  <select
                    required
                    disabled={isReadOnly}
                    value={form.documentType}
                    onChange={(e) => setForm({ ...form, documentType: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white disabled:bg-gray-100"
                  >
                    {(data?.catalog || []).map((c) => (
                      <option key={c.type} value={c.type}>{c.label}</option>
                    ))}
                  </select>
                </div>
                {form.documentType === 'CUSTOM' && (
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Custom Document Title *</label>
                    <input
                      type="text"
                      required
                      disabled={isReadOnly}
                      value={form.customTitle}
                      onChange={(e) => setForm({ ...form, customTitle: e.target.value })}
                      placeholder="e.g. NMDPRA Haulage Permit, Airport Pass"
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Certificate / Reference #</label>
                  <input
                    type="text"
                    disabled={isReadOnly}
                    value={form.documentNumber}
                    onChange={(e) => setForm({ ...form, documentNumber: e.target.value })}
                    placeholder="e.g. MVAA-2026-88412"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Recorded Cost (₦)</label>
                  <input
                    type="number"
                    disabled={isReadOnly}
                    value={form.renewalCost}
                    onChange={(e) => setForm({ ...form, renewalCost: e.target.value })}
                    placeholder="Optional cost"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Issue Date</label>
                  <input
                    type="date"
                    disabled={isReadOnly}
                    value={form.issueDate}
                    onChange={(e) => setForm({ ...form, issueDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Expiry Date</label>
                  <input
                    type="date"
                    disabled={isReadOnly}
                    value={form.expiryDate}
                    onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
              </div>

              {selectedExistingDoc?.fileUrl && (
                <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-between text-xs">
                  <span className="text-blue-800 font-medium">Attached Scan: {selectedExistingDoc.fileName || 'Document'}</span>
                  <a
                    href={`${apiOrigin}${selectedExistingDoc.fileUrl}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-blue-700 underline"
                  >
                    View / Download
                  </a>
                </div>
              )}

              {!isReadOnly && (
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Upload Scan / PDF (max 5 MB)</label>
                  <input
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    onChange={handleFileChange}
                    className="w-full text-xs text-gray-600"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">Notes</label>
                <textarea
                  rows={2}
                  disabled={isReadOnly}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional broker or expiry notes..."
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                <div>
                  {!isReadOnly && selectedExistingDoc && (
                    <button
                      type="button"
                      onClick={() => handleDeleteDocument(selectedExistingDoc.id)}
                      className="px-3.5 py-2 rounded-lg text-xs font-semibold text-red-600 border border-red-200 hover:bg-red-50"
                    >
                      Delete Document
                    </button>
                  )}
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className="px-4 py-2 rounded-lg text-sm font-semibold border border-gray-300 text-gray-700 hover:bg-gray-100"
                  >
                    {isReadOnly ? 'Close' : 'Cancel'}
                  </button>
                  {!isReadOnly && (
                    <button
                      type="submit"
                      disabled={saving}
                      className="px-4 py-2 rounded-lg text-sm font-semibold bg-green-600 text-white hover:bg-green-700 disabled:opacity-60"
                    >
                      {saving ? 'Saving...' : 'Save Document'}
                    </button>
                  )}
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default ComplianceDocumentsPage;
