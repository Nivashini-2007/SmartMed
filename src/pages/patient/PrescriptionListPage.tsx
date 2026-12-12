import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, PowerOff } from 'lucide-react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { prescriptionService } from '../../services/prescriptionService';
import type { Prescription } from '../../types';
import { extractApiError, formatDateShort, formatFrequency } from '../../utils/formatters';

export function PrescriptionListPage() {
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([]);
  const [includeInactive, setIncludeInactive] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const list = await prescriptionService.list(includeInactive);
      setPrescriptions(list);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [includeInactive]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleDeactivate(id: number) {
    setError(null);
    try {
      await prescriptionService.deactivate(id);
      await loadData();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  return (
    <AppShellLayout
      title="Prescriptions"
      breadcrumb="Patient / Prescriptions"
      action={
        <Link
          to="/patient/prescriptions/new"
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Prescription</span>
        </Link>
      }
    >
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      <div className="flex justify-end">
        <div className="flex items-center gap-1 rounded-lg bg-slate-200/70 p-1">
          <button
            type="button"
            onClick={() => setIncludeInactive(false)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${!includeInactive ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            Active prescriptions
          </button>
          <button
            type="button"
            onClick={() => setIncludeInactive(true)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${includeInactive ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}
          >
            History &amp; inactive
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : prescriptions.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-3">
          <p className="text-sm text-slate-600">No prescriptions recorded yet.</p>
          <Link
            to="/patient/prescriptions/new"
            className="inline-block rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
          >
            Add First Prescription
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {prescriptions.map((rx) => (
            <div key={rx.prescriptionId} className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex items-center gap-3">
                    <h2 className="font-display text-lg font-semibold text-slate-900">
                      {rx.medicationName} {rx.strength}
                    </h2>
                    <span className={`text-xs font-semibold ${rx.active ? 'text-emerald-700' : 'text-slate-500'}`}>
                      {rx.active ? 'Active' : 'Inactive'}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 tabular-nums">
                    {rx.dosageAmount} {rx.dosageUnit} · {formatFrequency(rx.frequency)} · {formatDateShort(rx.startDate)} – {formatDateShort(rx.endDate)}
                  </p>
                  {rx.instructions && <p className="text-sm text-slate-600">{rx.instructions}</p>}
                </div>

                {rx.active && (
                  <button
                    type="button"
                    onClick={() => void handleDeactivate(rx.prescriptionId)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer shrink-0"
                  >
                    <PowerOff className="h-3.5 w-3.5" />
                    <span>Deactivate</span>
                  </button>
                )}
              </div>

              {rx.schedules.length > 0 && (
                <div className="border-t border-slate-100 pt-3 text-xs text-slate-600 flex flex-wrap items-center gap-4">
                  <span className="font-semibold text-slate-700">Schedule times:</span>
                  {rx.schedules.map((s) => (
                    <span key={s.scheduleId} className="font-mono tabular-nums text-blue-700">
                      {s.scheduledTime} ({s.daysOfWeek.length === 7 ? 'Daily' : s.daysOfWeek.join(', ')})
                    </span>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </AppShellLayout>
  );
}
