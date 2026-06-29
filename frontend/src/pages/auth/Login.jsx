import { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AlertCircle, Eye, EyeOff, X } from 'lucide-react';
import Input from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import api from '../../api/axios';
import { useAuthStore } from '../../store/authStore';

const schema = z.object({
  email: z.string().min(1, 'Email is required').email('Enter a valid email'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuthStore((s) => s.setAuth);
  const [apiError, setApiError] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(
    () => localStorage.getItem('cp_remember') === 'true'
  );

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({ resolver: zodResolver(schema) });

  async function onSubmit(values) {
    setApiError('');
    try {
      const { data } = await api.post('/auth/login', values);
      const payload = data?.data ?? data;
      const { accessToken, refreshToken } = payload;
      let user = payload.user ?? null;

      // Persist immediately so the token is available for follow-up requests.
      setAuth(user, accessToken, refreshToken, remember);

      // Enrich the user with role + permissions via /auth/me so the sidebar
      // and permission gates work for every user (not only admins).
      try {
        const { data: meRes } = await api.get('/auth/me');
        const me = meRes?.data ?? meRes;
        if (me) {
          user = { ...user, ...me };
          setAuth(user, accessToken, refreshToken, remember);
        }
      } catch {
        /* enrichment is best-effort */
      }

      const redirectTo = location.state?.from?.pathname || '/dashboard';
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setApiError(
        err.response?.data?.message || 'Invalid email or password'
      );
    }
  }

  return (
    <div className="animate-fade-up">
      <h2 className="mb-1 text-xl font-semibold text-slate-800">Sign in</h2>
      <p className="mb-6 text-sm text-slate-500">
        Enter your credentials to access your account.
      </p>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <Input
          label="Email"
          type="email"
          placeholder="admin@carepulse.local"
          autoComplete="email"
          error={errors.email?.message}
          {...register('email')}
        />

        {/* Password field with visibility toggle */}
        <div className="w-full">
          <label
            htmlFor="password"
            className="mb-1.5 block text-sm font-medium text-slate-700"
          >
            Password
          </label>
          <div className="relative">
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              placeholder="••••••••"
              autoComplete="current-password"
              className={`w-full rounded-lg border bg-white px-3 py-2 pr-10 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                errors.password
                  ? 'border-red-400 focus:ring-red-300'
                  : 'border-slate-300 focus:border-primary focus:ring-primary/30'
              }`}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-3 top-1/2 -translate-y-1/2 border-0 bg-transparent p-0 leading-none"
              style={{ color: '#6366f1' }}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
          {errors.password && (
            <p className="mt-1 text-xs text-red-600">
              {errors.password.message}
            </p>
          )}
        </div>

        {/* Remember me + Forgot password */}
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={remember}
              onChange={(e) => {
                setRemember(e.target.checked);
                try {
                  localStorage.setItem(
                    'cp_remember',
                    e.target.checked ? 'true' : 'false'
                  );
                } catch {
                  /* ignore */
                }
              }}
              style={{ accentColor: '#6366f1', width: 16, height: 16 }}
            />
            <span className="text-sm text-gray-600">Remember me</span>
          </label>

          <a href="#" className="text-sm" style={{ color: '#6366f1' }}>
            Forgot password?
          </a>
        </div>

        {/* Error alert */}
        {apiError && (
          <div
            className="flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm"
            style={{
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#dc2626',
            }}
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span className="flex-1">{apiError}</span>
            <button
              type="button"
              onClick={() => setApiError('')}
              aria-label="Dismiss error"
              className="border-0 bg-transparent p-0 leading-none"
              style={{ color: '#dc2626' }}
            >
              <X size={16} />
            </button>
          </div>
        )}

        <Button
          type="submit"
          className="w-full"
          loading={isSubmitting}
          size="lg"
        >
          {isSubmitting ? 'Signing in...' : 'Sign in'}
        </Button>
      </form>
    </div>
  );
}
