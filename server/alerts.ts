import { executeSql, queryAll, queryOne } from './db';
import { evaluateMissedDosesForPatient } from './scheduling';
import { createAndDispatchNotification } from './notifications';

export type AlertSeverity = 'LOW' | 'MEDIUM' | 'HIGH';
export type AlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';

export function getAlertThresholds() {
  return {
    caregiverAlertMissedThreshold: Math.max(1, Number(process.env.SMARTMED_CAREGIVER_ALERT_THRESHOLD || 2)),
    highAlertMissedThreshold: Math.max(2, Number(process.env.SMARTMED_HIGH_ALERT_THRESHOLD || 3)),
    lowAdherenceThreshold: Math.min(95, Math.max(30, Number(process.env.SMARTMED_LOW_ADHERENCE_THRESHOLD || 70))),
  };
}

async function insertAlertIdempotent(params: {
  patientId: number;
  caregiverId?: number | null;
  doseId?: number | null;
  alertType: string;
  severity: AlertSeverity;
  message: string;
  idempotencyKey: string;
}): Promise<boolean> {
  const existing = await queryOne<{ id: number }>(
    `SELECT id FROM alerts WHERE idempotency_key = ?`,
    [params.idempotencyKey]
  );
  if (existing) return false;

  const now = new Date().toISOString();
  await executeSql(
    `INSERT INTO alerts (patient_id, caregiver_id, dose_id, alert_type, severity, message, status, idempotency_key, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'OPEN', ?, ?)`,
    [
      params.patientId,
      params.caregiverId ?? null,
      params.doseId ?? null,
      params.alertType,
      params.severity,
      params.message,
      params.idempotencyKey,
      now,
    ]
  );
  return true;
}

/**
 * Missed-dose detection + caregiver alert evaluation pipeline.
 * Idempotent: safe to call repeatedly without overwriting TAKEN/SKIPPED or duplicating alerts.
 */
