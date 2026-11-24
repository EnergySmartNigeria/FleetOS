import { Search, LogOut, User as UserIcon, Upload } from 'lucide-react';
import Button from './Button';
import './DashboardHeader.css';

interface DashboardHeaderProps {
  user?: {
    firstName?: string;
    lastName?: string;
  } | null;
  onLogout: () => void;
  variant?: 'default' | 'premium';
}

const DashboardHeader: React.FC<DashboardHeaderProps> = ({ user, onLogout, variant = 'default' }) => {
  const displayName = [user?.firstName, user?.lastName].filter(Boolean).join(' ') || 'Admin';
  const initials = displayName
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <header className={`dashboard-header ${variant === 'premium' ? 'header--premium' : ''}`}>
      <div className="dashboard-header-content">
        <div className="header-left">
          <div className="header-search-container">
            <Search size={16} className="header-search-icon" />
            <input
              type="text"
              placeholder="Search transactions, cards, companies..."
              className="header-search-input"
            />
          </div>
        </div>

        <div className="header-right">
          {variant === 'premium' ? (
            <>
              <button type="button" className="header-action-link">
                <UserIcon size={16} />
                <span>Account</span>
              </button>

              <button type="button" className="header-action-link" onClick={onLogout}>
                <LogOut size={16} />
                <span>Logout</span>
              </button>

              <Button variant="primary" size="sm" className="header-import-btn">
                <Upload size={15} />
                Import
              </Button>
            </>
          ) : (
            <div className="user-menu">
              <div className="user-pill">
                <span className="user-avatar">{initials}</span>
                <span className="user-greeting">{displayName}</span>
              </div>
              <Button variant="secondary" size="sm" onClick={onLogout}>
                <LogOut size={14} />
                Sign Out
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export default DashboardHeader;
