import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '@/store';
import { logoutUser } from '@/store/slices/authSlice';

const PageHeader: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  React.useEffect(() => {
    console.log('DEBUG: PageHeader user state:', user);
    if (user) {
      console.log('DEBUG: PageHeader user keys:', Object.keys(user));
      console.log('DEBUG: PageHeader user.companyName:', user.companyName);
    }
  }, [user]); const handleLogout = async () => {
    try {
      await dispatch(logoutUser()).unwrap();
      navigate('/auth');
    } catch (error) {
      console.error('Logout failed:', error);
      // Still navigate to auth page even if logout API fails
      navigate('/auth');
    }
  };

  const displayName = (() => {
    const raw = (user?.fullName || '').trim();
    if (raw && raw.toLowerCase() !== 'company admin' && raw.toLowerCase() !== 'user') {
      return raw;
    }
    const email = (user?.email || '').trim();
    if (email && email.includes('@')) {
      const local = email.split('@')[0].replace(/[._-]+/g, ' ').trim();
      if (local) {
        return local
          .split(/\s+/)
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
      }
    }
    return user?.companyName || 'User';
  })();

  return (
    <header className='bg-white border-b border-gray-200 px-6 py-4'>
      <div className='flex items-center justify-between'>
        <div>
          <h1 className='text-xl font-semibold text-gray-900'>
            Welcome, {displayName}
          </h1>
          <p className='text-sm text-gray-500 mt-1'>
            Here's what's happening with your fuel card operations today
          </p>
        </div>
        <div className='flex items-center space-x-6'>
          <span className='text-sm text-gray-500'>
            {new Date().toLocaleDateString('en-US', {
              weekday: 'long',
              year: 'numeric',
              month: 'long',
              day: 'numeric'
            })} at {new Date().toLocaleTimeString('en-US', {
              hour: '2-digit',
              minute: '2-digit'
            })}
          </span>
          <button className='text-sm text-gray-600 hover:text-gray-900 font-medium'>
            {user?.companyName}
          </button>
          <button
            onClick={handleLogout}
            className='text-sm text-gray-600 hover:text-gray-900 font-medium flex items-center gap-2 transition-colors'
          >
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
            Logout
          </button>
        </div>
      </div>
    </header>
  );
};

export default PageHeader;
