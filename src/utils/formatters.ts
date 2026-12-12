import type { DoseStatus, FrequencyType } from '../types';

export function formatTimeInZone(isoString: string | null | undefined, timeZone = 'UTC'): string {
  if (!isoString) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(isoString));
  } catch {
    return new Date(isoString).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }
}

export function formatDateTimeInZone(isoString: string | null | undefined, timeZone = 'UTC'): string {
  if (!isoString) return '—';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone,
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(isoString));
  } catch {
    return new Date(isoString).toLocaleString();
  }
}

export function formatDateShort(dateStr: string | null | undefined): string {
  if (!dateStr) return 'Ongoing';
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function formatFrequency(freq: FrequencyType): string {
  switch (freq) {
    case 'ONCE_DAILY':
      return 'Once daily';
    case 'TWICE_DAILY':
      return 'Twice daily';
    case 'THREE_TIMES_DAILY':
      return 'Three times daily';
    case 'CUSTOM':
      return 'Custom schedule';
  }
}

export function formatDoseStatusLabel(status: DoseStatus): string {
  switch (status) {
    case 'PENDING':
      return 'Scheduled';
    case 'TAKEN':
      return 'Taken';
    case 'LATE':
      return 'Taken late';
    case 'SNOOZED':
      return 'Snoozed';
    case 'SKIPPED':
      return 'Skipped';
    case 'MISSED':
      return 'Missed';
  }
}

export function extractApiError(err: unknown, fallback = 'Request failed. Please try again.'): string {
  if (typeof err === 'object' && err !== null && 'response' in err) {
    const resp = (err as { response?: { data?: { message?: string } } }).response;
    if (resp?.data?.message) return resp.data.message;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}
