import React, { useEffect, useState } from 'react';
import {
  Building2,
  MapPin,
  Truck,
  Users,
  ShieldCheck,
  Upload,
  Download,
  Plus,
  Trash2,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Link2,
  Copy,
} from 'lucide-react';
import { apiService } from '../../services/api';
import { useAdminProduct } from '../../context/AdminProductContext';

const NIGERIA_REGIONS = [
  'Lagos',
  'South-West',
  'Abuja / FCT',
  'Port Harcourt / South-South',
  'North-West (Kano/Kaduna)',
  'South-East (Enugu/Onitsha)',
  'North-Central',
  'North-East',
];

const STATION_BRANDS = ['TotalEnergies', 'NNPC Retail', 'Mobil (11Plc)', 'Conoil', 'MRS Oil', 'Oando', 'Ardova', 'Rainoil'];

const INDUSTRY_OPTIONS = [
  'Logistics & Haulage',
  'Telecoms & TowerCo',
  'Banking & Financial Services',
  'FMCG & Distribution',
  'Oil & Gas / Energy',
  'Ride-Hailing & Mobility',
  'Construction & Engineering',
  'Healthcare & Pharma',
  'E-Commerce & Last-Mile',
  'Public Sector / Government',
  'Other',
];

const ENERGY_TYPE_OPTIONS = [
  { value: 'PMS' as const, label: '1. PMS (Petrol)', desc: 'Petrol vehicles & station cards', accent: '#f97316', bg: '#fff7ed' },
  { value: 'DIESEL' as const, label: '2. Diesel (AGO)', desc: 'Heavy trucks, buses & generators', accent: '#0284c7', bg: '#f0f9ff' },
  { value: 'CNG' as const, label: '3. CNG', desc: 'Compressed Natural Gas / dual-fuel', accent: '#059669', bg: '#ecfdf5' },
  { value: 'EV' as const, label: '4. EV (Electric)', desc: 'Electric fleet, SoC% & depot charging', accent: '#7c3aed', bg: '#f5f3ff' },
];

interface HubRow {
  name: string;
  address: string;
  managerName: string;
  managerEmail: string;
  managerPhone: string;
  maintenanceWorkshop: string;
}

interface VehicleRow {
  plateNumber: string;
  region: string;
  make: string;
  model: string;
  year: string;
  vin: string;
  fuelType: string;
  tankCapacity: string;
  lastServiceOdometer: string;
  lastServiceDate: string;
  serviceInterval: string;
  department: string;
  assignedDriver: string;
  dailyLimit: string;
  perTxLimit: string;
  maxSwipesPerDay: string;
  hardwareNeed: string;
  imei: string;
  cameraImei: string;
  insuranceExpiry: string;
  roadworthinessExpiry: string;
  licenseExpiry: string;
}

interface DriverRow {
  firstName: string;
  lastName: string;
  phoneNumber: string;
  email: string;
  licenseNumber: string;
  licenseExpiry: string;
  staffId: string;
  region: string;
  assignedVehiclePlate: string;
  isPoolDriver: boolean;
}

const parseCsvRows = (text: string): Record<string, string>[] => {
  const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
  return lines.slice(1).map((line) => {
    const vals = line.split(',').map((v) => v.trim().replace(/^"|"$/g, ''));
    const obj: Record<string, string> = {};
    headers.forEach((h, i) => {
      obj[h] = vals[i] || '';
    });
    return obj;
  });
};

