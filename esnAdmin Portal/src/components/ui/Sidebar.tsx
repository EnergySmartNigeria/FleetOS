import React from 'react';
import {
  Building2,
  ShieldAlert,
  CreditCard,
  FileText,
  TrendingUp,
  User as UserIcon,
  Users,
  Activity,
  ClipboardList,
  LayoutDashboard,
  Truck,
  Fuel,
  Puzzle,
  Wrench,
  Cpu,
} from 'lucide-react';
import { useAdminProduct, type AdminProductMode } from '../../context/AdminProductContext';
import './Sidebar.css';

interface SidebarProps {
  activeItem: string;
  onItemClick: (item: string) => void;
  variant?: 'default' | 'premium';
}

interface MenuItem {
  id: string;
  label: string;
  icon: React.ComponentType<{ size?: number }>;
  fullSuiteOnly?: boolean;
}

interface MenuGroup {
  label: string;
  items: MenuItem[];
}

const Sidebar: React.FC<SidebarProps> = ({ activeItem, onItemClick }) => {
  const { productMode, setProductMode, isLiteMode } = useAdminProduct();

  const menuGroups: MenuGroup[] = [
    {
      label: 'Operations',
      items: [
        { id: 'overview', label: 'Overview', icon: LayoutDashboard },
        { id: 'companies', label: 'Companies', icon: Building2 },
        { id: 'client-onboarding', label: 'Client Onboarding', icon: ClipboardList },
        { id: 'users', label: 'User Management', icon: Users },
      ],
    },
    {
      label: 'Fleet & Network',
      items: [
        { id: 'card-management', label: 'Card Management', icon: CreditCard, fullSuiteOnly: true },
        { id: 'vehicles', label: 'Vehicles & Devices', icon: Truck },
        { id: 'maintenance-vendors', label: 'Maintenance Vendors', icon: Wrench },
        { id: 'fuel-prices', label: 'Regional Fuel Prices', icon: Fuel, fullSuiteOnly: true },
        { id: 'integrations', label: 'Integrations Directory', icon: Puzzle },
      ],
    },
    {
      label: 'Finance & Insights',
      items: [
        { id: 'reports', label: 'Reports', icon: ClipboardList },
        { id: 'card-activity', label: 'Card Activity', icon: Activity, fullSuiteOnly: true },
        { id: 'invoices', label: 'Invoices', icon: FileText },
        { id: 'analytics', label: 'Analytics', icon: TrendingUp },
      ],
    },
    {
      label: 'System',
      items: [
        { id: 'api-monitor', label: 'API & Device Health', icon: Cpu },
        { id: 'fraud-oversight', label: 'Fraud & KYB Center', icon: ShieldAlert },
        { id: 'user-audit-trail', label: 'User Audit Trail', icon: ClipboardList },
        { id: 'settings', label: 'Platform Settings', icon: ShieldAlert },
        { id: 'profile', label: 'My Profile', icon: UserIcon },
      ],
    },
  ];

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="sidebar-brand-row">
          <img src="/esn.png" alt="ESN Logo" className="sidebar-logo-img" />
          <div className="sidebar-title">
            <h2>{isLiteMode ? 'FleetOS Lite Admin' : 'FleetOS Admin'}</h2>
            <p>
              {productMode === 'FLEETOS_LITE'
                ? 'Telemetry Tier'
                : productMode === 'FLEETOS'
                  ? 'Full Suite Tier'
                  : 'All Products · HQ'}
            </p>
          </div>
        </div>

        {/* Plain Text Product Switcher (No Pills) */}
        <div
          role="tablist"
          aria-label="Admin Product Workspace"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            marginTop: 12,
            borderBottom: '1px solid #e2e8f0',
          }}
        >
          {(
            [
              { id: 'ALL', label: 'All' },
              { id: 'FLEETOS', label: 'Full Suite' },
              { id: 'FLEETOS_LITE', label: 'Lite' },
            ] as { id: AdminProductMode; label: string }[]
          ).map((tab) => {
            const active = productMode === tab.id;
            const activeColor =
              tab.id === 'FLEETOS_LITE' ? '#0f766e' : tab.id === 'FLEETOS' ? '#ea580c' : '#0f172a';
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setProductMode(tab.id)}
                style={{
                  padding: '6px 0 7px',
                  marginBottom: -1,
                  border: 'none',
                  borderBottom: active ? `2px solid ${activeColor}` : '2px solid transparent',
                  background: 'transparent',
                  cursor: 'pointer',
                  fontSize: 12,
                  fontWeight: active ? 700 : 500,
                  color: active ? activeColor : '#64748b',
                  transition: 'color 0.15s ease, border-color 0.15s ease',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Admin Navigation">
        {menuGroups.map((group) => {
          const visibleItems = group.items.filter((item) => !(isLiteMode && item.fullSuiteOnly));
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.label} className="sidebar-group">
              <div className="sidebar-group-label">{group.label}</div>
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeItem === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`sidebar-item ${isActive ? 'active' : ''}`}
                    style={
                      isActive && isLiteMode
                        ? { backgroundColor: '#ecfdf5', color: '#047857', fontWeight: 600 }
                        : undefined
                    }
                    onClick={() => onItemClick(item.id)}
                  >
                    <Icon size={17} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>
    </aside>
  );
};

export default Sidebar;
