import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { PublicLayout } from '../../layouts/PublicLayout';
import { useAuth } from '../../context/AuthContext';
import { getDashboardPathForRole } from '../../components/ProtectedRoute';
import { extractApiError } from '../../utils/formatters';

const registerSchema = z
  .object({
    role: z.enum(['PATIENT', 'CAREGIVER']),
    fullName: z.string().trim().min(2, 'Full name is required'),
    email: z.string().trim().email('Please enter a valid email address'),
    phoneNumber: z.string().trim().min(7, 'Please enter a valid phone number'),
    password: z.string().min(8, 'Password must be at least 8 characters'),
    confirmPassword: z.string().min(8, 'Please confirm your password'),
    relationship: z.string().trim().optional(),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);

  const detectedTz = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      role: 'PATIENT',
      relationship: 'Family Caregiver',
    },
  });

  const selectedRole = watch('role');

  async function onSubmit(values: RegisterFormValues) {
    setServerError(null);
    try {
      const user = await registerUser({
        ...values,
        timezone: detectedTz,
      });
      navigate(getDashboardPathForRole(user.role), { replace: true });
    } catch (err) {
      setServerError(extractApiError(err, 'Registration failed. Please check your details.'));
    }
  }

  return (
    <PublicLayout>
      <section className="mx-auto max-w-lg px-6 py-12">
        <div className="rounded-2xl border border-slate-200 bg-white p-8 space-y-6">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-bold text-slate-900">Create your SmartMed account</h1>
            <p className="text-sm text-slate-600">
              Select your role to set up a Patient or Caregiver workspace.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-100 p-1" role="group" aria-label="Account role">
            <button
              type="button"
              onClick={() => setValue('role', 'PATIENT')}
              className={`rounded-md py-2 text-sm font-semibold transition-colors cursor-pointer ${
                selectedRole === 'PATIENT' ? 'bg-white text-blue-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Patient
            </button>
            <button
              type="button"
              onClick={() => setValue('role', 'CAREGIVER')}
              className={`rounded-md py-2 text-sm font-semibold transition-colors cursor-pointer ${
                selectedRole === 'CAREGIVER' ? 'bg-white text-teal-800 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Caregiver
            </button>
          </div>

          {serverError && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
            <div className="space-y-1.5">
              <label htmlFor="reg-fullName" className="block text-sm font-medium text-slate-800">
                Full name
              </label>
              <input
                id="reg-fullName"
                type="text"
                {...register('fullName')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                placeholder="Maya Lin"
              />
              {errors.fullName && <p className="text-xs text-rose-600">{errors.fullName.message}</p>}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="reg-email" className="block text-sm font-medium text-slate-800">
                  Email address
                </label>
                <input
                  id="reg-email"
                  type="email"
                  {...register('email')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="maya@example.com"
                />
                {errors.email && <p className="text-xs text-rose-600">{errors.email.message}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-phone" className="block text-sm font-medium text-slate-800">
                  Phone number
                </label>
                <input
                  id="reg-phone"
                  type="tel"
                  {...register('phoneNumber')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="+1 555 234 5678"
                />
                {errors.phoneNumber && <p className="text-xs text-rose-600">{errors.phoneNumber.message}</p>}
              </div>
            </div>

            {selectedRole === 'CAREGIVER' && (
              <div className="space-y-1.5">
                <label htmlFor="reg-relationship" className="block text-sm font-medium text-slate-800">
                  Caregiver relationship
                </label>
                <input
                  id="reg-relationship"
                  type="text"
                  {...register('relationship')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="Daughter, Spouse, Primary Caregiver..."
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="reg-password" className="block text-sm font-medium text-slate-800">
                  Password
                </label>
                <input
                  id="reg-password"
                  type="password"
                  {...register('password')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="Min. 8 characters"
                />
                {errors.password && <p className="text-xs text-rose-600">{errors.password.message}</p>}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="reg-confirm" className="block text-sm font-medium text-slate-800">
                  Confirm password
                </label>
                <input
                  id="reg-confirm"
                  type="password"
                  {...register('confirmPassword')}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  placeholder="Re-enter password"
                />
                {errors.confirmPassword && (
                  <p className="text-xs text-rose-600">{errors.confirmPassword.message}</p>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full min-h-[44px] rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? 'Creating account...' : `Create ${selectedRole === 'PATIENT' ? 'Patient' : 'Caregiver'} Account`}
            </button>
          </form>

          <p className="text-center text-sm text-slate-600">
            Already have an account?{' '}
            <Link to="/login" className="font-semibold text-blue-700 hover:underline">
              Sign in
            </Link>
          </p>
        </div>
      </section>
    </PublicLayout>
  );
}
