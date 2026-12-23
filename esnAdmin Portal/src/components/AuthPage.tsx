import React, { useEffect } from 'react';
import SignInForm from './SignInForm';
import {
  CreditCard,
  ShieldCheck,
  BarChart3,
  FileBarChart2,
} from 'lucide-react';
import { useAdminProduct } from '../context/AdminProductContext';
import './AuthPage.css';

const ADMIN_PLATFORM = {
  name: 'FleetOS Admin',
  subtitle: 'Fuel Card & Fleet Operations Console',
  headline: 'Corporate fuel cards and fleet operations in one console.',
  description:
    'Onboard clients, issue and control corporate fuel cards, monitor regional pump benchmarks, and switch seamlessly between FleetOS and FleetOS Lite once signed in.',
  features: [
    {
      title: 'Card Management & Issuance',
      detail: 'Provision, fund, lock, and audit corporate fuel cards across all clients.',
      icon: CreditCard,
    },
    {
      title: 'Fraud & KYC Oversight',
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
      detail: 'Provision FleetOS & FleetOS Lite workspaces, roles, and complete user audit trails.',
      icon: FileBarChart2,
    },
  ],
};

const AuthPage: React.FC = () => {
  const { productMode, setProductMode } = useAdminProduct();

  useEffect(() => {
    if (productMode === 'FLEETOS_LITE') {
      setProductMode('FLEETOS');
    }
  }, [productMode, setProductMode]);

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
              <div className="auth-org-sub">{ADMIN_PLATFORM.subtitle}</div>
            </div>
          </div>

          {/* Center Editorial Copy & Hairline Feature List */}
          <div className="auth-brand-inner">
            <div className="auth-brand-copy">
              <span className="auth-eyebrow eyebrow-orange">
                {ADMIN_PLATFORM.name}
              </span>
              <h1>{ADMIN_PLATFORM.headline}</h1>
              <p>{ADMIN_PLATFORM.description}</p>
            </div>

            <div className="auth-feature-list">
              {ADMIN_PLATFORM.features.map((feat) => {
                const Icon = feat.icon;
                return (
                  <div key={feat.title} className="auth-feature-row">
                    <div className="auth-feature-icon icon-orange">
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

        {/* RIGHT PANEL — Crisp White Sign-In Workspace */}
        <section className="auth-form-panel">
          <div className="form-container">
            <div className="form-header">
              <h2>Sign in</h2>
              <p>Sign in to {ADMIN_PLATFORM.name} with your operator credentials</p>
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
