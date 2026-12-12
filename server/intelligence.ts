import { executeSql, queryAll, queryOne, withTransaction } from './db';
import { createAndDispatchNotification } from './notifications';
import { computeAdherenceMetrics } from './analytics';
import { listAlertsForPatient } from './alerts';

// ======================== MEDICATION INVENTORY & REFILLS ========================

function mapInventoryRow(r: Record<string, unknown>) {
  const qty = Number(r.quantity_remaining || 0);
  const daily = Number(r.daily_consumption || 0);
  const threshold = Number(r.reorder_threshold || 0);
  const estimatedDaysRemaining = daily > 0 ? Math.round((qty / daily) * 10) / 10 : null;
  const lowStock = qty <= threshold || (estimatedDaysRemaining !== null && estimatedDaysRemaining <= 5);
  return {
    id: r.id,
    patientId: r.patient_id,
    medicationId: r.medication_id,
    medicationName: r.medication_name,
    strength: r.strength,
    dosageForm: r.dosage_form,
    quantityRemaining: qty,
    unit: r.unit,
    dailyConsumption: daily,
    reorderThreshold: threshold,
    estimatedDaysRemaining,
    lowStock,
    lastUpdated: r.last_updated,
  };
}

export async function checkRefillThresholdAndNotify(patientId: number, inventoryId: number) {
  const inv = await queryOne<Record<string, unknown>>(
    `SELECT mi.*, m.medication_name, m.strength, pp.user_id
     FROM medication_inventory mi
     JOIN medications m ON m.id = mi.medication_id
     JOIN patient_profiles pp ON pp.id = mi.patient_id
     WHERE mi.id = ? AND mi.patient_id = ?`,
    [inventoryId, patientId]
  );
  if (!inv) return;

  const qty = Number(inv.quantity_remaining);
  const threshold = Number(inv.reorder_threshold);
  const daily = Number(inv.daily_consumption);
  const estDays = daily > 0 ? Math.round((qty / daily) * 10) / 10 : null;

  if (qty <= threshold) {
    const todayKey = new Date().toISOString().slice(0, 10);
    await createAndDispatchNotification({
      userId: Number(inv.user_id),
      type: 'REFILL_REMINDER',
      title: `Refill needed soon: ${inv.medication_name} ${inv.strength}`,
      message: `Remaining quantity is ${qty} ${inv.unit}${estDays !== null ? ` (~${estDays} days remaining)` : ''}.`,
      channel: 'IN_APP',
      idempotencyKey: `REFILL_REMINDER:${inventoryId}:${qty}:${todayKey}`,
    });
  }
}

export async function listInventoryForPatient(patientId: number) {
  const rows = await queryAll<Record<string, unknown>>(
    `SELECT mi.*, m.medication_name, m.strength, m.dosage_form
     FROM medication_inventory mi
     JOIN medications m ON m.id = mi.medication_id
     WHERE mi.patient_id = ?
     ORDER BY (mi.quantity_remaining <= mi.reorder_threshold) DESC, m.medication_name ASC`,
    [patientId]
  );
  return rows.map(mapInventoryRow);
}

