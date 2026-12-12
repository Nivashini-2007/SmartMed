import { queryAll, queryOne } from './db';
import { getPatientLocalDayBoundsUtc } from './scheduling';
import { evaluateMissedDosesAndAlertsForPatient } from './alerts';

export interface AdherenceMetrics {
  period: string;
  startIso: string;
  endIso: string;
  eligibleDoses: number;
  takenDoses: number;
  onTimeTakenDoses: number;
  lateDoses: number;
  missedDoses: number;
  skippedDoses: number;
  pendingDoses: number;
  adherencePercentage: number | null;
  dailySeries: Array<{
    date: string;
    taken: number;
    missed: number;
    skipped: number;
    adherencePercentage: number | null;
  }>;
  byMedication: Array<{
    medicationId: number;
    medicationName: string;
    strength: string;
    eligibleDoses: number;
    takenDoses: number;
    missedDoses: number;
    adherencePercentage: number | null;
  }>;
}

interface DoseAnalyticsRow {
  id: number;
  status: string;
  scheduled_timestamp: string;
  medication_id: number;
  medication_name: string;
  strength: string;
}

/**
 * Calculates adherence using strict eligible-dose rules:
 * - Excludes future doses (scheduled_timestamp > now) and pending doses still within grace period.
 * - Eligible statuses: TAKEN, LATE, MISSED, SKIPPED.
 * - Late doses are counted as taken in the primary adherence metric (and also reported separately).
 * - Skipped and missed doses count as not taken.
 */
export async function computeAdherenceMetrics(
  patientId: number,
  period: string,
  startIso: string,
  endIso: string,
  medicationId?: number
): Promise<AdherenceMetrics> {
  await evaluateMissedDosesAndAlertsForPatient(patientId);

  const patient = await queryOne<{ timezone: string }>(`SELECT timezone FROM patient_profiles WHERE id = ?`, [patientId]);
  const tz = patient?.timezone || 'UTC';
  const nowIso = new Date().toISOString();
  const effectiveEndIso = endIso < nowIso ? endIso : nowIso;

  let sql = `
    SELECT dl.id, dl.status, dl.scheduled_timestamp,
           m.id AS medication_id, m.medication_name, m.strength
    FROM dose_logs dl
    JOIN medication_schedules ms ON ms.id = dl.schedule_id
    JOIN prescriptions p ON p.id = ms.prescription_id
    JOIN medications m ON m.id = p.medication_id
    WHERE dl.patient_id = ?
      AND dl.scheduled_timestamp >= ?
      AND dl.scheduled_timestamp <= ?
  `;
  const params: unknown[] = [patientId, startIso, effectiveEndIso];

  if (medicationId) {
    sql += ` AND m.id = ?`;
    params.push(medicationId);
  }
  sql += ` ORDER BY dl.scheduled_timestamp ASC`;

  const rows = await queryAll<DoseAnalyticsRow>(sql, params);

  let onTimeTakenDoses = 0;
  let lateDoses = 0;
  let missedDoses = 0;
  let skippedDoses = 0;
  let pendingDoses = 0;

  const dayMap = new Map<string, { taken: number; missed: number; skipped: number; eligible: number }>();
  const medMap = new Map<
    number,
    { medicationId: number; medicationName: string; strength: string; taken: number; missed: number; eligible: number }
  >();

  for (const r of rows) {
    const dayKey = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date(r.scheduled_timestamp));

    if (!dayMap.has(dayKey)) dayMap.set(dayKey, { taken: 0, missed: 0, skipped: 0, eligible: 0 });
    const dayBucket = dayMap.get(dayKey)!;

    if (!medMap.has(r.medication_id)) {
      medMap.set(r.medication_id, {
        medicationId: r.medication_id,
        medicationName: r.medication_name,
        strength: r.strength,
        taken: 0,
        missed: 0,
        eligible: 0,
      });
    }
    const medBucket = medMap.get(r.medication_id)!;

    if (r.status === 'TAKEN') {
      onTimeTakenDoses++;
      dayBucket.taken++;
      dayBucket.eligible++;
      medBucket.taken++;
      medBucket.eligible++;
    } else if (r.status === 'LATE') {
      lateDoses++;
      dayBucket.taken++;
      dayBucket.eligible++;
      medBucket.taken++;
      medBucket.eligible++;
    } else if (r.status === 'MISSED') {
      missedDoses++;
      dayBucket.missed++;
      dayBucket.eligible++;
      medBucket.missed++;
      medBucket.eligible++;
    } else if (r.status === 'SKIPPED') {
      skippedDoses++;
      dayBucket.skipped++;
      dayBucket.eligible++;
      medBucket.eligible++;
    } else {
      pendingDoses++;
    }
  }

  const takenDoses = onTimeTakenDoses + lateDoses;
  const eligibleDoses = takenDoses + missedDoses + skippedDoses;
  const adherencePercentage = eligibleDoses > 0 ? Math.round((takenDoses / eligibleDoses) * 1000) / 10 : null;

  const dailySeries = Array.from(dayMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, b]) => ({
      date,
      taken: b.taken,
      missed: b.missed,
      skipped: b.skipped,
      adherencePercentage: b.eligible > 0 ? Math.round((b.taken / b.eligible) * 1000) / 10 : null,
    }));

  const byMedication = Array.from(medMap.values()).map((m) => ({
    medicationId: m.medicationId,
    medicationName: m.medicationName,
    strength: m.strength,
    eligibleDoses: m.eligible,
    takenDoses: m.taken,
    missedDoses: m.missed,
    adherencePercentage: m.eligible > 0 ? Math.round((m.taken / m.eligible) * 1000) / 10 : null,
  }));

  return {
    period,
    startIso,
    endIso: effectiveEndIso,
    eligibleDoses,
    takenDoses,
    onTimeTakenDoses,
    lateDoses,
    missedDoses,
    skippedDoses,
    pendingDoses,
    adherencePercentage,
    dailySeries,
    byMedication,
  };
}

export async function getTodayAdherence(patientId: number) {
  const patient = await queryOne<{ timezone: string }>(`SELECT timezone FROM patient_profiles WHERE id = ?`, [patientId]);
  const { startIso, endIso } = getPatientLocalDayBoundsUtc(patient?.timezone || 'UTC');
  return computeAdherenceMetrics(patientId, 'TODAY', startIso, endIso);
}

export async function getWeeklyAdherence(patientId: number) {
  const endIso = new Date().toISOString();
  const startIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  return computeAdherenceMetrics(patientId, 'WEEKLY', startIso, endIso);
}

export async function getMonthlyAdherence(patientId: number) {
  const endIso = new Date().toISOString();
  const startIso = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  return computeAdherenceMetrics(patientId, 'MONTHLY', startIso, endIso);
}

export async function getMedicationAdherence(patientId: number, medicationId: number, days = 30) {
  const endIso = new Date().toISOString();
  const startIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
  return computeAdherenceMetrics(patientId, `MEDICATION_${days}D`, startIso, endIso, medicationId);
}
