import React from 'react';
import { AlertCircle, CheckCircle2, Clock, MinusCircle, AlarmClock, ShieldCheck, ShieldOff } from 'lucide-react';
import type { DoseStatus, LinkStatus } from '../types';
import { formatDoseStatusLabel } from '../utils/formatters';

export function DoseStatusIndicator({ status }: { status: DoseStatus }) {
  switch (status) {
    case 'TAKEN':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formatDoseStatusLabel(status)}</span>
        </span>
      );
    case 'LATE':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formatDoseStatusLabel(status)}</span>
        </span>
      );
    case 'SNOOZED':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
          <AlarmClock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formatDoseStatusLabel(status)}</span>
        </span>
      );
    case 'PENDING':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700">
          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formatDoseStatusLabel(status)}</span>
        </span>
      );
    case 'SKIPPED':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
          <MinusCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formatDoseStatusLabel(status)}</span>
        </span>
      );
    case 'MISSED':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formatDoseStatusLabel(status)}</span>
        </span>
      );
  }
}

export function LinkStatusIndicator({ status }: { status: LinkStatus }) {
  switch (status) {
    case 'ACTIVE':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Active access</span>
        </span>
      );
    case 'PENDING':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
          <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Pending invitation</span>
        </span>
      );
    case 'REVOKED':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <ShieldOff className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Revoked</span>
        </span>
      );
  }
}
