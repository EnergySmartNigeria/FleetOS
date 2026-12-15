import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Building2, Clock, LogOut } from 'lucide-react';
import { useAppDispatch, useAppSelector } from '@/store';
import { logoutUser } from '@/store/slices/authSlice';
import { isFleetOsLiteMode } from '@/utils/platformMode';
import { Button } from '@/components/ui/shadcn-button';
import { Badge } from '@/components/ui/badge';

const PageHeader: React.FC = () => {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);

  const handleLogout = async () => {
    try {
      await dispatch(logoutUser()).unwrap();
      navigate('/auth');
    } catch (error) {
      console.error('Logout failed:', error);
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

  const formattedDate = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
  const formattedTime = new Date().toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <header className="sticky top-0 z-20 bg-white/85 backdrop-blur-md border-b border-zinc-200/80 px-6 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-lg font-semibold tracking-tight text-zinc-950 truncate">
            Welcome, {displayName}
          </h1>
          <p className="text-xs text-zinc-500 mt-0.5">
            {isFleetOsLiteMode(user)
              ? 'Real-time fleet telemetry, hardware fuel sensing & safety operations'
              : 'Real-time fleet telemetry, fuel governance & card operations'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="hidden md:inline-flex items-center gap-1.5 rounded-full border border-zinc-200/80 bg-zinc-100/70 px-3 py-1 text-[11px] font-medium text-zinc-600 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-zinc-400" />
            <span>
              {formattedDate} &bull; {formattedTime}
            </span>
          </div>

          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent('fleetos:open-notifications'))}
            title="Notifications Center"
            className={`relative inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition-colors cursor-pointer ${
              isFleetOsLiteMode(user)
                ? 'hover:bg-teal-50 hover:text-teal-700 hover:border-teal-200'
                : 'hover:bg-orange-50 hover:text-orange-600 hover:border-orange-200'
            }`}
          >
            <Bell className="h-4 w-4" />
          </button>

          {user?.companyName && (
            <Badge variant="outline" className="hidden sm:inline-flex h-8 rounded-lg px-2.5 text-xs font-medium text-zinc-700 border-zinc-200 bg-white">
              <Building2 className="h-3.5 w-3.5 text-orange-500 mr-1" />
              {user.companyName}
            </Badge>
          )}

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleLogout}
            className="text-zinc-700 hover:text-red-600 hover:border-red-200 hover:bg-red-50/50"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Logout</span>
          </Button>
        </div>
      </div>
    </header>
  );
};

export default PageHeader;
