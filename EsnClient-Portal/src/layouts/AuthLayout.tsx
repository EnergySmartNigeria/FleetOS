import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Brain,
  Building2,
  Car,
  Check,
  CreditCard,
  Eye,
  EyeOff,
  FileBarChart2,
  Fuel,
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

const PLATFORMS: Record<
  FleetPlatformMode,
  {
    id: FleetPlatformMode;
    name: string;
    badge: string;
    subtitle: string;
    description: string;
    accent: 'orange' | 'teal';
    features: Array<{ label: string; icon: React.ComponentType<{ className?: string }> }>;
  }
> = {
  fleetos: {
    id: 'fleetos',
    name: 'FleetOS',
    badge: 'Full Suite',
    subtitle: 'Fuel Card Reporting Platform',
    description:
      'Full-suite fuel card management with transaction monitoring, webhook feeds, fraud detection, and corporate analytics.',
    accent: 'orange',
    features: [
      { label: 'Card Management & Issuance', icon: CreditCard },
      { label: 'Fraud Detection & Alerts', icon: ShieldAlert },
      { label: 'Transaction Analytics', icon: BarChart3 },
      { label: 'Multi-cardholder Reports', icon: FileBarChart2 },
    ],
  },
  fleetos_lite: {
    id: 'fleetos_lite',
    name: 'FleetOS Lite',
    badge: 'Lite',
    subtitle: 'Fleet Management Platform',
    description:
      'Streamlined fleet operations — vehicles, drivers, fuel forecasting, trip management, and API marketplace access.',
    accent: 'teal',
    features: [
      { label: 'Vehicle & Trip Management', icon: Car },
      { label: 'Driver Intelligence', icon: Brain },
      { label: 'Fuel Forecasting & Status', icon: Fuel },
      { label: 'API Marketplace', icon: Zap },
    ],
  },
};

