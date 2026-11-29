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
} from 'lucide-react';
import './Sidebar.css';

interface SidebarProps {
  activeItem: string;
  onItemClick: (item: string) => void;
  variant?: 'default' | 'premium';
}

interface MenuGroup {
  label: string;
  items: { id: string; label: string; icon: React.ComponentType<{ size?: number }> }[];
}

const Sidebar: React.FC<SidebarProps> = ({ activeItem, onItemClick }) => {
  const isStagingHost =
    typeof window !== 'undefined' &&
    /^(staging-|localhost|127\.0\.0\.1)/i.test(window.location.hostname);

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
        { id: 'card-management', label: 'Card Management', icon: CreditCard },
        { id: 'vehicles', label: 'Vehicles', icon: Truck },
        { id: 'maintenance-vendors', label: 'Maintenance Vendors', icon: Wrench },
        { id: 'fuel-prices', label: 'Regional Fuel Prices', icon: Fuel },
        { id: 'integrations', label: 'Integrations Directory', icon: Puzzle },
      ],
    },
    {
      label: 'Finance & Insights',
      items: [
        { id: 'reports', label: 'Reports', icon: ClipboardList },
        { id: 'card-activity', label: 'Card Activity', icon: Activity },
        { id: 'invoices', label: 'Invoices', icon: FileText },
        { id: 'analytics', label: 'Analytics', icon: TrendingUp },
      ],
    },
    {
      label: 'System',
      items: [
        ...(isStagingHost ? [{ id: 'fraud-oversight', label: 'Fraud & KYB Center', icon: ShieldAlert }] : []),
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
            <h2>FleetOS Admin</h2>
            <p>Energy Smart NG</p>
          </div>
        </div>
      </div>

      <nav className="sidebar-nav" aria-label="Admin Navigation">
        {menuGroups.map((group) => (
          <div key={group.label} className="sidebar-group">
            <div className="sidebar-group-label">{group.label}</div>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeItem === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`sidebar-item ${isActive ? 'active' : ''}`}
                  onClick={() => onItemClick(item.id)}
                >
                  <Icon size={17} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>
    </aside>
  );
};

export default Sidebar;
