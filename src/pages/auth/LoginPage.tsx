import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PublicLayout } from '../../layouts/PublicLayout';
import { useAuth } from '../../context/AuthContext';
import { getDashboardPathForRole } from '../../components/ProtectedRoute';
import { authService } from '../../services/authService';
import { extractApiError } from '../../utils/formatters';

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login, setSession } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [adminBootstrap, setAdminBootstrap] = useState<{ adminExists: boolean; passcodeRequired: boolean } | null>(null);
  const [showAdminClaim, setShowAdminClaim] = useState(false);
  const [adminForm, setAdminForm] = useState({
    fullName: '',
    email: '',
    phoneNumber: '',
    password: '',
    confirmPassword: '',
    passcode: '',
  });
  const [claiming, setClaiming] = useState(false);

  useEffect(() => {
    authService
      .getAdminBootstrapStatus()
      .then((res) => setAdminBootstrap(res))
      .catch(() => {});
  }, []);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
  });

  async function onSubmit(values: LoginFormValues) {
    setServerError(null);
    try {
      const user = await login(values);
      navigate(getDashboardPathForRole(user.role), { replace: true });
    } catch (err) {
      setServerError(extractApiError(err, 'Invalid email or password'));
    }
  }

  async function handleAdminClaim(e: React.FormEvent) {
    e.preventDefault();
    setServerError(null);
    setClaiming(true);
    try {
      const res = await authService.claimInitialAdmin(adminForm);
      setSession(res.token, res.user);
      navigate('/admin/dashboard', { replace: true });
    } catch (err) {
      setServerError(extractApiError(err, 'Unable to initialize administrator account'));
    } finally {
      setClaiming(false);
    }
  }

  return (
    <PublicLayout>
      <section className="mx-auto max-w-md px-6 py-16">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-slate-900">
              {showAdminClaim ? 'Initial Administrator Setup' : 'Sign in to SmartMed'}
            </h1>
            <p className="text-sm text-slate-600">
              {showAdminClaim
                ? 'One-time setup for the primary system administrator. Public admin registration locks after completion.'
                : 'Access your medication schedule or linked patient dashboards.'}
            </p>
          </div>

          {serverError && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {serverError}
            </div>
          )}

          {!showAdminClaim ? (
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="login-email" className="block text-sm font-medium text-slate-800">
                  Email address
                </label>
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  {...register('email')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="you@example.com"
                />
                {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="login-password" className="block text-sm font-medium text-slate-800">
                  Password
                </label>
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  {...register('password')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="Enter your password"
                />
                {errors.password && <p className="text-xs text-rose-600">{errors.password.message}</p>}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full min-h-[44px] rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
              >
                {isSubmitting ? 'Signing in...' : 'Sign In'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleAdminClaim} className="space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="admin-name" className="block text-xs font-medium text-slate-700">Full Name</label>
                <input
                  id="admin-name"
                  required
                  value={adminForm.fullName}
                  onChange={(e) => setAdminForm((s) => ({ ...s, fullName: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  placeholder="System Administrator"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="admin-email" className="block text-xs font-medium text-slate-700">Admin Email</label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  value={adminForm.email}
                  onChange={(e) => setAdminForm((s) => ({ ...s, email: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="admin-phone" className="block text-xs font-medium text-slate-700">Phone Number</label>
                <input
                  id="admin-phone"
                  required
                  value={adminForm.phoneNumber}
                  onChange={(e) => setAdminForm((s) => ({ ...s, phoneNumber: e.target.value }))}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="admin-pass" className="block text-xs font-medium text-slate-700">Password</label>
                  <input
                    id="admin-pass"
                    type="password"
                    required
                    minLength={8}
                    value={adminForm.password}
                    onChange={(e) => setAdminForm((s) => ({ ...s, password: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="admin-confirm" className="block text-xs font-medium text-slate-700">Confirm</label>
                  <input
                    id="admin-confirm"
                    type="password"
                    required
                    minLength={8}
                    value={adminForm.confirmPassword}
                    onChange={(e) => setAdminForm((s) => ({ ...s, confirmPassword: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              {adminBootstrap?.passcodeRequired && (
                <div className="space-y-1">
                  <label htmlFor="admin-passcode" className="block text-xs font-medium text-slate-700">
                    Bootstrap Passcode
                  </label>
                  <input
                    id="admin-passcode"
                    type="password"
                    required
                    value={adminForm.passcode}
                    onChange={(e) => setAdminForm((s) => ({ ...s, passcode: e.target.value }))}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              )}
              <button
                type="submit"
                disabled={claiming}
                className="w-full min-h-[44px] rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 cursor-pointer"
              >
                {claiming ? 'Initializing...' : 'Initialize Administrator'}
              </button>
            </form>
          )}

          <div className="space-y-2 text-center text-sm text-slate-600">
            <p>
              New to SmartMed?{' '}
              <Link to="/register" className="font-semibold text-blue-700 hover:underline">
                Create an account
              </Link>
            </p>
            {adminBootstrap && !adminBootstrap.adminExists && (
              <button
                type="button"
                onClick={() => {
                  setServerError(null);
                  setShowAdminClaim((v) => !v);
                }}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 underline cursor-pointer"
              >
                {showAdminClaim ? 'Back to standard sign in' : 'First-run setup: Initialize System Administrator'}
              </button>
            )}
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
