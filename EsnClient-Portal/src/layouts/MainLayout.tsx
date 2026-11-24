import React from 'react';
import { Outlet } from 'react-router-dom';
import { useAppSelector, useAppDispatch } from '@/store';
import { logoutUser } from '@/store/slices/authSlice';
import { env } from '@utils/env';
import { Button } from '@components/ui';
import NotificationContainer from '@/components/ui/NotificationContainer';

const MainLayout: React.FC = () => {
  const dispatch = useAppDispatch();
  const { user, isLoading } = useAppSelector((state) => state.auth);

  const handleLogout = async () => {
    try {
      await dispatch(logoutUser()).unwrap();
    } catch (error) {
      console.error('Logout failed:', error);
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-white shadow-sm border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-orange-500 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">ESN</span>
              </div>
              <h1 className="text-xl font-semibold text-gray-900">
                Fuel Card Admin Panel
              </h1>
            </div>
            <div className="flex items-center space-x-4">
              {user && (
                <div className="flex items-center space-x-3">
                  <div className="text-right">
                    <p className="text-sm font-medium text-gray-900">{user.fullName}</p>
                    <p className="text-xs text-gray-500">{user.email}</p>
                  </div>
                  <div className="w-8 h-8 bg-gray-300 rounded-full flex items-center justify-center">
                    <span className="text-sm font-medium text-gray-700">
                      {user.fullName.charAt(0).toUpperCase()}
                    </span>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleLogout}
                    disabled={isLoading}
                  >
                    Logout
                  </Button>
                </div>
              )}
              <span className="text-sm text-gray-500">v{env.APP_VERSION}</span>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      < main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8" >
        <Outlet />
      </main >

      {/* Footer */}
      < footer className="bg-white border-t border-gray-200 mt-auto" >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="text-center text-sm text-gray-500">
            © {new Date().getFullYear()} {env.APP_TITLE}. Built with React & TypeScript.
          </div>
        </div>
      </footer >

      {/* Notification Container */}
      < NotificationContainer />
    </div >
  );
};

export default MainLayout;