export async function upsertInventory(
  patientId: number,
  payload: {
    medicationId: number;
    quantityRemaining: number;
    unit: string;
    dailyConsumption: number;
    reorderThreshold: number;
  }
) {
  const med = await queryOne<{ id: number }>(`SELECT id FROM medications WHERE id = ? AND patient_id = ?`, [
    payload.medicationId,
    patientId,
  ]);
  if (!med) return null;

  const now = new Date().toISOString();
  const existing = await queryOne<{ id: number }>(
    `SELECT id FROM medication_inventory WHERE patient_id = ? AND medication_id = ?`,
    [patientId, payload.medicationId]
  );

  let inventoryId: number;
  if (existing) {
    await executeSql(
      `UPDATE medication_inventory
       SET quantity_remaining = ?, unit = ?, daily_consumption = ?, reorder_threshold = ?, last_updated = ?
       WHERE id = ?`,
      [payload.quantityRemaining, payload.unit, payload.dailyConsumption, payload.reorderThreshold, now, existing.id]
    );
    inventoryId = existing.id;
  } else {
    const ins = await executeSql(
      `INSERT INTO medication_inventory (patient_id, medication_id, quantity_remaining, unit, daily_consumption, reorder_threshold, last_updated)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [patientId, payload.medicationId, payload.quantityRemaining, payload.unit, payload.dailyConsumption, payload.reorderThreshold, now]
    );
    inventoryId = ins.insertId;
  }

  await checkRefillThresholdAndNotify(patientId, inventoryId);
  const row = await queryOne<Record<string, unknown>>(
    `SELECT mi.*, m.medication_name, m.strength, m.dosage_form
     FROM medication_inventory mi JOIN medications m ON m.id = mi.medication_id WHERE mi.id = ?`,
    [inventoryId]
  );
  return row ? mapInventoryRow(row) : null;
}

export async function recordRefill(
  patientId: number,
  inventoryId: number,
  payload: { quantityAdded: number; refillDate: string; notes?: string | null }
) {
  const inv = await queryOne<{ id: number; quantity_remaining: number }>(
    `SELECT id, quantity_remaining FROM medication_inventory WHERE id = ? AND patient_id = ?`,
    [inventoryId, patientId]
  );
  if (!inv) return null;

  const prev = Number(inv.quantity_remaining);
  const next = Math.round((prev + payload.quantityAdded) * 100) / 100;
  const now = new Date().toISOString();

  await withTransaction(async () => {
    await executeSql(
      `INSERT INTO refill_records (inventory_id, quantity_added, previous_quantity, new_quantity, refill_date, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [inventoryId, payload.quantityAdded, prev, next, payload.refillDate, payload.notes || null, now]
    );
    await executeSql(`UPDATE medication_inventory SET quantity_remaining = ?, last_updated = ? WHERE id = ?`, [
      next,
      now,
      inventoryId,
    ]);
  });

  await checkRefillThresholdAndNotify(patientId, inventoryId);
  const updated = await queryOne<Record<string, unknown>>(
    `SELECT mi.*, m.medication_name, m.strength, m.dosage_form
     FROM medication_inventory mi JOIN medications m ON m.id = mi.medication_id WHERE mi.id = ?`,
    [inventoryId]
  );
  return updated ? mapInventoryRow(updated) : null;
}

export async function getRefillHistory(patientId: number, inventoryId: number) {
  const inv = await queryOne<{ id: number }>(`SELECT id FROM medication_inventory WHERE id = ? AND patient_id = ?`, [
    inventoryId,
    patientId,
  ]);
  if (!inv) return null;

  const rows = await queryAll<Record<string, unknown>>(
    `SELECT * FROM refill_records WHERE inventory_id = ? ORDER BY refill_date DESC, id DESC`,
    [inventoryId]
  );
  return rows.map((r) => ({
    id: r.id,
    inventoryId: r.inventory_id,
    quantityAdded: Number(r.quantity_added),
    previousQuantity: Number(r.previous_quantity),
    newQuantity: Number(r.new_quantity),
    refillDate: r.refill_date,
    notes: r.notes ?? null,
    createdAt: r.created_at,
  }));
}

// ======================== EXPLAINABLE RISK ASSESSMENT ENGINE ========================

export interface RiskAssessmentResult {
  id: number;
  patientId: number;
  score: number | null;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' | 'INSUFFICIENT_DATA';
  reasons: string[];
  explanation: string;
  assessmentPeriod: string;
  calculatedTimestamp: string;
  breakdown: {
    adherenceDeficitPoints: number;
    missedCountPoints: number;
    consecutiveMissedPoints: number;
    lateAndSkippedPoints: number;
    regimenComplexityPoints: number;
  } | null;
}

