// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import http from 'node:http';
import { closeDatabase, initDatabase } from '../../server/db';
import { createApiRouter } from '../../server/routes';

let server: http.Server;
let baseUrl = '';

async function api(path: string, options: { method?: string; token?: string; body?: unknown } = {}) {
  const res = await fetch(`${baseUrl}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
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

describe('SmartMed Part 1 Backend API Integration', () => {
  let patientToken = '';
  let caregiverToken = '';
  let medicationId = 0;
  let patientId = 0;
  let linkId = 0;
  let firstDoseId = 0;
  let firstDoseOrigScheduled = '';

  it('GET /health reports UP and connected database', async () => {
    const res = await api('/health');
    expect(res.status).toBe(200);
    expect(res.data.status).toBe('UP');
    expect(res.data.database.connected).toBe(true);
  });

  it('rejects public ADMIN registration and registers PATIENT + CAREGIVER with BCrypt/JWT', async () => {
    const adminAttempt = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Bad Admin',
        email: 'badadmin@example.com',
        phoneNumber: '5550001111',
        password: 'Password123',
        confirmPassword: 'Password123',
        role: 'ADMIN',
      },
    });
    expect(adminAttempt.status).toBe(403);

    const patReg = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Elena Vance',
        email: 'elena@example.com',
        phoneNumber: '5551112222',
        password: 'Password123',
        confirmPassword: 'Password123',
        role: 'PATIENT',
        timezone: 'America/New_York',
      },
    });
    expect(patReg.status).toBe(201);
    expect(patReg.data.token).toBeTruthy();
    expect(patReg.data.user.role).toBe('PATIENT');
    patientToken = patReg.data.token;

    // Duplicate email rejected
    const dup = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Elena Clone',
        email: 'elena@example.com',
        phoneNumber: '5551112222',
        password: 'Password123',
        confirmPassword: 'Password123',
        role: 'PATIENT',
      },
    });
    expect(dup.status).toBe(409);

    const cgReg = await api('/auth/register', {
      method: 'POST',
      body: {
        fullName: 'Marcus Vance',
        email: 'marcus@example.com',
        phoneNumber: '5553334444',
        password: 'Password123',
        confirmPassword: 'Password123',
        role: 'CAREGIVER',
        relationship: 'Son',
      },
    });
    expect(cgReg.status).toBe(201);
    caregiverToken = cgReg.data.token;
  });

  it('logs in and rejects wrong password', async () => {
    const badLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: 'elena@example.com', password: 'WrongPassword' },
    });
    expect(badLogin.status).toBe(401);

    const okLogin = await api('/auth/login', {
      method: 'POST',
      body: { email: 'elena@example.com', password: 'Password123' },
    });
    expect(okLogin.status).toBe(200);
    expect(okLogin.data.token).toBeTruthy();

    const me = await api('/auth/me', { token: okLogin.data.token });
    expect(me.status).toBe(200);
    expect(me.data.patientProfile.timezone).toBe('America/New_York');
    patientId = me.data.patientProfile.patientId;
  });

  it('enforces role-based access and patient medication CRUD', async () => {
    const forbidden = await api('/medications', { token: caregiverToken });
    expect(forbidden.status).toBe(403);

    const createdMed = await api('/medications', {
      method: 'POST',
      token: patientToken,
      body: {
        medicationName: 'Metformin',
        genericName: 'Metformin HCl',
        strength: '500mg',
        dosageForm: 'Tablet',
        instructions: 'Take with meals',
      },
    });
    expect(createdMed.status).toBe(201);
    medicationId = createdMed.data.medicationId;

    const updatedMed = await api(`/medications/${medicationId}`, {
      method: 'PUT',
      token: patientToken,
      body: {
        medicationName: 'Metformin ER',
        genericName: 'Metformin HCl',
        strength: '500mg',
        dosageForm: 'Tablet',
        instructions: 'Take with dinner',
      },
    });
    expect(updatedMed.status).toBe(200);
    expect(updatedMed.data.medicationName).toBe('Metformin ER');
  });

  it('validates prescription rules and generates duplicate-free schedules', async () => {
    const today = new Date().toISOString().slice(0, 10);
    const badDates = await api('/prescriptions', {
      method: 'POST',
      token: patientToken,
      body: {
        medicationId,
        dosageAmount: 1,
        dosageUnit: 'tablet',
        frequency: 'TWICE_DAILY',
        startDate: '2026-12-20',
        endDate: '2026-12-01',
      },
    });
    expect(badDates.status).toBe(400);

    const badDosage = await api('/prescriptions', {
      method: 'POST',
      token: patientToken,
      body: {
        medicationId,
        dosageAmount: -1,
        dosageUnit: 'tablet',
        frequency: 'ONCE_DAILY',
        startDate: today,
      },
    });
    expect(badDosage.status).toBe(400);

    const rx = await api('/prescriptions', {
      method: 'POST',
      token: patientToken,
      body: {
        medicationId,
        dosageAmount: 1,
        dosageUnit: 'tablet',
        frequency: 'TWICE_DAILY',
        startDate: today,
        customTimes: ['08:00', '20:00'],
      },
    });
    expect(rx.status).toBe(201);
    expect(rx.data.schedules.length).toBe(2);
    expect(rx.data.generatedDoses).toBeGreaterThan(0);

    // Re-running schedule generation produces 0 duplicates
    const regen = await api('/schedules/generate', { method: 'POST', token: patientToken, body: {} });
    expect(regen.status).toBe(200);
    expect(regen.data.generatedCount).toBe(0);
  });

  it('tracks doses: snooze preserves original timestamp, taken prevents duplicates', async () => {
    const upcoming = await api('/doses/upcoming', { token: patientToken });
    expect(upcoming.status).toBe(200);
    expect(upcoming.data.length).toBeGreaterThan(0);

    firstDoseId = upcoming.data[0].doseId;
    firstDoseOrigScheduled = upcoming.data[0].scheduledTimestamp;

    const snoozed = await api(`/doses/${firstDoseId}/snooze`, {
      method: 'POST',
      token: patientToken,
      body: { minutes: 15 },
    });
    expect(snoozed.status).toBe(200);
    expect(snoozed.data.status).toBe('SNOOZED');
    expect(snoozed.data.scheduledTimestamp).toBe(firstDoseOrigScheduled);
    expect(snoozed.data.snoozeCount).toBe(1);

    const taken = await api(`/doses/${firstDoseId}/taken`, {
      method: 'POST',
      token: patientToken,
      body: { notes: 'Taken with water' },
    });
    expect(taken.status).toBe(200);
    expect(['TAKEN', 'LATE']).toContain(taken.data.status);

    // Duplicate confirmation rejected
    const dupConfirm = await api(`/doses/${firstDoseId}/taken`, {
      method: 'POST',
      token: patientToken,
      body: {},
    });
    expect(dupConfirm.status).toBe(409);
  });

  it('enforces caregiver invitation, active access, and revocation', async () => {
    // Unlinked caregiver blocked
    const unlinked = await api(`/caregivers/patients/${patientId}/overview`, { token: caregiverToken });
    expect(unlinked.status).toBe(403);

    // Patient invites caregiver
    const invite = await api('/caregivers/invitations', {
      method: 'POST',
      token: patientToken,
      body: { caregiverEmail: 'marcus@example.com', relationshipLabel: 'Son' },
    });
    expect(invite.status).toBe(201);
    linkId = invite.data.relationshipId;

    // Caregiver accepts
    const accept = await api(`/caregivers/invitations/${linkId}/accept`, {
      method: 'POST',
      token: caregiverToken,
    });
    expect(accept.status).toBe(200);
    expect(accept.data.status).toBe('ACTIVE');

    // Authorized overview succeeds
    const overview = await api(`/caregivers/patients/${patientId}/overview`, { token: caregiverToken });
    expect(overview.status).toBe(200);
    expect(overview.data.patient.fullName).toBe('Elena Vance');

    // Patient revokes access
    const revoke = await api(`/patients/me/caregivers/${linkId}/revoke`, {
      method: 'POST',
      token: patientToken,
    });
    expect(revoke.status).toBe(200);

    // Access immediately denied again
    const afterRevoke = await api(`/caregivers/patients/${patientId}/overview`, { token: caregiverToken });
    expect(afterRevoke.status).toBe(403);
  });

  it('revokes JWT on logout', async () => {
    const logoutRes = await api('/auth/logout', { method: 'POST', token: patientToken });
    expect(logoutRes.status).toBe(200);

    const afterLogout = await api('/auth/me', { token: patientToken });
    expect(afterLogout.status).toBe(401);
  });
});
