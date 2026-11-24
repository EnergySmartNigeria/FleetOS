import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAppSelector } from '@/store';

interface CommandCenterLayoutProps {
  children: React.ReactNode;
}

const CommandCenterLayout: React.FC<CommandCenterLayoutProps> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAppSelector((state) => state.auth.user);

  const getBaseUrl = () => {
    const baseUrl = import.meta.env['VITE_API_BASE_URL'] || 'https://api.energysmartng.com/api/v1';
    return baseUrl.replace('/api/v1', '');
  };

  const sidebarItems = [
    { id: 'overview', label: 'Overview', icon: 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z', path: '/dashboard' },
    { id: 'command-center', label: 'Command Center', icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6', path: '/command-center' },
    { id: 'geofences-security', label: 'Geofences & Security', icon: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z', path: '/geofences-security' },
    { id: 'driver-camera', label: 'Driver Camera', icon: 'M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z', path: '/driver-camera' },
    { id: 'vehicles', label: 'Vehicles', icon: 'M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4', path: '/vehicles' },
    { id: 'fuel-forecast', label: 'Odometer & Efficiency', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z', path: '/fuel-forecast' },
    { id: 'cards', label: 'Cards', icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z', path: '/cards' },
    { id: 'transactions', label: 'Transactions', icon: 'M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z', path: '/transactions' },
    { id: 'fuel-activity', label: 'Fuel Activity', icon: 'M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10', path: '/fuel-activity' },
    { id: 'fuel-forecast-ml', label: 'Fuel Forecast', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z', path: '/fuel-forecast-ml' },
    { id: 'trip-mgt', label: 'Trip Management', icon: 'M13 10V3L4 14h7v7l9-11h-7z', path: '/trip-mgt' },
    { id: 'vehicle-maintenance', label: 'Vehicle Maintenance', icon: 'M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4', path: '/vehicle-maintenance' },
    { id: 'reports', label: 'Reports', icon: 'M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M9 19l3 3m0 0l3-3m-3 3V10', path: '/reports' },
    { id: 'profile', label: 'Profile', icon: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z', path: '/profile' },
    { id: 'settings', label: 'Settings', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z', path: '/settings' },
  ];

  const isActive = (path: string) => location.pathname === path;

  return (
    <div className='flex h-screen bg-[#111318] font-sans'>
      {/* Sidebar */}
      <div className='w-64 bg-[#1a1d29] text-white flex flex-col shrink-0'>
        {/* Logo */}
        <div className='p-6 flex items-center gap-3'>
          {/* <div className='w-12 h-10 bg-orange-500 rounded flex items-center justify-center cursor-pointer shrink-0' onClick={() => navigate('/dashboard')}>
            <span className='text-white font-bold text-base'>≡</span>
          </div> */}
          {user?.companyLogoUrl && (
            <img 
              src={user.companyLogoUrl.startsWith('http') ? user.companyLogoUrl : `${getBaseUrl()}${user.companyLogoUrl}`} 
              alt={`${user.companyName} Logo`} 
              className="h-10 object-contain rounded bg-white p-1" 
            />
          )}
        </div>

        {/* Navigation */}
        <nav className='flex-1 py-2 px-2 overflow-y-auto'>
          {sidebarItems.map(item => (
            <button
              key={item.id}
              onClick={() => navigate(item.path)}
              className={`w-full flex items-center px-4 py-3 mb-1 text-left rounded-lg transition-colors ${isActive(item.path)
                ? 'bg-orange-500 text-white'
                : 'text-gray-300 hover:bg-gray-800'
                }`}
            >
              <svg className="w-5 h-5 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={item.icon} />
              </svg>
              <span className='text-sm'>{item.label}</span>
            </button>
          ))}
        </nav>
      </div>

      {/* Main Content Area */}
      <div className='flex-1 flex flex-col overflow-hidden bg-[#111318] text-gray-300'>
        {/* Top Navigation Bar / Branding */}
        <div className='flex items-center justify-between px-6 py-4 bg-[#1a1d24] border-b border-gray-800 shrink-0'>
          <div className='flex items-center space-x-4'>
            <h1 className='text-xl font-bold text-white tracking-wide'>
              Enterprise Fleet Command Center
            </h1>
          </div>
          <div className='text-sm text-gray-400 flex items-center space-x-2'>
            <span className='w-2 h-2 rounded-full bg-green-500 animate-pulse'></span>
            <span>Live - auto-refreshes every 30 seconds</span>
          </div>
        </div>

        {/* Content */}
        <div className='flex-1 p-6 overflow-hidden flex flex-col'>
          {children}
        </div>
      </div>
    </div>
  );
};

export default CommandCenterLayout;
