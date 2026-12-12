import React, { useEffect, useState } from 'react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { patientService } from '../../services/patientService';
import type { PatientProfile } from '../../types';
import { extractApiError } from '../../utils/formatters';

export function PatientSettingsPage() {
  const [profile, setProfile] = useState<PatientProfile | null>(null);
  const [leadMinutes, setLeadMinutes] = useState(15);
  const [channel, setChannel] = useState<'IN_APP' | 'EMAIL' | 'SMS'>('IN_APP');
  const [timezone, setTimezone] = useState('UTC');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  useEffect(() => {
    patientService
      .getProfile()
      .then((p) => {
        setProfile(p);
        setLeadMinutes(p.reminderLeadMinutes);
        setChannel(p.preferredReminderChannel);
        setTimezone(p.timezone);
      })
      .catch((err) => setError(extractApiError(err)));
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setError(null);
    setSuccess(null);
    try {
      const updated = await patientService.updateProfile({
        fullName: profile.fullName,
        phoneNumber: profile.phoneNumber,
        dateOfBirth: profile.dateOfBirth,
        emergencyContactName: profile.emergencyContactName,
        emergencyContactPhone: profile.emergencyContactPhone,
        timezone,
        reminderLeadMinutes: leadMinutes,
        preferredReminderChannel: channel,
      });
      setProfile(updated);
      setSuccess('Preferences saved.');
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShellLayout title="Settings & Preferences" breadcrumb="Patient / Settings">
      <div className="max-w-xl rounded-xl border border-slate-200 bg-white p-6 md:p-8 space-y-5">
        {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}
        {success && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</div>}

        <form onSubmit={handleSave} className="space-y-5">
          <div className="space-y-1.5">
            <label htmlFor="pref-lead" className="block text-sm font-medium text-slate-800">
              Reminder lead time (minutes before scheduled dose)
            </label>
            <select
              id="pref-lead"
              value={leadMinutes}
              onChange={(e) => setLeadMinutes(Number(e.target.value))}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            >
              <option value={0}>At scheduled time</option>
              <option value={10}>10 minutes before</option>
              <option value={15}>15 minutes before</option>
              <option value={30}>30 minutes before</option>
              <option value={60}>60 minutes before</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pref-channel" className="block text-sm font-medium text-slate-800">
              Preferred reminder channel (In-App active; Email or SMS also dispatched when selected)
            </label>
            <select
              id="pref-channel"
              value={channel}
              onChange={(e) => setChannel(e.target.value as 'IN_APP' | 'EMAIL' | 'SMS')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
            >
              <option value="IN_APP">In-App Schedule</option>
              <option value="EMAIL">Email</option>
              <option value="SMS">SMS</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="pref-tz" className="block text-sm font-medium text-slate-800">
              Timezone
            </label>
            <input
              id="pref-tz"
              type="text"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>

          <button
            type="submit"
            disabled={saving || !profile}
            className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Settings'}
          </button>
        </form>
      </div>
    </AppShellLayout>
  );
}