const downloadCsv = (filename: string, headers: string[], sampleRow: string[]) => {
  const csv = [headers.join(','), sampleRow.join(',')].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

const ClientOnboardingPage: React.FC = () => {
  const { isLiteMode } = useAdminProduct();
  const [step, setStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<any>(null);

  // Step 1: Company, KYB, Logo & Billing
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [company, setCompany] = useState({
    plan: (isLiteMode ? 'FLEETOS_LITE' : 'FLEETOS') as 'FLEETOS' | 'FLEETOS_LITE',
    industry: '',
    serviceTier: (isLiteMode ? 'IOT_ONLY' : 'CARDS_AND_IOT') as 'CARDS_ONLY' | 'CARDS_AND_IOT' | 'IOT_ONLY',
    energyTypes: ['PMS'] as Array<'PMS' | 'DIESEL' | 'CNG' | 'EV'>,
    legalName: '',
    rcNumber: '',
    taxId: '',
    address: '',
    contactEmail: '',
    contactPhone: '',
    password: '',
    financeContactName: '',
    financeContactEmail: '',
    financeContactPhone: '',
    fundingModel: 'PREPAID_WALLET' as 'PREPAID_WALLET' | 'CREDIT_LINE',
    billingCycle: 'MONTHLY' as 'MONTHLY' | 'BIWEEKLY' | 'WEEKLY',
    lowBalanceThreshold: '25000',
    cardDeliveryMode: 'HQ_CENTRAL' as 'HQ_CENTRAL' | 'PER_REGION_HUB',
    maintenanceMode: 'esn_partner' as 'esn_partner' | 'in_house' | 'custom',
    preferredMaintenancePartnerName: '',
    preferredMaintenancePartnerPhone: '',
    preferredMaintenancePartnerEmail: '',
  });

  // Private Invite Links (to email to signed clients)
  const [invites, setInvites] = useState<any[]>([]);
  const [inviteClientName, setInviteClientName] = useState('');
  const [invitePlan, setInvitePlan] = useState<'FLEETOS' | 'FLEETOS_LITE'>(isLiteMode ? 'FLEETOS_LITE' : 'FLEETOS');

  useEffect(() => {
    const nextPlan = isLiteMode ? 'FLEETOS_LITE' : 'FLEETOS';
    setInvitePlan(nextPlan);
    setCompany((prev) => ({ ...prev, plan: nextPlan }));
  }, [isLiteMode]);
  const [inviteDays, setInviteDays] = useState('14');
  const [creatingInvite, setCreatingInvite] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadInvites = async () => {
    try {
      const list = await apiService.listOnboardingInvites();
      setInvites(Array.isArray(list) ? list : []);
    } catch {
      // silent
    }
  };

  useEffect(() => {
    loadInvites();
  }, []);

  const handleGenerateInvite = async () => {
    if (!inviteClientName.trim()) return;
    setCreatingInvite(true);
    try {
      await apiService.createOnboardingInvite({
        clientName: inviteClientName.trim(),
        plan: invitePlan,
        expiresInDays: Number(inviteDays || 14),
      });
      setInviteClientName('');
      await loadInvites();
    } catch (err: any) {
      setError(err?.message || 'Failed to generate private onboarding link.');
    } finally {
      setCreatingInvite(false);
    }
  };

  const handleRevokeInvite = async (id: string) => {
    try {
      await apiService.revokeOnboardingInvite(id);
      await loadInvites();
    } catch {
      // silent
    }
  };

  const handleCopyInvite = (id: string, url: string) => {
    navigator.clipboard?.writeText(url).catch(() => {});
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Step 2: Regional Hubs & Regional Managers
  const [hubs, setHubs] = useState<HubRow[]>([
    { name: 'Lagos', address: '', managerName: '', managerEmail: '', managerPhone: '', maintenanceWorkshop: '' },
  ]);
  const [customHubName, setCustomHubName] = useState('');

  // Step 3: Vehicles
  const [vehicles, setVehicles] = useState<VehicleRow[]>([]);

  // Step 4: Drivers
  const [drivers, setDrivers] = useState<DriverRow[]>([]);

  // Step 5: Security, Curfew, Fraud & Ops
  const [policy, setPolicy] = useState({
    curfewEnabled: true,
    curfewStartHour: 22,
    curfewEndHour: 5,
    preferredStationBrands: ['TotalEnergies', 'NNPC Retail', 'Mobil (11Plc)'],
    autoFreezeOnCritical: false,
    authorizedCutoffOfficers: '',
    makerCheckerApproverEmail: '',
    installPreferredDate: '',
    installNotes: '',
  });

  const toggleHubPreset = (name: string) => {
    const exists = hubs.some((h) => h.name === name);
    if (exists) {
      setHubs(hubs.filter((h) => h.name !== name));
    } else {
      setHubs([...hubs, { name, address: '', managerName: '', managerEmail: '', managerPhone: '', maintenanceWorkshop: '' }]);
    }
  };

  const addCustomHub = () => {
    const trimmed = customHubName.trim();
    if (!trimmed || hubs.some((h) => h.name.toLowerCase() === trimmed.toLowerCase())) return;
    setHubs([...hubs, { name: trimmed, address: '', managerName: '', managerEmail: '', managerPhone: '', maintenanceWorkshop: '' }]);
    setCustomHubName('');
  };

  const addBlankVehicle = () => {
    const defaultFuel = company.energyTypes[0] === 'DIESEL' ? 'AGO' : (company.energyTypes[0] || 'PMS');
    setVehicles([
      ...vehicles,
      {
        plateNumber: '',
        region: hubs[0]?.name || 'Lagos',
        make: 'Toyota',
        model: 'Hilux',
        year: '2022',
        vin: '',
        fuelType: defaultFuel,
        tankCapacity: '80',
        lastServiceOdometer: '',
        lastServiceDate: '',
        serviceInterval: '5000',
        department: 'Field Ops',
        assignedDriver: '',
        dailyLimit: '50000',
        perTxLimit: '50000',
        maxSwipesPerDay: '2',
        hardwareNeed: 'GPS_AND_DASHCAM',
        imei: '',
        cameraImei: '',
        insuranceExpiry: '',
        roadworthinessExpiry: '',
        licenseExpiry: '',
      },
    ]);
  };

  const addBlankDriver = () => {
    setDrivers([
      ...drivers,
      {
        firstName: '',
        lastName: '',
        phoneNumber: '',
        email: '',
        licenseNumber: '',
        licenseExpiry: '',
        staffId: '',
        region: hubs[0]?.name || 'Lagos',
        assignedVehiclePlate: '',
        isPoolDriver: false,
      },
    ]);
  };

  const handleVehiclesCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rows = parseCsvRows(String(reader.result || ''));
      const mapped: VehicleRow[] = rows
        .filter((r) => r.PlateNumber || r.plateNumber)
        .map((r) => ({
          plateNumber: r.PlateNumber || r.plateNumber || '',
          region: r.Region || r.region || hubs[0]?.name || 'Lagos',
          make: r.Make || r.make || '',
          model: r.Model || r.model || '',
          year: r.Year || r.year || '',
          vin: r.VIN || r.vin || '',
          fuelType: r.FuelType || r.fuelType || 'PMS',
          tankCapacity: r.TankCapacityL || r.tankCapacity || '80',
          lastServiceOdometer: r.LastServiceOdometerKm || r.lastServiceOdometer || '',
          lastServiceDate: r.LastServiceDate || r.lastServiceDate || '',
          serviceInterval: r.ServiceIntervalKm || r.serviceInterval || '5000',
          department: r.Department || r.department || '',
          assignedDriver: r.AssignedDriver || r.assignedDriver || '',
          dailyLimit: r.DailyLimitNGN || r.dailyLimit || '',
          perTxLimit: r.PerTxCapNGN || r.perTxLimit || '',
          maxSwipesPerDay: r.MaxSwipesPerDay || r.maxSwipesPerDay || '2',
          hardwareNeed: r.HardwareNeed || r.hardwareNeed || 'GPS_TRACKER',
          imei: r.IMEI || r.imei || '',
          cameraImei: r.CameraIMEI || r.cameraImei || '',
          insuranceExpiry: r.InsuranceExpiry || r.insuranceExpiry || '',
          roadworthinessExpiry: r.RoadworthinessExpiry || r.roadworthinessExpiry || '',
          licenseExpiry: r.LicenseExpiry || r.licenseExpiry || '',
        }));
      setVehicles((prev) => [...prev, ...mapped]);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDriversCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const rows = parseCsvRows(String(reader.result || ''));
      const mapped: DriverRow[] = rows
        .filter((r) => r.FirstName || r.firstName)
        .map((r) => ({
          firstName: r.FirstName || r.firstName || '',
          lastName: r.LastName || r.lastName || '',
          phoneNumber: r.Phone || r.phoneNumber || '',
          email: r.Email || r.email || '',
          licenseNumber: r.LicenseNumber || r.licenseNumber || '',
          licenseExpiry: r.LicenseExpiry || r.licenseExpiry || '',
          staffId: r.StaffID || r.staffId || '',
          region: r.Region || r.region || hubs[0]?.name || 'Lagos',
          assignedVehiclePlate: r.AssignedVehiclePlate || r.assignedVehiclePlate || '',
          isPoolDriver: String(r.PoolDriver || '').toLowerCase() === 'yes' || String(r.PoolDriver || '').toLowerCase() === 'true',
        }));
      setDrivers((prev) => [...prev, ...mapped]);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSubmitOnboarding = async () => {
    if (!company.legalName.trim() || !company.contactEmail.trim() || company.password.length < 8) {
      setError('Step 1 requires Company Name, Primary Contact Email, and a Password of at least 8 characters.');
      setStep(1);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await apiService.completeClientOnboarding({
        ...company,
        lowBalanceThreshold: Number(company.lowBalanceThreshold || 25000),
        hubs,
        vehicles: vehicles
          .filter((v) => v.plateNumber.trim())
          .map((v) => ({
            ...v,
            year: v.year ? Number(v.year) : undefined,
            tankCapacity: v.tankCapacity ? Number(v.tankCapacity) : undefined,
            lastServiceOdometer: v.lastServiceOdometer ? Number(v.lastServiceOdometer) : undefined,
            serviceInterval: v.serviceInterval ? Number(v.serviceInterval) : 5000,
            dailyLimit: v.dailyLimit ? Number(v.dailyLimit) : undefined,
            perTxLimit: v.perTxLimit ? Number(v.perTxLimit) : undefined,
            maxSwipesPerDay: v.maxSwipesPerDay ? Number(v.maxSwipesPerDay) : 2,
          })),
        drivers: drivers.filter((d) => d.firstName.trim()),
        ...policy,
      });

      if (logoFile && res?.companyId) {
        await apiService.uploadAdminCompanyLogo(res.companyId, logoFile).catch(() => {});
      }

      setResult(res);
    } catch (err: any) {
      setError(err?.message || 'Client onboarding failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const cardStyle: React.CSSProperties = {
    background: '#ffffff',
    border: '1px solid #e5e7eb',
    borderRadius: 14,
    padding: 22,
    boxShadow: '0 1px 2px rgba(0,0,0,0.04)',
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '9px 12px',
    borderRadius: 8,
    border: '1px solid #d1d5db',
    fontSize: 13,
    boxSizing: 'border-box',
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: 12,
    fontWeight: 600,
    color: '#374151',
    marginBottom: 5,
  };

  const steps = [
    { num: 1, label: 'Company & KYC', icon: Building2 },
    { num: 2, label: 'Regions & Managers', icon: MapPin },
    { num: 3, label: `Vehicles (${vehicles.length})`, icon: Truck },
    { num: 4, label: `Drivers (${drivers.length})`, icon: Users },
    { num: 5, label: 'Security & Launch', icon: ShieldCheck },
  ];

  if (result) {
    return (
      <div style={{ padding: '28px', maxWidth: 820, margin: '0 auto' }}>
        <div style={{ ...cardStyle, textAlign: 'center', padding: 36 }}>
          <CheckCircle2 size={48} color="#059669" style={{ margin: '0 auto 12px' }} />
          <h1 style={{ fontSize: 22, fontWeight: 800, color: '#111827', margin: '0 0 6px' }}>
            {result.legalName} Onboarded Successfully
          </h1>
          <p style={{ fontSize: 13.5, color: '#6b7280', marginBottom: 24 }}>
            Company, regional hubs, regional manager accounts, vehicles, drivers, and fraud/curfew policies are live in FleetOS.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, marginBottom: 24 }}>
            <div style={{ padding: 14, borderRadius: 10, background: '#f9fafb', border: '1px solid #e5e7eb' }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#111827' }}>{result.regionsCreated}</div>
              <div style={{ fontSize: 11.5, color: '#6b7280' }}>Regions / Hubs</div>
            </div>
            <div style={{ padding: 14, borderRadius: 10, background: '#f9fafb', border: '1px solid #e5e7eb' }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#111827' }}>{result.managersCreated + 1}</div>
              <div style={{ fontSize: 11.5, color: '#6b7280' }}>Portal Logins</div>
            </div>
            <div style={{ padding: 14, borderRadius: 10, background: '#f9fafb', border: '1px solid #e5e7eb' }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#111827' }}>{result.vehiclesCreated}</div>
              <div style={{ fontSize: 11.5, color: '#6b7280' }}>Vehicles Added</div>
            </div>
            <div style={{ padding: 14, borderRadius: 10, background: '#f9fafb', border: '1px solid #e5e7eb' }}>
              <div style={{ fontSize: 22, fontWeight: 800, color: '#111827' }}>{result.driversCreated}</div>
              <div style={{ fontSize: 11.5, color: '#6b7280' }}>Drivers Added</div>
            </div>
          </div>
          {result.warnings?.length > 0 && (
            <div style={{ textAlign: 'left', padding: 12, borderRadius: 10, background: '#fffbeb', border: '1px solid #fde68a', fontSize: 12, color: '#92400e', marginBottom: 20 }}>
              <strong>Notes:</strong>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {result.warnings.map((w: string, i: number) => <li key={i}>{w}</li>)}
              </ul>
            </div>
          )}
          <button
            onClick={() => {
              setResult(null);
              setStep(1);
              setVehicles([]);
              setDrivers([]);
            }}
            style={{ padding: '10px 20px', borderRadius: 8, border: 'none', background: '#ea580c', color: '#fff', fontWeight: 700, cursor: 'pointer' }}
          >
            Onboard Another Client
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ padding: '24px 28px', maxWidth: 1320, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: '#111827', margin: 0 }}>Enterprise Client Onboarding</h1>
        <p style={{ fontSize: 13, color: '#6b7280', margin: '4px 0 0' }}>
          Generate a private single-use onboarding link to email signed clients, or onboard them directly below.
        </p>
      </div>

      {/* Private Client Onboarding Link Generator */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Link2 size={18} color="#ea580c" />
          <h2 style={{ fontSize: 15, fontWeight: 700, color: '#111827', margin: 0 }}>
            Private Client Onboarding Links (energysmartng.com)
          </h2>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 110px auto', gap: 10, alignItems: 'end' }}>
          <div>
            <label style={labelStyle}>Signed Client Company Name</label>
            <input
              style={inputStyle}
              value={inviteClientName}
              onChange={(e) => setInviteClientName(e.target.value)}
              placeholder="e.g. IHS Towers Nigeria Ltd"
            />
          </div>
          <div>
            <label style={labelStyle}>Product Tier</label>
            <select style={inputStyle} value={invitePlan} onChange={(e) => setInvitePlan(e.target.value as 'FLEETOS' | 'FLEETOS_LITE')}>
              <option value="FLEETOS">FleetOS Enterprise</option>
              <option value="FLEETOS_LITE">FleetOS Lite</option>
            </select>
          </div>
          <div>
            <label style={labelStyle}>Valid (Days)</label>
            <input style={inputStyle} type="number" min={1} max={60} value={inviteDays} onChange={(e) => setInviteDays(e.target.value)} />
          </div>
          <button
            type="button"
            disabled={creatingInvite || !inviteClientName.trim()}
            onClick={handleGenerateInvite}
            style={{
              padding: '9px 16px',
              borderRadius: 8,
              border: 'none',
              background: '#ea580c',
              color: '#fff',
              fontSize: 13,
              fontWeight: 700,
              cursor: creatingInvite || !inviteClientName.trim() ? 'not-allowed' : 'pointer',
              opacity: creatingInvite || !inviteClientName.trim() ? 0.6 : 1,
              whiteSpace: 'nowrap',
            }}
          >
            {creatingInvite ? 'Generating...' : 'Generate Private Link'}
          </button>
        </div>

        {invites.length > 0 && (
          <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {invites.slice(0, 6).map((inv) => {
              const isActive = inv.status === 'ACTIVE' && new Date(inv.expiresAt).getTime() > Date.now();
              return (
                <div
                  key={inv.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 12,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: '#f9fafb',
                    border: '1px solid #e5e7eb',
                    flexWrap: 'wrap',
                  }}
                >
                  <div style={{ minWidth: 200 }}>
                    <div style={{ fontSize: 13, fontWeight: 700, color: '#111827' }}>
                      {inv.clientName}{' '}
                      <span style={{ fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 999, background: inv.status === 'USED' ? '#ecfdf5' : isActive ? '#fff7ed' : '#f3f4f6', color: inv.status === 'USED' ? '#047857' : isActive ? '#c2410c' : '#6b7280', marginLeft: 6 }}>
                        {inv.status}
                      </span>
                      <span style={{ fontSize: 11, color: '#6b7280', marginLeft: 6 }}>{inv.plan}</span>
                    </div>
                    <div style={{ fontSize: 11.5, color: '#6b7280', fontFamily: 'monospace', wordBreak: 'break-all', marginTop: 2 }}>
                      {inv.inviteUrl}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {isActive && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleCopyInvite(inv.id, inv.inviteUrl)}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '6px 10px', borderRadius: 7, border: '1px solid #d1d5db', background: '#fff', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                        >
                          <Copy size={13} />
                          {copiedId === inv.id ? 'Copied!' : 'Copy Link'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRevokeInvite(inv.id)}
                          style={{ padding: '6px 10px', borderRadius: 7, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                        >
                          Revoke
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Stepper */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {steps.map((s) => {
          const Icon = s.icon;
          const active = step === s.num;
          const done = step > s.num;
          return (
            <button
              key={s.num}
              type="button"
              onClick={() => setStep(s.num)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '9px 14px',
                borderRadius: 10,
                border: active ? '1.5px solid #ea580c' : '1px solid #e5e7eb',
                background: active ? '#fff7ed' : done ? '#ecfdf5' : '#ffffff',
                color: active ? '#c2410c' : done ? '#065f46' : '#4b5563',
                fontSize: 12.5,
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Icon size={15} /> {s.num}. {s.label}
            </button>
          );
        })}
      </div>

      {error && (
        <div style={{ padding: '12px 16px', borderRadius: 10, background: '#fef2f2', border: '1px solid #fecaca', color: '#991b1b', fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* STEP 1: COMPANY, KYB, LOGO & BILLING */}
      {step === 1 && (
        <div style={cardStyle}>
          <h2 style={{ fontSize: 16, fontWeight: 700, color: '#111827', margin: '0 0 16px' }}>1. Company Profile, KYC, Logo & Billing</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={labelStyle}>Product Tier *</label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
                {[
                  {
                    value: 'FLEETOS' as const,
                    title: 'FleetOS Full Suite',
                    desc: 'Onafriq Fuel Cards + Virtual Fuel Calibration + Full Fleet Telemetry',
                    accent: '#f97316',
                    bg: '#fff7ed',
                  },
                  {
                    value: 'FLEETOS_LITE' as const,
                    title: 'FleetOS Lite',
                    desc: 'Fleet Telemetry & JimiIoT Hardware Fuel Sensor (No Onafriq Cards / Filling Stations)',
                    accent: '#0d9488',
                    bg: '#f0fdfa',
                  },
                ].map((opt) => {
                  const active = company.plan === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setCompany({ ...company, plan: opt.value })}
                      style={{
                        textAlign: 'left',
                        padding: '12px 14px',
                        borderRadius: 10,
                        border: active ? `2px solid ${opt.accent}` : '1px solid #d1d5db',
                        background: active ? opt.bg : '#ffffff',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontSize: 13, fontWeight: 700, color: '#111827' }}>{opt.title}</div>
                      <div style={{ fontSize: 11, color: '#6b7280', marginTop: 3 }}>{opt.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={labelStyle}>Fleet Energy Type(s) * <span style={{ fontWeight: 400, color: '#6b7280' }}>(select all energy sources this client operates)</span></label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10 }}>
                {ENERGY_TYPE_OPTIONS.map((opt) => {
                  const selected = company.energyTypes.includes(opt.value);
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        const next = selected
                          ? company.energyTypes.length > 1
                            ? company.energyTypes.filter((e) => e !== opt.value)
                            : company.energyTypes
                          : [...company.energyTypes, opt.value];
                        setCompany({ ...company, energyTypes: next });
                      }}
                      style={{
                        textAlign: 'left',
                        padding: '10px 12px',
                        borderRadius: 10,
                        border: selected ? `2px solid ${opt.accent}` : '1px solid #d1d5db',
                        background: selected ? opt.bg : '#ffffff',
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                        <span style={{ fontSize: 13, fontWeight: 700, color: '#111827' }}>{opt.label}</span>
                        {selected && <CheckCircle2 size={15} color={opt.accent} />}
                      </div>
                      <div style={{ fontSize: 11, color: '#6b7280', marginTop: 3 }}>{opt.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <label style={labelStyle}>Company Legal Name *</label>
              <input style={inputStyle} value={company.legalName} onChange={(e) => setCompany({ ...company, legalName: e.target.value })} placeholder="e.g. IHS Towers Nigeria Ltd" />
            </div>
            <div>
              <label style={labelStyle}>Client Industry *</label>
              <select
                style={inputStyle}
                value={company.industry}
                onChange={(e) => setCompany({ ...company, industry: e.target.value })}
              >
                <option value="">Select client industry...</option>
                {INDUSTRY_OPTIONS.map((ind) => (
                  <option key={ind} value={ind}>{ind}</option>
                ))}
              </select>
            </div>
            <div>
              <label style={labelStyle}>Service Deployment Model</label>
              <select
                style={inputStyle}
                value={company.serviceTier}
                onChange={(e) => setCompany({ ...company, serviceTier: e.target.value as 'CARDS_ONLY' | 'CARDS_AND_IOT' | 'IOT_ONLY' })}
              >
                <option value="CARDS_AND_IOT">Fuel Cards + IoT Telemetry (FleetOS Full)</option>
                <option value="CARDS_ONLY">Fuel Cards Only</option>
                <option value="IOT_ONLY">IoT Telemetry Only (FleetOS Lite)</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>Company Logo</label>
              <input type="file" accept="image/*" style={inputStyle} onChange={(e) => setLogoFile(e.target.files?.[0] || null)} />
            </div>
            <div>
              <label style={labelStyle}>CAC / RC Number</label>
              <input style={inputStyle} value={company.rcNumber} onChange={(e) => setCompany({ ...company, rcNumber: e.target.value })} placeholder="e.g. RC-123456" />
            </div>
            <div>
              <label style={labelStyle}>Tax ID (TIN)</label>
              <input style={inputStyle} value={company.taxId} onChange={(e) => setCompany({ ...company, taxId: e.target.value })} placeholder="e.g. 10293847-0001" />
            </div>
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={labelStyle}>Head Office Physical Address</label>
              <input style={inputStyle} value={company.address} onChange={(e) => setCompany({ ...company, address: e.target.value })} placeholder="e.g. Plot 934 Idejo Street, Victoria Island, Lagos" />
            </div>
            <div>
              <label style={labelStyle}>Primary HQ Fleet Contact Email *</label>
              <input type="email" style={inputStyle} value={company.contactEmail} onChange={(e) => setCompany({ ...company, contactEmail: e.target.value })} placeholder="fleet@company.com" />
            </div>
            <div>
              <label style={labelStyle}>Primary HQ Phone Number</label>
              <input style={inputStyle} value={company.contactPhone} onChange={(e) => setCompany({ ...company, contactPhone: e.target.value })} placeholder="+234 800 000 0000" />
            </div>
            <div>
              <label style={labelStyle}>Initial Portal Password (min 8 chars) *</label>
              <input type="password" style={inputStyle} value={company.password} onChange={(e) => setCompany({ ...company, password: e.target.value })} placeholder="Minimum 8 characters" />
            </div>
            <div>
              <label style={labelStyle}>Finance / Billing Contact Name</label>
              <input style={inputStyle} value={company.financeContactName} onChange={(e) => setCompany({ ...company, financeContactName: e.target.value })} placeholder="Accounts Payable Lead" />
            </div>
            <div>
              <label style={labelStyle}>Finance / Billing Email</label>
              <input type="email" style={inputStyle} value={company.financeContactEmail} onChange={(e) => setCompany({ ...company, financeContactEmail: e.target.value })} placeholder="accounts@company.com" />
            </div>
            <div>
              <label style={labelStyle}>Finance / Billing Phone</label>
              <input style={inputStyle} value={company.financeContactPhone} onChange={(e) => setCompany({ ...company, financeContactPhone: e.target.value })} placeholder="+234..." />
            </div>
            <div>
              <label style={labelStyle}>Funding Model</label>
              <select style={inputStyle} value={company.fundingModel} onChange={(e) => setCompany({ ...company, fundingModel: e.target.value as any })}>
                <option value="PREPAID_WALLET">Prepaid Wallet</option>
                <option value="CREDIT_LINE">Corporate Credit Line</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>Low-Balance Alert Threshold (₦)</label>
              <input type="number" style={inputStyle} value={company.lowBalanceThreshold} onChange={(e) => setCompany({ ...company, lowBalanceThreshold: e.target.value })} />
            </div>
            <div>
              <label style={labelStyle}>Card Delivery Preference</label>
              <select style={inputStyle} value={company.cardDeliveryMode} onChange={(e) => setCompany({ ...company, cardDeliveryMode: e.target.value as any })}>
                <option value="HQ_CENTRAL">Deliver All Cards to HQ</option>
                <option value="PER_REGION_HUB">Ship Directly to Each Regional Hub</option>
              </select>
            </div>
            <div>
              <label style={labelStyle}>Maintenance Mode</label>
              <select style={inputStyle} value={company.maintenanceMode} onChange={(e) => setCompany({ ...company, maintenanceMode: e.target.value as any })}>
                <option value="esn_partner">ESN Partner Workshop Network</option>
                <option value="in_house">Client In-House Workshop</option>
                <option value="custom">Custom Preferred Garage</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {/* STEP 2: REGIONAL HUBS & MANAGERS */}
      {step === 2 && (
        <div style={cardStyle}>
          <h2 style={{ fontSize: 16, fontWeight: 700, color: '#111827', margin: '0 0 6px' }}>2. Regional Hubs & Regional Managers</h2>
          <p style={{ fontSize: 12.5, color: '#6b7280', margin: '0 0 14px' }}>
            Select all regions where this client operates. Adding a Regional Manager email automatically creates a region-scoped FleetOS login for them.
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 12 }}>
            {NIGERIA_REGIONS.map((r) => {
              const active = hubs.some((h) => h.name === r);
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => toggleHubPreset(r)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 99,
                    fontSize: 12,
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: active ? '1px solid #ea580c' : '1px solid #d1d5db',
                    background: active ? '#fff7ed' : '#ffffff',
                    color: active ? '#c2410c' : '#374151',
                  }}
                >
                  {active ? '✓ ' : '+ '}{r}
                </button>
              );
            })}
          </div>
          <div style={{ display: 'flex', gap: 8, maxWidth: 420, marginBottom: 18 }}>
            <input style={inputStyle} value={customHubName} onChange={(e) => setCustomHubName(e.target.value)} placeholder="Add custom hub (e.g. Warri Depot)" />
            <button type="button" onClick={addCustomHub} style={{ padding: '8px 14px', borderRadius: 8, border: 'none', background: '#111827', color: '#fff', fontSize: 12.5, fontWeight: 600, cursor: 'pointer', whiteSpace: 'nowrap' }}>
              + Add Hub
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {hubs.map((hub, idx) => (
              <div key={hub.name} style={{ padding: 14, borderRadius: 10, border: '1px solid #e5e7eb', background: '#f9fafb' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <strong style={{ fontSize: 13.5, color: '#111827' }}>{hub.name} Hub</strong>
                  <button type="button" onClick={() => setHubs(hubs.filter((_, i) => i !== idx))} style={{ background: 'none', border: 'none', color: '#dc2626', fontSize: 12, cursor: 'pointer' }}>
                    Remove
                  </button>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
                  <input style={inputStyle} value={hub.address} onChange={(e) => setHubs(hubs.map((h, i) => i === idx ? { ...h, address: e.target.value } : h))} placeholder="Hub Address (for geofence)" />
                  <input style={inputStyle} value={hub.managerName} onChange={(e) => setHubs(hubs.map((h, i) => i === idx ? { ...h, managerName: e.target.value } : h))} placeholder="Regional Manager Name" />
                  <input type="email" style={inputStyle} value={hub.managerEmail} onChange={(e) => setHubs(hubs.map((h, i) => i === idx ? { ...h, managerEmail: e.target.value } : h))} placeholder="Manager Email (creates login)" />
                  <input style={inputStyle} value={hub.managerPhone} onChange={(e) => setHubs(hubs.map((h, i) => i === idx ? { ...h, managerPhone: e.target.value } : h))} placeholder="Manager Phone" />
                  <input style={inputStyle} value={hub.maintenanceWorkshop} onChange={(e) => setHubs(hubs.map((h, i) => i === idx ? { ...h, maintenanceWorkshop: e.target.value } : h))} placeholder="Regional Workshop (optional)" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STEP 3: VEHICLES (BULK CSV + MANUAL) */}
      {step === 3 && (
        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: '#111827', margin: 0 }}>3. Fleet Vehicles per Region</h2>
              <p style={{ fontSize: 12.5, color: '#6b7280', margin: '3px 0 0' }}>
                Capture Make, Model, Year, Fuel Type, Tank Capacity, Last Odometer + Last Service Date, Card Limits, Hardware, and Document Expiries.
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'fleetos-vehicles-onboarding-template.csv',
                    ['PlateNumber', 'Region', 'Make', 'Model', 'Year', 'VIN', 'FuelType', 'TankCapacityL', 'LastServiceOdometerKm', 'LastServiceDate', 'ServiceIntervalKm', 'Department', 'AssignedDriver', 'DailyLimitNGN', 'PerTxCapNGN', 'MaxSwipesPerDay', 'HardwareNeed', 'IMEI', 'CameraIMEI', 'InsuranceExpiry', 'RoadworthinessExpiry', 'LicenseExpiry'],
                    ['KRD-707-XF', 'Abuja / FCT', 'Toyota', 'Hilux', '2023', 'JTF123456', 'AGO', '80', '42500', '2026-10-15', '5000', 'Field Ops', 'Ibrahim Yusuf', '60000', '60000', '2', 'GPS_AND_DASHCAM', '', '', '2027-06-30', '2027-03-31', '2027-03-31'],
                  )
                }
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 8, border: '1px solid #d1d5db', background: '#fff', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
              >
                <Download size={14} /> Download CSV Template
              </button>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 8, border: '1px solid #ea580c', background: '#fff7ed', color: '#c2410c', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                <Upload size={14} /> Upload CSV
                <input type="file" accept=".csv" onChange={handleVehiclesCsvUpload} style={{ display: 'none' }} />
              </label>
              <button type="button" onClick={addBlankVehicle} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 8, border: 'none', background: '#111827', color: '#fff', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                <Plus size={14} /> Add Vehicle
              </button>
            </div>
          </div>

          {vehicles.length === 0 ? (
            <div style={{ padding: 28, textAlign: 'center', color: '#6b7280', fontSize: 13, background: '#f9fafb', borderRadius: 10, border: '1px dashed #d1d5db' }}>
              No vehicles added yet. Download the CSV template to bulk-import an enterprise fleet, or click <strong>+ Add Vehicle</strong>.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {vehicles.map((v, idx) => (
                <div key={idx} style={{ padding: 12, borderRadius: 10, border: '1px solid #e5e7eb', background: '#f9fafb', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                  <input style={inputStyle} value={v.plateNumber} onChange={(e) => setVehicles(vehicles.map((r, i) => i === idx ? { ...r, plateNumber: e.target.value } : r))} placeholder="Plate # *" />
                  <select style={inputStyle} value={v.region} onChange={(e) => setVehicles(vehicles.map((r, i) => i === idx ? { ...r, region: e.target.value } : r))}>
                    {(hubs.length ? hubs.map((h) => h.name) : NIGERIA_REGIONS).map((reg) => <option key={reg} value={reg}>{reg}</option>)}
                  </select>
                  <input style={inputStyle} value={v.make} onChange={(e) => setVehicles(vehicles.map((r, i) => i === idx ? { ...r, make: e.target.value } : r))} placeholder="Make (Toyota)" />
                  <input style={inputStyle} value={v.model} onChange={(e) => setVehicles(vehicles.map((r, i) => i === idx ? { ...r, model: e.target.value } : r))} placeholder="Model (Hilux)" />
                  <input style={inputStyle} value={v.year} onChange={(e) => setVehicles(vehicles.map((r, i) => i === idx ? { ...r, year: e.target.value } : r))} placeholder="Year" />
                  <select style={inputStyle} value={v.fuelType} onChange={(e) => setVehicles(vehicles.map((r, i) => i === idx ? { ...r, fuelType: e.target.value } : r))}>
                    <option value="PMS">PMS (Petrol)</option>
                    <option value="AGO">Diesel (AGO)</option>
                    <option value="CNG">CNG (Compressed Natural Gas)</option>
                    <option value="EV">EV (Electric Vehicle)</option>
                  </select>
                  <input type="number" style={inputStyle} value={v.tankCapacity} onChange={(e) => setVehicles(vehicles.map((r, i) => i === idx ? { ...r, tankCapacity: e.target.value } : r))} placeholder="Tank (L) / Battery (kWh)" />
                  <input type="number" style={inputStyle} value={v.lastServiceOdometer} onChange={(e) => setVehicles(vehicles.map((r, i) => i === idx ? { ...r, lastServiceOdometer: e.target.value } : r))} placeholder="Last Odometer (km)" />
                  <input type="date" style={inputStyle} value={v.lastServiceDate} onChange={(e) => setVehicles(vehicles.map((r, i) => i === idx ? { ...r, lastServiceDate: e.target.value } : r))} title="Last Service Date" />
                  <input style={inputStyle} value={v.assignedDriver} onChange={(e) => setVehicles(vehicles.map((r, i) => i === idx ? { ...r, assignedDriver: e.target.value } : r))} placeholder="Assigned Driver" />
                  <input type="number" style={inputStyle} value={v.dailyLimit} onChange={(e) => setVehicles(vehicles.map((r, i) => i === idx ? { ...r, dailyLimit: e.target.value } : r))} placeholder="Daily Cap (₦)" />
                  <button type="button" onClick={() => setVehicles(vehicles.filter((_, i) => i !== idx))} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 8, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                    <Trash2 size={13} /> Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* STEP 4: DRIVERS (BULK CSV + MANUAL) */}
      {step === 4 && (
        <div style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
            <div>
              <h2 style={{ fontSize: 16, fontWeight: 700, color: '#111827', margin: 0 }}>4. Drivers Roster</h2>
              <p style={{ fontSize: 12.5, color: '#6b7280', margin: '3px 0 0' }}>
                Add drivers with phone numbers, license details, staff IDs, and assigned vehicle plates (automatically linked during onboarding).
              </p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() =>
                  downloadCsv(
                    'fleetos-drivers-onboarding-template.csv',
                    ['FirstName', 'LastName', 'Phone', 'Email', 'LicenseNumber', 'LicenseExpiry', 'StaffID', 'Region', 'AssignedVehiclePlate', 'PoolDriver'],
                    ['Ibrahim', 'Yusuf', '+2348012345678', 'ibrahim@company.com', 'FRSC-ABJ-9921', '2028-04-30', 'EMP-104', 'Abuja / FCT', 'KRD-707-XF', 'No'],
                  )
                }
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 8, border: '1px solid #d1d5db', background: '#fff', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}
              >
                <Download size={14} /> Download CSV Template
              </button>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 8, border: '1px solid #ea580c', background: '#fff7ed', color: '#c2410c', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                <Upload size={14} /> Upload CSV
                <input type="file" accept=".csv" onChange={handleDriversCsvUpload} style={{ display: 'none' }} />
              </label>
              <button type="button" onClick={addBlankDriver} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 12px', borderRadius: 8, border: 'none', background: '#111827', color: '#fff', fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
                <Plus size={14} /> Add Driver
              </button>
            </div>
          </div>

          {drivers.length === 0 ? (
            <div style={{ padding: 28, textAlign: 'center', color: '#6b7280', fontSize: 13, background: '#f9fafb', borderRadius: 10, border: '1px dashed #d1d5db' }}>
              No drivers added yet. Upload a Drivers CSV or click <strong>+ Add Driver</strong>.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {drivers.map((d, idx) => (
                <div key={idx} style={{ padding: 12, borderRadius: 10, border: '1px solid #e5e7eb', background: '#f9fafb', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
                  <input style={inputStyle} value={d.firstName} onChange={(e) => setDrivers(drivers.map((r, i) => i === idx ? { ...r, firstName: e.target.value } : r))} placeholder="First Name *" />
                  <input style={inputStyle} value={d.lastName} onChange={(e) => setDrivers(drivers.map((r, i) => i === idx ? { ...r, lastName: e.target.value } : r))} placeholder="Last Name" />
                  <input style={inputStyle} value={d.phoneNumber} onChange={(e) => setDrivers(drivers.map((r, i) => i === idx ? { ...r, phoneNumber: e.target.value } : r))} placeholder="Phone" />
                  <input style={inputStyle} value={d.licenseNumber} onChange={(e) => setDrivers(drivers.map((r, i) => i === idx ? { ...r, licenseNumber: e.target.value } : r))} placeholder="License #" />
                  <input style={inputStyle} value={d.staffId} onChange={(e) => setDrivers(drivers.map((r, i) => i === idx ? { ...r, staffId: e.target.value } : r))} placeholder="Staff ID" />
                  <input style={inputStyle} value={d.assignedVehiclePlate} onChange={(e) => setDrivers(drivers.map((r, i) => i === idx ? { ...r, assignedVehiclePlate: e.target.value } : r))} placeholder="Vehicle Plate" />
                  <button type="button" onClick={() => setDrivers(drivers.filter((_, i) => i !== idx))} style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4, borderRadius: 8, border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontSize: 12, fontWeight: 600, cursor: 'pointer' }}>
                    <Trash2 size={13} /> Remove
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* STEP 5: SECURITY, CURFEW, FRAUD & LAUNCH */}
      {step === 5 && (
        <div style={cardStyle}>
          <h2 style={{ fontSize: 16, fontWeight: 700, color: '#111827', margin: '0 0 16px' }}>5. Security, Curfew, Fraud Policy & Installation</h2>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, marginBottom: 16 }}>
            <div>
              <label style={labelStyle}>Curfew Start Hour (WAT 0-23)</label>
              <input type="number" min={0} max={23} style={inputStyle} value={policy.curfewStartHour} onChange={(e) => setPolicy({ ...policy, curfewStartHour: Number(e.target.value) })} />
            </div>
            <div>
              <label style={labelStyle}>Curfew End Hour (WAT 0-23)</label>
              <input type="number" min={0} max={23} style={inputStyle} value={policy.curfewEndHour} onChange={(e) => setPolicy({ ...policy, curfewEndHour: Number(e.target.value) })} />
            </div>
            <div>
              <label style={labelStyle}>Maker-Checker Approver Email</label>
              <input type="email" style={inputStyle} value={policy.makerCheckerApproverEmail} onChange={(e) => setPolicy({ ...policy, makerCheckerApproverEmail: e.target.value })} placeholder="director@company.com" />
            </div>
            <div>
              <label style={labelStyle}>Authorized Engine Cut-Off Officer(s)</label>
              <input style={inputStyle} value={policy.authorizedCutoffOfficers} onChange={(e) => setPolicy({ ...policy, authorizedCutoffOfficers: e.target.value })} placeholder="Name & Phone of authorized officer" />
            </div>
            <div>
              <label style={labelStyle}>Preferred Hardware Installation Date</label>
              <input type="date" style={inputStyle} value={policy.installPreferredDate} onChange={(e) => setPolicy({ ...policy, installPreferredDate: e.target.value })} />
            </div>
            <div>
              <label style={labelStyle}>Installation Logistics / On-Site Contact</label>
              <input style={inputStyle} value={policy.installNotes} onChange={(e) => setPolicy({ ...policy, installNotes: e.target.value })} placeholder="Gate access, depot coordinator" />
            </div>
          </div>

          <div style={{ marginBottom: 16 }}>
            <label style={labelStyle}>Preferred / Approved Filling Station Brands</label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {STATION_BRANDS.map((brand) => {
                const active = policy.preferredStationBrands.includes(brand);
                return (
                  <button
                    key={brand}
                    type="button"
                    onClick={() =>
                      setPolicy({
                        ...policy,
                        preferredStationBrands: active
                          ? policy.preferredStationBrands.filter((b) => b !== brand)
                          : [...policy.preferredStationBrands, brand],
                      })
                    }
                    style={{
                      padding: '5px 10px',
                      borderRadius: 99,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: 'pointer',
                      border: active ? '1px solid #059669' : '1px solid #d1d5db',
                      background: active ? '#ecfdf5' : '#ffffff',
                      color: active ? '#065f46' : '#4b5563',
                    }}
                  >
                    {active ? '✓ ' : '+ '}{brand}
                  </button>
                );
              })}
            </div>
          </div>

          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600, color: '#111827', cursor: 'pointer', marginBottom: 20 }}>
            <input
              type="checkbox"
              checked={policy.autoFreezeOnCritical}
              onChange={(e) => setPolicy({ ...policy, autoFreezeOnCritical: e.target.checked })}
            />
            Automatically freeze fuel card on CRITICAL fraud alerts (Phantom Refuel, Velocity Burst, Impossible Travel, Zero-Fuel Theft)
          </label>

          <div style={{ padding: 14, borderRadius: 10, background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: 12.5, color: '#334155' }}>
            <strong>Ready to Onboard:</strong> {company.legalName || 'Untitled Company'} · {hubs.length} Region(s) · {vehicles.length} Vehicle(s) · {drivers.length} Driver(s)
          </div>
        </div>
      )}

      {/* Footer Nav */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <button
          type="button"
          disabled={step === 1}
          onClick={() => setStep(step - 1)}
          style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 16px', borderRadius: 8, border: '1px solid #d1d5db', background: '#fff', color: '#374151', fontSize: 13, fontWeight: 600, cursor: step === 1 ? 'not-allowed' : 'pointer', opacity: step === 1 ? 0.5 : 1 }}
        >
          <ChevronLeft size={16} /> Back
        </button>

        {step < 5 ? (
          <button
            type="button"
            onClick={() => setStep(step + 1)}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 18px', borderRadius: 8, border: 'none', background: '#111827', color: '#fff', fontSize: 13, fontWeight: 600, cursor: 'pointer' }}
          >
            Next Step <ChevronRight size={16} />
          </button>
        ) : (
          <button
            type="button"
            disabled={submitting}
            onClick={handleSubmitOnboarding}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '10px 22px', borderRadius: 8, border: 'none', background: '#ea580c', color: '#fff', fontSize: 13.5, fontWeight: 700, cursor: 'pointer', opacity: submitting ? 0.6 : 1 }}
          >
            {submitting ? 'Onboarding Client...' : 'Complete Client Onboarding'}
          </button>
        )}
      </div>
    </div>
  );
};

export default ClientOnboardingPage;
