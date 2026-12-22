import React, { useState, useEffect, useRef } from 'react';
import { useAppDispatch, useAppSelector } from '../../store';
import { useAdminProduct } from '../../context/AdminProductContext';
import {
  fetchCompanies,
  createCompany,
  updateCompany,
  deleteCompany,
  uploadCompanyLogo,
  selectCompanies,
  selectCompaniesLoading,
  selectCompaniesError,
} from '../../store/slices/companiesSlice';
import {
  Building2,
  CreditCard,
  Plus,
  MoreVertical,
  Mail,
  Phone,
  AlertCircle,
  Lock,
  Eye,
  EyeOff,
  LayoutGrid,
  List,
  Truck,
  Radio,
  Users,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Receipt,
  Puzzle,
  Edit2,
  Trash2,
  Wallet,
  Calendar,
  TrendingUp,
  TrendingDown,
  Flame,
  Gauge,
  Wrench,
} from 'lucide-react';
import { Modal, StatsCard } from '../ui';
import Button from '../ui/Button';
import InfoTooltip from '../ui/InfoTooltip';
import CompanyPortfolioAnalytics from '../dashboard/CompanyPortfolioAnalytics';
import { apiService } from '../../services/api';
import type {
  AdminDashboardSummary,
  AdminCompanyRecord,
  AdminCompanyFullDetails,
  CompanyPortfolioIntelligence,
  CompanyDeepIntelligence,
  CreateAdminCompanyRequest,
  UpdateAdminCompanyRequest,
  AdminMaintenanceVendorRecord,
} from '../../services/api';
import './CompanyPage.css';

const API_BASE = 'https://api.energysmartng.com';

const resolveLogoSrc = (logoUrl?: string | null): string | null => {
  if (!logoUrl) return null;
  if (logoUrl.startsWith('http://') || logoUrl.startsWith('https://') || logoUrl.startsWith('data:')) {
    return logoUrl;
  }
  return `${API_BASE}${logoUrl.startsWith('/') ? '' : '/'}${logoUrl}`;
};

const getCompanyInitials = (name: string) => {
  const parts = (name || 'CO').trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase();
};

interface CompanyActionDropdownProps {
  company: AdminCompanyRecord;
  onEdit: (company: AdminCompanyRecord) => void;
  onDelete: (id: string) => void;
  onView: (id: string) => void;
}

const CompanyActionDropdown: React.FC<CompanyActionDropdownProps> = ({ company, onEdit, onDelete, onView }) => {
  const [isOpen, setIsOpen] = useState(false);

  const handleAction = (e: React.MouseEvent, action: string) => {
    e.stopPropagation();
    setIsOpen(false);
    if (action === 'edit') onEdit(company);
    if (action === 'delete') onDelete(company.id);
    if (action === 'view') onView(company.id);
  };

  return (
    <div className="company-action-dropdown" onClick={(e) => e.stopPropagation()}>
      <button
        type="button"
        className="action-trigger"
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen(!isOpen);
        }}
        aria-label="More actions"
      >
        <MoreVertical size={16} />
      </button>

      {isOpen && (
        <>
          <div className="dropdown-overlay" onClick={(e) => { e.stopPropagation(); setIsOpen(false); }} />
          <div className="dropdown-menu">
            <button type="button" className="dropdown-item" onClick={(e) => handleAction(e, 'view')}>
              View Full Details
            </button>
            <button type="button" className="dropdown-item" onClick={(e) => handleAction(e, 'edit')}>
              Edit Company &amp; Logo
            </button>
            <button type="button" className="dropdown-item danger" onClick={(e) => handleAction(e, 'delete')}>
              Delete Company
            </button>
          </div>
        </>
      )}
    </div>
  );
};

