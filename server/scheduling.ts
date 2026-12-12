import { queryAll, queryOne, executeSql } from './db';

export type FrequencyType = 'ONCE_DAILY' | 'TWICE_DAILY' | 'THREE_TIMES_DAILY' | 'CUSTOM';
export type DoseStatus = 'PENDING' | 'TAKEN' | 'MISSED' | 'SKIPPED' | 'SNOOZED' | 'LATE';

const DAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;

export function getDefaultTimesForFrequency(frequency: FrequencyType, customTimes?: string[]): string[] {
  switch (frequency) {
    case 'ONCE_DAILY':
      return customTimes && customTimes.length > 0 ? [customTimes[0]] : ['08:00'];
    case 'TWICE_DAILY':
      return customTimes && customTimes.length >= 2 ? customTimes.slice(0, 2) : ['08:00', '20:00'];
    case 'THREE_TIMES_DAILY':
      return customTimes && customTimes.length >= 3 ? customTimes.slice(0, 3) : ['08:00', '14:00', '20:00'];
    case 'CUSTOM':
      return customTimes && customTimes.length > 0 ? Array.from(new Set(customTimes)).sort() : ['09:00'];
  }
}

function getZonedDateParts(date: Date, timeZone: string): { year: number; month: number; day: number; dayOfWeek: string; dateStr: string } {
  const safeTz = validateTimeZone(timeZone);
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    weekday: 'short',
  });
  const parts = fmt.formatToParts(date);
  const year = Number(parts.find((p) => p.type === 'year')?.value || date.getUTCFullYear());
  const month = Number(parts.find((p) => p.type === 'month')?.value || date.getUTCMonth() + 1);
  const day = Number(parts.find((p) => p.type === 'day')?.value || date.getUTCDate());
  const wk = (parts.find((p) => p.type === 'weekday')?.value || 'MON').slice(0, 3).toUpperCase();
  const dateStr = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return { year, month, day, dayOfWeek: DAY_NAMES.includes(wk as (typeof DAY_NAMES)[number]) ? wk : 'MON', dateStr };
}

export function validateTimeZone(tz?: string): string {
  const candidate = (tz || 'UTC').trim();
  try {
    Intl.DateTimeFormat(undefined, { timeZone: candidate });
    return candidate;
  } catch {
    return 'UTC';
  }
}

/**
 * Converts a local calendar date (YYYY-MM-DD) and wall-clock time (HH:mm) in a given IANA timezone
 * into a UTC ISO timestamp string accurately (handling DST offsets via Intl).
 */
export function localDateTimeToUtcIso(dateStr: string, timeStr: string, timeZone: string): string {
  const safeTz = validateTimeZone(timeZone);
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);

  // Initial UTC guess
  const utcGuess = new Date(Date.UTC(y, m - 1, d, hh, mm, 0, 0));
  const tzParts = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(utcGuess);

  const gy = Number(tzParts.find((p) => p.type === 'year')?.value);
  const gm = Number(tzParts.find((p) => p.type === 'month')?.value);
  const gd = Number(tzParts.find((p) => p.type === 'day')?.value);
  let gh = Number(tzParts.find((p) => p.type === 'hour')?.value);
  if (gh === 24) gh = 0;
  const gmin = Number(tzParts.find((p) => p.type === 'minute')?.value);
  const gsec = Number(tzParts.find((p) => p.type === 'second')?.value);

  const renderedAsUtc = Date.UTC(gy, gm - 1, gd, gh, gmin, gsec, 0);
  const offsetMs = renderedAsUtc - utcGuess.getTime();
  return new Date(utcGuess.getTime() - offsetMs).toISOString();
}

export function getPatientLocalDayBoundsUtc(timeZone: string, baseDate = new Date()): { startIso: string; endIso: string; localDate: string } {
  const { dateStr } = getZonedDateParts(baseDate, timeZone);
  const startIso = localDateTimeToUtcIso(dateStr, '00:00', timeZone);
  const [y, m, d] = dateStr.split('-').map(Number);
  const nextDate = new Date(Date.UTC(y, m - 1, d + 1));
  const nextStr = `${nextDate.getUTCFullYear()}-${String(nextDate.getUTCMonth() + 1).padStart(2, '0')}-${String(nextDate.getUTCDate()).padStart(2, '0')}`;
  const endIso = localDateTimeToUtcIso(nextStr, '00:00', timeZone);
  return { startIso, endIso, localDate: dateStr };
}

