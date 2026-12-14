import React, { useState } from 'react';
import { BarChart3, CreditCard, Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useAppSelector, useAppDispatch } from '@/store';
import { loginUser } from '@/store/slices/authSlice';
import { addNotification } from '@/store/slices/uiSlice';
import { NotificationContainer, LoadingSpinner } from '@components/ui';
import { Button } from '@/components/ui/shadcn-button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import esnLogo from '@/assets/esn.jpeg';

const AuthLayout: React.FC = () => {
  const { isAuthenticated } = useAppSelector((state) => state.auth);

  if (isAuthenticated) {
    return null;
  }

  return (
    <div className="min-h-screen bg-zinc-50 flex items-center justify-center p-6">
      <div className="max-w-5xl w-full grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        {/* Left Side - Brand & Value Props */}
        <div className="lg:col-span-7 space-y-8 lg:pr-6">
          <div className="space-y-4">
            <div className="inline-flex items-center gap-3">
              <img
                src={esnLogo}
                alt="Energy Smart Nigeria"
                className="h-11 w-auto object-contain rounded-xl border border-zinc-200/80 bg-white p-1.5 shadow-xs"
              />
              <Badge variant="default" className="px-2.5 py-0.5 text-[11px]">
                FleetOS Client Portal
              </Badge>
            </div>
            <h1 className="text-3xl font-bold tracking-tight text-zinc-950">
              Fleet &amp; Fuel Governance, Built for Clarity
            </h1>
            <p className="text-sm text-zinc-600 leading-relaxed max-w-lg">
              Monitor live vehicle telemetry on Mapbox, verify fuel top-ups against station benchmarks, and govern corporate card loads from one unified workspace.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2">
              <div className="w-9 h-9 rounded-lg bg-orange-50 border border-orange-100 flex items-center justify-center">
                <CreditCard className="w-4 h-4 text-orange-600" />
              </div>
              <div className="text-xs font-semibold text-zinc-900">Card Governance</div>
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                3-level approval workflows &amp; spend limits.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2">
              <div className="w-9 h-9 rounded-lg bg-orange-50 border border-orange-100 flex items-center justify-center">
                <ShieldCheck className="w-4 h-4 text-orange-600" />
              </div>
              <div className="text-xs font-semibold text-zinc-900">Fraud Protection</div>
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                GPS-verified top-ups &amp; station watchlists.
              </p>
            </div>

            <div className="rounded-xl border border-zinc-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(0,0,0,0.03)] space-y-2">
              <div className="w-9 h-9 rounded-lg bg-orange-50 border border-orange-100 flex items-center justify-center">
                <BarChart3 className="w-4 h-4 text-orange-600" />
              </div>
              <div className="text-xs font-semibold text-zinc-900">Live Telemetry</div>
              <p className="text-[11px] text-zinc-500 leading-relaxed">
                Real-time burn rate, odometer &amp; trip replay.
              </p>
            </div>
          </div>
        </div>

        {/* Right Side - shadcn/ui Sign-In Card */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl border border-zinc-200/90 bg-white p-7 shadow-[0_8px_30px_rgb(0,0,0,0.04)] max-w-md mx-auto w-full">
            <div className="space-y-1 mb-6">
              <h2 className="text-xl font-bold tracking-tight text-zinc-950">Sign in to FleetOS</h2>
              <p className="text-xs text-zinc-500">
                Enter your work email and password to continue
              </p>
            </div>

            <SignInForm />
          </div>
        </div>
      </div>

      <NotificationContainer />
    </div>
  );
};

const SignInForm: React.FC = () => {
  const dispatch = useAppDispatch();
  const { isLoading, error } = useAppSelector((state) => state.auth);
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await dispatch(loginUser(formData)).unwrap();
      dispatch(
        addNotification({
          type: 'success',
          title: 'Login Successful',
          message: 'Welcome to Energy Smart NG',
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
          Email Address
        </label>
        <div className="relative">
          <Mail className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="email"
            id="email"
            name="email"
            value={formData.email}
            onChange={handleInputChange}
            className="h-10 pl-9 text-sm"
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
          <Lock className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type={showPassword ? 'text' : 'password'}
            id="password"
            name="password"
            value={formData.password}
            onChange={handleInputChange}
            className="h-10 pl-9 pr-10 text-sm"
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

      <div className="pt-1">
        <Button type="submit" size="lg" className="w-full" disabled={isLoading}>
          {isLoading ? <LoadingSpinner size="sm" /> : 'Sign In'}
        </Button>
      </div>
    </form>
  );
};

export default AuthLayout;
