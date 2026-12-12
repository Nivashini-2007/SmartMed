import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { DoseActionCard } from '../../components/DoseActionCard';
import { doseService } from '../../services/doseService';
import { prescriptionService } from '../../services/prescriptionService';
import type { DoseLog } from '../../types';
import { extractApiError } from '../../utils/formatters';

export function UpcomingDosesPage() {
  const [doses, setDoses] = useState<DoseLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const loadUpcoming = useCallback(async () => {
    setError(null);
    try {
      const list = await doseService.getUpcoming();
      setDoses(list);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadUpcoming();
  }, [loadUpcoming]);

  async function handleGenerateWindow() {
    setGenerating(true);
    setInfo(null);
    setError(null);
    try {
      const res = await prescriptionService.generateDoses();
      setInfo(`Schedule sync complete (${res.generatedCount} new dose records created).`);
      await loadUpcoming();
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setGenerating(false);
    }
  }

  return (
    <AppShellLayout
      title="Upcoming Doses"
      breadcrumb="Patient / Upcoming Window"
      action={
        <button
          type="button"
          disabled={generating}
          onClick={() => void handleGenerateWindow()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>{generating ? 'Syncing...' : 'Sync Schedule Window'}</span>
        </button>
      }
    >
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}
      {info && <div role="status" className="rounded-lg border border-teal-200 bg-teal-50 px-4 py-3 text-sm text-teal-800">{info}</div>}

      {loading ? (
        <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : doses.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          No upcoming doses queued in the current window.
        </div>
      ) : (
        <div className="space-y-3">
          {doses.map((d) => (
            <DoseActionCard
              key={d.doseId}
              dose={d}
              timezone={d.timezone}
              onTaken={async (id) => {
                await doseService.markTaken(id);
                await loadUpcoming();
              }}
              onSkipped={async (id) => {
                await doseService.markSkipped(id);
                await loadUpcoming();
              }}
              onSnooze={async (id, m) => {
                await doseService.snooze(id, m);
                await loadUpcoming();
              }}
            />
          ))}
        </div>
      )}
    </AppShellLayout>
  );
}
