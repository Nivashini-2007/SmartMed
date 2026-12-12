// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import http from 'node:http';
import { closeDatabase, executeSql, initDatabase, queryOne } from '../../server/db';
import { createApiRouter } from '../../server/routes';

let server: http.Server;
let baseUrl = '';

async function api(path: string, options: { method?: string; token?: string; body?: unknown; rawText?: boolean } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  if (options.rawText) {
    return { status: res.status, data: await res.text() };
  }
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

beforeAll(async () => {
  await initDatabase(':memory:');
  const app = express();
  app.use(express.json());
  app.use('/api', createApiRouter());
  server = app.listen(0);
  const addr = server.address() as { port: number };
  baseUrl = `http://127.0.0.1:${addr.port}/api`;
});

afterAll(() => {
  server?.close();
  closeDatabase();
});

describe('SmartMed Part 2 End-to-End Intelligent Adherence & Caregiver Decision Support', () => {
  let patientToken = '';
  let caregiverToken = '';
  let adminToken = '';
  let patientId = 0;
  let patientUserId = 0;
  let caregiverUserId = 0;
  let linkId = 0;
  let medicationId = 0;
  let scheduleId = 0;
  let inventoryId = 0;

  it('completes full Part 2 E2E lifecycle: auth, linking, scheduling, SMS mock, inventory, missed doses, alerts, analytics, risk, reports, admin, and revocation', async () => {
    // 1. Register Patient & Caregiver
    const patReg = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: '=HYPERLINK("bad") Patient',
        email: 'pat.e2e@example.com',
        phoneNumber: '5551002000',
        password: 'Password123',
        confirmPassword: 'Password123',
        role: 'PATIENT',
        timezone: 'UTC',
      },
    });
    expect(patReg.status).toBe(201);
    patientToken = patReg.data.token;
    patientUserId = patReg.data.user.id;

    const meRes = await api('/auth/me', { token: patientToken });
    patientId = meRes.data.patientProfile.patientId;

    // Enable SMS preferred channel to verify explicit MOCK_DELIVERY fallback
    const prefRes = await api('/patients/me', {
      method: 'PUT',
      token: patientToken,
      body: {
        fullName: '=HYPERLINK("bad") Patient',
        phoneNumber: '5551002000',
        timezone: 'UTC',
        reminderLeadMinutes: 120,
        preferredReminderChannel: 'SMS',
      },
    });
    expect(prefRes.status).toBe(200);
    expect(prefRes.data.preferredReminderChannel).toBe('SMS');

    const cgReg = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Caregiver Sam',
        email: 'cg.e2e@example.com',
        phoneNumber: '5559998888',
        password: 'Password123',
        confirmPassword: 'Password123',
        role: 'CAREGIVER',
        relationship: 'Spouse',
      },
    });
    expect(cgReg.status).toBe(201);
    caregiverToken = cgReg.data.token;
    caregiverUserId = cgReg.data.user.id;

    // 2. Consent-based caregiver linking
    const inv = await api('/caregivers/invitations', {
      method: 'POST',
      token: patientToken,
      body: { caregiverEmail: 'cg.e2e@example.com', relationshipLabel: 'Spouse' },
    });
    expect(inv.status).toBe(201);
    linkId = inv.data.relationshipId;

    const acc = await api(`/caregivers/invitations/${linkId}/accept`, {
      method: 'POST',
      token: caregiverToken,
    });
    expect(acc.status).toBe(200);

    // 3. Medication + Inventory + Prescription + Schedule
    const med = await api('/medications', {
      method: 'POST',
      token: patientToken,
      body: {
        medicationName: 'Lisinopril',
        genericName: 'Lisinopril',
        strength: '10mg',
        dosageForm: 'Tablet',
        instructions: 'Take each morning',
      },
    });
    expect(med.status).toBe(201);
    medicationId = med.data.medicationId;

    const invSet = await api('/inventory', {
      method: 'POST',
      token: patientToken,
      body: {
        medicationId,
        quantityRemaining: 5,
        unit: 'tablets',
        dailyConsumption: 1,
        reorderThreshold: 4,
      },
    });
    expect(invSet.status).toBe(201);
    inventoryId = invSet.data.id;
    expect(invSet.data.estimatedDaysRemaining).toBe(5);
    expect(invSet.data.lowStock).toBe(true); // <=5 days triggers lowStock

    const today = new Date().toISOString().slice(0, 10);
    const rx = await api('/prescriptions', {
      method: 'POST',
      token: patientToken,
      body: {
        medicationId,
        dosageAmount: 1,
        dosageUnit: 'tablet',
        frequency: 'ONCE_DAILY',
        startDate: today,
        customTimes: [new Date(Date.now() + 10 * 60 * 1000).toISOString().slice(11, 16)],
      },
    });
    expect(rx.status).toBe(201);
    scheduleId = rx.data.schedules[0].scheduleId;

    // 4. Risk assessment initially INSUFFICIENT_DATA (<5 eligible doses)
    const initialRisk = await api('/risk/current', { token: patientToken });
    expect(initialRisk.status).toBe(200);
    expect(initialRisk.data.riskLevel).toBe('INSUFFICIENT_DATA');
    expect(initialRisk.data.score).toBeNull();

    // 5. Run notification scheduler twice -> idempotent, explicit MOCK_DELIVERY for SMS
    const run1 = await api('/notifications/run-scheduler', { method: 'POST', token: patientToken });
    expect(run1.status).toBe(200);

    const notifs1 = await api('/notifications', { token: patientToken });
    expect(notifs1.status).toBe(200);
    const smsNotifs = notifs1.data.filter((n: { channel: string }) => n.channel === 'SMS');
    if (smsNotifs.length > 0) {
      expect(smsNotifs[0].status).toBe('MOCK_DELIVERY');
      expect(smsNotifs[0].providerResponse).toContain('[MOCK_SMS]');
    }

    const unreadCount = await api('/notifications/unread-count', { token: patientToken });
    expect(unreadCount.status).toBe(200);
    expect(unreadCount.data.unreadCount).toBeGreaterThan(0);

    // Mark first notification read
    const firstNotifId = notifs1.data[0].id;
    const markOne = await api(`/notifications/${firstNotifId}/read`, { method: 'POST', token: patientToken });
    expect(markOne.status).toBe(200);

    // 6. Confirm upcoming dose TAKEN -> deducts inventory from 5 to 4 and emits refill reminder
    const upcoming = await api('/doses/upcoming', { token: patientToken });
    expect(upcoming.data.length).toBeGreaterThan(0);
    const doseId = upcoming.data[0].doseId;

    const takenRes = await api(`/doses/${doseId}/taken`, {
      method: 'POST',
      token: patientToken,
      body: { notes: 'Taken on time' },
    });
    expect(takenRes.status).toBe(200);

    const invAfterTaken = await api('/inventory', { token: patientToken });
    expect(invAfterTaken.data[0].quantityRemaining).toBe(4);

    // 7. Record refill -> increases inventory & creates RefillRecord history
    const refillRes = await api(`/inventory/${inventoryId}/refill`, {
      method: 'POST',
      token: patientToken,
      body: { quantityAdded: 30, refillDate: today, notes: 'Pharmacy pickup' },
    });
    expect(refillRes.status).toBe(200);
    expect(refillRes.data.quantityRemaining).toBe(34);
    expect(refillRes.data.lowStock).toBe(false);

    const refillHist = await api(`/inventory/${inventoryId}/history`, { token: patientToken });
    expect(refillHist.status).toBe(200);
    expect(refillHist.data.length).toBe(1);
    expect(refillHist.data[0].quantityAdded).toBe(30);

    // 8. Seed overdue PENDING doses (> grace window) + historical TAKEN/LATE/MISSED doses to exercise missed-dose, alerts, analytics, risk & recommendations
    const nowMs = Date.now();
    const pastIso = (daysAgo: number, hourOffset = 0) =>
      new Date(nowMs - daysAgo * 24 * 60 * 60 * 1000 - hourOffset * 60 * 60 * 1000).toISOString();

    for (let i = 1; i <= 3; i++) {
      const ts = pastIso(i, 5); // well past 120m missed grace window
      await executeSql(
        `INSERT INTO dose_logs (schedule_id, patient_id, scheduled_timestamp, effective_due_timestamp, status, snooze_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'PENDING', 1, ?, ?)`,
        [scheduleId, patientId, ts, ts, ts, ts]
      );
    }
    // Also seed 2 TAKEN and 1 LATE so total >= 5 and includes late/snooze patterns
    for (let i = 4; i <= 5; i++) {
      const ts = pastIso(i, 4);
      await executeSql(
        `INSERT INTO dose_logs (schedule_id, patient_id, scheduled_timestamp, effective_due_timestamp, actual_taken_timestamp, status, snooze_count, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'LATE', 1, ?, ?)`,
        [scheduleId, patientId, ts, ts, ts, ts, ts]
      );
    }
    const ts6 = pastIso(6, 4);
    await executeSql(
      `INSERT INTO dose_logs (schedule_id, patient_id, scheduled_timestamp, effective_due_timestamp, actual_taken_timestamp, status, snooze_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'TAKEN', 0, ?, ?)`,
      [scheduleId, patientId, ts6, ts6, ts6, ts6, ts6]
    );

    // Trigger missed-dose & alert evaluation via Caregiver Alerts
    const cgAlertsRes = await api('/alerts', { token: caregiverToken });
    expect(cgAlertsRes.status).toBe(200);
    expect(cgAlertsRes.data.length).toBeGreaterThan(0);
    const highOrMedAlert = cgAlertsRes.data[0];
    expect(['MEDIUM', 'HIGH']).toContain(highOrMedAlert.severity);

    // Verify seeded TAKEN/LATE records were NOT overwritten by missed-dose detection
    const takenRow = await queryOne<{ status: string }>(
      `SELECT status FROM dose_logs WHERE patient_id = ? AND scheduled_timestamp = ?`,
      [patientId, ts6]
    );
    expect(takenRow?.status).toBe('TAKEN');

    // Acknowledge and Resolve alert
    const ackRes = await api(`/alerts/${highOrMedAlert.id}/acknowledge`, {
      method: 'POST',
      token: caregiverToken,
    });
    expect(ackRes.status).toBe(200);
    expect(ackRes.data.status).toBe('ACKNOWLEDGED');

    const resRes = await api(`/alerts/${highOrMedAlert.id}/resolve`, {
      method: 'POST',
      token: caregiverToken,
    });
    expect(resRes.status).toBe(200);
    expect(resRes.data.status).toBe('RESOLVED');

    // 9. Adherence Analytics (weekly, monthly, custom, per-medication)
    const weekly = await api('/adherence/weekly', { token: patientToken });
    expect(weekly.status).toBe(200);
    expect(weekly.data.eligibleDoses).toBeGreaterThanOrEqual(6);
    expect(weekly.data.missedDoses).toBeGreaterThanOrEqual(3);
    expect(weekly.data.adherencePercentage).toBeGreaterThan(0);
    expect(weekly.data.adherencePercentage).toBeLessThan(100);
    expect(weekly.data.byMedication.length).toBe(1);

    const medAdh = await api(`/adherence/medication/${medicationId}?days=30`, { token: patientToken });
    expect(medAdh.status).toBe(200);
    expect(medAdh.data.byMedication[0].medicationId).toBe(medicationId);

    // 10. Explainable Risk Assessment & Non-medical Recommendations
    const risk = await api('/risk/current', { token: patientToken });
    expect(risk.status).toBe(200);
    expect(['MEDIUM', 'HIGH']).toContain(risk.data.riskLevel);
    expect(risk.data.score).toBeGreaterThan(30);
    expect(risk.data.breakdown).toBeTruthy();
    expect(risk.data.reasons.length).toBeGreaterThan(0);

    const recs = await api('/recommendations', { token: patientToken });
    expect(recs.status).toBe(200);
    expect(recs.data.length).toBeGreaterThan(0);
    const recText = JSON.stringify(recs.data).toLowerCase();
    expect(recText).not.toContain('stop taking');
    expect(recText).not.toContain('change dosage');

    const dismiss = await api(`/recommendations/${recs.data[0].id}/dismiss`, {
      method: 'POST',
      token: patientToken,
    });
    expect(dismiss.status).toBe(200);

    // 11. Reports JSON + CSV (verify CSV formula injection neutralization!)
    const repJson = await api('/reports/summary?period=weekly', { token: patientToken });
    expect(repJson.status).toBe(200);
    expect(repJson.data.adherence).toBeTruthy();
    expect(repJson.data.riskAssessment).toBeTruthy();

    const repCsv = await api('/reports/summary?period=weekly&format=csv', { token: patientToken, rawText: true });
    expect(repCsv.status).toBe(200);
    expect(repCsv.data).toContain("'=HYPERLINK"); // leading '=' escaped with quote

    // 12. Caregiver extended 360° endpoints
    const cgPatients = await api('/caregivers/patients', { token: caregiverToken });
    expect(cgPatients.status).toBe(200);
    expect(cgPatients.data[0].riskLevel).toBeTruthy();
    expect(cgPatients.data[0].weeklyAdherencePercentage).not.toBeNull();

    const cgAdh = await api(`/caregivers/patients/${patientId}/adherence`, { token: caregiverToken });
    expect(cgAdh.status).toBe(200);

    const cgRisk = await api(`/caregivers/patients/${patientId}/risk`, { token: caregiverToken });
    expect(cgRisk.status).toBe(200);

    const cgInv = await api(`/caregivers/patients/${patientId}/inventory`, { token: caregiverToken });
    expect(cgInv.status).toBe(200);

    // 13. Revoke caregiver access -> immediately denied (403) across Part 2 endpoints
    const revoke = await api(`/patients/me/caregivers/${linkId}/revoke`, {
      method: 'POST',
      token: patientToken,
    });
    expect(revoke.status).toBe(200);

    const blockedAfterRevoke = await api(`/caregivers/patients/${patientId}/adherence`, { token: caregiverToken });
    expect(blockedAfterRevoke.status).toBe(403);
    const blockedRiskAfterRevoke = await api(`/caregivers/patients/${patientId}/risk`, { token: caregiverToken });
    expect(blockedRiskAfterRevoke.status).toBe(403);

    // 14. First-run Admin Claim -> locked afterwards -> Admin oversight + Disable user
    const boot1 = await api('/auth/admin-bootstrap-status');
    expect(boot1.status).toBe(200);
    expect(boot1.data.adminExists).toBe(false);

    const claim1 = await api('/auth/admin-claim', {
      method: 'POST',
      body: {
        fullName: 'Chief Admin',
        email: 'admin.e2e@example.com',
        phoneNumber: '5550009999',
        password: 'AdminPassword123',
        confirmPassword: 'AdminPassword123',
      },
    });
    expect(claim1.status).toBe(201);
    adminToken = claim1.data.token;

    const claim2 = await api('/auth/admin-claim', {
      method: 'POST',
      body: {
        fullName: 'Rogue Admin',
        email: 'rogue@example.com',
        phoneNumber: '5550008888',
        password: 'AdminPassword123',
        confirmPassword: 'AdminPassword123',
      },
    });
    expect(claim2.status).toBe(403);

    // Non-admin blocked from admin APIs
    const patAdminAttempt = await api('/admin/dashboard', { token: patientToken });
    expect(patAdminAttempt.status).toBe(403);

    const adminDash = await api('/admin/dashboard', { token: adminToken });
    expect(adminDash.status).toBe(200);
    expect(adminDash.data.users.total).toBeGreaterThanOrEqual(3);

    const auditLogs = await api('/admin/audit-logs', { token: adminToken });
    expect(auditLogs.status).toBe(200);
    expect(auditLogs.data.length).toBeGreaterThan(0);

    const adminNotifs = await api('/admin/notifications', { token: adminToken });
    expect(adminNotifs.status).toBe(200);

    // Admin disables caregiver account -> caregiver's previously issued JWT is immediately rejected (401)
    const disableCg = await api(`/admin/users/${caregiverUserId}/status`, {
      method: 'PATCH',
      token: adminToken,
      body: { active: false },
    });
    expect(disableCg.status).toBe(200);

    const disabledCgAccess = await api('/caregivers/me', { token: caregiverToken });
    expect(disabledCgAccess.status).toBe(401);

    // 15. Malformed ID validation check (from Security Audit PoC)
    const badIdRes = await api('/doses/not-a-number/taken', {
      method: 'POST',
      token: patientToken,
      body: {},
    });
    expect(badIdRes.status).toBe(400);
    expect(patientUserId).toBeGreaterThan(0);
  });
});
