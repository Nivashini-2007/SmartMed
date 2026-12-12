import React, { useEffect, useState } from 'react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { DoseStatusIndicator } from '../../components/StatusIndicator';
import { doseService } from '../../services/doseService';
import type { DoseLog } from '../../types';
import { extractApiError, formatTimeInZone } from '../../utils/formatters';

export function MedicationCalendarPage() {
  const [doses, setDoses] = useState<DoseLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endWindow = new Date(startOfToday.getTime() + 7 * 24 * 60 * 60 * 1000);
    doseService
      .getUpcoming(startOfToday.toISOString(), endWindow.toISOString())
      .then((res) => setDoses(res))
      .catch((err) => setError(extractApiError(err)))
      .finally(() => setLoading(false));
  }, []);

  const groupedByDate = doses.reduce<Record<string, DoseLog[]>>((acc, d) => {
    const dayKey = new Intl.DateTimeFormat('en-US', {
      timeZone: d.timezone || 'UTC',
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(new Date(d.scheduledTimestamp));
    if (!acc[dayKey]) acc[dayKey] = [];
    acc[dayKey].push(d);
    return acc;
  }, {});

  const days = Object.entries(groupedByDate);

  return (
    <AppShellLayout title="Medication Calendar" breadcrumb="Patient / 7-Day Schedule">
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      {loading ? (
        <div className="h-48 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : days.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          No scheduled doses found in the upcoming 7-day window.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {days.map(([dayLabel, items]) => (
            <div key={dayLabel} className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h2 className="font-display text-base font-semibold text-slate-900">{dayLabel}</h2>
                <span className="font-mono text-xs tabular-nums text-slate-500">{items.length} doses</span>
              </div>
              <div className="space-y-3">
                {items.map((d) => (
                  <div key={d.doseId} className="flex items-start justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-medium text-slate-900 truncate">
                        {d.medicationName} {d.strength}
                      </p>
                      <p className="font-mono text-xs tabular-nums text-slate-500">
                        {formatTimeInZone(d.scheduledTimestamp, d.timezone)} · {d.dosageAmount} {d.dosageUnit}
                      </p>
                    </div>
                    <DoseStatusIndicator status={d.status} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShellLayout>
  );
}
