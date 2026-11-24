import React, { useState, useMemo } from 'react';
import type { MaintenanceVendor } from '@/services/settingsApi';
import type { WorkOrder } from '@/services/vehicleService';

const IconSvg: React.FC<{ className?: string | undefined; fill?: string | undefined; children: React.ReactNode }> = ({
  className = 'w-4 h-4',
  fill = 'none',
  children,
}) => (
  <svg className={className} fill={fill} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24">
    {children}
  </svg>
);

const Wrench = ({ className }: { className?: string }) => (
  <IconSvg className={className}><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z" /></IconSvg>
);
const Plus = ({ className }: { className?: string }) => (
  <IconSvg className={className}><path d="M12 5v14M5 12h14" /></IconSvg>
);
const Star = ({ className, fill }: { className?: string; fill?: string }) => (
  <IconSvg className={className} fill={fill || 'none'}><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></IconSvg>
);
const MapPin = ({ className }: { className?: string }) => (
  <IconSvg className={className}><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" /><circle cx="12" cy="10" r="3" /></IconSvg>
);
const Phone = ({ className }: { className?: string }) => (
  <IconSvg className={className}><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z" /></IconSvg>
);
const Mail = ({ className }: { className?: string }) => (
  <IconSvg className={className}><rect width="20" height="16" x="2" y="4" rx="2" /><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" /></IconSvg>
);
const Check = ({ className }: { className?: string }) => (
  <IconSvg className={className}><polyline points="20 6 9 17 4 12" /></IconSvg>
);
const Trash2 = ({ className }: { className?: string }) => (
  <IconSvg className={className}><polyline points="3 6 5 6 21 6" /><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" /></IconSvg>
);
const Search = ({ className }: { className?: string }) => (
  <IconSvg className={className}><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></IconSvg>
);
const Building2 = ({ className }: { className?: string }) => (
  <IconSvg className={className}><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z" /><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2" /><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2" /></IconSvg>
);
const CalendarPlus = ({ className }: { className?: string }) => (
  <IconSvg className={className}><rect width="18" height="18" x="3" y="4" rx="2" ry="2" /><line x1="16" x2="16" y1="2" y2="6" /><line x1="8" x2="8" y1="2" y2="6" /><line x1="3" x2="21" y1="10" y2="10" /><line x1="12" x2="12" y1="14" y2="18" /><line x1="10" x2="14" y1="16" y2="16" /></IconSvg>
);
const User = ({ className }: { className?: string }) => (
  <IconSvg className={className}><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></IconSvg>
);

interface MaintenanceVendorsTabProps {
  approvedVendors: MaintenanceVendor[];
  recommendedCatalog: MaintenanceVendor[];
  workOrders: WorkOrder[];
  loading: boolean;
  onAddVendor: (payload: Partial<MaintenanceVendor> & { name: string }) => Promise<void>;
  onTogglePreferred: (vendor: MaintenanceVendor) => Promise<void>;
  onDeleteVendor: (vendorId: string) => Promise<void>;
  onAssignWorkOrder: (vendorName: string) => void;
}

const SPECIALTIES = [
  'General Mechanical & Fleet',
  'Authorized Dealer',
  'Oil, Lube & Preventive Service',
  'Diagnostics, AC & Electrical',
  'Tyres, Brakes & Alignment',
  'Bodywork & Painting',
  'Heavy Duty & Commercial Fleet',
];

const API_ORIGIN = 'https://api.energysmartng.com';

const resolveVendorLogo = (logoUrl?: string): string | null => {
  if (!logoUrl) return null;
  if (logoUrl.startsWith('http://') || logoUrl.startsWith('https://') || logoUrl.startsWith('data:')) {
    return logoUrl;
  }
  return `${API_ORIGIN}${logoUrl.startsWith('/') ? '' : '/'}${logoUrl}`;
};

