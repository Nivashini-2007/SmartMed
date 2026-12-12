import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, Check, ShieldAlert, X } from 'lucide-react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { caregiverService } from '../../services/caregiverService';
import type { CaregiverLink, LinkedPatientSummary } from '../../types';
import { extractApiError } from '../../utils/formatters';

export function CaregiverDashboardPage() {
  const [invitations, setInvitations] = useState<CaregiverLink[]>([]);
  const [patients, setPatients] = useState<LinkedPatientSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = useCallback(async () => {
    setError(null);
    try {
      const [invList, patList] = await Promise.all([
        caregiverService.listInvitations(),
        caregiverService.listLinkedPatients(),
      ]);
      setInvitations(invList);
      setPatients(patList);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function handleAccept(linkId: number) {
    setError(null);
    try {
      await caregiverService.acceptInvitation(linkId);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  async function handleDecline(linkId: number) {
    setError(null);
    try {
      await caregiverService.declineInvitation(linkId);
      await loadAll();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  const totalOpenAlerts = patients.reduce((acc, p) => acc + (p.openAlertsCount ?? 0), 0);

  return (
    <AppShellLayout
      title="Caregiver Dashboard"
      breadcrumb="Caregiver / Overview"
      action={
        <Link
          to="/caregiver/alerts"
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <ShieldAlert className="h-3.5 w-3.5 text-rose-700" />
          <span>View Alerts ({totalOpenAlerts})</span>
        </Link>
      }
    >
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Active Linked Patients</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-blue-700">
                {patients.length}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Open Adherence Alerts</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-rose-700">
                {totalOpenAlerts}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-5">
              <p className="text-xs font-medium text-slate-500">Pending Invitations</p>
              <p className="mt-2 font-mono text-3xl font-semibold tabular-nums text-amber-700">
                {invitations.length}
              </p>
            </div>
          </div>

          {invitations.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Pending Patient Invitations
              </h2>
              <div className="divide-y divide-slate-100">
                {invitations.map((inv) => (
                  <div key={inv.relationshipId} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="space-y-1">
                      <p className="text-sm font-semibold text-slate-900">{inv.patientName}</p>
                      <p className="text-xs text-slate-500">
                        {inv.patientEmail} · Relationship: {inv.relationshipLabel || 'Caregiver'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleAccept(inv.relationshipId)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-700 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Accept</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDecline(inv.relationshipId)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Decline</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-semibold text-slate-900">Authorized Patient Monitoring</h2>
              <Link to="/caregiver/patients" className="text-xs font-semibold text-blue-700 hover:underline">
                View all linked patients
              </Link>
            </div>
            {patients.length === 0 ? (
              <p className="text-sm text-slate-500">
                You do not have any linked patients yet. Ask a patient to invite you using your registered SmartMed email address.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {patients.map((p) => (
                  <div key={p.patientId} className="flex flex-col gap-4 py-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-3">
                        <p className="text-sm font-semibold text-slate-900">{p.fullName}</p>
                        {p.riskLevel && (
                          <span
                            className={`text-xs font-semibold ${
                              p.riskLevel === 'HIGH'
                                ? 'text-rose-700'
                                : p.riskLevel === 'MEDIUM'
                                ? 'text-amber-700'
                                : p.riskLevel === 'LOW'
                                ? 'text-emerald-700'
                                : 'text-slate-500'
                            }`}
                          >
                            Risk: {p.riskLevel}{p.riskScore !== null && p.riskScore !== undefined ? ` (${p.riskScore})` : ''}
                          </span>
                        )}
                        {(p.openAlertsCount ?? 0) > 0 && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 tabular-nums">
                            <AlertTriangle className="h-3.5 w-3.5" />
                            <span>{p.openAlertsCount} open alert(s)</span>
                          </span>
                        )}
                        {(p.lowStockCount ?? 0) > 0 && (
                          <span className="text-xs font-semibold text-amber-700 tabular-nums">
                            {p.lowStockCount} low-stock med(s)
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-500">
                        {p.email} · Timezone: {p.timezone}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-5">
                      {p.todaySummary && (
                        <div className="text-xs text-slate-600 font-mono tabular-nums">
                          Today: <span className="text-emerald-700 font-semibold">{p.todaySummary.takenCount} taken</span> ·{' '}
                          <span className="text-rose-700 font-semibold">{p.todaySummary.missedCount} missed</span> ·{' '}
                          <span>{p.todaySummary.pendingCount} pending</span>
                        </div>
                      )}
                      <div className="text-xs text-slate-600 font-mono tabular-nums">
                        7d: <span className="font-semibold text-slate-900">{p.weeklyAdherencePercentage !== null && p.weeklyAdherencePercentage !== undefined ? `${p.weeklyAdherencePercentage}%` : '—'}</span> · 30d:{' '}
                        <span className="font-semibold text-slate-900">{p.monthlyAdherencePercentage !== null && p.monthlyAdherencePercentage !== undefined ? `${p.monthlyAdherencePercentage}%` : '—'}</span>
                      </div>
                      <Link
                        to={`/caregiver/patients/${p.patientId}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 shrink-0"
                      >
                        <span>Open 360° View</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </AppShellLayout>
  );
}