/**
 * Transparent weighted risk formula (0-100, software-defined indicator — not a medical score):
 * 1. Adherence deficit (0-40): round(((100 - adherencePct) / 100) * 40)
 * 2. Missed dose volume (0-25): min(25, missedCount * 5)
 * 3. Consecutive missed streak (0-15): min(15, maxConsecutiveMissed * 5)
 * 4. Late + skipped friction (0-10): min(10, lateCount * 2 + skippedCount * 3)
 * 5. Regimen complexity (0-10): min(10, max(0, activeMeds - 1) * 2 + max(0, activeScheduleSlots - 2))
 */
export async function calculateAndSaveRiskAssessment(patientId: number): Promise<RiskAssessmentResult> {
  const fourteenDaysAgo = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
  const nowIso = new Date().toISOString();

  const doses = await queryAll<{ status: string; scheduled_timestamp: string }>(
    `SELECT status, scheduled_timestamp
     FROM dose_logs
     WHERE patient_id = ?
       AND scheduled_timestamp >= ?
       AND scheduled_timestamp <= ?
       AND status IN ('TAKEN', 'LATE', 'MISSED', 'SKIPPED')
     ORDER BY scheduled_timestamp ASC`,
    [patientId, fourteenDaysAgo, nowIso]
  );

  if (doses.length < 5) {
    const explanation = `Insufficient historical data (${doses.length}/5 minimum completed or missed doses in the last 14 days).`;
    const latest = await queryOne<{ id: number; risk_level: string; explanation: string }>(
      `SELECT id, risk_level, explanation FROM risk_assessments WHERE patient_id = ? ORDER BY calculated_timestamp DESC, id DESC LIMIT 1`,
      [patientId]
    );
    let id = latest?.id;
    if (!latest || latest.risk_level !== 'INSUFFICIENT_DATA' || latest.explanation !== explanation) {
      const ins = await executeSql(
        `INSERT INTO risk_assessments (patient_id, score, risk_level, explanation, assessment_period, calculated_timestamp)
         VALUES (?, NULL, 'INSUFFICIENT_DATA', ?, 'LAST_14_DAYS', ?)`,
        [patientId, explanation, nowIso]
      );
      id = ins.insertId;
    }
    return {
      id: id!,
      patientId,
      score: null,
      riskLevel: 'INSUFFICIENT_DATA',
      reasons: [explanation],
      explanation,
      assessmentPeriod: 'LAST_14_DAYS',
      calculatedTimestamp: nowIso,
      breakdown: null,
    };
  }

  let taken = 0;
  let late = 0;
  let missed = 0;
  let skipped = 0;
  let currentConsecutiveMissed = 0;
  let maxConsecutiveMissed = 0;

  let prevWeekEligible = 0;
  let prevWeekTaken = 0;
  let currWeekEligible = 0;
  let currWeekTaken = 0;

  for (const d of doses) {
    const isCurrentWeek = d.scheduled_timestamp >= sevenDaysAgo;
    if (d.status === 'TAKEN' || d.status === 'LATE') {
      taken++;
      if (d.status === 'LATE') late++;
      currentConsecutiveMissed = 0;
      if (isCurrentWeek) {
        currWeekEligible++;
        currWeekTaken++;
      } else {
        prevWeekEligible++;
        prevWeekTaken++;
      }
    } else if (d.status === 'MISSED') {
      missed++;
      currentConsecutiveMissed++;
      if (currentConsecutiveMissed > maxConsecutiveMissed) maxConsecutiveMissed = currentConsecutiveMissed;
      if (isCurrentWeek) currWeekEligible++;
      else prevWeekEligible++;
    } else if (d.status === 'SKIPPED') {
      skipped++;
      currentConsecutiveMissed = 0;
      if (isCurrentWeek) currWeekEligible++;
      else prevWeekEligible++;
    }
  }

  const adherencePct = Math.round((taken / doses.length) * 1000) / 10;

  const medCountRow = await queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM medications WHERE patient_id = ? AND active = 1`,
    [patientId]
  );
  const slotCountRow = await queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt
     FROM medication_schedules ms JOIN prescriptions p ON p.id = ms.prescription_id
     WHERE p.patient_id = ? AND ms.active = 1 AND p.active = 1`,
    [patientId]
  );
  const activeMeds = Number(medCountRow?.cnt || 0);
  const activeSlots = Number(slotCountRow?.cnt || 0);

  const adherenceDeficitPoints = Math.round(((100 - adherencePct) / 100) * 40);
  const missedCountPoints = Math.min(25, missed * 5);
  const consecutiveMissedPoints = Math.min(15, maxConsecutiveMissed * 5);
  const lateAndSkippedPoints = Math.min(10, late * 2 + skipped * 3);
  const regimenComplexityPoints = Math.min(10, Math.max(0, activeMeds - 1) * 2 + Math.max(0, activeSlots - 2));

  const score = Math.min(
    100,
    adherenceDeficitPoints + missedCountPoints + consecutiveMissedPoints + lateAndSkippedPoints + regimenComplexityPoints
  );

  const riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' = score <= 30 ? 'LOW' : score <= 60 ? 'MEDIUM' : 'HIGH';

  const reasons: string[] = [];
  if (missed > 0) reasons.push(`${missed} missed dose${missed === 1 ? '' : 's'} in the last 14 days`);
  if (maxConsecutiveMissed >= 2) reasons.push(`${maxConsecutiveMissed} consecutive missed doses observed`);
  if (late > 0) reasons.push(`${late} dose${late === 1 ? '' : 's'} taken past the on-time grace window`);
  if (skipped > 0) reasons.push(`${skipped} dose${skipped === 1 ? '' : 's'} skipped`);

  if (prevWeekEligible >= 2 && currWeekEligible >= 2) {
    const prevPct = Math.round((prevWeekTaken / prevWeekEligible) * 100);
    const currPct = Math.round((currWeekTaken / currWeekEligible) * 100);
    if (currPct <= prevPct - 10) {
      reasons.push(`Adherence declined from ${prevPct}% to ${currPct}% week-over-week`);
    }
  }
  if (reasons.length === 0) {
    reasons.push(`Consistent adherence (${adherencePct}%) across ${doses.length} tracked doses`);
  }

  const explanation = reasons.join('; ');
  const latest = await queryOne<{ id: number; score: number | null; risk_level: string; explanation: string }>(
    `SELECT id, score, risk_level, explanation FROM risk_assessments WHERE patient_id = ? ORDER BY calculated_timestamp DESC, id DESC LIMIT 1`,
    [patientId]
  );
  let id = latest?.id;
  if (!latest || Number(latest.score) !== score || latest.risk_level !== riskLevel || latest.explanation !== explanation) {
    const ins = await executeSql(
      `INSERT INTO risk_assessments (patient_id, score, risk_level, explanation, assessment_period, calculated_timestamp)
       VALUES (?, ?, ?, ?, 'LAST_14_DAYS', ?)`,
      [patientId, score, riskLevel, explanation, nowIso]
    );
    id = ins.insertId;
  }

  return {
    id: id!,
    patientId,
    score,
    riskLevel,
    reasons,
    explanation,
    assessmentPeriod: 'LAST_14_DAYS',
    calculatedTimestamp: nowIso,
    breakdown: {
      adherenceDeficitPoints,
      missedCountPoints,
      consecutiveMissedPoints,
      lateAndSkippedPoints,
      regimenComplexityPoints,
    },
  };
}

