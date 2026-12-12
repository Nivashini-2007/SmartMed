import React, { useCallback, useEffect, useState } from 'react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { DoseStatusIndicator } from '../../components/StatusIndicator';
import { doseService } from '../../services/doseService';
import type { DoseLog } from '../../types';
import { extractApiError, formatDateTimeInZone } from '../../utils/formatters';

const STATUS_FILTERS = ['ALL', 'TAKEN', 'LATE', 'PENDING', 'SNOOZED', 'SKIPPED', 'MISSED'] as const;

export function DoseHistoryPage() {
  const [history, setHistory] = useState<DoseLog[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await doseService.getHistory(statusFilter);
      setHistory(list);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  return (
    <AppShellLayout title="Dose History" breadcrumb="Patient / Dose History">
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 w-fit">
        {STATUS_FILTERS.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatusFilter(s)}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              statusFilter === s ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {s === 'ALL' ? 'All' : s.charAt(0) + s.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        {loading ? (
          <div className="p-8 text-sm text-slate-500">Loading dose history...</div>
        ) : history.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-600">No dose records match the selected filter.</div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-3.5">Scheduled Time</th>
                <th className="px-5 py-3.5">Medication</th>
                <th className="px-5 py-3.5">Dosage</th>
                <th className="px-5 py-3.5">Status</th>
                <th className="px-5 py-3.5">Actual Taken</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {history.map((d) => (
                <tr key={d.doseId} className="hover:bg-slate-50/60">
                  <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                    {formatDateTimeInZone(d.scheduledTimestamp, d.timezone)}
                  </td>
                  <td className="px-5 py-3.5 font-medium text-slate-900">
                    {d.medicationName} <span className="font-normal text-slate-500">{d.strength}</span>
                  </td>
                  <td className="px-5 py-3.5 tabular-nums text-slate-700 whitespace-nowrap">
                    {d.dosageAmount} {d.dosageUnit}
                  </td>
                  <td className="px-5 py-3.5 whitespace-nowrap">
                    <DoseStatusIndicator status={d.status} />
                  </td>
                  <td className="px-5 py-3.5 font-mono text-xs tabular-nums text-slate-600 whitespace-nowrap">
                    {formatDateTimeInZone(d.actualTakenTimestamp, d.timezone)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AppShellLayout>
  );
}
