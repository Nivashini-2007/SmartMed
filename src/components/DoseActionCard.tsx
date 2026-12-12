import React, { useState } from 'react';
import { AlarmClock, Check, X } from 'lucide-react';
import type { DoseLog } from '../types';
import { formatTimeInZone } from '../utils/formatters';
import { DoseStatusIndicator } from './StatusIndicator';

interface DoseActionCardProps {
  dose: DoseLog;
  timezone: string;
  onTaken: (doseId: number, notes?: string) => Promise<void>;
  onSkipped: (doseId: number, notes?: string) => Promise<void>;
  onSnooze: (doseId: number, minutes?: number) => Promise<void>;
  readOnly?: boolean;
}

export function DoseActionCard({
  dose,
  timezone,
  onTaken,
  onSkipped,
  onSnooze,
  readOnly = false,
}: DoseActionCardProps) {
  const [busyAction, setBusyAction] = useState<'taken' | 'skip' | 'snooze' | null>(null);
  const isActionable = !readOnly && (dose.status === 'PENDING' || dose.status === 'SNOOZED');

  async function runAction(type: 'taken' | 'skip' | 'snooze', fn: () => Promise<void>) {
    setBusyAction(type);
    try {
      await fn();
    } finally {
      setBusyAction(null);
    }
  }

  return (
    <div className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-5 transition-colors hover:border-slate-300 md:flex-row md:items-center md:justify-between">
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-3">
          <span className="font-mono text-sm font-semibold tabular-nums text-blue-700">
            {formatTimeInZone(dose.scheduledTimestamp, timezone)}
          </span>
          <span aria-hidden="true" className="text-slate-300">/</span>
          <DoseStatusIndicator status={dose.status} />
          {dose.status === 'SNOOZED' && (
            <>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-xs font-medium tabular-nums text-amber-700">
                Reminder due {formatTimeInZone(dose.effectiveDueTimestamp, timezone)}
              </span>
            </>
          )}
        </div>

        <h3 className="text-base font-semibold text-slate-900">
          {dose.medicationName} <span className="font-normal text-slate-600">{dose.strength}</span>
        </h3>

        <div className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <span className="tabular-nums font-medium text-slate-800">
            {dose.dosageAmount} {dose.dosageUnit}
          </span>
          <span aria-hidden="true" className="text-slate-300">·</span>
          <span>{dose.dosageForm}</span>
          {dose.instructions && (
            <>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span className="text-slate-500">{dose.instructions}</span>
            </>
          )}
        </div>

        {dose.actualTakenTimestamp && (
          <p className="text-xs tabular-nums text-slate-500">
            Recorded at {formatTimeInZone(dose.actualTakenTimestamp, timezone)}
          </p>
        )}
      </div>

      {isActionable && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => runAction('taken', () => onTaken(dose.doseId))}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-600 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{busyAction === 'taken' ? 'Saving...' : 'Mark Taken'}</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => runAction('snooze', () => onSnooze(dose.doseId, 15))}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <AlarmClock className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{busyAction === 'snooze' ? 'Snoozing...' : 'Snooze 15m'}</span>
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => runAction('skip', () => onSkipped(dose.doseId))}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{busyAction === 'skip' ? 'Skipping...' : 'Skip'}</span>
          </button>
        </div>
      )}
    </div>
  );
}
