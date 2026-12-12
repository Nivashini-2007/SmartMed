import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { patientService } from '../../services/patientService';
import { useAuth } from '../../context/AuthContext';
import { extractApiError } from '../../utils/formatters';

const profileSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required'),
  phoneNumber: z.string().trim().min(7, 'Phone number is required'),
  dateOfBirth: z.string().optional(),
  emergencyContactName: z.string().optional(),
  emergencyContactPhone: z.string().optional(),
  timezone: z.string().trim().min(1, 'Timezone is required'),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const COMMON_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'Europe/London',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
];

export function PatientProfilePage() {
  const { refreshUser } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [email, setEmail] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
  });

  useEffect(() => {
    patientService
      .getProfile()
      .then((p) => {
        setEmail(p.email);
        reset({
          fullName: p.fullName,
          phoneNumber: p.phoneNumber,
          dateOfBirth: p.dateOfBirth || '',
          emergencyContactName: p.emergencyContactName || '',
          emergencyContactPhone: p.emergencyContactPhone || '',
          timezone: p.timezone || 'UTC',
        });
      })
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  }, [reset]);

  async function onSubmit(values: ProfileFormValues) {
    setError(null);
    setSuccess(null);
    try {
      await patientService.updateProfile({
        fullName: values.fullName,
        phoneNumber: values.phoneNumber,
        dateOfBirth: values.dateOfBirth || null,
        emergencyContactName: values.emergencyContactName || null,
        emergencyContactPhone: values.emergencyContactPhone || null,
        timezone: values.timezone,
      });
      await refreshUser();
      setSuccess('Profile details updated.');
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  return (
    <AppShellLayout title="Patient Profile" breadcrumb="Patient / Profile">
      <div className="max-w-2xl rounded-xl border border-slate-200 bg-white p-6 md:p-8 space-y-6">
        {loading ? (
          <p className="text-sm text-slate-500">Loading profile...</p>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}
            {success && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</div>}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-800">Full name</label>
                <input
                  type="text"
                  {...register('fullName')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
                {errors.fullName && <p className="text-xs text-rose-600">{errors.fullName.message}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-800">Email address</label>
                <input
                  type="email"
                  value={email}
                  disabled
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-800">Phone number</label>
                <input
                  type="tel"
                  {...register('phoneNumber')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
                {errors.phoneNumber && <p className="text-xs text-rose-600">{errors.phoneNumber.message}</p>}
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-800">Date of birth (optional)</label>
                <input
                  type="date"
                  {...register('dateOfBirth')}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-800">Emergency contact name</label>
                <input
                  type="text"
                  {...register('emergencyContactName')}
                  placeholder="Contact full name"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-sm font-medium text-slate-800">Emergency contact phone</label>
                <input
                  type="tel"
                  {...register('emergencyContactPhone')}
                  placeholder="+1 555 000 0000"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-medium text-slate-800">Schedule timezone</label>
              <select
                {...register('timezone')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>{tz}</option>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              {isSubmitting ? 'Saving...' : 'Save Profile'}
            </button>
          </form>
        )}
      </div>
    </AppShellLayout>
  );
}
