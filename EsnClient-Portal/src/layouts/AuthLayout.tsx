import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Brain,
  Building2,
  Car,
  CreditCard,
  Eye,
  EyeOff,
  FileBarChart2,
  Fuel,
  Lock,
  Mail,
  Phone,
  ShieldAlert,
  User,
  Zap,
} from 'lucide-react';
import { useAppSelector, useAppDispatch } from '@/store';
import { loginUser, registerUser } from '@/store/slices/authSlice';
import { addNotification } from '@/store/slices/uiSlice';
import { NotificationContainer, LoadingSpinner } from '@components/ui';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import esnLogo from '@/assets/esn.jpeg';

export type FleetPlatformMode = 'fleetos' | 'fleetos_lite';
export const PLATFORM_STORAGE_KEY = 'fleetos_selected_platform';

const isStagingHost = (): boolean => {
  if (typeof window === 'undefined') return false;
  const h = window.location.hostname.toLowerCase();
  return h.startsWith('staging-') || h === 'localhost' || h === '127.0.0.1';
};

const PLATFORMS: Record<
  FleetPlatformMode,
  {
    id: FleetPlatformMode;
    name: string;
    subtitle: string;
    headline: string;
    description: string;
    accent: 'orange' | 'teal';
    features: Array<{
      title: string;
      detail: string;
      icon: React.ComponentType<{ className?: string }>;
    }>;
  }
> = {
  fleetos: {
    id: 'fleetos',
    name: 'Fleet Intelligence OS',
    subtitle: 'Fuel Card & Fleet Management',
    headline: 'Corporate fuel and fleet operations in one place.',
    description:
      'Manage fuel cards, verify top-ups against station benchmarks, and monitor every vehicle across your fleet.',
    accent: 'orange',
    features: [
      {
        title: 'Card Management & Issuance',
        detail: 'Controls, limits, and multi-level load approvals for every vehicle card.',
        icon: CreditCard,
      },
      {
        title: 'Fraud Detection & Alerts',
        detail: 'Automatic location and pump-price checks on every fuel purchase.',
        icon: ShieldAlert,
      },
      {
        title: 'Transaction Analytics',
        detail: 'Clear spend visibility by vehicle, region, and filling station.',
        icon: BarChart3,
      },
      {
        title: 'Multi-cardholder Reports',
        detail: 'Exportable PDF, Excel, and CSV reports for finance and audit teams.',
        icon: FileBarChart2,
      },
    ],
  },
  fleetos_lite: {
    id: 'fleetos_lite',
    name: 'Fleet Intelligence OS Lite',
    subtitle: 'Fleet Management Platform',
    headline: 'Simple, focused fleet management without the clutter.',
    description:
      'Track vehicles, manage trips, monitor driver behaviour, and forecast fuel spend from a clean workspace.',
    accent: 'teal',
    features: [
      {
        title: 'Vehicle & Trip Management',
        detail: 'Live vehicle status, route playback, and mileage tracking.',
        icon: Car,
      },
      {
        title: 'Driver Intelligence',
        detail: 'Driver profiles, safety scores, and compliance tracking.',
        icon: Brain,
      },
      {
        title: 'Fuel Forecasting & Status',
        detail: 'Tank levels, burn rates, and forward fuel spend projections.',
        icon: Fuel,
      },
      {
        title: 'API Marketplace',
        detail: 'Connect Fleet Intelligence OS Lite data directly into your ERP or accounting stack.',
        icon: Zap,
      },
    ],
  },
};

