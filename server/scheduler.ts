import { queryAll } from './db';
import { generateUpcomingDosesForPatient } from './scheduling';
import { generateUpcomingRemindersForPatient } from './notifications';
import { evaluateMissedDosesAndAlertsForPatient } from './alerts';
import { checkRefillThresholdAndNotify } from './intelligence';

let schedulerRunning = false;

export async function runSchedulerForPatient(patientId: number) {
  const dosesGenerated = await generateUpcomingDosesForPatient(patientId);
  const remindersCreated = await generateUpcomingRemindersForPatient(patientId);
  const { newlyMarkedMissed, alertsCreated } = await evaluateMissedDosesAndAlertsForPatient(patientId);

  const lowInventories = await queryAll<{ id: number }>(
    `SELECT id FROM medication_inventory WHERE patient_id = ? AND quantity_remaining <= reorder_threshold`,
    [patientId]
  );
  for (const inv of lowInventories) {
    await checkRefillThresholdAndNotify(patientId, inv.id);
  }

  return { dosesGenerated, remindersCreated, newlyMarkedMissed, alertsCreated };
}

export async function runAllSchedulers() {
  if (schedulerRunning) {
    return { skipped: true, patientsProcessed: 0 };
  }
  schedulerRunning = true;
  try {
    const patients = await queryAll<{ id: number }>(
      `SELECT pp.id
       FROM patient_profiles pp
       JOIN users u ON u.id = pp.user_id
       WHERE u.active = 1`
    );

    let totalDoses = 0;
    let totalReminders = 0;
    let totalMissed = 0;
    let totalAlerts = 0;

    for (const p of patients) {
      const res = await runSchedulerForPatient(p.id);
      totalDoses += res.dosesGenerated;
      totalReminders += res.remindersCreated;
      totalMissed += res.newlyMarkedMissed;
      totalAlerts += res.alertsCreated;
    }

    return {
      skipped: false,
      patientsProcessed: patients.length,
      totalDoses,
      totalReminders,
      totalMissed,
      totalAlerts,
    };
  } finally {
    schedulerRunning = false;
  }
}
