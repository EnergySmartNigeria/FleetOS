import React from 'react';
import SignInForm from './SignInForm';
import { CreditCard, ShieldCheck, BarChart3 } from 'lucide-react';
import './AuthPage.css';

const AuthPage: React.FC = () => {
  return (
    <div className="auth-page">
      <div className="auth-split">
        {/* Left brand column */}
        <section className="auth-brand-panel">
          <div className="auth-brand-inner">
            <div className="auth-logo-badge">
              <img src="/esn.png" alt="Energy Smart NG" className="auth-logo-image" />
            </div>

            <div className="auth-brand-copy">
              <span className="auth-eyebrow">Energy Smart NG</span>
              <h1>FleetOS Admin Console</h1>
              <p>
                Centralized operations for corporate fuel cards, fleet telemetry,
                regional fuel pricing, and real-time fraud monitoring.
              </p>
            </div>

            <div className="auth-feature-list">
              <div className="auth-feature-row">
                <div className="auth-feature-icon">
                  <CreditCard size={18} />
                </div>
                <div>
                  <strong>Card & Wallet Control</strong>
                  <span>Issue, fund, lock, and monitor corporate fuel cards in real time.</span>
                </div>
              </div>

              <div className="auth-feature-row">
                <div className="auth-feature-icon">
                  <ShieldCheck size={18} />
                </div>
                <div>
                  <strong>Fraud & Anomaly Protection</strong>
                  <span>Instant alerts on suspicious refuels, card misuse, and tamper events.</span>
                </div>
              </div>

              <div className="auth-feature-row">
                <div className="auth-feature-icon">
                  <BarChart3 size={18} />
                </div>
                <div>
                  <strong>Enterprise Fleet Analytics</strong>
                  <span>Track company spend, regional pump prices, and ERP integrations.</span>
                </div>
              </div>
            </div>
          </div>

          <div className="auth-brand-footer">
            © {new Date().getFullYear()} Energy Smart NG. Authorized personnel only.
          </div>
        </section>

        {/* Right sign-in panel */}
        <section className="auth-form-panel">
          <div className="form-container">
            <div className="form-header">
              <h2>Sign in to Admin</h2>
              <p>Enter your operator credentials to access the console.</p>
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