export async function evaluateMissedDosesAndAlertsForPatient(patientId: number): Promise<{
  newlyMarkedMissed: number;
  alertsCreated: number;
}> {
  const newlyMarkedMissed = await evaluateMissedDosesForPatient(patientId);
  let alertsCreated = 0;

  const patient = await queryOne<{ id: number; user_id: number; full_name: string }>(
    `SELECT pp.id, pp.user_id, u.full_name
     FROM patient_profiles pp
     JOIN users u ON u.id = pp.user_id
     WHERE pp.id = ?`,
    [patientId]
  );
  if (!patient) return { newlyMarkedMissed, alertsCreated };

  // 1. Single missed dose -> additional patient reminder (idempotent per doseId)
  const recentMissedDoses = await queryAll<{
    dose_id: number;
    scheduled_timestamp: string;
    medication_name: string;
    strength: string;
  }>(
    `SELECT dl.id AS dose_id, dl.scheduled_timestamp, m.medication_name, m.strength
     FROM dose_logs dl
     JOIN medication_schedules ms ON ms.id = dl.schedule_id
     JOIN prescriptions p ON p.id = ms.prescription_id
     JOIN medications m ON m.id = p.medication_id
     WHERE dl.patient_id = ?
       AND dl.status = 'MISSED'
     ORDER BY dl.scheduled_timestamp DESC
     LIMIT 20`,
    [patientId]
  );

  for (const d of recentMissedDoses) {
    await createAndDispatchNotification({
      userId: patient.user_id,
      doseId: d.dose_id,
      type: 'MISSED_DOSE',
      title: `Missed dose recorded: ${d.medication_name} ${d.strength}`,
      message: `Your scheduled dose was marked missed after the grace window expired.`,
      channel: 'IN_APP',
      scheduledTimestamp: d.scheduled_timestamp,
      idempotencyKey: `MISSED_DOSE_NOTIFY:${d.dose_id}`,
    });
  }

  // 2. Analyze last 7 days missed doses & 14 days adherence for caregiver alerts
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();

  const missed7Row = await queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM dose_logs WHERE patient_id = ? AND status = 'MISSED' AND scheduled_timestamp >= ?`,
    [patientId, sevenDaysAgo]
  );
  const missed7Count = Number(missed7Row?.cnt || 0);

  const adh14Rows = await queryAll<{ status: string }>(
    `SELECT status FROM dose_logs
     WHERE patient_id = ? AND scheduled_timestamp >= ? AND status IN ('TAKEN', 'LATE', 'MISSED', 'SKIPPED')`,
    [patientId, fourteenDaysAgo]
  );
  const totalEligible14 = adh14Rows.length;
  const taken14 = adh14Rows.filter((r) => r.status === 'TAKEN' || r.status === 'LATE').length;
  const adherence14Pct = totalEligible14 > 0 ? Math.round((taken14 / totalEligible14) * 100) : 100;

  const { caregiverAlertMissedThreshold, highAlertMissedThreshold, lowAdherenceThreshold } = getAlertThresholds();

  const activeCaregivers = await queryAll<{ caregiver_id: number; caregiver_user_id: number }>(
    `SELECT cp.caregiver_id, c.user_id AS caregiver_user_id
     FROM caregiver_patients cp
     JOIN caregiver_profiles c ON c.id = cp.caregiver_id
     WHERE cp.patient_id = ? AND cp.status = 'ACTIVE'`,
    [patientId]
  );

  const todayKey = new Date().toISOString().slice(0, 10);

  for (const cg of activeCaregivers) {
    if (missed7Count >= highAlertMissedThreshold) {
      const key = `HIGH_MISSED:${patientId}:${cg.caregiver_id}:${todayKey}:${missed7Count}`;
      const msg = `${patient.full_name} has ${missed7Count} missed doses in the last 7 days.`;
      if (
        await insertAlertIdempotent({
          patientId,
          caregiverId: cg.caregiver_id,
          doseId: recentMissedDoses[0]?.dose_id ?? null,
          alertType: 'MULTIPLE_MISSED_DOSES',
          severity: 'HIGH',
          message: msg,
          idempotencyKey: key,
        })
      ) {
        alertsCreated++;
        await createAndDispatchNotification({
          userId: cg.caregiver_user_id,
          doseId: recentMissedDoses[0]?.dose_id ?? null,
          type: 'CAREGIVER_ALERT',
          title: `High Priority Alert: ${patient.full_name}`,
          message: msg,
          channel: 'IN_APP',
          idempotencyKey: `NOTIFY_${key}`,
        });
      }
    } else if (missed7Count >= caregiverAlertMissedThreshold) {
      const key = `REPEATED_MISSED:${patientId}:${cg.caregiver_id}:${todayKey}:${missed7Count}`;
      const msg = `${patient.full_name} has ${missed7Count} missed doses in the last 7 days.`;
      if (
        await insertAlertIdempotent({
          patientId,
          caregiverId: cg.caregiver_id,
          doseId: recentMissedDoses[0]?.dose_id ?? null,
          alertType: 'REPEATED_MISSED_DOSES',
          severity: 'MEDIUM',
          message: msg,
          idempotencyKey: key,
        })
      ) {
        alertsCreated++;
        await createAndDispatchNotification({
          userId: cg.caregiver_user_id,
          doseId: recentMissedDoses[0]?.dose_id ?? null,
          type: 'CAREGIVER_ALERT',
          title: `Caregiver Alert: ${patient.full_name}`,
          message: msg,
          channel: 'IN_APP',
          idempotencyKey: `NOTIFY_${key}`,
        });
      }
    }

    if (totalEligible14 >= 4 && adherence14Pct < lowAdherenceThreshold) {
      const severity: AlertSeverity = adherence14Pct < 50 ? 'HIGH' : 'MEDIUM';
      const key = `LOW_ADHERENCE:${patientId}:${cg.caregiver_id}:${todayKey}`;
      const msg = `${patient.full_name}'s 14-day adherence is ${adherence14Pct}% (${taken14}/${totalEligible14} eligible doses taken).`;
      if (
        await insertAlertIdempotent({
          patientId,
          caregiverId: cg.caregiver_id,
          alertType: 'LOW_ADHERENCE_WARNING',
          severity,
          message: msg,
          idempotencyKey: key,
        })
      ) {
        alertsCreated++;
        await createAndDispatchNotification({
          userId: cg.caregiver_user_id,
          type: 'CAREGIVER_ALERT',
          title: `Adherence Warning: ${patient.full_name}`,
          message: msg,
          channel: 'IN_APP',
          idempotencyKey: `NOTIFY_${key}`,
        });
      }
    }
  }

  return { newlyMarkedMissed, alertsCreated };
}