const CompanyPage: React.FC = () => {
  const dispatch = useAppDispatch();
  const companies = useAppSelector(selectCompanies);
  const isLoading = useAppSelector(selectCompaniesLoading);
  const error = useAppSelector(selectCompaniesError);

  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [segmentFilter, setSegmentFilter] = useState<'all' | 'churn' | 'runway' | 'upsell' | 'healthy' | 'dormant'>('all');
  const [portfolioIntel, setPortfolioIntel] = useState<CompanyPortfolioIntelligence | null>(null);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Full 360° Company Detail View state
  const [activeCompanyId, setActiveCompanyId] = useState<string | null>(null);
  const [companyDetails, setCompanyDetails] = useState<AdminCompanyFullDetails | null>(null);
  const [deepIntel, setDeepIntel] = useState<CompanyDeepIntelligence | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [detailsTab, setDetailsTab] = useState<'insights' | 'vehicles' | 'cards' | 'users' | 'transactions' | 'settings'>('insights');
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const quickLogoInputRef = useRef<HTMLInputElement>(null);

  const { productMode, isLiteMode } = useAdminProduct();
  const [summary, setSummary] = useState<AdminDashboardSummary | null>(null);
  const [isLoadingSummary, setIsLoadingSummary] = useState(true);
  const [esnVendors, setEsnVendors] = useState<AdminMaintenanceVendorRecord[]>([]);

  const NIGERIA_REGION_PRESETS = [
    'Lagos',
    'South-West',
    'Abuja / FCT',
    'Port Harcourt / South-South',
    'North-West (Kano/Kaduna)',
    'South-East (Enugu/Onitsha)',
    'North-Central',
    'North-East',
  ];
  const [customRegionInput, setCustomRegionInput] = useState('');

  const [newCompanyForm, setNewCompanyForm] = useState<CreateAdminCompanyRequest & { confirmPassword?: string; regions?: string[]; productTier?: 'FLEETOS' | 'FLEETOS_LITE' }>({
    legalName: '',
    contactEmail: '',
    contactPhone: '',
    password: '',
    confirmPassword: '',
    lowBalanceThreshold: 25000,
    regions: ['Lagos'],
    productTier: 'FLEETOS',
    maintenanceMode: 'esn_partner',
    preferredMaintenanceVendorId: '',
    preferredMaintenancePartnerName: '',
    preferredMaintenancePartnerPhone: '',
    preferredMaintenancePartnerEmail: '',
    preferredMaintenancePartnerAddress: '',
  });
  const [newCompanyLogo, setNewCompanyLogo] = useState<File | null>(null);

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [editCompanyForm, setEditCompanyForm] = useState<UpdateAdminCompanyRequest & { id: string; currentLogoUrl?: string; regions?: string[]; productTier?: 'FLEETOS' | 'FLEETOS_LITE' }>({
    id: '',
    legalName: '',
    contactEmail: '',
    contactPhone: '',
    lowBalanceThreshold: 25000,
    regions: [],
    productTier: 'FLEETOS',
    currentLogoUrl: undefined,
    maintenanceMode: 'esn_partner',
    preferredMaintenanceVendorId: '',
    preferredMaintenancePartnerName: '',
    preferredMaintenancePartnerPhone: '',
    preferredMaintenancePartnerEmail: '',
    preferredMaintenancePartnerAddress: '',
  });

  const toggleRegion = (formType: 'new' | 'edit', region: string) => {
    const trimmed = region.trim();
    if (!trimmed) return;
    if (formType === 'new') {
      const cur = newCompanyForm.regions || [];
      const next = cur.includes(trimmed) ? cur.filter((r) => r !== trimmed) : [...cur, trimmed];
      setNewCompanyForm({ ...newCompanyForm, regions: next });
    } else {
      const cur = editCompanyForm.regions || [];
      const next = cur.includes(trimmed) ? cur.filter((r) => r !== trimmed) : [...cur, trimmed];
      setEditCompanyForm({ ...editCompanyForm, regions: next });
    }
  };
  const [editCompanyLogo, setEditCompanyLogo] = useState<File | null>(null);

  useEffect(() => {
    dispatch(fetchCompanies());

    const fetchSummary = async () => {
      try {
        setIsLoadingSummary(true);
        const [data, intel, vendors] = await Promise.all([
          apiService.getDashboardSummary(),
          apiService.getCompanyPortfolioIntelligence().catch(() => null),
          apiService.getMaintenanceVendors().catch(() => []),
        ]);
        setSummary(data);
        if (intel) setPortfolioIntel(intel);
        setEsnVendors(Array.isArray(vendors) ? vendors.filter((v) => v.isActive) : []);
      } catch (err) {
        console.error('Failed to fetch dashboard summary:', err);
      } finally {
        setIsLoadingSummary(false);
      }
    };

    fetchSummary();
  }, [dispatch]);

  const loadCompanyDetails = async (id: string) => {
    setActiveCompanyId(id);
    setLoadingDetails(true);
    setStatusNotice(null);
    setDeepIntel(null);
    try {
      const [full, intel] = await Promise.all([
        apiService.getAdminCompanyFullDetails(id),
        apiService.getCompanyDeepIntelligence(id).catch(() => null),
      ]);
      setCompanyDetails(full);
      setDeepIntel(intel);
    } catch (err: any) {
      console.error('Failed to load company full details:', err);
      alert(err?.message || 'Failed to load company details');
      setActiveCompanyId(null);
    } finally {
      setLoadingDetails(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-NG', {
      style: 'currency',
      currency: 'NGN',
      maximumFractionDigits: 0,
    }).format(amount || 0);
  };

  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('en-US').format(num || 0);
  };

  const handleAddCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newCompanyForm.password !== newCompanyForm.confirmPassword) {
      alert('Passwords do not match');
      return;
    }

    try {
      const { confirmPassword, ...submitData } = newCompanyForm;
      const newCompany = await dispatch(createCompany(submitData)).unwrap();

      if (newCompanyLogo) {
        await dispatch(uploadCompanyLogo({ id: newCompany.id, file: newCompanyLogo })).unwrap();
      }

      dispatch(fetchCompanies());
      setIsAddModalOpen(false);
      setNewCompanyForm({
        legalName: '',
        contactEmail: '',
        contactPhone: '',
        password: '',
        confirmPassword: '',
        lowBalanceThreshold: 25000,
        productTier: 'FLEETOS',
        maintenanceMode: 'esn_partner',
        preferredMaintenanceVendorId: '',
        preferredMaintenancePartnerName: '',
        preferredMaintenancePartnerPhone: '',
        preferredMaintenancePartnerEmail: '',
        preferredMaintenancePartnerAddress: '',
      });
      setNewCompanyLogo(null);
      setShowPassword(false);
      setShowConfirmPassword(false);
    } catch (err: any) {
      alert(err || 'Failed to create company');
    }
  };

  const handleUpdateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { id, currentLogoUrl: _ignored, ...data } = editCompanyForm;
      await dispatch(updateCompany({ id, data })).unwrap();

      let logoUpdated = false;
      if (editCompanyLogo) {
        await dispatch(uploadCompanyLogo({ id, file: editCompanyLogo })).unwrap();
        logoUpdated = true;
      }

      dispatch(fetchCompanies());
      if (activeCompanyId === id) {
        const refreshed = await apiService.getAdminCompanyFullDetails(id);
        setCompanyDetails(refreshed);
        setStatusNotice(
          logoUpdated
            ? `Company details & logo updated — the new logo is now live on the Client Portal for ${data.legalName}.`
            : `Updated details for ${data.legalName}.`
        );
      }

      setIsEditModalOpen(false);
      setEditCompanyLogo(null);
    } catch (err: any) {
      alert(err || 'Failed to update company');
    }
  };

  const handleQuickLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !activeCompanyId) return;
    setUploadingLogo(true);
    setStatusNotice(null);
    try {
      await dispatch(uploadCompanyLogo({ id: activeCompanyId, file })).unwrap();
      const refreshed = await apiService.getAdminCompanyFullDetails(activeCompanyId);
      setCompanyDetails(refreshed);
      dispatch(fetchCompanies());
      setStatusNotice(
        `Logo updated for ${refreshed.company.legalName} — it will automatically reflect on their Client Portal.`
      );
    } catch (err: any) {
      alert(err || 'Failed to upload company logo');
    } finally {
      setUploadingLogo(false);
      if (quickLogoInputRef.current) quickLogoInputRef.current.value = '';
    }
  };

  const handleDeleteCompany = async (id: string) => {
    if (window.confirm('Are you sure you want to delete this company?')) {
      try {
        await dispatch(deleteCompany(id)).unwrap();
        if (activeCompanyId === id) {
          setActiveCompanyId(null);
          setCompanyDetails(null);
        }
      } catch (err: any) {
        alert(err || 'Failed to delete company');
      }
    }
  };

  const handleEditClick = (company: AdminCompanyRecord) => {
    const ms = company.preferences?.maintenanceSetup || {};
    setEditCompanyForm({
      id: company.id,
      legalName: company.legalName,
      contactEmail: company.contactEmail,
      contactPhone: company.contactPhone || '',
      lowBalanceThreshold: company.lowBalanceThreshold ?? 25000,
      regions: Array.isArray((company as any).regions) ? (company as any).regions : [],
      productTier: (company.preferences as any)?.productTier === 'FLEETOS_LITE' ? 'FLEETOS_LITE' : 'FLEETOS',
      currentLogoUrl: company.logoUrl,
      maintenanceMode: ms.mode || 'esn_partner',
      preferredMaintenanceVendorId: ms.vendorId || '',
      preferredMaintenancePartnerName: ms.partnerName || '',
      preferredMaintenancePartnerPhone: ms.phone || '',
      preferredMaintenancePartnerEmail: ms.email || '',
      preferredMaintenancePartnerAddress: ms.address || '',
    });
    setEditCompanyLogo(null);
    setIsEditModalOpen(true);
  };

  const handleViewClick = (id: string) => {
    setDetailsTab('insights');
    loadCompanyDetails(id);
  };

  const tierCompanies = companies.filter((company) => {
    const tier = (company.preferences as any)?.productTier === 'FLEETOS_LITE' ? 'FLEETOS_LITE' : 'FLEETOS';
    if (productMode === 'FLEETOS_LITE') return tier === 'FLEETOS_LITE';
    if (productMode === 'FLEETOS') return tier === 'FLEETOS';
    return true;
  });

  const filteredCompanies = tierCompanies.filter((company) => {

    const matchesSearch =
      company.legalName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      company.contactEmail.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (company.contactPhone || '').toLowerCase().includes(searchTerm.toLowerCase());

    if (!matchesSearch) return false;
    if (segmentFilter === 'all') return true;

    const intel = portfolioIntel?.byCompanyId?.[company.id];
    if (!intel) return false;
    if (segmentFilter === 'churn') return intel.churnRisk || intel.healthTier === 'At Risk';
    if (segmentFilter === 'runway') return intel.lowRunway;
    if (segmentFilter === 'upsell') return intel.iotUpsell;
    if (segmentFilter === 'healthy') return intel.healthTier === 'Healthy';
    if (segmentFilter === 'dormant') return intel.healthTier === 'Dormant';
    return true;
  });

  // ── Render 360° Company Detail View when a company is selected ────────────
  if (activeCompanyId) {
    const comp = companyDetails?.company;
    const sum = companyDetails?.summary;
    const logoSrc = resolveLogoSrc(comp?.logoUrl);

    return (
      <div className="company-page company-detail-page">
        <div className="company-detail-topbar">
          <button
            type="button"
            className="back-to-companies-btn"
            onClick={() => {
              setActiveCompanyId(null);
              setCompanyDetails(null);
              setStatusNotice(null);
            }}
          >
            <ArrowLeft size={16} />
            <span>Back to Companies</span>
          </button>

          {comp && (
            <div className="company-detail-top-actions">
              <Button variant="secondary" size="sm" onClick={() => handleEditClick(comp)}>
                <Edit2 size={14} />
                Edit Company
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleDeleteCompany(comp.id)}
                style={{ color: '#dc2626', borderColor: '#fecaca' }}
              >
                <Trash2 size={14} />
                Delete
              </Button>
            </div>
          )}
        </div>

        {statusNotice && (
          <div className="company-sync-banner">
            <CheckCircle2 size={16} />
            <span>{statusNotice}</span>
            <button type="button" onClick={() => setStatusNotice(null)} aria-label="Dismiss">
              ✕
            </button>
          </div>
        )}

        {loadingDetails || !comp || !sum ? (
          <div className="company-detail-loading">
            <div className="spinner" />
            <p>Loading complete company profile, IoTs, cards, and activity...</p>
          </div>
        ) : (
          <>
            {/* Hero Profile Card */}
            <div className="company-hero-card">
              <div className="company-hero-left">
                <div className="company-hero-logo-box">
                  {logoSrc ? (
                    <img src={logoSrc} alt={comp.legalName} className="company-hero-logo-img" />
                  ) : (
                    <span className="company-initials-lg">{getCompanyInitials(comp.legalName)}</span>
                  )}
                  <input
                    ref={quickLogoInputRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleQuickLogoUpload}
                  />
                  <button
                    type="button"
                    className="logo-upload-overlay-btn"
                    onClick={() => quickLogoInputRef.current?.click()}
                    disabled={uploadingLogo}
                    title="Upload or replace logo (syncs to Client Portal)"
                  >
                    <Camera size={13} />
                    <span>{uploadingLogo ? 'Uploading...' : 'Change Logo'}</span>
                  </button>
                </div>

                <div className="company-hero-meta">
                  <div className="company-hero-title-row">
                    <h1>{comp.legalName}</h1>
                    <span
                      style={{
                        fontSize: 11.5,
                        fontWeight: 700,
                        textTransform: 'uppercase',
                        letterSpacing: '0.06em',
                        color: (comp.preferences as any)?.productTier === 'FLEETOS_LITE' ? '#0f766e' : '#c2410c',
                      }}
                    >
                      {(comp.preferences as any)?.productTier === 'FLEETOS_LITE' ? 'FleetOS Lite' : 'FleetOS Full Suite'}
                    </span>
                  </div>
                  <div className="company-hero-contacts">
                    <span><Mail size={14} /> {comp.contactEmail}</span>
                    <span><Phone size={14} /> {comp.contactPhone || 'No phone set'}</span>
                    <span><Calendar size={14} /> Joined {new Date(comp.createdAt).toLocaleDateString()}</span>
                    {!isLiteMode && (comp.preferences as any)?.productTier !== 'FLEETOS_LITE' && (
                      <span><AlertCircle size={14} /> Low Balance Alert: {formatCurrency(comp.lowBalanceThreshold ?? 5000)}</span>
                    )}
                    {comp.preferences?.maintenanceSetup && (
                      <span>
                        <Wrench size={14} /> Maintenance:{' '}
                        <strong>
                          {comp.preferences.maintenanceSetup.mode === 'in_house'
                            ? `In-House (${comp.preferences.maintenanceSetup.partnerName || 'Internal Workshop'})`
                            : comp.preferences.maintenanceSetup.partnerName || 'Not specified'}
                        </strong>
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 6-Metric Complete Summary Strip */}
            <div className="company-360-kpis">
              <div className="c360-kpi">
                <div className="c360-kpi-icon orange"><CreditCard size={18} /></div>
                <div>
                  <span className="c360-kpi-label">Fuel Cards</span>
                  <strong className="c360-kpi-value">{formatNumber(sum.totalCards)}</strong>
                  <span className="c360-kpi-sub">{sum.activeCards} active • {sum.lockedCards} locked</span>
                </div>
              </div>

              <div className="c360-kpi">
                <div className="c360-kpi-icon green"><Radio size={18} /></div>
                <div>
                  <span className="c360-kpi-label">IoTs Connected</span>
                  <strong className="c360-kpi-value">{formatNumber(sum.iotConnectedCount)}</strong>
                  <span className="c360-kpi-sub">of {formatNumber(sum.totalVehicles)} vehicles</span>
                </div>
              </div>

              <div className="c360-kpi">
                <div className="c360-kpi-icon blue"><Truck size={18} /></div>
                <div>
                  <span className="c360-kpi-label">Total Vehicles</span>
                  <strong className="c360-kpi-value">{formatNumber(sum.totalVehicles)}</strong>
                  <span className="c360-kpi-sub">Registered fleet</span>
                </div>
              </div>

              <div className="c360-kpi">
                <div className="c360-kpi-icon purple"><Users size={18} /></div>
                <div>
                  <span className="c360-kpi-label">Portal Users</span>
                  <strong className="c360-kpi-value">{formatNumber(sum.totalUsers)}</strong>
                  <span className="c360-kpi-sub">{sum.connectedIntegrationsCount} ERPs connected</span>
                </div>
              </div>

              <div className="c360-kpi">
                <div className="c360-kpi-icon slate"><Wallet size={18} /></div>
                <div>
                  <span className="c360-kpi-label">Total Balance</span>
                  <strong className="c360-kpi-value">{formatCurrency(comp.balance ?? 0)}</strong>
                  <span className="c360-kpi-sub">Cards + Wallet</span>
                </div>
              </div>

              <div className="c360-kpi">
                <div className="c360-kpi-icon amber"><Receipt size={18} /></div>
                <div>
                  <span className="c360-kpi-label">Transactions</span>
                  <strong className="c360-kpi-value">{formatNumber(sum.totalTransactions)}</strong>
                  <span className="c360-kpi-sub">Month: {formatCurrency(comp.monthlySpend ?? 0)}</span>
                </div>
              </div>
            </div>

            {/* Tabbed Complete Details */}
            <div className="company-360-panel">
              <div className="company-360-tabs">
                <button
                  type="button"
                  className={`c360-tab ${detailsTab === 'insights' ? 'active' : ''}`}
                  onClick={() => setDetailsTab('insights')}
                >
                  <i className="fi fi-rr-bulb" style={{ fontSize: 15, lineHeight: 1 }} aria-hidden="true" />
                  AI &amp; Data Insights
                </button>
                <button
                  type="button"
                  className={`c360-tab ${detailsTab === 'vehicles' ? 'active' : ''}`}
                  onClick={() => setDetailsTab('vehicles')}
                >
                  <Radio size={15} />
                  Vehicles &amp; IoTs ({companyDetails.vehicles.length})
                </button>
                <button
                  type="button"
                  className={`c360-tab ${detailsTab === 'cards' ? 'active' : ''}`}
                  onClick={() => setDetailsTab('cards')}
                >
                  <CreditCard size={15} />
                  Fuel Cards ({companyDetails.cards.length})
                </button>
                <button
                  type="button"
                  className={`c360-tab ${detailsTab === 'users' ? 'active' : ''}`}
                  onClick={() => setDetailsTab('users')}
                >
                  <Users size={15} />
                  Users ({companyDetails.users.length})
                </button>
                <button
                  type="button"
                  className={`c360-tab ${detailsTab === 'transactions' ? 'active' : ''}`}
                  onClick={() => setDetailsTab('transactions')}
                >
                  <Receipt size={15} />
                  Recent Transactions ({companyDetails.recentTransactions.length})
                </button>
                <button
                  type="button"
                  className={`c360-tab ${detailsTab === 'settings' ? 'active' : ''}`}
                  onClick={() => setDetailsTab('settings')}
                >
                  <Puzzle size={15} />
                  Integrations &amp; Alerts
                </button>
              </div>

              <div className="company-360-tab-body">
                {detailsTab === 'insights' && (
                  <div className="c360-insights-wrap">
                    {!deepIntel || !deepIntel.metrics ? (
                      <div className="c360-empty">No telemetry or spend history available yet for data science scoring.</div>
                    ) : (
                      <>
                        {/* Top Data Science Metrics Row */}
                        <div className="c360-ds-cards">
                          <div className="c360-ds-card">
                            <div className="c360-ds-head">
                              <span className="c360-ds-label">
                                <Gauge size={14} /> Account Health Score
                                <InfoTooltip
                                  align="left"
                                  title="Account Health Score (0–100)"
                                  description="Measures fleet engagement and funding stability for this company."
                                  formula="Activity (40) + 14d Trend (25) + Card Utilization (20) + Runway (15)"
                                />
                              </span>
                              <span className={`intel-tier-pill ${deepIntel.metrics.healthTier.toLowerCase().replace(' ', '-')}`}>
                                {deepIntel.metrics.healthTier}
                              </span>
                            </div>
                            <strong className="c360-ds-val">{deepIntel.metrics.healthScore} / 100</strong>
                            <div className="c360-progress-track">
                              <div
                                className={`c360-progress-fill ${deepIntel.metrics.healthTier.toLowerCase().replace(' ', '-')}`}
                                style={{ width: `${deepIntel.metrics.healthScore}%` }}
                              />
                            </div>
                          </div>

                          <div className="c360-ds-card">
                            <div className="c360-ds-head">
                              <span className="c360-ds-label">
                                <TrendingUp size={14} /> 30-Day Spend Forecast
                                <InfoTooltip
                                  align="center"
                                  title="30-Day Spend Forecast"
                                  description="Projected fuel card spend over the next 30 days using an exponentially weighted burn rate."
                                  formula="(60% × recent 14d daily avg + 40% × 30d daily avg) × 30"
                                />
                              </span>
                              <span className={`intel-trend-pill ${deepIntel.metrics.trendPct >= 0 ? 'up' : 'down'}`}>
                                {deepIntel.metrics.trendPct >= 0 ? <TrendingUp size={11} /> : <TrendingDown size={11} />}
                                {deepIntel.metrics.trendPct >= 0 ? '+' : ''}{deepIntel.metrics.trendPct}% (14d)
                              </span>
                            </div>
                            <strong className="c360-ds-val">{formatCurrency(deepIntel.metrics.projected30dSpend)}</strong>
                            <span className="c360-ds-sub">Avg burn: {formatCurrency(deepIntel.metrics.avgDailySpend)} / day</span>
                          </div>

                          <div className="c360-ds-card">
                            <div className="c360-ds-head">
                              <span className="c360-ds-label">
                                <Flame size={14} /> Balance Runway
                                <InfoTooltip
                                  align="center"
                                  title="Balance Runway (Days)"
                                  description="Estimated days until this company's combined card and wallet balance reaches zero at its current daily burn rate."
                                  formula="Total Balance ÷ Avg Daily Spend"
                                  actionTip="Notify the fleet manager to fund cards when runway drops below 7 days."
                                />
                              </span>
                              {deepIntel.metrics.lowRunway && <span className="intel-tier-pill at-risk">Top-Up Soon</span>}
                            </div>
                            <strong className="c360-ds-val">
                              {deepIntel.metrics.daysUntilDepletion !== null
                                ? `${deepIntel.metrics.daysUntilDepletion} days`
                                : 'No active burn'}
                            </strong>
                            <span className="c360-ds-sub">
                              {deepIntel.metrics.cardUtilizationPct}% cards active • {deepIntel.metrics.dormantCards} dormant
                            </span>
                          </div>

                          <div className="c360-ds-card">
                            <div className="c360-ds-head">
                              <span className="c360-ds-label">
                                <Radio size={14} /> IoT Penetration
                                <InfoTooltip
                                  align="right"
                                  title="IoT Telemetry Coverage"
                                  description="Percentage of this company's registered vehicles with an active GPS/IoT tracker IMEI linked."
                                  formula="(Vehicles with IMEI ÷ Total Vehicles) × 100"
                                  actionTip="Fleets with 5+ vehicles and <30% coverage are flagged as high-value IoT Upsell targets."
                                />
                              </span>
                              {deepIntel.metrics.iotUpsell && <span className="intel-tier-pill upsell">IoT Upsell</span>}
                            </div>
                            <strong className="c360-ds-val">{deepIntel.metrics.iotCoveragePct}%</strong>
                            <span className="c360-ds-sub">
                              {deepIntel.metrics.iotCount} of {deepIntel.metrics.vehicleCount} vehicles tracked
                            </span>
                          </div>
                        </div>

                        {/* Spend Trend + Forecast & Top Normalized Station Brands */}
                        <div className="c360-ds-two-col">
                          <div className="c360-info-box">
                            <h3>6-Month Spend Trend &amp; 30-Day Forecast</h3>
                            {deepIntel.monthlyTrend.length === 0 ? (
                              <p className="muted-dash">No monthly spend history yet.</p>
                            ) : (
                              <div className="c360-bar-chart">
                                {(() => {
                                  const maxSpend = Math.max(...deepIntel.monthlyTrend.map((m) => m.spend), 1);
                                  return deepIntel.monthlyTrend.map((m) => (
                                    <div key={m.label} className="c360-bar-col">
                                      <span className="c360-bar-amount">{formatCurrency(m.spend)}</span>
                                      <div className="c360-bar-track">
                                        <div
                                          className={`c360-bar-fill ${m.isForecast ? 'forecast' : ''}`}
                                          style={{ height: `${Math.max(8, Math.round((m.spend / maxSpend) * 100))}%` }}
                                        />
                                      </div>
                                      <span className={`c360-bar-label ${m.isForecast ? 'forecast' : ''}`}>{m.label}</span>
                                    </div>
                                  ));
                                })()}
                              </div>
                            )}
                          </div>

                          <div className="c360-info-box">
                            <h3>Top Normalized Station Brands (90d)</h3>
                            {deepIntel.topStations.length === 0 ? (
                              <p className="muted-dash">No station transactions recorded in the last 90 days.</p>
                            ) : (
                              <div className="c360-brand-bars">
                                {deepIntel.topStations.map((st) => (
                                  <div key={st.brand} className="c360-brand-row">
                                    <div className="c360-brand-top">
                                      <strong>{st.brand}</strong>
                                      <span>{formatCurrency(st.spend)} ({st.sharePct}%) • {st.txCount} txns</span>
                                    </div>
                                    <div className="c360-progress-track">
                                      <div className="c360-progress-fill brand" style={{ width: `${Math.max(4, st.sharePct)}%` }} />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Z-Score Vehicle Spend Outliers */}
                        <div className="c360-info-box" style={{ marginTop: '16px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                            <h3 style={{ margin: 0, display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                              Statistical Vehicle Spend Outliers (60d Z-Score &gt; 1.2σ)
                              <InfoTooltip
                                align="left"
                                title="Z-Score Vehicle Outlier Detection"
                                description="Flags vehicles whose 60-day fuel spend sits unusually far above the rest of this company's fleet average, helping spot potential fuel theft, card sharing, or heavy-duty anomalies."
                                formula="Z = (Vehicle 60d Spend − Fleet Mean) ÷ Fleet Std Dev"
                                actionTip="Audit vehicles above +2.2σ (High Outlier) against their odometer mileage or IoT GPS logs."
                              />
                            </h3>
                            <span style={{ fontSize: '12px', color: '#64748b' }}>
                              Fleet 60d Mean: <strong>{formatCurrency(deepIntel.fleetMean60dSpend)}</strong>
                            </span>
                          </div>
                          {deepIntel.vehicleOutliers.length === 0 ? (
                            <p className="muted-dash" style={{ margin: 0 }}>
                              No statistical spend outliers detected across this company's fleet.
                            </p>
                          ) : (
                            <div className="c360-table-wrap">
                              <table className="c360-table">
                                <thead>
                                  <tr>
                                    <th>Plate Number</th>
                                    <th>Vehicle</th>
                                    <th>60d Spend</th>
                                    <th>Avg Fill</th>
                                    <th>Swipes</th>
                                    <th>Z-Score</th>
                                    <th>Anomaly Level</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {deepIntel.vehicleOutliers.map((v) => (
                                    <tr key={v.id}>
                                      <td><strong className="mono-pill">{v.plateNumber}</strong></td>
                                      <td>{v.vehicle}</td>
                                      <td><strong>{formatCurrency(v.totalSpend)}</strong></td>
                                      <td>{formatCurrency(v.avgFill)}</td>
                                      <td>{v.txCount}</td>
                                      <td><span className="mono-pill">+{v.zScore}σ</span></td>
                                      <td>
                                        <span className={`intel-tier-pill ${v.severity === 'High' ? 'at-risk' : 'watch'}`}>
                                          {v.severity} Outlier
                                        </span>
                                      </td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                )}

                {detailsTab === 'vehicles' && (
                  <div className="c360-table-wrap">
                    <table className="c360-table">
                      <thead>
                        <tr>
                          <th>Plate Number</th>
                          <th>Vehicle</th>
                          <th>IoT Tracker Status</th>
                          <th>IMEI / Device</th>
                          <th>Assigned Driver</th>
                          <th>Department</th>
                        </tr>
                      </thead>
                      <tbody>
                        {companyDetails.vehicles.length === 0 ? (
                          <tr><td colSpan={6} className="c360-empty">No vehicles registered for this company yet.</td></tr>
                        ) : (
                          companyDetails.vehicles.map((v) => {
                            const hasIot = Boolean(v.imei && v.imei.trim());
                            const label = [v.make, v.model, v.year].filter(Boolean).join(' ') || '—';
                            return (
                              <tr key={v.id}>
                                <td><strong className="mono-pill">{v.plateNumber || 'No Plate'}</strong></td>
                                <td>{label}</td>
                                <td>
                                  <span className={`iot-pill ${hasIot ? 'connected' : 'offline'}`}>
                                    <span className="iot-dot" />
                                    {hasIot ? 'IoT Connected' : 'No IoT Linked'}
                                  </span>
                                </td>
                                <td>
                                  {hasIot ? (
                                    <div>
                                      <span className="mono-text">{v.imei}</span>
                                      {v.trackerModel && <span className="sub-line">{v.trackerModel}</span>}
                                    </div>
                                  ) : (
                                    <span className="muted-dash">—</span>
                                  )}
                                </td>
                                <td>{v.assignedDriver || <span className="muted-dash">Unassigned</span>}</td>
                                <td>{v.department || <span className="muted-dash">—</span>}</td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {detailsTab === 'cards' && (
                  <div className="c360-table-wrap">
                    <table className="c360-table">
                      <thead>
                        <tr>
                          <th>Card Number</th>
                          <th>Reference</th>
                          <th>Holder</th>
                          <th>Assigned Vehicle</th>
                          <th>Status</th>
                          <th>Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {companyDetails.cards.length === 0 ? (
                          <tr><td colSpan={6} className="c360-empty">No fuel cards issued to this company yet.</td></tr>
                        ) : (
                          companyDetails.cards.map((c) => (
                            <tr key={c.id}>
                              <td><span className="mono-text">{c.maskedCardNumber || 'N/A'}</span></td>
                              <td><span className="mono-pill">{c.cardReference || '—'}</span></td>
                              <td>{c.holderName || <span className="muted-dash">—</span>}</td>
                              <td>{c.vehiclePlate ? <strong className="mono-pill">{c.vehiclePlate}</strong> : <span className="muted-dash">Unassigned</span>}</td>
                              <td><span className={`status-badge ${(c.status || '').toLowerCase()}`}>{c.status}</span></td>
                              <td><strong>{formatCurrency(c.balance)}</strong></td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {detailsTab === 'users' && (
                  <div className="c360-table-wrap">
                    <table className="c360-table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Email</th>
                          <th>Phone</th>
                          <th>Role</th>
                          <th>Status</th>
                          <th>Joined</th>
                        </tr>
                      </thead>
                      <tbody>
                        {companyDetails.users.length === 0 ? (
                          <tr><td colSpan={6} className="c360-empty">No users found for this company.</td></tr>
                        ) : (
                          companyDetails.users.map((u) => (
                            <tr key={u.id}>
                              <td><strong>{[u.firstName, u.lastName].filter(Boolean).join(' ') || 'User'}</strong></td>
                              <td>{u.email}</td>
                              <td>{u.phoneNumber || <span className="muted-dash">—</span>}</td>
                              <td><span className="role-pill">{u.role}</span></td>
                              <td><span className={`status-badge ${(u.status || 'active').toLowerCase()}`}>{u.status || 'active'}</span></td>
                              <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {detailsTab === 'transactions' && (
                  <div className="c360-table-wrap">
                    <table className="c360-table">
                      <thead>
                        <tr>
                          <th>Date</th>
                          <th>Reference</th>
                          <th>Type</th>
                          <th>Description</th>
                          <th>Amount</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {companyDetails.recentTransactions.length === 0 ? (
                          <tr><td colSpan={6} className="c360-empty">No transactions recorded yet.</td></tr>
                        ) : (
                          companyDetails.recentTransactions.map((t) => (
                            <tr key={t.id}>
                              <td>{new Date(t.createdAt).toLocaleDateString()}</td>
                              <td><span className="mono-pill">{t.reference || '—'}</span></td>
                              <td style={{ textTransform: 'capitalize' }}>{(t.type || '').replace(/_/g, ' ')}</td>
                              <td>{t.description || '—'}</td>
                              <td><strong>{formatCurrency(Math.abs(Number(t.amount || 0)))}</strong></td>
                              <td><span className={`status-badge ${(t.status || '').toLowerCase()}`}>{t.status}</span></td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {detailsTab === 'settings' && (
                  <div className="c360-settings-grid">
                    <div className="c360-info-box">
                      <h3>Alert &amp; Onboarding Configuration</h3>
                      <div className="c360-kv-row">
                        <span>Alert Email</span>
                        <strong>{comp.preferences?.notifications?.recipientEmail || comp.contactEmail}</strong>
                      </div>
                      <div className="c360-kv-row">
                        <span>Alert Phone (SMS)</span>
                        <strong>{comp.preferences?.notifications?.recipientPhone || comp.contactPhone || 'Not set'}</strong>
                      </div>
                      <div className="c360-kv-row">
                        <span>Low Balance Threshold</span>
                        <strong>{formatCurrency(comp.lowBalanceThreshold ?? 25000)}</strong>
                      </div>
                      <div className="c360-kv-row">
                        <span>All-Time Card Spend</span>
                        <strong>{formatCurrency(comp.totalSpend ?? 0)}</strong>
                      </div>
                    </div>

                    <div className="c360-info-box">
                      <h3>Connected ERP &amp; App Integrations</h3>
                      {companyDetails.integrations.length === 0 ? (
                        <p className="muted-dash" style={{ margin: '8px 0 0' }}>
                          No ERP or messaging integrations connected yet.
                        </p>
                      ) : (
                        <div className="c360-integrations-list">
                          {companyDetails.integrations.map((integ) => (
                            <div key={integ.id} className="c360-kv-row">
                              <span style={{ textTransform: 'capitalize' }}>{integ.providerKey.replace(/_/g, ' ')}</span>
                              <span className={`status-badge ${integ.status === 'connected' ? 'active' : 'pending'}`}>
                                {integ.status}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* Edit Company Modal (shared) */}
        <Modal
          isOpen={isEditModalOpen}
          onClose={() => setIsEditModalOpen(false)}
          title="Edit Company & Logo"
          size="md"
          footer={
            <>
              <Button variant="secondary" type="button" onClick={() => setIsEditModalOpen(false)}>Cancel</Button>
              <Button variant="primary" type="submit" form="edit-company-form">Save Changes</Button>
            </>
          }
        >
          <form id="edit-company-form" onSubmit={handleUpdateCompany} className="modal-form">
            <div className="form-grid">
              <div className="form-group full-width">
                <label><Building2 size={16} /> Company Legal Name</label>
                <input
                  type="text"
                  required
                  value={editCompanyForm.legalName}
                  onChange={(e) => setEditCompanyForm({ ...editCompanyForm, legalName: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label><Mail size={16} /> Contact Email</label>
                <input
                  type="email"
                  required
                  value={editCompanyForm.contactEmail}
                  onChange={(e) => setEditCompanyForm({ ...editCompanyForm, contactEmail: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label><Phone size={16} /> Contact Phone (SMS Alerts)</label>
                <input
                  type="tel"
                  value={editCompanyForm.contactPhone || ''}
                  onChange={(e) => setEditCompanyForm({ ...editCompanyForm, contactPhone: e.target.value })}
                  placeholder="e.g. 08012345678"
                />
              </div>
              <div className="form-group full-width">
                <label>Product Tier</label>
                <select
                  value={editCompanyForm.productTier || 'FLEETOS'}
                  onChange={(e) => setEditCompanyForm({ ...editCompanyForm, productTier: e.target.value as 'FLEETOS' | 'FLEETOS_LITE' })}
                >
                  <option value="FLEETOS">FleetOS Full Suite (Fuel Cards + Telemetry)</option>
                  <option value="FLEETOS_LITE">FleetOS Lite (Telemetry &amp; Fuel Sensor Only — No Onafriq)</option>
                </select>
              </div>
              <div className="form-group full-width">
                <label><AlertCircle size={15} /> Low Balance Card Threshold (₦)</label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  required
                  value={editCompanyForm.lowBalanceThreshold ?? 25000}
                  onChange={(e) => setEditCompanyForm({ ...editCompanyForm, lowBalanceThreshold: Number(e.target.value) })}
                />
              </div>
              <div className="form-group full-width">
                <label>Operating Regions / Hubs (Multi-Region Fleet)</label>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                  {Array.from(new Set([...NIGERIA_REGION_PRESETS, ...(editCompanyForm.regions || [])])).map((reg) => {
                    const active = (editCompanyForm.regions || []).includes(reg);
                    return (
                      <button
                        key={reg}
                        type="button"
                        onClick={() => toggleRegion('edit', reg)}
                        style={{
                          padding: '5px 10px',
                          borderRadius: 99,
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: active ? '1px solid #ea580c' : '1px solid #d1d5db',
                          background: active ? '#fff7ed' : '#ffffff',
                          color: active ? '#c2410c' : '#4b5563',
                        }}
                      >
                        {active ? '✓ ' : '+ '}{reg}
                      </button>
                    );
                  })}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="text"
                    value={customRegionInput}
                    onChange={(e) => setCustomRegionInput(e.target.value)}
                    placeholder="Add custom hub (e.g. Warri Depot, Lekki Hub)"
                    style={{ flex: 1 }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (customRegionInput.trim()) {
                        toggleRegion('edit', customRegionInput.trim());
                        setCustomRegionInput('');
                      }
                    }}
                    style={{ padding: '0 14px', borderRadius: 8, border: '1px solid #d1d5db', background: '#f8fafc', fontWeight: 600, fontSize: 12, cursor: 'pointer' }}
                  >
                    Add Hub
                  </button>
                </div>
              </div>
              <div className="form-group full-width">
                <label><Camera size={16} /> Update Company Logo (syncs to Client Portal)</label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => setEditCompanyLogo(e.target.files?.[0] || null)}
                />
              </div>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // ── Main Companies List (Card View + Table View) ──────────────────────────
  if (isLoading && companies.length === 0) {
    return (
      <div className="company-page loading-state" style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100%' }}>
        <div className="spinner" />
        <p>Loading companies...</p>
      </div>
    );
  }

  if (error && companies.length === 0) {
    return (
      <div className="company-page error-state" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', gap: '16px' }}>
        <AlertCircle size={48} style={{ color: '#ef4444' }} />
        <h2>Failed to load companies</h2>
        <p>{error}</p>
        <Button variant="primary" onClick={() => dispatch(fetchCompanies())}>Retry</Button>
      </div>
    );
  }

  const totalIots = tierCompanies.reduce((sum, c) => sum + (c.iotCount || 0), 0);
  const totalVehicles = tierCompanies.reduce((sum, c) => sum + (c.vehicleCount || 0), 0);

  return (
    <div className="company-page">
      <div className="company-header">
        <div className="company-title">
          <Building2 size={24} />
          <h1>{isLiteMode ? 'FleetOS Lite Companies' : 'Company Management'}</h1>
        </div>
        <Button
          variant="primary"
          className="add-company-btn"
          onClick={() => {
            setNewCompanyForm((prev) => ({
              ...prev,
              productTier: isLiteMode ? 'FLEETOS_LITE' : 'FLEETOS',
            }));
            setIsAddModalOpen(true);
          }}
        >
          <Plus size={16} />
          Add Company
        </Button>
      </div>

      <div className="company-stats">
        <StatsCard
          title={isLiteMode ? 'Lite Companies' : 'Total Companies'}
          value={
            isLiteMode
              ? formatNumber(tierCompanies.length)
              : isLoadingSummary
                ? '...'
                : formatNumber(tierCompanies.length)
          }
          icon={<Building2 size={20} />}
          color="blue"
          trend={{ label: isLiteMode ? 'FleetOS Lite Tier' : 'Onboarded', type: 'neutral' }}
        />
        {!isLiteMode && (
          <StatsCard
            title="Total Cards Issued"
            value={isLoadingSummary ? '...' : formatNumber(summary?.totalCardsIssued || 0)}
            icon={<CreditCard size={20} />}
            color="orange"
            trend={{ label: `${summary?.activeCards ?? 0} Active`, type: 'increase' }}
          />
        )}
        <StatsCard
          title="Vehicles Tracked"
          value={formatNumber(totalVehicles)}
          icon={<Truck size={20} />}
          color="purple"
          trend={{ label: isLiteMode ? 'Lite Fleets' : 'Across All Fleets', type: 'neutral' }}
        />
        <StatsCard
          title="IoTs Connected"
          value={formatNumber(totalIots)}
          icon={<Radio size={20} />}
          color="green"
          trend={{ label: 'Active Telemetry', type: 'increase' }}
        />
      </div>

      {!isLiteMode && portfolioIntel && (
        <CompanyPortfolioAnalytics
          intel={portfolioIntel}
          onSelectCompany={handleViewClick}
          onSelectSegment={(seg) => setSegmentFilter(seg)}
        />
      )}

      <div className="companies-section">
        <div className="section-header">
          <div>
            <h2>{isLiteMode ? `FleetOS Lite Companies (${filteredCompanies.length})` : `All Companies (${filteredCompanies.length})`}</h2>
            <p className="companies-section-sub">
              {isLiteMode
                ? 'Telemetry-only clients onboarded on FleetOS Lite (GPS trackers & hardware fuel probes).'
                : 'Click any company card to view its Health Score, 30-day forecast, IoTs, fuel cards, vehicles, and logo settings.'}
            </p>
          </div>

          <div className="companies-toolbar-right">
            <div className="search-container">
              <input
                type="search"
                placeholder="Search companies, email, phone..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="search-input"
              />
            </div>

            <div className="view-mode-toggle" role="group" aria-label="View mode">
              <button
                type="button"
                className={`view-mode-btn ${viewMode === 'cards' ? 'active' : ''}`}
                onClick={() => setViewMode('cards')}
                title="Card View"
              >
                <LayoutGrid size={15} />
                <span>Cards</span>
              </button>
              <button
                type="button"
                className={`view-mode-btn ${viewMode === 'table' ? 'active' : ''}`}
                onClick={() => setViewMode('table')}
                title="Table View"
              >
                <List size={15} />
                <span>Table</span>
              </button>
            </div>
          </div>
        </div>

        {/* Data Science Cohort Filter Bar (Full Suite only) */}
        {!isLiteMode && portfolioIntel && (
          <div className="intel-cohort-bar">
            <div className="intel-cohort-pills">
              <button
                type="button"
                className={`intel-cohort-pill ${segmentFilter === 'all' ? 'active' : ''}`}
                onClick={() => setSegmentFilter('all')}
              >
                All ({portfolioIntel.summary.totalCompanies})
              </button>
              <button
                type="button"
                className={`intel-cohort-pill danger ${segmentFilter === 'churn' ? 'active' : ''}`}
                onClick={() => setSegmentFilter('churn')}
              >
                At Risk / Churn ({portfolioIntel.summary.atRiskCount})
              </button>
              <button
                type="button"
                className={`intel-cohort-pill warn ${segmentFilter === 'runway' ? 'active' : ''}`}
                onClick={() => setSegmentFilter('runway')}
              >
                Low Runway &lt;7d ({portfolioIntel.summary.lowRunwayCount})
              </button>
              <button
                type="button"
                className={`intel-cohort-pill purple ${segmentFilter === 'upsell' ? 'active' : ''}`}
                onClick={() => setSegmentFilter('upsell')}
              >
                IoT Upsell ({portfolioIntel.summary.iotUpsellCount})
              </button>
              <button
                type="button"
                className={`intel-cohort-pill ok ${segmentFilter === 'healthy' ? 'active' : ''}`}
                onClick={() => setSegmentFilter('healthy')}
              >
                Healthy ({portfolioIntel.summary.healthyCount})
              </button>
              <button
                type="button"
                className={`intel-cohort-pill ${segmentFilter === 'dormant' ? 'active' : ''}`}
                onClick={() => setSegmentFilter('dormant')}
              >
                Dormant ({portfolioIntel.companies.filter((c) => c.healthTier === 'Dormant').length})
              </button>
            </div>
            <div className="intel-forecast-badge">
              <i className="fi fi-rr-microchip" style={{ fontSize: 13, lineHeight: 1 }} aria-hidden="true" />
              <span>30d Forecast: <strong>{formatCurrency(portfolioIntel.summary.projected30dPlatformSpend)}</strong></span>
            </div>
          </div>
        )}

        {viewMode === 'cards' ? (
          <div className="company-cards-grid">
            {filteredCompanies.length === 0 ? (
              <div className="company-cards-empty">
                {isLiteMode
                  ? 'No FleetOS Lite companies onboarded yet. Click "Add Company" to onboard your first Lite client.'
                  : 'No companies match your filter.'}
              </div>
            ) : (
              filteredCompanies.map((company) => {
                const logoSrc = resolveLogoSrc(company.logoUrl);
                const intel = portfolioIntel?.byCompanyId?.[company.id];
                return (
                  <div
                    key={company.id}
                    className="company-grid-card"
                    onClick={() => handleViewClick(company.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleViewClick(company.id);
                      }
                    }}
                  >
                    <div className="cgc-top">
                      <div className="cgc-brand">
                        <div className="cgc-logo-wrap">
                          {logoSrc ? (
                            <img src={logoSrc} alt={company.legalName} className="cgc-logo-img" />
                          ) : (
                            <span className="cgc-initials">{getCompanyInitials(company.legalName)}</span>
                          )}
                        </div>
                        <div className="cgc-title-col">
                          <h3 title={company.legalName}>{company.legalName}</h3>
                          <span className="cgc-email" title={company.contactEmail}>{company.contactEmail}</span>
                        </div>
                      </div>
                      <CompanyActionDropdown
                        company={company}
                        onEdit={handleEditClick}
                        onDelete={handleDeleteCompany}
                        onView={handleViewClick}
                      />
                    </div>

                    {intel && (
                      <div className="cgc-intel-strip">
                        <span className={`intel-tier-pill ${intel.healthTier.toLowerCase().replace(' ', '-')}`}>
                          {intel.healthScore} • {intel.healthTier}
                        </span>
                        {intel.spendLast14d > 0 || intel.spendPrev14d > 0 ? (
                          <span className={`intel-trend-pill ${intel.trendPct >= 0 ? 'up' : 'down'}`}>
                            {intel.trendPct >= 0 ? '↗ +' : '↘ '}{intel.trendPct}%
                          </span>
                        ) : null}
                        {intel.lowRunway && intel.daysUntilDepletion !== null && (
                          <span className="intel-tier-pill at-risk">~{intel.daysUntilDepletion}d runway</span>
                        )}
                        {intel.iotUpsell && (
                          <span className="intel-tier-pill upsell">IoT Upsell</span>
                        )}
                      </div>
                    )}

                    <div className="cgc-metrics-grid">
                      <div className="cgc-metric">
                        <span className="cgc-metric-label"><CreditCard size={12} /> Cards</span>
                        <strong className="cgc-metric-val">{formatNumber(company.cardCount ?? 0)}</strong>
                      </div>
                      <div className="cgc-metric">
                        <span className="cgc-metric-label"><Radio size={12} /> IoTs</span>
                        <strong className="cgc-metric-val">{formatNumber(company.iotCount ?? 0)}</strong>
                      </div>
                      <div className="cgc-metric">
                        <span className="cgc-metric-label"><Truck size={12} /> Vehicles</span>
                        <strong className="cgc-metric-val">{formatNumber(company.vehicleCount ?? 0)}</strong>
                      </div>
                      <div className="cgc-metric">
                        <span className="cgc-metric-label"><Users size={12} /> Users</span>
                        <strong className="cgc-metric-val">{formatNumber(company.userCount ?? 0)}</strong>
                      </div>
                    </div>

                    <div className="cgc-footer">
                      <div className="cgc-financials">
                        <span className="cgc-fin-label">
                          {intel && intel.projected30dSpend > 0 ? '30d Forecast' : 'Monthly Spend'}
                        </span>
                        <strong className="cgc-fin-val">
                          {formatCurrency(intel && intel.projected30dSpend > 0 ? intel.projected30dSpend : (company.monthlySpend ?? 0))}
                        </strong>
                      </div>
                      <span className="cgc-view-link">Inspect 360° →</span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="companies-table">
            <table>
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Contact</th>
                  <th>Cards</th>
                  <th>Vehicles / IoTs</th>
                  <th>Balance</th>
                  <th>Monthly Spend</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredCompanies.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ textAlign: 'center', padding: '40px', color: '#64748b' }}>
                      No companies found
                    </td>
                  </tr>
                ) : (
                  filteredCompanies.map((company) => {
                    const logoSrc = resolveLogoSrc(company.logoUrl);
                    return (
                      <tr
                        key={company.id}
                        onClick={() => handleViewClick(company.id)}
                        style={{ cursor: 'pointer' }}
                      >
                        <td>
                          <div className="company-info">
                            <div className="company-avatar">
                              {logoSrc ? (
                                <img src={logoSrc} alt={company.legalName} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                              ) : (
                                <span className="cgc-initials-sm">{getCompanyInitials(company.legalName)}</span>
                              )}
                            </div>
                            <div className="company-details">
                              <div className="company-name-status">
                                <h3>{company.legalName}</h3>
                                <span className="status-badge active">Active</span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td>
                          <div className="contact-info">
                            <div className="contact-item">
                              <Mail size={13} />
                              <span>{company.contactEmail}</span>
                            </div>
                            {company.contactPhone && (
                              <div className="contact-item">
                                <Phone size={13} />
                                <span>{company.contactPhone}</span>
                              </div>
                            )}
                          </div>
                        </td>
                        <td><span className="count-value">{formatNumber(company.cardCount ?? 0)}</span></td>
                        <td>
                          <span className="count-value">
                            {formatNumber(company.vehicleCount ?? 0)} / {formatNumber(company.iotCount ?? 0)} IoT
                          </span>
                        </td>
                        <td><span className="balance-value">{formatCurrency(company.balance ?? 0)}</span></td>
                        <td><span className="spend-value">{formatCurrency(company.monthlySpend ?? 0)}</span></td>
                        <td onClick={(e) => e.stopPropagation()}>
                          <CompanyActionDropdown
                            company={company}
                            onEdit={handleEditClick}
                            onDelete={handleDeleteCompany}
                            onView={handleViewClick}
                          />
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add Company Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add New Company"
        size="md"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setIsAddModalOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="add-company-form">Create Company</Button>
          </>
        }
      >
        <form id="add-company-form" onSubmit={handleAddCompany} className="modal-form">
          <div className="form-grid">
            <div className="form-group full-width">
              <label>Product Tier * (Strict Login Isolation)</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
                {[
                  {
                    value: 'FLEETOS' as const,
                    title: 'FleetOS Full Suite',
                    desc: 'Fuel Cards + Virtual Calibration + Full Telemetry (Blocked from Lite login)',
                    accent: '#f97316',
                    bg: '#fff7ed',
                  },
                  {
                    value: 'FLEETOS_LITE' as const,
                    title: 'FleetOS Lite',
                    desc: 'GPS & Hardware Fuel Sensor Only — No Cards (Blocked from Full Suite login)',
                    accent: '#0d9488',
                    bg: '#f0fdfa',
                  },
                ].map((opt) => {
                  const active = (newCompanyForm.productTier || 'FLEETOS') === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setNewCompanyForm({ ...newCompanyForm, productTier: opt.value })}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 10,
                        border: active ? `2px solid ${opt.accent}` : '1px solid #d1d5db',
                        background: active ? opt.bg : '#ffffff',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#111827' }}>{opt.title}</div>
                      <div style={{ fontSize: 11, color: '#6b7280', marginTop: 3, lineHeight: 1.35 }}>{opt.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="form-group full-width">
              <label><Building2 size={16} /> Company Legal Name</label>
              <input
                type="text"
                required
                value={newCompanyForm.legalName}
                onChange={(e) => setNewCompanyForm({ ...newCompanyForm, legalName: e.target.value })}
                placeholder="e.g. Acme Corp Ltd"
              />
            </div>
            <div className="form-group">
              <label><Mail size={16} /> Contact Email</label>
              <input
                type="email"
                required
                value={newCompanyForm.contactEmail}
                onChange={(e) => setNewCompanyForm({ ...newCompanyForm, contactEmail: e.target.value })}
                placeholder="contact@acme.com"
              />
            </div>
            <div className="form-group">
              <label><Phone size={16} /> Contact Phone (SMS Alerts)</label>
              <input
                type="tel"
                value={newCompanyForm.contactPhone || ''}
                onChange={(e) => setNewCompanyForm({ ...newCompanyForm, contactPhone: e.target.value })}
                placeholder="e.g. 08012345678"
              />
            </div>
            <div className="form-group">
              <label><Lock size={16} /> Password</label>
              <div className="password-input-wrapper">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={newCompanyForm.password}
                  onChange={(e) => setNewCompanyForm({ ...newCompanyForm, password: e.target.value })}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            <div className="form-group">
              <label><Lock size={16} /> Confirm Password</label>
              <div className="password-input-wrapper">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  value={newCompanyForm.confirmPassword}
                  onChange={(e) => setNewCompanyForm({ ...newCompanyForm, confirmPassword: e.target.value })}
                  placeholder="••••••••"
                />
                <button
                  type="button"
                  className="password-toggle-btn"
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                >
                  {showConfirmPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>
            {newCompanyForm.productTier !== 'FLEETOS_LITE' && (
              <div className="form-group full-width">
                <label><AlertCircle size={15} /> Low Balance Card Threshold (₦)</label>
                <input
                  type="number"
                  min={0}
                  step={500}
                  required
                  value={newCompanyForm.lowBalanceThreshold ?? 25000}
                  onChange={(e) => setNewCompanyForm({ ...newCompanyForm, lowBalanceThreshold: Number(e.target.value) })}
                  placeholder="e.g. 25000"
                />
              </div>
            )}
            <div className="form-group full-width">
              <label>Operating Regions / Hubs (Select all regions this client operates in)</label>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                {Array.from(new Set([...NIGERIA_REGION_PRESETS, ...(newCompanyForm.regions || [])])).map((reg) => {
                  const active = (newCompanyForm.regions || []).includes(reg);
                  return (
                    <button
                      key={reg}
                      type="button"
                      onClick={() => toggleRegion('new', reg)}
                      style={{
                        padding: '5px 10px',
                        borderRadius: 99,
                        fontSize: 12,
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: active ? '1px solid #ea580c' : '1px solid #d1d5db',
                        background: active ? '#fff7ed' : '#ffffff',
                        color: active ? '#c2410c' : '#4b5563',
                      }}
                    >
                      {active ? '✓ ' : '+ '}{reg}
                    </button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  type="text"
                  value={customRegionInput}
                  onChange={(e) => setCustomRegionInput(e.target.value)}
                  placeholder="Add custom hub (e.g. IHS North Hub, Apapa)"
                  style={{ flex: 1 }}
                />
                <button
                  type="button"
                  onClick={() => {
                    if (customRegionInput.trim()) {
                      toggleRegion('new', customRegionInput.trim());
                      setCustomRegionInput('');
                    }
                  }}
                  style={{ padding: '0 14px', borderRadius: 8, border: '1px solid #d1d5db', background: '#f8fafc', fontWeight: 600, fontSize: 12, cursor: 'pointer' }}
                >
                  Add Hub
                </button>
              </div>
            </div>
            <div className="form-group full-width">
              <label><Camera size={16} /> Company Logo (displays on Client Portal)</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setNewCompanyLogo(e.target.files?.[0] || null)}
              />
            </div>

            {/* Preferred Maintenance Partner Onboarding */}
            <div className="form-group full-width maint-setup-section">
              <label><Wrench size={15} /> Preferred Vehicle Maintenance Partner</label>
              <div className="maint-mode-toggle">
                <button
                  type="button"
                  className={newCompanyForm.maintenanceMode === 'esn_partner' ? 'active' : ''}
                  onClick={() =>
                    setNewCompanyForm({
                      ...newCompanyForm,
                      maintenanceMode: 'esn_partner',
                      preferredMaintenancePartnerName: '',
                      preferredMaintenanceVendorId: '',
                    })
                  }
                >
                  ESN Partner Network
                </button>
                <button
                  type="button"
                  className={newCompanyForm.maintenanceMode === 'in_house' ? 'active' : ''}
                  onClick={() =>
                    setNewCompanyForm({
                      ...newCompanyForm,
                      maintenanceMode: 'in_house',
                      preferredMaintenanceVendorId: '',
                      preferredMaintenancePartnerName: newCompanyForm.legalName
                        ? `${newCompanyForm.legalName} In-House Workshop`
                        : 'In-House Workshop',
                    })
                  }
                >
                  In-House Workshop
                </button>
                <button
                  type="button"
                  className={newCompanyForm.maintenanceMode === 'custom' ? 'active' : ''}
                  onClick={() =>
                    setNewCompanyForm({
                      ...newCompanyForm,
                      maintenanceMode: 'custom',
                      preferredMaintenanceVendorId: '',
                      preferredMaintenancePartnerName: '',
                    })
                  }
                >
                  External / Custom
                </button>
              </div>

              {newCompanyForm.maintenanceMode === 'esn_partner' && (
                <div className="maint-subfields">
                  <select
                    value={newCompanyForm.preferredMaintenanceVendorId || ''}
                    onChange={(e) => {
                      const v = esnVendors.find((item) => item.id === e.target.value);
                      setNewCompanyForm({
                        ...newCompanyForm,
                        preferredMaintenanceVendorId: e.target.value,
                        preferredMaintenancePartnerName: v?.name || '',
                        preferredMaintenancePartnerPhone: v?.phone || '',
                        preferredMaintenancePartnerEmail: v?.email || '',
                        preferredMaintenancePartnerAddress: v?.address || '',
                      });
                    }}
                  >
                    <option value="">Select preferred ESN maintenance partner (optional)...</option>
                    {esnVendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} — {v.specialty} ({v.city})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {newCompanyForm.maintenanceMode === 'in_house' && (
                <div className="maint-subfields">
                  <p className="maint-hint">
                    Client maintains vehicles using their own in-house workshop. This will be pre-selected as their preferred workshop on the Client Portal.
                  </p>
                  <div className="maint-inline-grid">
                    <input
                      type="text"
                      placeholder="In-house workshop name (e.g. Lagos Fleet Yard)"
                      value={newCompanyForm.preferredMaintenancePartnerName || ''}
                      onChange={(e) =>
                        setNewCompanyForm({ ...newCompanyForm, preferredMaintenancePartnerName: e.target.value })
                      }
                    />
                    <input
                      type="tel"
                      placeholder="Workshop / Lead Mechanic Phone"
                      value={newCompanyForm.preferredMaintenancePartnerPhone || ''}
                      onChange={(e) =>
                        setNewCompanyForm({ ...newCompanyForm, preferredMaintenancePartnerPhone: e.target.value })
                      }
                    />
                  </div>
                </div>
              )}

              {newCompanyForm.maintenanceMode === 'custom' && (
                <div className="maint-subfields">
                  <div className="maint-inline-grid">
                    <input
                      type="text"
                      placeholder="External workshop / partner name"
                      value={newCompanyForm.preferredMaintenancePartnerName || ''}
                      onChange={(e) =>
                        setNewCompanyForm({ ...newCompanyForm, preferredMaintenancePartnerName: e.target.value })
                      }
                    />
                    <input
                      type="tel"
                      placeholder="Workshop Phone"
                      value={newCompanyForm.preferredMaintenancePartnerPhone || ''}
                      onChange={(e) =>
                        setNewCompanyForm({ ...newCompanyForm, preferredMaintenancePartnerPhone: e.target.value })
                      }
                    />
                    <input
                      type="email"
                      placeholder="Workshop Dispatch Email (for Job Cards)"
                      value={newCompanyForm.preferredMaintenancePartnerEmail || ''}
                      onChange={(e) =>
                        setNewCompanyForm({ ...newCompanyForm, preferredMaintenancePartnerEmail: e.target.value })
                      }
                    />
                    <input
                      type="text"
                      placeholder="Workshop Address / City"
                      value={newCompanyForm.preferredMaintenancePartnerAddress || ''}
                      onChange={(e) =>
                        setNewCompanyForm({ ...newCompanyForm, preferredMaintenancePartnerAddress: e.target.value })
                      }
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </form>
      </Modal>

      {/* Edit Company Modal */}
      <Modal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        title="Edit Company & Logo"
        size="md"
        footer={
          <>
            <Button variant="secondary" type="button" onClick={() => setIsEditModalOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit" form="edit-company-form">Save Changes</Button>
          </>
        }
      >
        <form id="edit-company-form" onSubmit={handleUpdateCompany} className="modal-form">
          <div className="form-grid">
            <div className="form-group full-width">
              <label><Building2 size={16} /> Company Legal Name</label>
              <input
                type="text"
                required
                value={editCompanyForm.legalName}
                onChange={(e) => setEditCompanyForm({ ...editCompanyForm, legalName: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label><Mail size={16} /> Contact Email</label>
              <input
                type="email"
                required
                value={editCompanyForm.contactEmail}
                onChange={(e) => setEditCompanyForm({ ...editCompanyForm, contactEmail: e.target.value })}
              />
            </div>
            <div className="form-group">
              <label><Phone size={16} /> Contact Phone (SMS Alerts)</label>
              <input
                type="tel"
                value={editCompanyForm.contactPhone || ''}
                onChange={(e) => setEditCompanyForm({ ...editCompanyForm, contactPhone: e.target.value })}
                placeholder="e.g. 08012345678"
              />
            </div>
            <div className="form-group">
              <label><AlertCircle size={16} /> Low Balance Card Threshold (₦)</label>
              <input
                type="number"
                min={0}
                step={500}
                required
                value={editCompanyForm.lowBalanceThreshold ?? 25000}
                onChange={(e) => setEditCompanyForm({ ...editCompanyForm, lowBalanceThreshold: Number(e.target.value) })}
              />
            </div>
            <div className="form-group full-width">
              <label><Camera size={16} /> Update Company Logo (syncs to Client Portal)</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setEditCompanyLogo(e.target.files?.[0] || null)}
              />
            </div>

            {/* Preferred Maintenance Partner (Edit) */}
            <div className="form-group full-width maint-setup-section">
              <label><Wrench size={15} /> Preferred Vehicle Maintenance Partner</label>
              <div className="maint-mode-toggle">
                <button
                  type="button"
                  className={editCompanyForm.maintenanceMode === 'esn_partner' ? 'active' : ''}
                  onClick={() =>
                    setEditCompanyForm({
                      ...editCompanyForm,
                      maintenanceMode: 'esn_partner',
                    })
                  }
                >
                  ESN Partner Network
                </button>
                <button
                  type="button"
                  className={editCompanyForm.maintenanceMode === 'in_house' ? 'active' : ''}
                  onClick={() =>
                    setEditCompanyForm({
                      ...editCompanyForm,
                      maintenanceMode: 'in_house',
                      preferredMaintenanceVendorId: '',
                      preferredMaintenancePartnerName:
                        editCompanyForm.preferredMaintenancePartnerName ||
                        (editCompanyForm.legalName ? `${editCompanyForm.legalName} In-House Workshop` : 'In-House Workshop'),
                    })
                  }
                >
                  In-House Workshop
                </button>
                <button
                  type="button"
                  className={editCompanyForm.maintenanceMode === 'custom' ? 'active' : ''}
                  onClick={() =>
                    setEditCompanyForm({
                      ...editCompanyForm,
                      maintenanceMode: 'custom',
                      preferredMaintenanceVendorId: '',
                    })
                  }
                >
                  External / Custom
                </button>
              </div>

              {editCompanyForm.maintenanceMode === 'esn_partner' && (
                <div className="maint-subfields">
                  <select
                    value={editCompanyForm.preferredMaintenanceVendorId || ''}
                    onChange={(e) => {
                      const v = esnVendors.find((item) => item.id === e.target.value);
                      setEditCompanyForm({
                        ...editCompanyForm,
                        preferredMaintenanceVendorId: e.target.value,
                        preferredMaintenancePartnerName: v?.name || '',
                        preferredMaintenancePartnerPhone: v?.phone || '',
                        preferredMaintenancePartnerEmail: v?.email || '',
                        preferredMaintenancePartnerAddress: v?.address || '',
                      });
                    }}
                  >
                    <option value="">Select preferred ESN maintenance partner...</option>
                    {esnVendors.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name} — {v.specialty} ({v.city})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {editCompanyForm.maintenanceMode === 'in_house' && (
                <div className="maint-subfields">
                  <p className="maint-hint">
                    Marked as In-House Workshop — synced as their preferred maintenance option on the Client Portal.
                  </p>
                  <div className="maint-inline-grid">
                    <input
                      type="text"
                      placeholder="In-house workshop name"
                      value={editCompanyForm.preferredMaintenancePartnerName || ''}
                      onChange={(e) =>
                        setEditCompanyForm({ ...editCompanyForm, preferredMaintenancePartnerName: e.target.value })
                      }
                    />
                    <input
                      type="tel"
                      placeholder="Workshop / Lead Mechanic Phone"
                      value={editCompanyForm.preferredMaintenancePartnerPhone || ''}
                      onChange={(e) =>
                        setEditCompanyForm({ ...editCompanyForm, preferredMaintenancePartnerPhone: e.target.value })
                      }
                    />
                  </div>
                </div>
              )}

              {editCompanyForm.maintenanceMode === 'custom' && (
                <div className="maint-subfields">
                  <div className="maint-inline-grid">
                    <input
                      type="text"
                      placeholder="External workshop / partner name"
                      value={editCompanyForm.preferredMaintenancePartnerName || ''}
                      onChange={(e) =>
                        setEditCompanyForm({ ...editCompanyForm, preferredMaintenancePartnerName: e.target.value })
                      }
                    />
                    <input
                      type="tel"
                      placeholder="Workshop Phone"
                      value={editCompanyForm.preferredMaintenancePartnerPhone || ''}
                      onChange={(e) =>
                        setEditCompanyForm({ ...editCompanyForm, preferredMaintenancePartnerPhone: e.target.value })
                      }
                    />
                    <input
                      type="email"
                      placeholder="Workshop Dispatch Email"
                      value={editCompanyForm.preferredMaintenancePartnerEmail || ''}
                      onChange={(e) =>
                        setEditCompanyForm({ ...editCompanyForm, preferredMaintenancePartnerEmail: e.target.value })
                      }
                    />
                    <input
                      type="text"
                      placeholder="Workshop Address / City"
                      value={editCompanyForm.preferredMaintenancePartnerAddress || ''}
                      onChange={(e) =>
                        setEditCompanyForm({ ...editCompanyForm, preferredMaintenancePartnerAddress: e.target.value })
                      }
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default CompanyPage;