const AuthLayout: React.FC = () => {
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const liteEnabled = isStagingHost();
  const [selectedPlatform, setSelectedPlatform] = useState<FleetPlatformMode>(() => {
    if (!liteEnabled) return 'fleetos';
    try {
      const saved = localStorage.getItem(PLATFORM_STORAGE_KEY);
      if (saved === 'fleetos' || saved === 'fleetos_lite') return saved;
    } catch {
      // ignore storage errors
    }
    return 'fleetos';
  });
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');

  if (isAuthenticated) {
    return null;
  }

  const effectivePlatform: FleetPlatformMode = liteEnabled ? selectedPlatform : 'fleetos';
  const platform = PLATFORMS[effectivePlatform];
  const isTeal = platform.accent === 'teal';

  const handleSelectPlatform = (mode: FleetPlatformMode) => {
    if (mode === 'fleetos_lite' && !liteEnabled) return;
    setSelectedPlatform(mode);
    try {
      localStorage.setItem(PLATFORM_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* LEFT PANEL — Clean, Natural Editorial Surface */}
      <div className="lg:col-span-5 xl:col-span-5 bg-[#f6f5f2] border-b lg:border-b-0 lg:border-r border-zinc-200/90 flex flex-col justify-between p-8 sm:p-10 lg:p-12">
        {/* Top Brand — Prominent ESN Logo */}
        <div className="flex items-center gap-4">
          <div className="rounded-2xl bg-white px-3.5 py-2.5 border border-zinc-200 shadow-sm">
            <img
              src={esnLogo}
              alt="Energy Smart Nigeria"
              className="h-14 sm:h-16 w-auto object-contain"
            />
          </div>
          <div className="leading-tight">
            <div className="text-base font-bold text-zinc-950">Energy Smart Nigeria</div>
            <div className="text-xs font-medium text-zinc-500 mt-0.5">{platform.subtitle}</div>
          </div>
        </div>

        {/* Center Editorial Copy & Plain Feature List */}
        <div className="my-10 lg:my-0 space-y-8 max-w-md">
          <div className="space-y-3">
            <div
              className={`text-xs font-semibold uppercase tracking-wider ${
                isTeal ? 'text-teal-700' : 'text-orange-600'
              }`}
            >
              {platform.name}
            </div>
            <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-zinc-950 leading-snug">
              {platform.headline}
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed">
              {platform.description}
            </p>
          </div>

          <div className="divide-y divide-zinc-200/80 border-t border-b border-zinc-200/80">
            {platform.features.map((feat) => {
              const Icon = feat.icon;
              return (
                <div key={feat.title} className="py-3.5 flex items-start gap-3.5">
                  <Icon
                    className={`w-4 h-4 mt-0.5 shrink-0 ${
                      isTeal ? 'text-teal-700' : 'text-orange-600'
                    }`}
                  />
                  <div>
                    <div className="text-xs font-semibold text-zinc-900">{feat.title}</div>
                    <p className="text-xs text-zinc-500 mt-0.5 leading-relaxed">{feat.detail}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Grounded Footer */}
        <div className="text-xs text-zinc-500 flex items-center justify-between gap-2">
          <span>&copy; {new Date().getFullYear()} Energy Smart Nigeria</span>
          <a
            href="https://support.energysmartng.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="text-zinc-600 hover:text-zinc-900 underline underline-offset-4"
          >
            Support
          </a>
        </div>
      </div>

      {/* RIGHT PANEL — Crisp White Sign-In Workspace */}
      <div className="lg:col-span-7 xl:col-span-7 flex flex-col justify-center items-center p-6 sm:p-10 lg:p-12 bg-white">
        <div className="w-full max-w-[400px] space-y-7">
          {/* Prominent Platform Switcher Tabs (No Pills) */}
          <div className="space-y-2">
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
              Choose Platform
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              {(['fleetos', 'fleetos_lite'] as FleetPlatformMode[]).map((mode) => {
                const locked = mode === 'fleetos_lite' && !liteEnabled;
                const active = effectivePlatform === mode;
                const p = PLATFORMS[mode];
                const tealMode = p.accent === 'teal';
                return (
                  <button
                    key={mode}
                    type="button"
                    disabled={locked}
                    onClick={() => handleSelectPlatform(mode)}
                    title={locked ? 'Fleet Intelligence OS Lite is currently available on Staging only' : undefined}
                    className={`rounded-xl px-4 py-3.5 text-left transition-all border-2 ${
                      locked
                        ? 'border-zinc-200 bg-zinc-100/70 opacity-55 cursor-not-allowed'
                        : active
                          ? tealMode
                            ? 'border-teal-600 bg-teal-50/70 shadow-sm ring-2 ring-teal-500/15 cursor-pointer'
                            : 'border-orange-500 bg-orange-50/70 shadow-sm ring-2 ring-orange-500/15 cursor-pointer'
                          : 'border-zinc-200 bg-zinc-50/60 hover:border-zinc-300 hover:bg-zinc-100/60 cursor-pointer'
                    }`}
                  >
                    <div
                      className={`text-sm font-bold tracking-tight leading-snug ${
                        locked
                          ? 'text-zinc-500'
                          : active
                            ? tealMode
                              ? 'text-teal-950'
                              : 'text-orange-950'
                            : 'text-zinc-700'
                      }`}
                    >
                      {p.name}
                    </div>
                    <div
                      className={`text-[11px] mt-1 truncate ${
                        locked
                          ? 'text-zinc-400 font-medium'
                          : active
                            ? tealMode
                              ? 'text-teal-700 font-medium'
                              : 'text-orange-700 font-medium'
                            : 'text-zinc-500'
                      }`}
                    >
                      {locked ? 'Coming Soon' : tealMode ? 'Fleet & Telemetry' : 'Cards & Full Suite'}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Heading */}
          <div className="space-y-1">
            <h2 className="text-2xl font-semibold tracking-tight text-zinc-950">
              {authTab === 'signin' ? 'Sign in' : 'Create account'}
            </h2>
            <p className="text-sm text-zinc-500">
              {authTab === 'signin'
                ? `Continue to ${platform.name}`
                : `Set up your ${platform.name} workspace`}
            </p>
          </div>

          {/* Sign In / Sign Up Switch */}
          <Tabs value={authTab} onValueChange={(v) => setAuthTab(v as 'signin' | 'signup')}>
            <TabsList className="grid w-full grid-cols-2 h-9 rounded-lg bg-zinc-100 p-1">
              <TabsTrigger value="signin" className="text-xs font-semibold">
                Sign In
              </TabsTrigger>
              <TabsTrigger value="signup" className="text-xs font-semibold">
                Sign Up
              </TabsTrigger>
            </TabsList>
          </Tabs>

          {authTab === 'signin' ? (
            <SignInForm platform={platform} />
          ) : (
            <SignUpForm platform={platform} />
          )}
        </div>
      </div>

      <NotificationContainer />
    </div>
  );
};

const SignInForm: React.FC<{ platform: (typeof PLATFORMS)[FleetPlatformMode] }> = ({ platform }) => {
  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((state) => state.auth);
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [capsLockOn, setCapsLockOn] = useState(false);
  const [dismissedError, setDismissedError] = useState(false);
  const isTeal = platform.accent === 'teal';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setDismissedError(false);
    const cleaned = {
      email: formData.email.trim(),
      password: formData.password,
    };
    try {
      localStorage.setItem(PLATFORM_STORAGE_KEY, platform.id);
    } catch {
      // ignore storage errors
    }
    try {
      await dispatch(loginUser(cleaned)).unwrap();
      dispatch(
        addNotification({
          type: 'success',
          title: 'Login Successful',
          message: `Welcome to ${platform.name}`,
          duration: 5000,
        })
      );
    } catch (err) {
      dispatch(
        addNotification({
          type: 'error',
          title: 'Login Failed',
          message: err as string,
          duration: 5000,
        })
      );
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-1.5">
        <label htmlFor="email" className="block text-xs font-semibold text-zinc-700">
          Work Email
        </label>
        <div className="relative">
          <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="email"
            id="email"
            name="email"
            autoFocus
            autoComplete="email"
            value={formData.email}
            onChange={(e) => {
              setDismissedError(true);
              setFormData((prev) => ({ ...prev, email: e.target.value }));
            }}
            className={`h-11 pl-9 text-sm bg-white border-zinc-200 ${
              isTeal ? 'focus-visible:ring-teal-600 focus-visible:border-teal-600' : ''
            }`}
            placeholder="name@company.com"
            required
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <label htmlFor="password" className="block text-xs font-semibold text-zinc-700">
            Password
          </label>
          <a
            href="https://support.energysmartng.com/"
            target="_blank"
            rel="noopener noreferrer"
            className={`text-xs font-medium transition-colors ${
              isTeal ? 'text-teal-700 hover:text-teal-800' : 'text-orange-600 hover:text-orange-700'
            }`}
          >
            Forgot password?
          </a>
        </div>
        <div className="relative">
          <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type={showPassword ? 'text' : 'password'}
            id="password"
            name="password"
            autoComplete="current-password"
            value={formData.password}
            onKeyUp={(e) => setCapsLockOn(e.getModifierState('CapsLock'))}
            onChange={(e) => {
              setDismissedError(true);
              setFormData((prev) => ({ ...prev, password: e.target.value }));
            }}
            className={`h-11 pl-9 pr-10 text-sm bg-white border-zinc-200 ${
              isTeal ? 'focus-visible:ring-teal-600 focus-visible:border-teal-600' : ''
            }`}
            placeholder="Enter your password"
            required
          />
          <button
            type="button"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
        {capsLockOn && (
          <p className="text-[11px] font-medium text-amber-700 flex items-center gap-1 pt-0.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            Caps Lock is on
          </p>
        )}
      </div>

      {error && !dismissedError && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-3 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <p className="text-xs font-medium text-red-700 leading-relaxed">{error}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={isLoading || !formData.email.trim() || !formData.password}
        className={`w-full h-11 rounded-xl text-sm font-semibold text-white transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-sm ${
          isTeal ? 'bg-teal-600 hover:bg-teal-700' : 'bg-orange-500 hover:bg-orange-600'
        }`}
      >
        {isLoading ? (
          <>
            <LoadingSpinner size="sm" />
            <span>Signing in...</span>
          </>
        ) : (
          <>
            <span>Sign in to {platform.name}</span>
            <ArrowRight className="w-4 h-4" />
          </>
        )}
      </button>
    </form>
  );
};

const SignUpForm: React.FC<{ platform: (typeof PLATFORMS)[FleetPlatformMode] }> = ({ platform }) => {
  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((state) => state.auth);
  const [formData, setFormData] = useState({
    fullName: '',
    companyName: '',
    email: '',
    phoneNumber: '',
    password: '',
  });
  const [showPassword, setShowPassword] = useState(false);
  const isTeal = platform.accent === 'teal';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem(PLATFORM_STORAGE_KEY, platform.id);
    } catch {
      // ignore storage errors
    }
    try {
      await dispatch(registerUser(formData)).unwrap();
      dispatch(
        addNotification({
          type: 'success',
          title: 'Account Created',
          message: `Welcome to ${platform.name}`,
          duration: 5000,
        })
      );
    } catch (err) {
      dispatch(
        addNotification({
          type: 'error',
          title: 'Registration Failed',
          message: err as string,
          duration: 5000,
        })
      );
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="space-y-1">
          <label htmlFor="fullName" className="block text-xs font-medium text-zinc-700">
            Full Name
          </label>
          <div className="relative">
            <User className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              id="fullName"
              value={formData.fullName}
              onChange={(e) => setFormData((p) => ({ ...p, fullName: e.target.value }))}
              className="h-10 pl-8 text-xs bg-white"
              placeholder="Jane Doe"
              required
            />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="companyName" className="block text-xs font-medium text-zinc-700">
            Company Name
          </label>
          <div className="relative">
            <Building2 className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              id="companyName"
              value={formData.companyName}
              onChange={(e) => setFormData((p) => ({ ...p, companyName: e.target.value }))}
              className="h-10 pl-8 text-xs bg-white"
              placeholder="Acme Logistics"
              required
            />
          </div>
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="signupEmail" className="block text-xs font-medium text-zinc-700">
          Work Email
        </label>
        <div className="relative">
          <Mail className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            type="email"
            id="signupEmail"
            value={formData.email}
            onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
            className="h-10 pl-8 text-xs bg-white"
            placeholder="ops@company.com"
            required
          />
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="phoneNumber" className="block text-xs font-medium text-zinc-700">
          Phone Number
        </label>
        <div className="relative">
          <Phone className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            id="phoneNumber"
            value={formData.phoneNumber}
            onChange={(e) => setFormData((p) => ({ ...p, phoneNumber: e.target.value }))}
            className="h-10 pl-8 text-xs bg-white"
            placeholder="+234 800 000 0000"
            required
          />
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="signupPassword" className="block text-xs font-medium text-zinc-700">
          Password
        </label>
        <div className="relative">
          <Lock className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            type={showPassword ? 'text' : 'password'}
            id="signupPassword"
            value={formData.password}
            onChange={(e) => setFormData((p) => ({ ...p, password: e.target.value }))}
            className="h-10 pl-8 pr-10 text-xs bg-white"
            placeholder="Min 8 characters"
            minLength={8}
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-2.5">
          <p className="text-xs font-medium text-red-600">{error}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={isLoading}
        className={`w-full h-10 rounded-lg text-sm font-medium text-white transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
          isTeal ? 'bg-teal-600 hover:bg-teal-700' : 'bg-orange-500 hover:bg-orange-600'
        }`}
      >
        {isLoading ? (
          <LoadingSpinner size="sm" />
        ) : (
          <>
            <span>Create {platform.name} Account</span>
            <ArrowRight className="w-4 h-4" />
          </>
        )}
      </button>
    </form>
  );
};

export default AuthLayout;
