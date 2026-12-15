import React from 'react';
import SignInForm from './SignInForm';
import { CreditCard, ShieldCheck, BarChart3, Radio, Cpu, Layers } from 'lucide-react';
import { useAdminProduct, type AdminProductMode } from '../context/AdminProductContext';
import './AuthPage.css';

const MODE_META: Record<
  AdminProductMode,
  {
    eyebrow: string;
    title: string;
    subtitle: string;
    formTitle: string;
    formSubtitle: string;
    accent: string;
    panelBg?: string;
    features: { icon: React.ReactNode; title: string; desc: string }[];
  }
> = {
  ALL: {
    eyebrow: 'Energy Smart NG · Unified HQ',
    title: 'FleetOS Admin Console',
    subtitle:
      'Centralized operations for both FleetOS Full Suite (Fuel Cards + Telematics) and FleetOS Lite (Telemetry-Only) clients.',
    formTitle: 'Sign in to Admin',
    formSubtitle: 'Manage FleetOS Full Suite & FleetOS Lite from one console.',
    accent: '#ff6b35',
    features: [
      {
        icon: <Layers size={18} />,
        title: 'Dual-Product HQ Control',
        desc: 'Switch seamlessly between FleetOS Full Suite, FleetOS Lite, or All Clients.',
      },
      {
        icon: <ShieldCheck size={18} />,
        title: 'Fraud & Anomaly Protection',
        desc: 'Instant alerts on suspicious refuels, siphoning, card misuse, and tamper events.',
      },
      {
        icon: <Cpu size={18} />,
        title: 'Device & Telemetry Data Quality',
        desc: 'Monitor tracker uptime, fuel-probe coverage, and data health across every fleet.',
      },
    ],
  },
  FLEETOS: {
    eyebrow: 'Energy Smart NG · Full Suite',
    title: 'FleetOS Full Suite Admin',
    subtitle:
      'Centralized operations for corporate fuel cards, fleet telemetry, regional fuel pricing, and real-time fraud monitoring.',
    formTitle: 'Sign in · FleetOS Full Suite',
    formSubtitle: 'Enter your operator credentials for Full Suite (Cards + Telematics).',
    accent: '#ff6b35',
    features: [
      {
        icon: <CreditCard size={18} />,
        title: 'Card & Wallet Control',
        desc: 'Issue, fund, lock, and monitor corporate fuel cards in real time.',
      },
      {
        icon: <ShieldCheck size={18} />,
        title: 'Fraud & Anomaly Protection',
        desc: 'Instant alerts on suspicious refuels, card misuse, and tamper events.',
      },
      {
        icon: <BarChart3 size={18} />,
        title: 'Enterprise Fleet Analytics',
        desc: 'Track company spend, regional pump prices, and ERP integrations.',
      },
    ],
  },
  FLEETOS_LITE: {
    eyebrow: 'Energy Smart NG · Telemetry Tier',
    title: 'FleetOS Lite Admin',
    subtitle:
      'Dedicated operations console for GPS tracking, hardware fuel-sensor monitoring, physical theft cases, and dashcam evidence — without fuel cards.',
    formTitle: 'Sign in · FleetOS Lite',
    formSubtitle: 'Enter your operator credentials for FleetOS Lite (Telemetry Only).',
    accent: '#059669',
    panelBg: 'linear-gradient(155deg, #064e3b 0%, #065f46 52%, #0f766e 100%)',
    features: [
      {
        icon: <Radio size={18} />,
        title: 'GPS & Hardware Fuel Probes',
        desc: 'Track real-time Jimi IoT fuel sensor levels, idling, and route utilization.',
      },
      {
        icon: <ShieldCheck size={18} />,
        title: 'Physical Theft & Dashcam Clips',
        desc: 'Investigate siphoning, power-cut/tamper alerts, and Tracksolid video evidence.',
      },
      {
        icon: <Cpu size={18} />,
        title: 'Sensor Pipeline & Data Quality',
        desc: 'Spot silent trackers, uncalibrated probes, and low-voltage units across Lite fleets.',
      },
    ],
  },
};

const AuthPage: React.FC = () => {
  const { productMode, setProductMode } = useAdminProduct();
  const meta = MODE_META[productMode];

  return (
    <div className="auth-page">
      <div className="auth-split">
        {/* Left brand column */}
        <section
          className="auth-brand-panel"
          style={meta.panelBg ? { background: meta.panelBg } : undefined}
        >
          <div className="auth-brand-inner">
            <div className="auth-logo-badge">
              <img src="/esn.png" alt="Energy Smart NG" className="auth-logo-image" />
            </div>

            <div className="auth-brand-copy">
              <span className="auth-eyebrow">{meta.eyebrow}</span>
              <h1>{meta.title}</h1>
              <p>{meta.subtitle}</p>
            </div>

            <div className="auth-feature-list">
              {meta.features.map((f) => (
                <div key={f.title} className="auth-feature-row">
                  <div className="auth-feature-icon">{f.icon}</div>
                  <div>
                    <strong>{f.title}</strong>
                    <span>{f.desc}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="auth-brand-footer">
            © {new Date().getFullYear()} Energy Smart NG. Authorized personnel only.
          </div>
        </section>

        {/* Right sign-in panel */}
        <section className="auth-form-panel">
          <div className="form-container">
            {/* Product Switcher Pill (matching Client Portal) */}
            <div
              role="tablist"
              aria-label="Select Admin Product Workspace"
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, 1fr)',
                gap: 4,
                padding: 4,
                borderRadius: 12,
                background: '#f1f5f9',
                border: '1px solid #e2e8f0',
                marginBottom: 22,
              }}
            >
              {(
                [
                  { id: 'ALL', label: 'All Products' },
                  { id: 'FLEETOS', label: 'FleetOS' },
                  { id: 'FLEETOS_LITE', label: 'FleetOS Lite' },
                ] as { id: AdminProductMode; label: string }[]
              ).map((tab) => {
                const active = productMode === tab.id;
                const activeBg =
                  tab.id === 'FLEETOS_LITE' ? '#059669' : tab.id === 'FLEETOS' ? '#ff6b35' : '#0f172a';
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setProductMode(tab.id)}
                    style={{
                      padding: '8px 10px',
                      borderRadius: 9,
                      border: 'none',
                      cursor: 'pointer',
                      fontSize: 12,
                      fontWeight: 700,
                      transition: 'all 0.15s ease',
                      background: active ? activeBg : 'transparent',
                      color: active ? '#ffffff' : '#475569',
                      boxShadow: active ? '0 1px 3px rgba(15,23,42,0.18)' : 'none',
                    }}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="form-header">
              <h2>{meta.formTitle}</h2>
              <p>{meta.formSubtitle}</p>
            </div>

            <div className="form-content">
              <SignInForm />
            </div>

            <div className="auth-form-footer">
              Need access? Contact your Energy Smart NG system administrator.
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};

export default AuthPage;
