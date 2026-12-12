import React, { useCallback, useEffect, useState } from 'react';
import { UserPlus, ShieldOff } from 'lucide-react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { LinkStatusIndicator } from '../../components/StatusIndicator';
import { patientService } from '../../services/patientService';
import type { CaregiverLink } from '../../types';
import { extractApiError, formatDateShort } from '../../utils/formatters';

export function CaregiverManagementPage() {
  const [links, setLinks] = useState<CaregiverLink[]>([]);
  const [caregiverEmail, setCaregiverEmail] = useState('');
  const [relationshipLabel, setRelationshipLabel] = useState('Family Caregiver');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadLinks = useCallback(async () => {
    setError(null);
    try {
      const list = await patientService.listCaregivers();
      setLinks(list);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLinks();
  }, [loadLinks]);

  async function handleInvite(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      await patientService.inviteCaregiver(caregiverEmail, relationshipLabel);
      setCaregiverEmail('');
      setSuccess('Caregiver invitation sent.');
      await loadLinks();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRevoke(linkId: number) {
    setError(null);
    setSuccess(null);
    try {
      await patientService.revokeCaregiver(linkId);
      setSuccess('Caregiver access has been revoked.');
      await loadLinks();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  return (
    <AppShellLayout title="Caregiver Management" breadcrumb="Patient / Authorized Caregivers">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-5 space-y-4 h-fit">
          <h2 className="font-display text-base font-semibold text-slate-900">Invite a Caregiver</h2>
          <p className="text-sm text-slate-600">
            Enter the email address of a registered SmartMed caregiver account. They will only gain view access after accepting your invitation.
          </p>

          {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}
          {success && <div role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{success}</div>}

          <form onSubmit={handleInvite} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="cg-email" className="block text-sm font-medium text-slate-800">
                Caregiver email
              </label>
              <input
                id="cg-email"
                type="email"
                required
                value={caregiverEmail}
                onChange={(e) => setCaregiverEmail(e.target.value)}
                placeholder="caregiver@example.com"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cg-rel" className="block text-sm font-medium text-slate-800">
                Relationship label
              </label>
              <input
                id="cg-rel"
                type="text"
                value={relationshipLabel}
                onChange={(e) => setRelationshipLabel(e.target.value)}
                placeholder="Daughter, Spouse, Nurse..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm focus:border-blue-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60 cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              <span>{submitting ? 'Sending...' : 'Send Invitation'}</span>
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7 space-y-4">
          <h2 className="font-display text-base font-semibold text-slate-900">Caregiver Connections</h2>

          {loading ? (
            <p className="text-sm text-slate-500">Loading caregiver connections...</p>
          ) : links.length === 0 ? (
            <p className="text-sm text-slate-500">No caregivers invited or linked yet.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {links.map((link) => (
                <div key={link.relationshipId} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-3">
                      <p className="text-sm font-semibold text-slate-900">{link.caregiverName}</p>
                      <LinkStatusIndicator status={link.status} />
                    </div>
                    <p className="text-xs text-slate-500">
                      {link.caregiverEmail} · {link.relationshipLabel || 'Caregiver'} · Invited {formatDateShort(link.createdAt)}
                    </p>
                  </div>

                  {link.status !== 'REVOKED' && (
                    <button
                      type="button"
                      onClick={() => void handleRevoke(link.relationshipId)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0"
                    >
                      <ShieldOff className="h-3.5 w-3.5" />
                      <span>Revoke Access</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </AppShellLayout>
  );
}
