import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, Check, CheckCircle2, ShieldAlert } from 'lucide-react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { alertService } from '../../services/part2Service';
import type { AlertRecord } from '../../types';
import { extractApiError } from '../../utils/formatters';

function SeverityText({ severity }: { severity: AlertRecord['severity'] }) {
  switch (severity) {
    case 'HIGH':
      return <span className="text-xs font-bold text-rose-700">HIGH PRIORITY</span>;
    case 'MEDIUM':
      return <span className="text-xs font-semibold text-amber-700">MEDIUM</span>;
    default:
      return <span className="text-xs font-semibold text-blue-700">LOW</span>;
  }
}

function AlertStatusText({ status }: { status: AlertRecord['status'] }) {
  switch (status) {
    case 'RESOLVED':
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Resolved</span>
        </span>
      );
    case 'ACKNOWLEDGED':
      return <span className="text-xs font-semibold text-blue-700">Acknowledged</span>;
    default:
      return (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
          <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Open</span>
        </span>
      );
  }
}

export function CaregiverAlertsPage() {
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED'>('ALL');
  const [patientFilter, setPatientFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAlerts = useCallback(async () => {
    setError(null);
    try {
      const data = await alertService.list();
      setAlerts(data);
    } catch (err) {
      setError(extractApiError(err, 'Unable to load caregiver alerts'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  async function handleAcknowledge(id: number) {
    setError(null);
    try {
      await alertService.acknowledge(id);
      await loadAlerts();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  async function handleResolve(id: number) {
    setError(null);
    try {
      await alertService.resolve(id);
      await loadAlerts();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  const patientsInAlerts = Array.from(
    new Map(alerts.map((a) => [a.patientId, a.patientName || `Patient #${a.patientId}`])).entries()
  );

  const filtered = alerts.filter((a) => {
    if (statusFilter !== 'ALL' && a.status !== statusFilter) return false;
    if (patientFilter && String(a.patientId) !== patientFilter) return false;
    return true;
  });

  return (
    <AppShellLayout title="Caregiver Alerts" breadcrumb="Caregiver / Alerts">
      {error && (
        <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {(['ALL', 'OPEN', 'ACKNOWLEDGED', 'RESOLVED'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(s)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                statusFilter === s ? 'bg-blue-700 text-white' : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {s === 'ALL' ? 'All' : s.charAt(0) + s.slice(1).toLowerCase()}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="alert-patient-filter" className="text-xs font-medium text-slate-600">
            Patient:
          </label>
          <select
            id="alert-patient-filter"
            value={patientFilter}
            onChange={(e) => setPatientFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-800"
          >
            <option value="">All Linked Patients</option>
            {patientsInAlerts.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="h-48 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-2">
          <ShieldAlert className="h-6 w-6 text-slate-400 mx-auto" />
          <p className="text-sm font-medium text-slate-800">No alerts match the selected filters.</p>
          <p className="text-xs text-slate-500">
            Alerts are automatically raised when a linked patient has repeated missed doses or persistent low adherence.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
          {filtered.map((alert) => (
            <div key={alert.id} className="p-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-3">
                  <Link
                    to={`/caregiver/patients/${alert.patientId}`}
                    className="text-sm font-semibold text-blue-700 hover:underline"
                  >
                    {alert.patientName || `Patient #${alert.patientId}`}
                  </Link>
                  <SeverityText severity={alert.severity} />
                  <AlertStatusText status={alert.status} />
                </div>
                <p className="text-sm text-slate-800">{alert.message}</p>
                <p className="font-mono text-xs text-slate-500 tabular-nums">
                  {alert.alertType.replace(/_/g, ' ')} · Created {new Date(alert.createdAt).toLocaleString()}
                  {alert.resolvedAt ? ` · Resolved ${new Date(alert.resolvedAt).toLocaleString()}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {alert.status === 'OPEN' && (
                  <button
                    type="button"
                    onClick={() => void handleAcknowledge(alert.id)}
                    className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    Acknowledge
                  </button>
                )}
                {alert.status !== 'RESOLVED' && (
                  <button
                    type="button"
                    onClick={() => void handleResolve(alert.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 cursor-pointer"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Resolve</span>
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShellLayout>
  );
}