export async function listAlertsForCaregiver(caregiverId: number, patientId?: number) {
  let sql = `
    SELECT a.*, u.full_name AS patient_name
    FROM alerts a
    JOIN patient_profiles pp ON pp.id = a.patient_id
    JOIN users u ON u.id = pp.user_id
    JOIN caregiver_patients cp ON cp.patient_id = a.patient_id AND cp.caregiver_id = a.caregiver_id AND cp.status = 'ACTIVE'
    WHERE a.caregiver_id = ?
  `;
  const params: unknown[] = [caregiverId];
  if (patientId) {
    sql += ` AND a.patient_id = ?`;
    params.push(patientId);
  }
  sql += ` ORDER BY CASE a.status WHEN 'OPEN' THEN 0 WHEN 'ACKNOWLEDGED' THEN 1 ELSE 2 END, a.created_at DESC LIMIT 100`;

  const rows = await queryAll<Record<string, unknown>>(sql, params);
  return rows.map(mapAlertRow);
}

export async function listAlertsForPatient(patientId: number) {
  const rows = await queryAll<Record<string, unknown>>(
    `SELECT a.*, u.full_name AS patient_name
     FROM alerts a
     JOIN patient_profiles pp ON pp.id = a.patient_id
     JOIN users u ON u.id = pp.user_id
     WHERE a.patient_id = ?
     ORDER BY a.created_at DESC LIMIT 50`,
    [patientId]
  );
  return rows.map(mapAlertRow);
}

export async function acknowledgeAlert(caregiverId: number, alertId: number) {
  const alert = await queryOne<{ id: number; patient_id: number; status: string }>(
    `SELECT a.id, a.patient_id, a.status
     FROM alerts a
     JOIN caregiver_patients cp ON cp.patient_id = a.patient_id AND cp.caregiver_id = a.caregiver_id AND cp.status = 'ACTIVE'
     WHERE a.id = ? AND a.caregiver_id = ?`,
    [alertId, caregiverId]
  );
  if (!alert) return null;
  const now = new Date().toISOString();
  await executeSql(`UPDATE alerts SET status = 'ACKNOWLEDGED', acknowledged_at = COALESCE(acknowledged_at, ?) WHERE id = ?`, [
    now,
    alertId,
  ]);
  const updated = await queryOne<Record<string, unknown>>(
    `SELECT a.*, u.full_name AS patient_name FROM alerts a JOIN patient_profiles pp ON pp.id = a.patient_id JOIN users u ON u.id = pp.user_id WHERE a.id = ?`,
    [alertId]
  );
  return updated ? mapAlertRow(updated) : null;
}

export async function resolveAlert(caregiverId: number, alertId: number) {
  const alert = await queryOne<{ id: number; patient_id: number; status: string }>(
    `SELECT a.id, a.patient_id, a.status
     FROM alerts a
     JOIN caregiver_patients cp ON cp.patient_id = a.patient_id AND cp.caregiver_id = a.caregiver_id AND cp.status = 'ACTIVE'
     WHERE a.id = ? AND a.caregiver_id = ?`,
    [alertId, caregiverId]
  );
  if (!alert) return null;
  const now = new Date().toISOString();
  await executeSql(
    `UPDATE alerts SET status = 'RESOLVED', acknowledged_at = COALESCE(acknowledged_at, ?), resolved_at = ? WHERE id = ?`,
    [now, now, alertId]
  );
  const updated = await queryOne<Record<string, unknown>>(
    `SELECT a.*, u.full_name AS patient_name FROM alerts a JOIN patient_profiles pp ON pp.id = a.patient_id JOIN users u ON u.id = pp.user_id WHERE a.id = ?`,
    [alertId]
  );
  return updated ? mapAlertRow(updated) : null;
}

function mapAlertRow(r: Record<string, unknown>) {
  return {
    id: r.id,
    patientId: r.patient_id,
    patientName: r.patient_name ?? null,
    caregiverId: r.caregiver_id ?? null,
    doseId: r.dose_id ?? null,
    alertType: r.alert_type,
    severity: r.severity,
    message: r.message,
    status: r.status,
    acknowledgedAt: r.acknowledged_at ?? null,
    resolvedAt: r.resolved_at ?? null,
    createdAt: r.created_at,
  };
}
