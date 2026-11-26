import React, { useEffect, useMemo, useState } from 'react';
import DashboardLayout from '@/layouts/DashboardLayout';
import PageHeader from '@/components/PageHeader';
import { useAppSelector } from '@/store';
import api from '@/services/api';

interface DriverVehicle {
  id: string;
  plateNumber: string;
  make?: string;
  model?: string;
  year?: number;
  region?: string | null;
  currentMileage?: number;
}

interface DriverIncident {
  id: string;
  type?: string;
  severity?: string;
  createdAt?: string;
}

interface DriverRecord {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  licenseNumber: string;
  licenseExpiry?: string | null;
  staffId?: string | null;
  region?: string | null;
  isPoolDriver?: boolean;
  isEnrolledInTraining?: boolean;
  joinDate?: string;
  createdAt?: string;
  vehicles?: DriverVehicle[];
  incidents?: DriverIncident[];
}

interface DriverFormState {
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  licenseNumber: string;
  licenseExpiry: string;
  staffId: string;
  region: string;
  isPoolDriver: boolean;
}

const EMPTY_FORM: DriverFormState = {
  firstName: '',
  lastName: '',
  email: '',
  phoneNumber: '',
  licenseNumber: '',
  licenseExpiry: '',
  staffId: '',
  region: '',
  isPoolDriver: false,
};