export async function getRiskHistory(patientId: number) {
  const rows = await queryAll<Record<string, unknown>>(
    `SELECT * FROM risk_assessments WHERE patient_id = ? ORDER BY calculated_timestamp DESC, id DESC LIMIT 15`,
    [patientId]
  );
  return rows.map((r) => ({
    id: r.id,
    patientId: r.patient_id,
    score: r.score !== null && r.score !== undefined ? Number(r.score) : null,
    riskLevel: r.risk_level,
    explanation: r.explanation,
    reasons: String(r.explanation || '').split('; ').filter(Boolean),
    assessmentPeriod: r.assessment_period,
    calculatedTimestamp: r.calculated_timestamp,
  }));
}

// ======================== RULE-BASED REMINDER RECOMMENDATION ENGINE ========================

export async function generateRecommendationsForPatient(patientId: number) {
  const patient = await queryOne<{ id: number; user_id: number; timezone: string; reminder_lead_minutes: number; preferred_reminder_channel: string }>(
    `SELECT id, user_id, timezone, reminder_lead_minutes, preferred_reminder_channel FROM patient_profiles WHERE id = ?`,
    [patientId]
  );
  if (!patient) return [];

  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
  const doses = await queryAll<{
    status: string;
    snooze_count: number;
    scheduled_time: string;
  }>(
    `SELECT dl.status, dl.snooze_count, ms.scheduled_time
     FROM dose_logs dl
     JOIN medication_schedules ms ON ms.id = dl.schedule_id
     WHERE dl.patient_id = ?
       AND dl.scheduled_timestamp >= ?
       AND dl.status IN ('TAKEN', 'LATE', 'MISSED', 'SKIPPED')`,
    [patientId, thirtyDaysAgo]
  );

  const recommendations: Array<{
    recommendationType: string;
    title: string;
    reason: string;
    suggestedAction: string;
    supportingMetric: string;
  }> = [];

  if (doses.length < 3) {
    return [];
  }

  const buckets = {
    morning: { total: 0, taken: 0, late: 0 },
    afternoon: { total: 0, taken: 0, late: 0 },
    evening: { total: 0, taken: 0, late: 0 },
  };
  let snoozedCount = 0;

  for (const d of doses) {
    const hour = Number(String(d.scheduled_time).split(':')[0] || 8);
    const b = hour >= 5 && hour < 12 ? buckets.morning : hour >= 12 && hour < 17 ? buckets.afternoon : buckets.evening;
    b.total++;
    if (d.status === 'TAKEN' || d.status === 'LATE') b.taken++;
    if (d.status === 'LATE') b.late++;
    if (Number(d.snooze_count || 0) > 0) snoozedCount++;
  }

  const morningPct = buckets.morning.total >= 2 ? Math.round((buckets.morning.taken / buckets.morning.total) * 100) : null;
  const eveningPct = buckets.evening.total >= 2 ? Math.round((buckets.evening.taken / buckets.evening.total) * 100) : null;

  if (eveningPct !== null && (eveningPct < 75 || (morningPct !== null && eveningPct + 15 <= morningPct))) {
    recommendations.push({
      recommendationType: 'EVENING_REMINDER_SUPPORT',
      title: 'Evening medication adherence is lower than target',
      reason:
        morningPct !== null
          ? `Evening adherence (${eveningPct}%) is lower than morning adherence (${morningPct}%).`
          : `Evening adherence is ${eveningPct}% across ${buckets.evening.total} scheduled evening doses.`,
      suggestedAction: 'Enable an earlier evening reminder or turn on caregiver notifications for evening doses.',
      supportingMetric: `Evening: ${eveningPct}%${morningPct !== null ? ` vs Morning: ${morningPct}%` : ''}`,
    });
  }

  const totalLate = buckets.morning.late + buckets.afternoon.late + buckets.evening.late;
  if (totalLate >= 2 && totalLate / doses.length >= 0.25) {
    recommendations.push({
      recommendationType: 'EARLIER_REMINDER_LEAD_TIME',
      title: 'Frequent late dose confirmations detected',
      reason: `${totalLate} of ${doses.length} recent doses were logged after the on-time window.`,
      suggestedAction: `Increase your reminder lead time in Settings (currently ${patient.reminder_lead_minutes} minutes before scheduled time).`,
      supportingMetric: `${totalLate}/${doses.length} doses late`,
    });
  }

  if (snoozedCount >= 2) {
    recommendations.push({
      recommendationType: 'CHANNEL_REVIEW',
      title: 'Reminders are frequently snoozed',
      reason: `${snoozedCount} recent doses required snooze actions before confirmation.`,
      suggestedAction:
        patient.preferred_reminder_channel === 'IN_APP'
          ? 'Consider enabling Email or SMS reminders in Settings for more timely prompts.'
          : 'Review reminder lead time in Settings so alerts arrive when you are available.',
      supportingMetric: `${snoozedCount} snoozed doses`,
    });
  }

  const activeCaregiverRow = await queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM caregiver_patients WHERE patient_id = ? AND status = 'ACTIVE'`,
    [patientId]
  );
  const totalMissed = doses.filter((d) => d.status === 'MISSED').length;
  if (totalMissed >= 2 && Number(activeCaregiverRow?.cnt || 0) === 0) {
    recommendations.push({
      recommendationType: 'CAREGIVER_SUPPORT',
      title: 'Consider linking a trusted caregiver',
      reason: `${totalMissed} missed doses were logged recently without an active caregiver linked.`,
      suggestedAction: 'Invite a trusted family member or caregiver from Caregiver Management to receive missed-dose alerts.',
      supportingMetric: `${totalMissed} missed doses · 0 linked caregivers`,
    });
  }

  // Persist fresh recommendations idempotently per day
  const now = new Date().toISOString();
  await executeSql(`DELETE FROM reminder_recommendations WHERE patient_id = ? AND dismissed = 0`, [patientId]);
  const saved = [];
  for (const rec of recommendations) {
    const ins = await executeSql(
      `INSERT INTO reminder_recommendations (patient_id, recommendation_type, title, reason, suggested_action, supporting_metric, dismissed, created_at)
       VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
      [patientId, rec.recommendationType, rec.title, rec.reason, rec.suggestedAction, rec.supportingMetric, now]
    );
    saved.push({ id: ins.insertId, patientId, ...rec, dismissed: false, createdAt: now });
  }
  return saved;
}

