import React, { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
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
  ShieldCheck,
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
    headline: string;
    description: string;
    accent: 'orange' | 'teal';
    pulseTitle: string;
    pulseMetrics: Array<{ value: string; label: string }>;
    features: Array<{ label: string; icon: React.ComponentType<{ className?: string }> }>;
  }
> = {
  fleetos: {
    id: 'fleetos',
    name: 'FleetOS',
    badge: 'Full Suite',
    subtitle: 'Fuel Card & Enterprise Fleet Cloud',
    headline: 'Total control over every litre, card, and kilometre.',
    description:
      'Corporate fuel card governance, live Mapbox vehicle telemetry, GPS-verified pump pricing, and automated fraud protection.',
    accent: 'orange',
    pulseTitle: 'Live Fleet & Card Governance',
    pulseMetrics: [
      { value: '3-Level', label: 'Card Approval' },
      { value: '36 + FCT', label: 'Price Benchmarks' },
      { value: '99.9%', label: 'Telemetry Uptime' },
    ],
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
    subtitle: 'Streamlined Fleet Management Platform',
    headline: 'Streamlined fleet intelligence, built for speed.',
    description:
      'Everything you need to run modern fleet operations — live vehicles, driver intelligence, fuel forecasting, and API marketplace access.',
    accent: 'teal',
    pulseTitle: 'Live FleetOS Lite Operations',
    pulseMetrics: [
      { value: 'Live GPS', label: 'Vehicles & Trips' },
      { value: 'AI Score', label: 'Driver Intel' },
      { value: 'REST API', label: 'Marketplace' },
    ],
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
  const [selectedPlatform, setSelectedPlatform] = useState<FleetPlatformMode>(() => {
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

  const platform = PLATFORMS[selectedPlatform];
  const isTeal = platform.accent === 'teal';

  const handleSelectPlatform = (mode: FleetPlatformMode) => {
    setSelectedPlatform(mode);
    try {
      localStorage.setItem(PLATFORM_STORAGE_KEY, mode);
    } catch {
      // ignore storage errors
    }
  };

  return (
    <div className="min-h-screen w-full grid grid-cols-1 lg:grid-cols-12 bg-white">
      {/* LEFT PANEL — Obsidian Brand Showcase */}
      <div className="relative lg:col-span-6 bg-[#09090b] text-white overflow-hidden flex flex-col justify-between p-8 sm:p-10 lg:p-12 min-h-[420px] lg:min-h-screen">
        {/* Subtle Architectural Dot Grid */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.16]"
          style={{
            backgroundImage: 'radial-gradient(rgba(255,255,255,0.35) 1px, transparent 1px)',
            backgroundSize: '24px 24px',
          }}
        />

        {/* Dynamic Ambient Glow (smoothly shifts Orange <-> Teal) */}
        <div
          className={`pointer-events-none absolute -top-28 -left-24 w-[420px] h-[420px] rounded-full blur-[120px] transition-colors duration-700 ${
            isTeal ? 'bg-teal-500/25' : 'bg-orange-500/25'
          }`}
        />
        <div
          className={`pointer-events-none absolute -bottom-32 -right-24 w-[380px] h-[380px] rounded-full blur-[120px] transition-colors duration-700 ${
            isTeal ? 'bg-emerald-500/20' : 'bg-amber-500/20'
          }`}
        />

        {/* Top Brand Lockup */}
        <div className="relative z-10 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-white p-1.5 shadow-lg shadow-black/25 ring-1 ring-white/15">
              <img src={esnLogo} alt="Energy Smart Nigeria" className="h-8 w-auto object-contain rounded-md" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-white">Energy Smart Nigeria</div>
              <div className="text-[10px] font-medium uppercase tracking-[0.16em] text-zinc-400">
                Enterprise Fleet Cloud
              </div>
            </div>
          </div>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border transition-colors duration-500 ${
              isTeal
                ? 'bg-teal-500/15 text-teal-300 border-teal-400/30'
                : 'bg-orange-500/15 text-orange-300 border-orange-400/30'
            }`}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full animate-pulse ${
                isTeal ? 'bg-teal-400' : 'bg-orange-400'
              }`}
            />
            {platform.name} &bull; {platform.badge}
          </span>
        </div>

        {/* Center Hero + Live Fleet Pulse Widget */}
        <div className="relative z-10 my-8 lg:my-0 space-y-7 max-w-lg">
          <AnimatePresence mode="wait">
            <motion.div
              key={platform.id}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.25 }}
              className="space-y-3"
            >
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-white leading-[1.15]">
                {platform.headline}
              </h1>
              <p className="text-sm text-zinc-400 leading-relaxed">
                {platform.description}
              </p>
            </motion.div>
          </AnimatePresence>

          {/* Frosted Glass Live Telemetry Preview Widget */}
          <div className="rounded-2xl border border-white/10 bg-white/[0.04] backdrop-blur-md p-5 space-y-4 shadow-2xl shadow-black/40">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5">
                  <span
                    className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                      isTeal ? 'bg-teal-400' : 'bg-orange-400'
                    }`}
                  />
                  <span
                    className={`relative inline-flex rounded-full h-2.5 w-2.5 ${
                      isTeal ? 'bg-teal-400' : 'bg-orange-400'
                    }`}
                  />
                </span>
                <span className="text-xs font-semibold text-zinc-200">{platform.pulseTitle}</span>
              </div>
              <span className="text-[10px] font-medium text-zinc-400 tabular-nums">
                Lagos &bull; Abuja &bull; PH
              </span>
            </div>

            {/* Crisp Minimal Dark Route Silhouette SVG */}
            <div className="relative h-20 rounded-xl bg-zinc-950/70 border border-white/[0.07] overflow-hidden px-3 flex items-center">
              <svg viewBox="0 0 400 72" className="w-full h-full" fill="none">
                <path
                  d="M12 54 C 72 52, 90 18, 156 26 C 214 33, 244 58, 304 34 C 338 20, 366 16, 390 22"
                  stroke="rgba(255,255,255,0.12)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <path
                  d="M12 54 C 72 52, 90 18, 156 26 C 214 33, 244 58, 304 34"
                  stroke={isTeal ? '#14b8a6' : '#f97316'}
                  strokeWidth="2.5"
                  strokeLinecap="round"
                />
                <circle cx="156" cy="26" r="4" fill={isTeal ? '#2dd4bf' : '#fb923c'} />
                <circle cx="304" cy="34" r="5" fill={isTeal ? '#14b8a6' : '#f97316'} />
                <circle
                  cx="304"
                  cy="34"
                  r="11"
                  fill={isTeal ? 'rgba(20,184,166,0.22)' : 'rgba(249,115,22,0.22)'}
                />
              </svg>
            </div>

            {/* 3 Tabular KPI Tiles */}
            <div className="grid grid-cols-3 gap-2.5">
              {platform.pulseMetrics.map((m) => (
                <div
                  key={m.label}
                  className="rounded-xl bg-white/[0.03] border border-white/[0.07] px-3 py-2.5"
                >
                  <div
                    className={`text-sm font-bold tracking-tight tabular-nums ${
                      isTeal ? 'text-teal-300' : 'text-orange-300'
                    }`}
                  >
                    {m.value}
                  </div>
                  <div className="text-[10.5px] text-zinc-400 mt-0.5">{m.label}</div>
                </div>
              ))}
            </div>
          </div>

          {/* 2x2 Feature Pills */}
          <div className="grid grid-cols-2 gap-2.5">
            {platform.features.map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.label}
                  className="flex items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2.5 text-xs text-zinc-300"
                >
                  <Icon
                    className={`w-3.5 h-3.5 shrink-0 ${isTeal ? 'text-teal-400' : 'text-orange-400'}`}
                  />
                  <span className="truncate">{feat.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom Copyright */}
        <div className="relative z-10 flex items-center justify-between text-[11px] text-zinc-500">
          <span>&copy; {new Date().getFullYear()} Energy Smart Nigeria</span>
          <span className="hidden sm:inline">Powered by FleetOS Telemetry</span>
        </div>
      </div>

      {/* RIGHT PANEL — Crisp White Auth Workspace */}
      <div className="lg:col-span-6 flex flex-col justify-center items-center p-6 sm:p-10 lg:p-12 bg-white">
        <div className="w-full max-w-[420px] space-y-7">
          {/* Sleek Segmented Platform Switcher (Zero Extra Clicks) */}
          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 text-center">
              Select Platform
            </div>
            <div className="grid grid-cols-2 gap-1.5 rounded-2xl bg-zinc-100 p-1.5 border border-zinc-200/70">
              {(['fleetos', 'fleetos_lite'] as FleetPlatformMode[]).map((mode) => {
                const active = selectedPlatform === mode;
                const p = PLATFORMS[mode];
                const tealMode = p.accent === 'teal';
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => handleSelectPlatform(mode)}
                    className={`relative rounded-xl px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                      active ? 'text-zinc-950' : 'text-zinc-500 hover:text-zinc-800'
                    }`}
                  >
                    {active && (
                      <motion.div
                        layoutId="fleetos-platform-pill"
                        transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                        className={`absolute inset-0 rounded-xl bg-white shadow-sm ring-1 ${
                          tealMode ? 'ring-teal-500/40' : 'ring-orange-500/40'
                        }`}
                      />
                    )}
                    <div className="relative z-10 flex items-center justify-between gap-1.5">
                      <span className="text-xs font-bold tracking-tight">{p.name}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          active
                            ? tealMode
                              ? 'bg-teal-50 text-teal-700'
                              : 'bg-orange-50 text-orange-700'
                            : 'bg-zinc-200/70 text-zinc-500'
                        }`}
                      >
                        {p.badge}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Welcome Heading */}
          <div className="space-y-1">
            <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
              {authTab === 'signin' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="text-xs text-zinc-500">
              {authTab === 'signin'
                ? `Sign in to continue to ${platform.name}`
                : `Get started with ${platform.name} in minutes`}
            </p>
          </div>

          {/* Sign In / Sign Up Tabs */}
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

          {/* Form */}
          {authTab === 'signin' ? (
            <SignInForm platform={platform} />
          ) : (
            <SignUpForm platform={platform} />
          )}

          {/* Security Trust Footer */}
          <div className="pt-2 border-t border-zinc-100 flex items-center justify-center gap-2 text-[11px] text-zinc-400">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>256-bit TLS Encrypted &bull; Enterprise Fleet Security</span>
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
  const [rememberDevice, setRememberDevice] = useState(true);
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
        <label htmlFor="email" className="block text-xs font-semibold text-zinc-700">
          Work Email
        </label>
        <div className="relative">
          <Mail className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="email"
            id="email"
            name="email"
            value={formData.email}
            onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
            className={`h-11 pl-10 text-sm bg-zinc-50/70 border-zinc-200 ${
              isTeal ? 'focus-visible:ring-teal-600 focus-visible:border-teal-600' : ''
            }`}
            placeholder="name@company.com"
            required
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <label htmlFor="password" className="block text-xs font-semibold text-zinc-700">
          Password
        </label>
        <div className="relative">
          <Lock className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type={showPassword ? 'text' : 'password'}
            id="password"
            name="password"
            value={formData.password}
            onChange={(e) => setFormData((prev) => ({ ...prev, password: e.target.value }))}
            className={`h-11 pl-10 pr-10 text-sm bg-zinc-50/70 border-zinc-200 ${
              isTeal ? 'focus-visible:ring-teal-600 focus-visible:border-teal-600' : ''
            }`}
            placeholder="Enter your password"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between text-xs">
        <label className="inline-flex items-center gap-2 text-zinc-600 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={rememberDevice}
            onChange={(e) => setRememberDevice(e.target.checked)}
            className={`rounded border-zinc-300 ${
              isTeal ? 'accent-teal-600' : 'accent-orange-500'
            }`}
          />
          <span>Remember this device</span>
        </label>
        <a
          href="https://support.energysmartng.com/"
          target="_blank"
          rel="noopener noreferrer"
          className={`font-medium transition-colors ${
            isTeal ? 'text-teal-700 hover:text-teal-800' : 'text-orange-600 hover:text-orange-700'
          }`}
        >
          Need help?
        </a>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3">
          <p className="text-xs font-medium text-red-600">{error}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={isLoading}
        className={`w-full h-11 rounded-xl text-sm font-semibold text-white transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 active:scale-[0.99] ${
          isTeal
            ? 'bg-teal-600 hover:bg-teal-700 shadow-teal-600/20'
            : 'bg-orange-500 hover:bg-orange-600 shadow-orange-500/20'
        }`}
      >
        {isLoading ? (
          <LoadingSpinner size="sm" />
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
          <label htmlFor="fullName" className="block text-xs font-semibold text-zinc-700">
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
          <label htmlFor="companyName" className="block text-xs font-semibold text-zinc-700">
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
        <label htmlFor="signupEmail" className="block text-xs font-semibold text-zinc-700">
          Work Email
        </label>
        <div className="relative">
          <Mail className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            type="email"
            id="signupEmail"
            value={formData.email}
            onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
            className="h-10 pl-8 text-xs bg-zinc-50/70"
            placeholder="ops@company.com"
            required
          />
        </div>
      </div>

      <div className="space-y-1">
        <label htmlFor="phoneNumber" className="block text-xs font-semibold text-zinc-700">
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
        <label htmlFor="signupPassword" className="block text-xs font-semibold text-zinc-700">
          Password
        </label>
        <div className="relative">
          <Lock className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            type={showPassword ? 'text' : 'password'}
            id="signupPassword"
            value={formData.password}
            onChange={(e) => setFormData((p) => ({ ...p, password: e.target.value }))}
            className="h-10 pl-8 pr-10 text-xs bg-zinc-50/70"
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
        <div className="bg-red-50 border border-red-200 rounded-xl p-2.5">
          <p className="text-xs font-medium text-red-600">{error}</p>
        </div>
      )}

      <button
        type="submit"
        disabled={isLoading}
        className={`w-full h-11 rounded-xl text-sm font-semibold text-white transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 active:scale-[0.99] ${
          isTeal
            ? 'bg-teal-600 hover:bg-teal-700 shadow-teal-600/20'
            : 'bg-orange-500 hover:bg-orange-600 shadow-orange-500/20'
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