const MaintenanceVendorsTab: React.FC<MaintenanceVendorsTabProps> = ({
  approvedVendors,
  recommendedCatalog,
  workOrders,
  loading,
  onAddVendor,
  onTogglePreferred,
  onDeleteVendor,
  onAssignWorkOrder,
}) => {
  const [search, setSearch] = useState('');
  const [specialtyFilter, setSpecialtyFilter] = useState('All');
  const [showAddModal, setShowAddModal] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [customForm, setCustomForm] = useState({
    name: '',
    specialty: 'General Mechanical & Fleet',
    city: 'Lagos',
    address: '',
    contactPerson: '',
    phone: '',
    email: '',
    isPreferred: false,
  });

  const approvedNamesSet = useMemo(
    () => new Set(approvedVendors.map((v) => v.name.toLowerCase())),
    [approvedVendors]
  );

  // Real work-order stats per vendor name
  const statsByVendor = useMemo(() => {
    const map: Record<string, { jobs: number; completed: number; totalCost: number }> = {};
    for (const wo of workOrders) {
      const key = (wo.serviceCenter || '').trim().toLowerCase();
      if (!key) continue;
      if (!map[key]) map[key] = { jobs: 0, completed: 0, totalCost: 0 };
      map[key].jobs += 1;
      if (wo.status === 'COMPLETED') map[key].completed += 1;
      map[key].totalCost += Number(wo.cost || 0);
    }
    return map;
  }, [workOrders]);

  const sortedApproved = useMemo(
    () =>
      [...approvedVendors].sort((a, b) => {
        if (Boolean(b.isPreferred) !== Boolean(a.isPreferred)) {
          return b.isPreferred ? 1 : -1;
        }
        return a.name.localeCompare(b.name);
      }),
    [approvedVendors]
  );

  const filteredCatalog = useMemo(() => {
    const q = search.trim().toLowerCase();
    return recommendedCatalog.filter((item) => {
      if (specialtyFilter !== 'All' && !item.specialty.toLowerCase().includes(specialtyFilter.toLowerCase())) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.specialty.toLowerCase().includes(q) ||
        item.city.toLowerCase().includes(q)
      );
    });
  }, [recommendedCatalog, search, specialtyFilter]);

  const handleSelectRecommended = async (item: MaintenanceVendor) => {
    setSavingId(item.id);
    try {
      await onAddVendor({ ...item, source: 'esn' });
    } finally {
      setSavingId(null);
    }
  };

  const handleCustomSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customForm.name.trim()) return;
    setSavingId('custom-new');
    try {
      await onAddVendor({ ...customForm, source: 'custom' });
      setCustomForm({
        name: '',
        specialty: 'General Mechanical & Fleet',
        city: 'Lagos',
        address: '',
        contactPerson: '',
        phone: '',
        email: '',
        isPreferred: false,
      });
      setShowAddModal(false);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Company Approved Maintenance Vendors */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-bold text-gray-900">
              Your Selected Maintenance Vendors ({approvedVendors.length})
            </h3>
            <p className="text-xs text-gray-500 mt-0.5">
              Selected workshops appear automatically in Work Orders and Maintenance Scheduling dropdowns.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold rounded-lg transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Add Custom Vendor
          </button>
        </div>

        {loading ? (
          <div className="bg-white border border-gray-200 rounded-xl p-10 text-center text-sm text-gray-500">
            Loading your maintenance vendors...
          </div>
        ) : sortedApproved.length === 0 ? (
          <div className="bg-gray-50 border border-dashed border-gray-300 rounded-xl p-8 text-center">
            <Wrench className="w-8 h-8 text-gray-400 mx-auto mb-2" />
            <p className="text-sm font-semibold text-gray-800">No maintenance vendors selected yet</p>
            <p className="text-xs text-gray-500 mt-1">
              Select trusted workshops from the partner directory below or add your own custom garage.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {sortedApproved.map((vendor) => {
              const st = statsByVendor[vendor.name.toLowerCase()] || { jobs: 0, completed: 0, totalCost: 0 };
              return (
                <div
                  key={vendor.id}
                  className="bg-white border border-gray-200 rounded-xl p-5 flex flex-col justify-between gap-4 hover:border-orange-300 hover:shadow-sm transition-all"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-orange-50 text-orange-600 flex items-center justify-center shrink-0">
                          <Building2 className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <h4 className="text-sm font-bold text-gray-900 truncate" title={vendor.name}>
                            {vendor.name}
                          </h4>
                          <span className="inline-block text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 mt-0.5">
                            {vendor.specialty}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onTogglePreferred(vendor)}
                        title={vendor.isPreferred ? 'Remove preferred status' : 'Mark as preferred vendor'}
                        className={`p-1.5 rounded-lg transition-colors ${
                          vendor.isPreferred
                            ? 'text-amber-500 bg-amber-50 hover:bg-amber-100'
                            : 'text-gray-400 hover:text-amber-500 hover:bg-gray-50'
                        }`}
                      >
                        <Star className="w-4 h-4" fill={vendor.isPreferred ? 'currentColor' : 'none'} />
                      </button>
                    </div>

                    <div className="space-y-1.5 text-xs text-gray-600 mt-3">
                      {vendor.city && (
                        <div className="flex items-center gap-2">
                          <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span className="truncate">{vendor.address ? `${vendor.address} • ${vendor.city}` : vendor.city}</span>
                        </div>
                      )}
                      {vendor.contactPerson && (
                        <div className="flex items-center gap-2">
                          <User className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span>{vendor.contactPerson}</span>
                        </div>
                      )}
                      {vendor.phone && (
                        <div className="flex items-center gap-2">
                          <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span>{vendor.phone}</span>
                        </div>
                      )}
                      {vendor.email && (
                        <div className="flex items-center gap-2">
                          <Mail className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                          <span className="truncate">{vendor.email}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="pt-3 border-t border-gray-100">
                    <div className="flex items-center justify-between text-xs text-gray-500 mb-3">
                      <span>{st.jobs} job{st.jobs === 1 ? '' : 's'} ({st.completed} done)</span>
                      <span className="font-semibold text-gray-800">₦{st.totalCost.toLocaleString()}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onAssignWorkOrder(vendor.name)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-orange-50 hover:bg-orange-100 text-orange-700 text-xs font-semibold rounded-lg transition-colors"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        Assign Work Order
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteVendor(vendor.id)}
                        title="Remove vendor"
                        className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Section 2: Recommended Partner Workshops Catalog */}
      <div className="pt-6 border-t border-gray-200">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-base font-bold text-gray-900">Recommended Fleet Workshops Directory</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              One-click select certified Nigerian service centers to add to your company&apos;s approved vendor list.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search workshops, city..."
                className="pl-9 pr-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 w-56"
              />
            </div>
            <select
              value={specialtyFilter}
              onChange={(e) => setSpecialtyFilter(e.target.value)}
              className="px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-700 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
            >
              <option value="All">All Specialties</option>
              <option value="Roadside">Roadside Rescue &amp; Towing</option>
              <option value="Multi-Brand">Multi-Brand Workshops</option>
              <option value="Authorized Dealer">Authorized Dealers</option>
              <option value="Mechanical">Mechanical &amp; Fleet</option>
              <option value="Oil">Oil &amp; Preventive</option>
              <option value="Diagnostics">Diagnostics &amp; AC</option>
              <option value="Heavy Duty">Heavy Duty</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredCatalog.map((item) => {
            const isSelected = approvedNamesSet.has(item.name.toLowerCase());
            const logoSrc = resolveVendorLogo(item.logoUrl);
            const initials = item.name
              .split(/\s+/)
              .slice(0, 2)
              .map((p) => p[0]?.toUpperCase() || '')
              .join('');
            return (
              <div
                key={item.id}
                className="bg-gray-50 border border-gray-200 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-white border border-gray-200 flex items-center justify-center overflow-hidden shrink-0">
                        {logoSrc ? (
                          <img src={logoSrc} alt={item.name} className="w-full h-full object-contain p-0.5" />
                        ) : (
                          <span className="text-xs font-bold text-orange-600">{initials}</span>
                        )}
                      </div>
                      <h4 className="text-sm font-bold text-gray-900 truncate">{item.name}</h4>
                    </div>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white border border-gray-200 text-gray-600 shrink-0">
                      {item.isVerified ? 'Verified' : 'Partner'}
                    </span>
                  </div>
                  <p className="text-xs font-medium text-orange-600 mt-1">{item.specialty}</p>
                  <div className="text-xs text-gray-500 mt-2 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                      <span>{item.city}</span>
                    </div>
                    {item.phone && (
                      <div className="flex items-center gap-1.5">
                        <Phone className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        <span>{item.phone}</span>
                      </div>
                    )}
                  </div>
                </div>

                {isSelected ? (
                  <div className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
                    <Check className="w-3.5 h-3.5" />
                    Selected in Your Vendors
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={savingId === item.id}
                    onClick={() => handleSelectRecommended(item)}
                    className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-lg bg-white hover:bg-orange-50 border border-gray-300 hover:border-orange-300 text-gray-800 hover:text-orange-700 text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    {savingId === item.id ? 'Adding...' : 'Select Vendor'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Add Custom Vendor Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={() => setShowAddModal(false)}
        >
          <div
            className="bg-white rounded-2xl shadow-2xl w-full max-w-lg overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-gray-900">Add Maintenance Vendor</h3>
                <p className="text-xs text-gray-500 mt-0.5">Save an approved workshop or in-house garage for your fleet.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCustomSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Vendor / Workshop Name *</label>
                <input
                  type="text"
                  required
                  value={customForm.name}
                  onChange={(e) => setCustomForm({ ...customForm, name: e.target.value })}
                  placeholder="e.g. Lagos Fleet Auto Workshop"
                  className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">Specialty</label>
                  <select
                    value={customForm.specialty}
                    onChange={(e) => setCustomForm({ ...customForm, specialty: e.target.value })}
                    className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                  >
                    {SPECIALTIES.map((sp) => (
                      <option key={sp} value={sp}>{sp}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">City / State</label>
                  <input
                    type="text"
                    value={customForm.city}
                    onChange={(e) => setCustomForm({ ...customForm, city: e.target.value })}
                    placeholder="e.g. Ikeja, Lagos"
                    className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Workshop Address</label>
                <input
                  type="text"
                  value={customForm.address}
                  onChange={(e) => setCustomForm({ ...customForm, address: e.target.value })}
                  placeholder="Street address"
                  className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">Contact Person</label>
                  <input
                    type="text"
                    value={customForm.contactPerson}
                    onChange={(e) => setCustomForm({ ...customForm, contactPerson: e.target.value })}
                    placeholder="Workshop manager name"
                    className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1.5">Phone Number</label>
                  <input
                    type="tel"
                    value={customForm.phone}
                    onChange={(e) => setCustomForm({ ...customForm, phone: e.target.value })}
                    placeholder="e.g. 08012345678"
                    className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5">Email (Optional)</label>
                <input
                  type="email"
                  value={customForm.email}
                  onChange={(e) => setCustomForm({ ...customForm, email: e.target.value })}
                  placeholder="service@workshop.com"
                  className="w-full px-3.5 py-2.5 bg-white border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customForm.isPreferred}
                  onChange={(e) => setCustomForm({ ...customForm, isPreferred: e.target.checked })}
                  className="rounded border-gray-300 text-orange-500 focus:ring-orange-500"
                />
                Mark as Preferred Vendor (appears first in Work Order dropdowns)
              </label>

              <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-white border border-gray-200 text-gray-700 text-sm font-semibold rounded-xl hover:bg-gray-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingId === 'custom-new'}
                  className="px-5 py-2 bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold rounded-xl disabled:opacity-50"
                >
                  {savingId === 'custom-new' ? 'Saving...' : 'Save Vendor'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default MaintenanceVendorsTab;
