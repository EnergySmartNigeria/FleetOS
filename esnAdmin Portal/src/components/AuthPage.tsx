import React from 'react';
import SignInForm from './SignInForm';
import {
  CreditCard,
  ShieldCheck,
  BarChart3,
  FileBarChart2,
  Car,
  Radio,
  Cpu,
  Wrench,
} from 'lucide-react';
import { useAdminProduct, type AdminProductMode } from '../context/AdminProductContext';
import './AuthPage.css';

const ADMIN_PLATFORMS: Record<
  'FLEETOS' | 'FLEETOS_LITE',
  {
    id: 'FLEETOS' | 'FLEETOS_LITE';
    name: string;
    shortDesc: string;
    subtitle: string;
    headline: string;
    description: string;
    accent: 'orange' | 'teal';
    features: Array<{
      title: string;
      detail: string;
      icon: React.ComponentType<{ size?: number }>;
    }>;
  }
> = {
  FLEETOS: {
    id: 'FLEETOS',
    name: 'FleetOS Admin',
    shortDesc: 'Cards & Full Suite',
    subtitle: 'Fuel Card & Fleet Operations Console',
    headline: 'Corporate fuel cards and fleet operations in one console.',
    description:
      'Onboard clients, issue and control corporate fuel cards, monitor regional pump benchmarks, and oversee live fleet telemetry.',
    accent: 'orange',
    features: [
      {
        title: 'Card Management & Issuance',
        detail: 'Provision, fund, lock, and audit corporate fuel cards across all clients.',
        icon: CreditCard,
      },
      {
        title: 'Fraud & KYB Oversight',
        detail: 'Real-time alerts on suspicious refuels, card misuse, and station variance.',
        icon: ShieldCheck,
      },
      {
        title: 'Enterprise Spend Analytics',
        detail: 'Portfolio health, regional fuel prices, and multi-company reporting.',
        icon: BarChart3,
      },
      {
        title: 'Client Onboarding & Audit',
        detail: 'Provision Full Suite workspaces, roles, and complete user audit trails.',
        icon: FileBarChart2,
      },
    ],
  },
  FLEETOS_LITE: {
    id: 'FLEETOS_LITE',
    name: 'FleetOS Lite Admin',
    shortDesc: 'Telemetry & Sensors',
    subtitle: 'Telemetry-Only Operations Console',
    headline: 'Focused telemetry and sensor oversight without card clutter.',
    description:
      'Manage FleetOS Lite clients, Jimi IoT hardware fuel probes, physical theft alerts, and fleet-wide device data quality.',
    accent: 'teal',
    features: [
      {
        title: 'Vehicles & GPS Trackers',
        detail: 'Onboard vehicles, bind Jimi IoT IMEIs, and monitor live tracker uptime.',
        icon: Car,
      },
      {
        title: 'Hardware Fuel Sensors',
        detail: 'Track probe calibration, slosh-smoothed tank curves, and siphoning alerts.',
        icon: Radio,
      },
      {
        title: 'Device & Data Quality Monitor',
        detail: 'Spot silent SIMs, unbound IMEIs, and low-voltage units across Lite fleets.',
        icon: Cpu,
      },
      {
        title: 'Maintenance & Workshops',
        detail: 'Manage ESN maintenance partners and predictive breakdown oversight.',
        icon: Wrench,
      },
    ],
  },
};

const AuthPage: React.FC = () => {
  const { productMode, setProductMode } = useAdminProduct();
  const activeKey: 'FLEETOS' | 'FLEETOS_LITE' =
    productMode === 'FLEETOS_LITE' ? 'FLEETOS_LITE' : 'FLEETOS';
  const platform = ADMIN_PLATFORMS[activeKey];
  const isTeal = platform.accent === 'teal';

  const handleSelect = (mode: AdminProductMode) => {
    setProductMode(mode);
  };

  return (
    <div className="auth-page">
      <div className="auth-split">
        {/* LEFT PANEL — Clean Editorial Warm-Stone Surface (mirrors Client Portal) */}
        <section className="auth-brand-panel">
          {/* Top Brand */}
          <div className="auth-top-brand">
            <div className="auth-logo-badge">
              <img src="/esn.png" alt="Energy Smart Nigeria" className="auth-logo-image" />
            </div>
            <div>
              <div className="auth-org-name">Energy Smart Nigeria</div>
              <div className="auth-org-sub">{platform.subtitle}</div>
            </div>
          </div>

          {/* Center Editorial Copy & Hairline Feature List */}
          <div className="auth-brand-inner">
            <div className="auth-brand-copy">
              <span className={`auth-eyebrow ${isTeal ? 'eyebrow-teal' : 'eyebrow-orange'}`}>
                {productMode === 'ALL' ? 'FleetOS Unified HQ Admin' : platform.name}
              </span>
              <h1>{platform.headline}</h1>
              <p>{platform.description}</p>
            </div>

            <div className="auth-feature-list">
              {platform.features.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div key={feat.title} className="auth-feature-row">
                    <div className={`auth-feature-icon ${isTeal ? 'icon-teal' : 'icon-orange'}`}>
                      <Icon size={16} />
                    </div>
                    <div>
                      <strong>{feat.title}</strong>
                      <span>{feat.detail}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Grounded Footer */}
          <div className="auth-brand-footer">
            <span>© {new Date().getFullYear()} Energy Smart Nigeria</span>
            <a
              href="https://support.energysmartng.com/"
              target="_blank"
              rel="noopener noreferrer"
              className="auth-support-link"
            >
              Support
            </a>
          </div>
        </section>

        {/* RIGHT PANEL — Crisp White Sign-In Workspace (mirrors Client Portal) */}
        <section className="auth-form-panel">
          <div className="form-container">
            {/* Platform Switcher (matches Client Portal's Choose Platform cards — no pills) */}
            <div className="auth-platform-block">
              <div className="auth-platform-header">
                <span className="auth-platform-label">Choose Platform</span>
                <button
                  type="button"
                  onClick={() => handleSelect('ALL')}
                  className={`auth-all-link ${productMode === 'ALL' ? 'active' : ''}`}
                >
                  All Products
                </button>
              </div>
              <div className="auth-platform-grid">
                {(['FLEETOS', 'FLEETOS_LITE'] as const).map((mode) => {
                  const p = ADMIN_PLATFORMS[mode];
                  const active = productMode === mode;
                  const tealMode = p.accent === 'teal';
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => handleSelect(mode)}
                      className={`auth-platform-card ${
                        active ? (tealMode ? 'active-teal' : 'active-orange') : ''
                      }`}
                    >
                      <div className="auth-platform-title">{p.name}</div>
                      <div className="auth-platform-sub">{p.shortDesc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="form-header">
              <h2>Sign in</h2>
              <p>
                Sign in to{' '}
                {productMode === 'ALL' ? 'Unified HQ Admin' : platform.name} with your operator
                credentials
              </p>
            </div>

            <div className="form-content">
              <SignInForm />
            </div>

            <div className="auth-form-footer">
              Authorized Energy Smart Nigeria personnel only.
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default AuthPage;
