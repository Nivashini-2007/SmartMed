import React, { useCallback, useEffect, useState } from 'react';
import { AppShellLayout } from '../../layouts/AppShellLayout';
import { DoseActionCard } from '../../components/DoseActionCard';
import { doseService } from '../../services/doseService';
import type { DoseLog } from '../../types';
import { extractApiError } from '../../utils/formatters';

export function TodaysMedicationsPage() {
  const [doses, setDoses] = useState<DoseLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadToday = useCallback(async () => {
    setError(null);
    try {
      const list = await doseService.getToday();
      setDoses(list);
    } catch (err) {
      setError(extractApiError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadToday();
  }, [loadToday]);

  async function handleTaken(doseId: number) {
    setError(null);
    try {
      await doseService.markTaken(doseId);
      await loadToday();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  async function handleSkipped(doseId: number) {
    setError(null);
    try {
      await doseService.markSkipped(doseId);
      await loadToday();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  async function handleSnooze(doseId: number, minutes = 15) {
    setError(null);
    try {
      await doseService.snooze(doseId, minutes);
      await loadToday();
    } catch (err) {
      setError(extractApiError(err));
    }
  }

  return (
    <AppShellLayout title="Today's Medications" breadcrumb="Patient / Today's Schedule">
      {error && <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">{error}</div>}

      {loading ? (
        <div className="h-44 rounded-xl border border-slate-200 bg-white animate-pulse" />
      ) : doses.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
          No doses are scheduled for today.
        </div>
      ) : (
        <div className="space-y-3">
          {doses.map((dose) => (
            <DoseActionCard
              key={dose.doseId}
              dose={dose}
              timezone={dose.timezone}
              onTaken={handleTaken}
              onSkipped={handleSkipped}
              onSnooze={handleSnooze}
            />
          ))}
        </div>
      )}
    </AppShellLayout>
  );
}