function getLicenseStatus(expiry?: string | null): { label: string; cls: string; expiringSoon: boolean } {
  if (!expiry) {
    return { label: 'Not Set', cls: 'bg-gray-100 text-gray-600 border border-gray-200', expiringSoon: false };
  }
  const parsed = new Date(expiry);
  if (Number.isNaN(parsed.getTime())) {
    return { label: expiry, cls: 'bg-gray-100 text-gray-600 border border-gray-200', expiringSoon: false };
  }
  const now = new Date();
  const diffDays = Math.ceil((parsed.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { label: `Expired (${expiry})`, cls: 'bg-red-50 text-red-700 border border-red-200', expiringSoon: true };
  }
  if (diffDays <= 60) {
    return { label: `Expiring in ${diffDays}d`, cls: 'bg-amber-50 text-amber-700 border border-amber-200', expiringSoon: true };
  }
  return { label: `Valid until ${expiry}`, cls: 'bg-emerald-50 text-emerald-700 border border-emerald-200', expiringSoon: false };
}

const DriverProfilesPage: React.FC = () => {
  const user = useAppSelector((state) => state.auth.user) as any;
  const userRegion: string | null = user?.region || null;
  const companyRegions: string[] = Array.isArray(user?.companyRegions) ? user.companyRegions : [];

  const [drivers, setDrivers] = useState<DriverRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [search, setSearch] = useState<string>('');
  const [regionFilter, setRegionFilter] = useState<string>(userRegion || 'ALL');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'DEDICATED' | 'POOL'>('ALL');

  const [selectedDriver, setSelectedDriver] = useState<DriverRecord | null>(null);
  const [showFormModal, setShowFormModal] = useState<boolean>(false);
  const [editingDriver, setEditingDriver] = useState<DriverRecord | null>(null);
  const [form, setForm] = useState<DriverFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState<boolean>(false);
  const [formError, setFormError] = useState<string>('');

  const loadDrivers = async () => {
    setLoading(true);
    setError('');
    try {
      const params: Record<string, string> = {};
      if (!userRegion && regionFilter !== 'ALL') {
        params['region'] = regionFilter;
      }
      const res = await api.get('/client/vehicles/drivers', { params });
      const list = Array.isArray(res.data) ? res.data : (Array.isArray(res.data?.data) ? res.data.data : []);
      setDrivers(list);
    } catch (err: any) {
      setError(err?.response?.data?.message || err?.message || 'Failed to load driver profiles.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDrivers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [regionFilter]);

  const availableRegions = useMemo(() => {
    const set = new Set<string>(companyRegions);
    drivers.forEach((d) => {
      if (d.region) set.add(d.region);
      (d.vehicles || []).forEach((v) => {
        if (v.region) set.add(v.region);
      });
    });
    return Array.from(set).sort();
  }, [companyRegions, drivers]);

  const filteredDrivers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return drivers.filter((d) => {
      if (typeFilter === 'POOL' && !d.isPoolDriver) return false;
      if (typeFilter === 'DEDICATED' && d.isPoolDriver) return false;
      if (!q) return true;
      const fullName = `${d.firstName || ''} ${d.lastName || ''}`.toLowerCase();
      const plates = (d.vehicles || []).map((v) => v.plateNumber.toLowerCase()).join(' ');
      return (
        fullName.includes(q) ||
        (d.phoneNumber || '').toLowerCase().includes(q) ||
        (d.email || '').toLowerCase().includes(q) ||
        (d.staffId || '').toLowerCase().includes(q) ||
        (d.licenseNumber || '').toLowerCase().includes(q) ||
        (d.region || '').toLowerCase().includes(q) ||
        plates.includes(q)
      );
    });
  }, [drivers, search, typeFilter]);

  const kpis = useMemo(() => {
    const total = drivers.length;
    const assigned = drivers.filter((d) => Array.isArray(d.vehicles) && d.vehicles.length > 0).length;
    const pool = drivers.filter((d) => Boolean(d.isPoolDriver)).length;
    const expiring = drivers.filter((d) => getLicenseStatus(d.licenseExpiry).expiringSoon).length;
    return { total, assigned, pool, expiring };
  }, [drivers]);

  const openAddModal = () => {
    setEditingDriver(null);
    setForm({
      ...EMPTY_FORM,
      region: userRegion || availableRegions[0] || '',
    });
    setFormError('');
    setShowFormModal(true);
  };

  const openEditModal = (driver: DriverRecord) => {
    setEditingDriver(driver);
    setForm({
      firstName: driver.firstName || '',
      lastName: driver.lastName || '',
      email: driver.email || '',
      phoneNumber: driver.phoneNumber || '',
      licenseNumber: driver.licenseNumber || '',
      licenseExpiry: driver.licenseExpiry || '',
      staffId: driver.staffId || '',
      region: driver.region || userRegion || '',
      isPoolDriver: Boolean(driver.isPoolDriver),
    });
    setFormError('');
    setShowFormModal(true);
  };

  const handleSaveDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    if (!form.firstName.trim() || !form.lastName.trim() || !form.email.trim() || !form.phoneNumber.trim() || !form.licenseNumber.trim()) {
      setFormError('First name, last name, email, phone number, and license number are required.');
      return;
    }
    setSaving(true);
    try {
      const payload: Record<string, any> = {
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        email: form.email.trim().toLowerCase(),
        phoneNumber: form.phoneNumber.trim(),
        licenseNumber: form.licenseNumber.trim(),
        isPoolDriver: form.isPoolDriver,
      };
      if (form.licenseExpiry.trim()) payload['licenseExpiry'] = form.licenseExpiry.trim();
      if (form.staffId.trim()) payload['staffId'] = form.staffId.trim();
      if (form.region.trim()) payload['region'] = form.region.trim();

      if (editingDriver) {
        await api.put(`/client/vehicles/drivers/${editingDriver.id}`, payload);
      } else {
        await api.post('/client/vehicles/drivers', payload);
      }
      setShowFormModal(false);
      setSelectedDriver(null);
      await loadDrivers();
    } catch (err: any) {
      const msg = err?.response?.data?.message;
      setFormError(Array.isArray(msg) ? msg.join(', ') : (msg || err?.message || 'Failed to save driver.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteDriver = async (driver: DriverRecord) => {
    if (!window.confirm(`Remove driver ${driver.firstName} ${driver.lastName}?`)) return;
    try {
      await api.delete(`/client/vehicles/drivers/${driver.id}`);
      setSelectedDriver(null);
      await loadDrivers();
    } catch (err: any) {
      setError(err?.response?.data?.message || 'Could not remove driver.');
    }
  };

  return (
    <DashboardLayout>
      <PageHeader />

      <main className="flex-1 overflow-y-auto bg-gray-50">
        <div className="px-4 sm:px-6 lg:px-8 py-8 max-w-7xl mx-auto space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Driver Profiles</h1>
              <p className="text-sm text-gray-500 mt-1">
                {userRegion
                  ? `Directory of all fleet drivers in ${userRegion} region`
                  : 'Complete directory of your corporate drivers, licenses, regional assignments, and vehicle pairings'}
              </p>
            </div>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-semibold hover:bg-green-700 transition self-start sm:self-auto"
            >
              <span>+ Add Driver</span>
            </button>
          </div>
          {error && (
            <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">Total Drivers</div>
              <div className="mt-2 text-2xl font-bold text-gray-900">{kpis.total}</div>
              <div className="mt-1 text-xs text-gray-500">Registered across your fleet</div>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">Assigned to Vehicles</div>
              <div className="mt-2 text-2xl font-bold text-emerald-700">{kpis.assigned}</div>
              <div className="mt-1 text-xs text-gray-500">Paired with active vehicles</div>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">Pool / Relief Drivers</div>
              <div className="mt-2 text-2xl font-bold text-blue-700">{kpis.pool}</div>
              <div className="mt-1 text-xs text-gray-500">Available for shift coverage</div>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
              <div className="text-xs font-medium text-gray-500 uppercase tracking-wide">Licenses Expiring / Expired</div>
              <div className="mt-2 text-2xl font-bold text-amber-600">{kpis.expiring}</div>
              <div className="mt-1 text-xs text-gray-500">Within next 60 days</div>
            </div>
          </div>

          {/* Filters */}
          <div className="bg-white rounded-xl border border-gray-200 p-4 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by driver name, phone, email, staff ID, license #, or vehicle plate..."
              className="flex-1 px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
            />
            <div className="flex flex-wrap gap-2">
              <select
                value={userRegion || regionFilter}
                disabled={Boolean(userRegion)}
                onChange={(e) => setRegionFilter(e.target.value)}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white disabled:bg-gray-100"
              >
                {!userRegion && <option value="ALL">All Regions</option>}
                {availableRegions.map((r) => (
                  <option key={r} value={r}>{r}</option>
                ))}
              </select>

              <select
                value={typeFilter}
                onChange={(e) => setTypeFilter(e.target.value as 'ALL' | 'DEDICATED' | 'POOL')}
                className="px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
              >
                <option value="ALL">All Driver Types</option>
                <option value="DEDICATED">Dedicated Drivers</option>
                <option value="POOL">Pool / Relief Drivers</option>
              </select>
            </div>
          </div>

          {/* Driver Directory Table */}
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            {loading ? (
              <div className="p-12 text-center text-sm text-gray-500">Loading driver profiles...</div>
            ) : filteredDrivers.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <div className="text-base font-semibold text-gray-800">No drivers found</div>
                <p className="text-sm text-gray-500">
                  Add a driver using the "+ Add Driver" button above, or complete client onboarding to populate your driver roster.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-gray-200">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Driver</th>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Contact</th>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Region &amp; Type</th>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Assigned Vehicle</th>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Driver&apos;s License</th>
                      <th className="px-5 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">Safety</th>
                      <th className="px-5 py-3 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="bg-white divide-y divide-gray-100">
                    {filteredDrivers.map((d) => {
                      const initials = `${(d.firstName || '?')[0]}${(d.lastName || '')[0] || ''}`.toUpperCase();
                      const lic = getLicenseStatus(d.licenseExpiry);
                      const primaryVehicle = d.vehicles && d.vehicles.length > 0 ? d.vehicles[0] : null;
                      const incidentCount = Array.isArray(d.incidents) ? d.incidents.length : 0;

                      return (
                        <tr key={d.id} className="hover:bg-gray-50 transition">
                          <td className="px-5 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <div className="w-9 h-9 rounded-full bg-green-100 text-green-800 font-bold text-xs flex items-center justify-center flex-shrink-0">
                                {initials}
                              </div>
                              <div>
                                <div className="text-sm font-semibold text-gray-900">
                                  {d.firstName} {d.lastName === '-' ? '' : d.lastName}
                                </div>
                                <div className="text-xs text-gray-500">
                                  {d.staffId ? `Staff ID: ${d.staffId}` : `Joined ${d.joinDate ? new Date(d.joinDate).toLocaleDateString() : '—'}`}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="px-5 py-4 whitespace-nowrap">
                            <div className="text-sm text-gray-800">{d.phoneNumber || '—'}</div>
                            <div className="text-xs text-gray-500">{d.email || '—'}</div>
                          </td>
                          <td className="px-5 py-4 whitespace-nowrap">
                            <div className="flex flex-col gap-1 items-start">
                              <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700 border border-slate-200">
                                {d.region || primaryVehicle?.region || 'Unassigned Region'}
                              </span>
                              <span
                                className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-medium ${
                                  d.isPoolDriver
                                    ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                }`}
                              >
                                {d.isPoolDriver ? 'Pool / Relief' : 'Dedicated'}
                              </span>
                            </div>
                          </td>
                          <td className="px-5 py-4 whitespace-nowrap">
                            {primaryVehicle ? (
                              <div>
                                <div className="text-sm font-semibold text-gray-900">{primaryVehicle.plateNumber}</div>
                                <div className="text-xs text-gray-500">
                                  {[primaryVehicle.make, primaryVehicle.model, primaryVehicle.year].filter(Boolean).join(' ') || 'Assigned'}
                                  {d.vehicles && d.vehicles.length > 1 ? ` (+${d.vehicles.length - 1})` : ''}
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-gray-400">No vehicle assigned</span>
                            )}
                          </td>
                          <td className="px-5 py-4 whitespace-nowrap">
                            <div className="text-xs font-mono text-gray-800">{d.licenseNumber || '—'}</div>
                            <span className={`inline-flex mt-1 px-2 py-0.5 rounded-full text-[11px] font-medium ${lic.cls}`}>
                              {lic.label}
                            </span>
                          </td>
                          <td className="px-5 py-4 whitespace-nowrap">
                            <span
                              className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                incidentCount === 0
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {incidentCount === 0 ? 'Clean Record' : `${incidentCount} Incident${incidentCount > 1 ? 's' : ''}`}
                            </span>
                          </td>
                          <td className="px-5 py-4 whitespace-nowrap text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedDriver(d)}
                              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-gray-300 text-gray-700 hover:bg-gray-100 transition"
                            >
                              View Profile
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Driver Profile Detail Modal */}
      {selectedDriver && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-green-100 text-green-800 font-bold text-sm flex items-center justify-center">
                  {`${(selectedDriver.firstName || '?')[0]}${(selectedDriver.lastName || '')[0] || ''}`.toUpperCase()}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">
                    {selectedDriver.firstName} {selectedDriver.lastName === '-' ? '' : selectedDriver.lastName}
                  </h3>
                  <p className="text-xs text-gray-500">
                    {selectedDriver.staffId ? `Staff ID: ${selectedDriver.staffId} • ` : ''}
                    {selectedDriver.isPoolDriver ? 'Pool / Relief Driver' : 'Dedicated Fleet Driver'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDriver(null)}
                className="text-gray-400 hover:text-gray-700 text-xl font-bold px-2"
              >
                ×
              </button>
            </div>

            <div className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                  <div className="text-xs text-gray-500">Phone Number</div>
                  <div className="text-sm font-semibold text-gray-900 mt-0.5">{selectedDriver.phoneNumber || '—'}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                  <div className="text-xs text-gray-500">Email Address</div>
                  <div className="text-sm font-semibold text-gray-900 mt-0.5 break-all">{selectedDriver.email || '—'}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                  <div className="text-xs text-gray-500">Driver&apos;s License Number</div>
                  <div className="text-sm font-mono font-semibold text-gray-900 mt-0.5">{selectedDriver.licenseNumber || '—'}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                  <div className="text-xs text-gray-500">License Expiry</div>
                  <div className="mt-1">
                    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium ${getLicenseStatus(selectedDriver.licenseExpiry).cls}`}>
                      {getLicenseStatus(selectedDriver.licenseExpiry).label}
                    </span>
                  </div>
                </div>
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                  <div className="text-xs text-gray-500">Home Operating Region</div>
                  <div className="text-sm font-semibold text-gray-900 mt-0.5">{selectedDriver.region || 'Unassigned'}</div>
                </div>
                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                  <div className="text-xs text-gray-500">Safety Training</div>
                  <div className="text-sm font-semibold text-gray-900 mt-0.5">
                    {selectedDriver.isEnrolledInTraining ? 'Enrolled in Training' : 'Standard Standing'}
                  </div>
                </div>
              </div>

              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">Assigned Vehicles</h4>
                {selectedDriver.vehicles && selectedDriver.vehicles.length > 0 ? (
                  <div className="space-y-2">
                    {selectedDriver.vehicles.map((v) => (
                      <div key={v.id} className="p-3.5 rounded-xl border border-gray-200 flex items-center justify-between">
                        <div>
                          <div className="text-sm font-bold text-gray-900">{v.plateNumber}</div>
                          <div className="text-xs text-gray-500">
                            {[v.make, v.model, v.year].filter(Boolean).join(' ') || 'Vehicle'}
                            {v.region ? ` • ${v.region}` : ''}
                          </div>
                        </div>
                        {v.currentMileage != null && (
                          <div className="text-xs font-medium text-gray-600">
                            Odometer: {Number(v.currentMileage).toLocaleString()} km
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-500">
                    No vehicle currently assigned to this driver.
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => handleDeleteDriver(selectedDriver)}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold text-red-600 border border-red-200 hover:bg-red-50"
                >
                  Remove Driver
                </button>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const d = selectedDriver;
                      setSelectedDriver(null);
                      openEditModal(d);
                    }}
                    className="px-4 py-2 rounded-lg text-xs font-semibold bg-green-600 text-white hover:bg-green-700"
                  >
                    Edit Details
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedDriver(null)}
                    className="px-4 py-2 rounded-lg text-xs font-semibold border border-gray-300 text-gray-700 hover:bg-gray-100"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Driver Modal */}
      {showFormModal && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-gray-200 shadow-xl w-full max-w-xl max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-bold text-gray-900">
                {editingDriver ? 'Edit Driver Profile' : 'Add New Driver'}
              </h3>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="text-gray-400 hover:text-gray-700 text-xl font-bold px-2"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSaveDriver} className="p-6 space-y-4">
              {formError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {formError}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">First Name *</label>
                  <input
                    type="text"
                    required
                    value={form.firstName}
                    onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Last Name *</label>
                  <input
                    type="text"
                    required
                    value={form.lastName}
                    onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={form.phoneNumber}
                    onChange={(e) => setForm({ ...form, phoneNumber: e.target.value })}
                    placeholder="+2348012345678"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Driver&apos;s License # *</label>
                  <input
                    type="text"
                    required
                    value={form.licenseNumber}
                    onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">License Expiry Date</label>
                  <input
                    type="date"
                    value={form.licenseExpiry}
                    onChange={(e) => setForm({ ...form, licenseExpiry: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Staff / Employee ID</label>
                  <input
                    type="text"
                    value={form.staffId}
                    onChange={(e) => setForm({ ...form, staffId: e.target.value })}
                    placeholder="EMP-0142"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Home Region</label>
                  <input
                    type="text"
                    disabled={Boolean(userRegion)}
                    value={userRegion || form.region}
                    onChange={(e) => setForm({ ...form, region: e.target.value })}
                    placeholder="e.g. Lagos, Abuja / FCT"
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg disabled:bg-gray-100"
                  />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700 pt-1">
                <input
                  type="checkbox"
                  checked={form.isPoolDriver}
                  onChange={(e) => setForm({ ...form, isPoolDriver: e.target.checked })}
                  className="rounded border-gray-300"
                />
                <span>Pool / Relief Driver (rotates across multiple vehicles)</span>
              </label>
              <div className="flex justify-end gap-2 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => setShowFormModal(false)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold border border-gray-300 text-gray-700 hover:bg-gray-100"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-lg text-sm font-semibold bg-green-600 text-white hover:bg-green-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : (editingDriver ? 'Save Changes' : 'Create Driver')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
};

export default DriverProfilesPage;
