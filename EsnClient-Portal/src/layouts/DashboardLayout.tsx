import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAppSelector } from '@/store';

import esnLogo from '@/assets/esn.jpeg';

interface DashboardLayoutProps {
  children: React.ReactNode;
}

const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAppSelector((state) => state.auth.user);
  const clientLogoSrc = user?.companyLogoUrl
    ? (user.companyLogoUrl.startsWith('http')
        ? user.companyLogoUrl
        : `https://api.energysmartng.com${user.companyLogoUrl}`)
    : esnLogo;
  const sidebarItems: Array<{ id: string; label: string; path: string; icon: React.ReactNode }> = [
    {
      id: 'overview',
      label: 'Overview',
      path: '/dashboard',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
      ),
    },
    {
      id: 'command-center',
      label: 'Command Center',
      path: '/command-center',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7" />
      ),
    },
    {
      id: 'geofences-security',
      label: 'Geofences & Security',
      path: '/geofences-security',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      ),
    },
    {
      id: 'driver-camera',
      label: 'Driver Camera',
      path: '/driver-camera',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
      ),
    },
    {
      id: 'ai-agents',
      label: 'AI Agents',
      path: '/ai-agents',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z" />
      ),
    },
    {
      id: 'vehicles',
      label: 'Vehicles',
      path: '/vehicles',
      icon: (
        <>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 17H3v-5l2-5h11l3 5v5h-2m-2 0H9" />
          <circle cx="7" cy="17" r="2" strokeWidth={2} />
          <circle cx="17" cy="17" r="2" strokeWidth={2} />
        </>
      ),
    },
    {
      id: 'cards',
      label: 'Cards',
      path: '/cards',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
      ),
    },
    {
      id: 'transactions',
      label: 'Transactions',
      path: '/transactions',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
      ),
    },
    {
      id: 'fuel-activity',
      label: 'Fuel Activity',
      path: '/fuel-activity',
      icon: (
        <>
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 20h11M5 20V5a2 2 0 012-2h5a2 2 0 012 2v15M5 10h9" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14 10h2a2 2 0 012 2v4a2 2 0 002 2h0a1 1 0 001-1V9.5a2 2 0 00-.586-1.414L18 5.5" />
        </>
      ),
    },
    {
      id: 'fraud-center',
      label: 'Fraud Center',
      path: '/fraud-center',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 3l7 4v5c0 5-3.5 7.5-7 9-3.5-1.5-7-4-7-9V7l7-4zm0 5v4m0 4h.01" />
      ),
    },
    {
      id: 'fuel-forecast-ml',
      label: 'Fuel Forecast',
      path: '/fuel-forecast-ml',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
      ),
    },
    {
      id: 'fuel-stations',
      label: 'Filling Stations',
      path: '/fuel-stations',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0zM15 11a3 3 0 11-6 0 3 3 0 016 0z" />
      ),
    },
    {
      id: 'trip-mgt',
      label: 'Trip Management',
      path: '/trip-mgt',
      icon: (
        <>
          <circle cx="6" cy="19" r="2" strokeWidth={2} />
          <circle cx="18" cy="5" r="2" strokeWidth={2} />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 19h5a3 3 0 003-3v-1a3 3 0 00-3-3H9a3 3 0 01-3-3V8a3 3 0 013-3h7" />
        </>
      ),
    },
    {
      id: 'driver-profiles',
      label: 'Driver Profiles',
      path: '/drivers',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z" />
      ),
    },
    {
      id: 'driver-intelligence',
      label: 'Driver Intelligence',
      path: '/driver-intelligence',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
      ),
    },
    {
      id: 'compliance-documents',
      label: 'Compliance & Documents',
      path: '/compliance',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      ),
    },
    {
      id: 'vehicle-maintenance',
      label: 'Vehicle Maintenance',
      path: '/vehicle-maintenance',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" />
      ),
    },
    {
      id: 'reports',
      label: 'Reports',
      path: '/reports',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 17v-2m3 2v-4m3 4v-6m2 10H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
      ),
    },
    {
      id: 'profile',
      label: 'Profile',
      path: '/profile',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
      ),
    },
    {
      id: 'integrations',
      label: 'Integrations',
      path: '/integrations',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 4a2 2 0 114 0v1a1 1 0 001 1h3a1 1 0 011 1v3a1 1 0 01-1 1h-1a2 2 0 100 4h1a1 1 0 011 1v3a1 1 0 01-1 1h-3a1 1 0 01-1-1v-1a2 2 0 10-4 0v1a1 1 0 01-1 1H7a1 1 0 01-1-1v-3a1 1 0 00-1-1H4a2 2 0 110-4h1a1 1 0 001-1V7a1 1 0 011-1h3a1 1 0 001-1V4z" />
      ),
    },
    {
      id: 'settings',
      label: 'Settings',
      path: '/settings',
      icon: (
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
      ),
    },
  ];

  const accessRole: string | null = (user as any)?.accessRole || null;
  const ROLE_ALLOWED_IDS: Record<string, string[]> = {
    FINANCE: ['overview', 'cards', 'transactions', 'fuel-activity', 'fuel-forecast-ml', 'reports', 'profile'],
    COMPLIANCE_SAFETY: ['overview', 'compliance-documents', 'driver-profiles', 'driver-intelligence', 'vehicle-maintenance', 'geofences-security', 'fraud-center', 'driver-camera', 'reports', 'profile'],
    OPERATIONS: ['overview', 'command-center', 'ai-agents', 'vehicles', 'trip-mgt', 'fuel-activity', 'driver-profiles', 'compliance-documents', 'vehicle-maintenance', 'reports', 'profile'],
    EXECUTIVE_VIEWER: ['overview', 'ai-agents', 'vehicles', 'compliance-documents', 'driver-profiles', 'fraud-center', 'reports', 'profile'],
    CARD_LOAD_INITIATOR: ['cards', 'profile'],
    CARD_LOAD_REVIEWER: ['cards', 'profile'],
    CARD_LOAD_APPROVER: ['cards', 'profile'],
  };
  const visibleSidebarItems =
    accessRole && ROLE_ALLOWED_IDS[accessRole]
      ? sidebarItems.filter((item) => ROLE_ALLOWED_IDS[accessRole]!.includes(item.id))
      : sidebarItems;

  React.useEffect(() => {
    const isCardLoadScoped =
      accessRole === 'CARD_LOAD_INITIATOR' ||
      accessRole === 'CARD_LOAD_REVIEWER' ||
      accessRole === 'CARD_LOAD_APPROVER';
    if (isCardLoadScoped && location.pathname !== '/cards' && location.pathname !== '/profile') {
      navigate(`/cards${location.search || ''}`, { replace: true });
    }
  }, [accessRole, location.pathname, location.search, navigate]);

  const isActive = (path: string) => location.pathname === path;

  return (
    <div className='flex h-screen bg-gray-50'>
      {/* Sidebar */}
      <div className='w-64 bg-[#1a1d29] text-white flex flex-col'>
        {/* Logo */}
        <div className='p-6 flex items-center gap-3'>
          <img
            src={clientLogoSrc}
            alt={user?.companyName || 'Company Logo'}
            className="h-10 w-auto max-w-[180px] object-contain rounded bg-white p-1"
          />
        </div>

        {/* Navigation */}
        <nav className='flex-1 py-2 px-2 overflow-y-auto' style={{ colorScheme: 'dark' }}>
          {visibleSidebarItems.map(item => (
            <button
              key={item.id}
              onClick={() => navigate(item.path)}
              className={`w-full flex items-center px-4 py-3 mb-1 text-left rounded-lg transition-colors ${isActive(item.path)
                ? 'bg-orange-500 text-white'
                : 'text-gray-300 hover:bg-gray-800'
                }`}
            >
              <svg className="w-5 h-5 mr-3 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                {item.icon}
              </svg>
              <span className='text-sm'>{item.label}</span>
            </button>
          ))}
        </nav>

        {/* Client Support Footer */}
        <div className='p-4 border-t border-gray-700'>
          <a
            href='https://support.energysmartng.com/'
            target='_blank'
            rel='noopener noreferrer'
            className='w-full flex items-center gap-3 px-3 py-3 rounded-lg text-gray-300 hover:bg-gray-800 hover:text-white transition-colors text-sm'
          >
            <svg className='w-5 h-5 shrink-0' fill='none' stroke='currentColor' viewBox='0 0 24 24' strokeWidth={2} strokeLinecap='round' strokeLinejoin='round'>
              <circle cx='12' cy='12' r='10' />
              <path d='m4.93 4.93 4.24 4.24' />
              <path d='m14.83 9.17 4.24-4.24' />
              <path d='m14.83 14.83 4.24 4.24' />
              <path d='m9.17 14.83-4.24 4.24' />
              <circle cx='12' cy='12' r='4' />
            </svg>
            <span>Client Support</span>
            <svg className='w-4 h-4 ml-auto shrink-0' fill='none' stroke='currentColor' viewBox='0 0 24 24' strokeWidth={2} strokeLinecap='round' strokeLinejoin='round'>
              <path d='M15 3h6v6' />
              <path d='M10 14 21 3' />
              <path d='M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6' />
            </svg>
          </a>
        </div>
      </div>

      {/* Main Content Area */}
      <div className='flex-1 flex flex-col overflow-hidden min-h-0'>
        {children}
      </div>
    </div>
  );
};

export default DashboardLayout;