const AuthLayout: React.FC = () => {
  const { isAuthenticated } = useAppSelector((state) => state.auth);
  const [selectedPlatform, setSelectedPlatform] = useState<FleetPlatformMode | null>(() => {
    try {
      const saved = localStorage.getItem(PLATFORM_STORAGE_KEY);
      if (saved === 'fleetos' || saved === 'fleetos_lite') return saved;
    } catch {
      // ignore storage errors
    }
    return null;
  });
  const [step, setStep] = useState<'select' | 'auth'>('select');
  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');

  if (isAuthenticated) {
    return null;
  }

  const handleContinue = () => {
    if (!selectedPlatform) return;
    try {
      localStorage.setItem(PLATFORM_STORAGE_KEY, selectedPlatform);
    } catch {
      // ignore storage errors
    }
    setStep('auth');
  };

  if (step === 'select' || !selectedPlatform) {
    const activeAccent = selectedPlatform === 'fleetos_lite' ? 'teal' : 'orange';
    return (
      <div className="min-h-screen bg-[#faf7f2] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-4xl space-y-8">
          {/* Top Brand Header */}
          <div className="text-center space-y-3">
            <div className="inline-flex items-center justify-center rounded-2xl border border-zinc-200/80 bg-white p-2.5 shadow-xs">
              <img src={esnLogo} alt="Energy Smart NG" className="h-11 w-auto object-contain rounded-lg" />
            </div>
            <div>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-950">
                Choose your platform
              </h1>
              <p className="text-sm text-zinc-500 mt-1">
                Select the Energy Smart NG workspace you want to sign in to
              </p>
            </div>
          </div>

          {/* Platform Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {(['fleetos', 'fleetos_lite'] as FleetPlatformMode[]).map((key) => {
              const p = PLATFORMS[key];
              const isSelected = selectedPlatform === key;
              const isTeal = p.accent === 'teal';

              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setSelectedPlatform(key)}
                  className={`text-left rounded-2xl bg-white p-6 transition-all cursor-pointer border-2 shadow-[0_2px_10px_rgba(0,0,0,0.03)] flex flex-col justify-between ${
                    isSelected
                      ? isTeal
                        ? 'border-teal-600 ring-4 ring-teal-500/15 shadow-md'
                        : 'border-orange-500 ring-4 ring-orange-500/15 shadow-md'
                      : 'border-zinc-200/80 hover:border-zinc-300'
                  }`}
                >
                  <div className="space-y-4">
                    {/* Card Header */}
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-lg font-bold tracking-tight text-zinc-950">{p.name}</h2>
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                              isTeal
                                ? 'bg-teal-50 text-teal-700 border-teal-200'
                                : 'bg-orange-50 text-orange-700 border-orange-200'
                            }`}
                          >
                            {p.badge}
                          </span>
                        </div>
                        <p
                          className={`text-xs font-medium mt-0.5 ${
                            isTeal ? 'text-teal-700' : 'text-orange-600'
                          }`}
                        >
                          {p.subtitle}
                        </p>
                      </div>

                      <div
                        className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors ${
                          isSelected
                            ? isTeal
                              ? 'border-teal-600 bg-teal-600 text-white'
                              : 'border-orange-500 bg-orange-500 text-white'
                            : 'border-zinc-300 bg-white'
                        }`}
                      >
                        {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                      </div>
                    </div>

                    <p className="text-xs text-zinc-600 leading-relaxed">{p.description}</p>

                    {/* 4 Feature Pills */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                      {p.features.map((feat) => {
                        const Icon = feat.icon;
                        return (
                          <div
                            key={feat.label}
                            className="flex items-center gap-2 rounded-xl border border-zinc-200/80 bg-zinc-50/60 px-3 py-2 text-[11.5px] font-medium text-zinc-700"
                          >
                            <Icon
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isTeal ? 'text-teal-600' : 'text-orange-500'
                              }`}
                            />
                            <span className="truncate">{feat.label}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Continue CTA */}
          <div className="flex justify-center">
            <button
              type="button"
              disabled={!selectedPlatform}
              onClick={handleContinue}
              className={`inline-flex items-center justify-center gap-2 h-11 px-8 rounded-xl text-sm font-semibold transition-all shadow-sm ${
                !selectedPlatform
                  ? 'bg-zinc-200 text-zinc-400 cursor-not-allowed'
                  : activeAccent === 'teal'
                    ? 'bg-teal-600 hover:bg-teal-700 text-white cursor-pointer shadow-teal-600/20'
                    : 'bg-orange-500 hover:bg-orange-600 text-white cursor-pointer shadow-orange-500/20'
              }`}
            >
              <span>Continue to Sign In</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        <NotificationContainer />
      </div>
    );
  }

  const platform = PLATFORMS[selectedPlatform];
  const isTeal = platform.accent === 'teal';

  return (
    <div className="min-h-screen bg-[#faf7f2] flex items-center justify-center p-6">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left Side - Selected Platform Summary & Feature Pills */}
        <div className="lg:col-span-6 space-y-6">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-3">
              <img
                src={esnLogo}
                alt="Energy Smart NG"
                className="h-11 w-auto object-contain rounded-xl border border-zinc-200/80 bg-white p-1.5 shadow-xs"
              />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xl font-bold tracking-tight text-zinc-950">
                    {platform.name}
                  </span>
                  <span
                    className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                      isTeal
                        ? 'bg-teal-50 text-teal-700 border-teal-200'
                        : 'bg-orange-50 text-orange-700 border-orange-200'
                    }`}
                  >
                    {platform.badge}
                  </span>
                </div>
                <p className="text-xs text-zinc-500">{platform.subtitle}</p>
              </div>
            </div>

            <p className="text-sm text-zinc-600 leading-relaxed max-w-md">
              {platform.description}
            </p>
          </div>

          {/* 2x2 Feature Pills matching Figma prototype */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {platform.features.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.label}
                  className="flex items-center gap-2.5 rounded-2xl border border-zinc-200/80 bg-white px-4 py-3.5 shadow-[0_1px_3px_rgba(0,0,0,0.03)]"
                >
                  <Icon
                    className={`w-4 h-4 shrink-0 ${isTeal ? 'text-teal-600' : 'text-orange-500'}`}
                  />
                  <span className="text-xs font-medium text-zinc-800">{feat.label}</span>
                </div>
              );
            })}
          </div>

          <div>
            <button
              type="button"
              onClick={() => setStep('select')}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 hover:text-zinc-900 underline underline-offset-4 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Switch platform
            </button>
          </div>
        </div>

        {/* Right Side - Sign In / Sign Up Card */}
        <div className="lg:col-span-6">
          <div className="rounded-2xl border border-zinc-200/80 bg-white p-7 sm:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.04)] max-w-md mx-auto w-full space-y-6">
            <div className="text-center space-y-1">
              <h2 className="text-2xl font-bold tracking-tight text-zinc-950">Welcome</h2>
              <p className="text-xs text-zinc-500">
                {authTab === 'signin'
                  ? `Sign in to ${platform.name}`
                  : `Create your ${platform.name} account`}
              </p>
            </div>

            <Tabs value={authTab} onValueChange={(v) => setAuthTab(v as 'signin' | 'signup')}>
              <TabsList className="grid w-full grid-cols-2 h-10 rounded-xl bg-zinc-100 p-1">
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
  const isTeal = platform.accent === 'teal';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem(PLATFORM_STORAGE_KEY, platform.id);
    } catch {
      // ignore storage errors
    }
    try {
      await dispatch(loginUser(formData)).unwrap();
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
        <label htmlFor="email" className="block text-xs font-semibold text-zinc-800">
          Email Address
        </label>
        <Input
          type="email"
          id="email"
          name="email"
          value={formData.email}
          onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
          className={`h-11 text-sm bg-zinc-50/70 ${
            isTeal ? 'focus-visible:ring-teal-600 focus-visible:border-teal-600' : ''
          }`}
          placeholder="admin@energysmart.ng"
          required
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="password" className="block text-xs font-semibold text-zinc-800">
          Password
        </label>
        <div className="relative">
          <Input
            type={showPassword ? 'text' : 'password'}
            id="password"
            name="password"
            value={formData.password}
            onChange={(e) => setFormData((prev) => ({ ...prev, password: e.target.value }))}
            className={`h-11 pr-10 text-sm bg-zinc-50/70 ${
              isTeal ? 'focus-visible:ring-teal-600 focus-visible:border-teal-600' : ''
            }`}
            placeholder="Enter your password"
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
        <div className="bg-red-50 border border-red-200 rounded-lg p-3">
          <p className="text-xs font-medium text-red-600">{error}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={isLoading}
        className={`w-full h-11 rounded-xl text-sm font-semibold text-white transition-all shadow-sm flex items-center justify-center cursor-pointer disabled:opacity-60 ${
          isTeal
            ? 'bg-teal-600 hover:bg-teal-700 shadow-teal-600/20'
            : 'bg-orange-500 hover:bg-orange-600 shadow-orange-500/20'
        }`}
      >
        {isLoading ? <LoadingSpinner size="sm" /> : 'Sign In'}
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
          <label htmlFor="fullName" className="block text-xs font-semibold text-zinc-800">
            Full Name
          </label>
          <div className="relative">
            <User className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              id="fullName"
              value={formData.fullName}
              onChange={(e) => setFormData((p) => ({ ...p, fullName: e.target.value }))}
              className="h-10 pl-8 text-xs bg-zinc-50/70"
              placeholder="Jane Doe"
              required
            />
          </div>
        </div>

        <div className="space-y-1">
          <label htmlFor="companyName" className="block text-xs font-semibold text-zinc-800">
            Company Name
          </label>
          <div className="relative">
            <Building2 className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              id="companyName"
              value={formData.companyName}
              onChange={(e) => setFormData((p) => ({ ...p, companyName: e.target.value }))}
              className="h-10 pl-8 text-xs bg-zinc-50/70"
              placeholder="Acme Logistics"
              required
            />
          </div>
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="signupEmail" className="block text-xs font-semibold text-zinc-800">
          Work Email
        </label>
        <Input
          type="email"
          id="signupEmail"
          value={formData.email}
          onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
          className="h-10 text-xs bg-zinc-50/70"
          placeholder="ops@company.com"
          required
        />
      </div>

      <div className="space-y-1">
        <label htmlFor="phoneNumber" className="block text-xs font-semibold text-zinc-800">
          Phone Number
        </label>
        <div className="relative">
          <Phone className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            id="phoneNumber"
            value={formData.phoneNumber}
            onChange={(e) => setFormData((p) => ({ ...p, phoneNumber: e.target.value }))}
            className="h-10 pl-8 text-xs bg-zinc-50/70"
            placeholder="+234 800 000 0000"
            required
          />
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="signupPassword" className="block text-xs font-semibold text-zinc-800">
          Password
        </label>
        <div className="relative">
          <Input
            type={showPassword ? 'text' : 'password'}
            id="signupPassword"
            value={formData.password}
            onChange={(e) => setFormData((p) => ({ ...p, password: e.target.value }))}
            className="h-10 pr-10 text-xs bg-zinc-50/70"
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
        className={`w-full h-11 rounded-xl text-sm font-semibold text-white transition-all shadow-sm flex items-center justify-center cursor-pointer disabled:opacity-60 ${
          isTeal
            ? 'bg-teal-600 hover:bg-teal-700 shadow-teal-600/20'
            : 'bg-orange-500 hover:bg-orange-600 shadow-orange-500/20'
        }`}
      >
        {isLoading ? <LoadingSpinner size="sm" /> : `Create ${platform.name} Account`}
      </button>
    </form>
  );
};

export default AuthLayout;