// ======================== REPORT GENERATION ========================

export async function generatePatientReport(
  patientId: number,
  options: { period: 'daily' | 'weekly' | 'monthly' | 'custom'; from?: string; to?: string }
) {
  const patient = await queryOne<Record<string, unknown>>(
    `SELECT pp.*, u.full_name, u.email, u.phone_number
     FROM patient_profiles pp JOIN users u ON u.id = pp.user_id
     WHERE pp.id = ?`,
    [patientId]
  );
  if (!patient) return null;

  const now = new Date();
  let startIso: string;
  let endIso: string = options.to ? new Date(`${options.to}T23:59:59.999Z`).toISOString() : now.toISOString();

  if (options.period === 'custom' && options.from) {
    startIso = new Date(`${options.from}T00:00:00.000Z`).toISOString();
  } else if (options.period === 'daily') {
    startIso = new Date(now.getTime() - 24 * 60 * 60 * 1000).toISOString();
  } else if (options.period === 'monthly') {
    startIso = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000).toISOString();
  } else {
    startIso = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000).toISOString();
  }

  const adherence = await computeAdherenceMetrics(patientId, options.period.toUpperCase(), startIso, endIso);
  const risk = await calculateAndSaveRiskAssessment(patientId);
  const alerts = await listAlertsForPatient(patientId);
  const inventory = await listInventoryForPatient(patientId);
  const medications = await queryAll<Record<string, unknown>>(
    `SELECT medication_name, generic_name, strength, dosage_form, active FROM medications WHERE patient_id = ?`,
    [patientId]
  );

  return {
    generatedAt: now.toISOString(),
    period: options.period.toUpperCase(),
    startIso,
    endIso,
    patient: {
      patientId: patient.id,
      fullName: patient.full_name,
      email: patient.email,
      phoneNumber: patient.phone_number,
      timezone: patient.timezone,
    },
    medications: medications.map((m) => ({
      medicationName: m.medication_name,
      genericName: m.generic_name ?? null,
      strength: m.strength,
      dosageForm: m.dosage_form,
      active: Boolean(m.active),
    })),
    adherence,
    riskAssessment: risk,
    alerts,
    inventory,
  };
}
