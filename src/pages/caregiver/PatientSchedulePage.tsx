import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { DoseStatusIndicator } from '../../components/StatusIndicator';
import { caregiverService } from '../../services/caregiverService';
import type { DoseLog, ScheduleSlot } from '../../types';
import { extractApiError, formatDateTimeInZone } from '../../utils/formatters';

export function PatientSchedulePage() {
  const { patientId } = useParams<{ patientId: string }>();
  const [schedules, setSchedules] = useState<ScheduleSlot[]>([]);
  const [doses, setDoses] = useState<DoseLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!patientId) return;
    caregiverService
      .getPatientSchedule(Number(patientId))
      .then((res) => {
        setSchedules(res.schedules);
        setDoses(res.doses);
      })
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  }, [patientId]);

  return (
    <AppShellLayout
      title="Patient Schedule"
      breadcrumb="Caregiver / Patient Schedule"
      action={
        patientId ? (
          <Link
            to={`/caregiver/patients/${patientId}`}
            className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Back to Overview
          </Link>
        ) : undefined
      }
    >
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      {loading ? (
        <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : (
        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Active Daily Schedule Slots</h2>
            {schedules.length === 0 ? (
              <p className="text-sm text-slate-500">No active schedules configured.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {schedules.map((s) => (
                  <div key={s.scheduleId} className="py-3 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-semibold text-slate-900">
                        {s.medicationName} {s.strength}
                      </p>
                      <p className="text-xs text-slate-500">
                        {s.dosageAmount} {s.dosageUnit} · {s.daysOfWeek.join(', ')}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-semibold tabular-nums text-blue-700">
                      {s.scheduledTime} ({s.timezone})
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
            <h2 className="font-display text-base font-semibold text-slate-900">Scheduled &amp; Historical Doses</h2>
            {doses.length === 0 ? (
              <p className="text-sm text-slate-500">No dose records available yet.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {doses.map((d) => (
                  <div key={d.doseId} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <p className="text-sm font-medium text-slate-900">
                        {d.medicationName} {d.strength}
                      </p>
                      <p className="font-mono text-xs tabular-nums text-slate-500">
                        {formatDateTimeInZone(d.scheduledTimestamp, d.timezone)}
                      </p>
                    </div>
                    <DoseStatusIndicator status={d.status} />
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