export function getSchedulingConfig() {
  return {
    windowDays: Math.max(1, Number(process.env.SMARTMED_SCHEDULE_WINDOW_DAYS || 7)),
    lateGraceMinutes: Math.max(1, Number(process.env.SMARTMED_LATE_GRACE_MINUTES || 30)),
    missedGraceMinutes: Math.max(5, Number(process.env.SMARTMED_MISSED_GRACE_MINUTES || 120)),
  };
}

interface ScheduleJoinRow {
  schedule_id: number;
  prescription_id: number;
  patient_id: number;
  scheduled_time: string;
  days_of_week: string;
  timezone: string;
  start_date: string;
  end_date: string | null;
}

/**
 * Generates upcoming dose_logs idempotently for a patient within the configured window.
 * Prevents duplicate schedule dose creation via unique constraint checks.
 */
export async function generateUpcomingDosesForPatient(patientId: number, windowDaysOverride?: number): Promise<number> {
  const { windowDays } = getSchedulingConfig();
  const daysToGenerate = windowDaysOverride ?? windowDays;

  const patient = await queryOne<{ id: number; timezone: string }>(
    `SELECT id, timezone FROM patient_profiles WHERE id = ?`,
    [patientId]
  );
  if (!patient) return 0;

  const schedules = await queryAll<ScheduleJoinRow>(
    `SELECT ms.id AS schedule_id,
            ms.prescription_id,
            p.patient_id,
            ms.scheduled_time,
            ms.days_of_week,
            COALESCE(NULLIF(ms.timezone, ''), pp.timezone, 'UTC') AS timezone,
            p.start_date,
            p.end_date
     FROM medication_schedules ms
     JOIN prescriptions p ON p.id = ms.prescription_id
     JOIN medications m ON m.id = p.medication_id
     JOIN patient_profiles pp ON pp.id = p.patient_id
     WHERE p.patient_id = ?
       AND ms.active = 1
       AND p.active = 1
       AND m.active = 1`,
    [patientId]
  );

  let createdCount = 0;
  const now = new Date();

  for (const sched of schedules) {
    const allowedDays = new Set(
      sched.days_of_week
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    );

    const tz = validateTimeZone(sched.timezone || patient.timezone);

    for (let offset = 0; offset < daysToGenerate; offset++) {
      const targetRef = new Date(now.getTime() + offset * 24 * 60 * 60 * 1000);
      const { dateStr, dayOfWeek } = getZonedDateParts(targetRef, tz);

      if (dateStr < sched.start_date) continue;
      if (sched.end_date && dateStr > sched.end_date) continue;
      if (allowedDays.size > 0 && !allowedDays.has(dayOfWeek)) continue;

      const scheduledTimestamp = localDateTimeToUtcIso(dateStr, sched.scheduled_time, tz);

      // Only generate if scheduled timestamp is from today's local start onwards
      const existing = await queryOne<{ id: number }>(
        `SELECT id FROM dose_logs WHERE schedule_id = ? AND scheduled_timestamp = ?`,
        [sched.schedule_id, scheduledTimestamp]
      );
      if (!existing) {
        await executeSql(
          `INSERT INTO dose_logs (schedule_id, patient_id, scheduled_timestamp, effective_due_timestamp, status, snooze_count)
           VALUES (?, ?, ?, ?, 'PENDING', 0)`,
          [sched.schedule_id, sched.patient_id, scheduledTimestamp, scheduledTimestamp]
        );
        createdCount++;
      }
    }
  }

  return createdCount;
}

/**
 * Evaluates overdue PENDING or SNOOZED doses against configurable missedGraceMinutes and marks them MISSED.
 */
export async function evaluateMissedDosesForPatient(patientId: number): Promise<number> {
  const { missedGraceMinutes } = getSchedulingConfig();
  const cutoffIso = new Date(Date.now() - missedGraceMinutes * 60 * 1000).toISOString();

  const res = await executeSql(
    `UPDATE dose_logs
     SET status = 'MISSED', updated_at = ?
     WHERE patient_id = ?
       AND status IN ('PENDING', 'SNOOZED')
       AND effective_due_timestamp < ?`,
    [new Date().toISOString(), patientId, cutoffIso]
  );
  return res.changes;
}
