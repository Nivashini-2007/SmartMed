import crypto from 'node:crypto';
import express, { type Request, type Response, type NextFunction } from 'express';
import { z } from 'zod';
import { checkDbHealth, executeSql, queryAll, queryOne, withTransaction } from './db';
import {
  authenticateJwt,
  hashPassword,
  requireRoles,
  revokeToken,
  signAuthToken,
  verifyPassword,
  type AuthenticatedRequest,
  type UserRole,
} from './auth';
import {
  evaluateMissedDosesForPatient,
  generateUpcomingDosesForPatient,
  getDefaultTimesForFrequency,
  getPatientLocalDayBoundsUtc,
  getSchedulingConfig,
  validateTimeZone,
  type FrequencyType,
} from './scheduling';
import { recordAuditLog, listAuditLogs } from './audit';
import {
  generateUpcomingRemindersForPatient,
  getUnreadNotificationCount,
  listNotificationsForUser,
  markAllNotificationsRead,
  markNotificationRead,
} from './notifications';
import {
  acknowledgeAlert,
  evaluateMissedDosesAndAlertsForPatient,
  listAlertsForCaregiver,
  listAlertsForPatient,
  resolveAlert,
} from './alerts';
import {
  computeAdherenceMetrics,
  getMedicationAdherence,
  getMonthlyAdherence,
  getTodayAdherence,
  getWeeklyAdherence,
} from './analytics';
import {
  calculateAndSaveRiskAssessment,
  checkRefillThresholdAndNotify,
  generatePatientReport,
  generateRecommendationsForPatient,
  getRefillHistory,
  getRiskHistory,
  listInventoryForPatient,
  recordRefill,
  upsertInventory,
} from './intelligence';
import { runAllSchedulers, runSchedulerForPatient } from './scheduler';

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function parsePositiveId(raw: string | undefined, label = 'ID'): number {
  const num = Number(raw);
  if (!raw || !/^\d+$/.test(raw) || !Number.isSafeInteger(num) || num <= 0) {
    throw new HttpError(400, `Invalid ${label}`);
  }
  return num;
}

const asyncHandler =
  (fn: (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req as AuthenticatedRequest, res, next)).catch(next);
  };

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required').max(150),
    email: z.string().trim().email('Valid email is required').max(180),
    phoneNumber: z.string().trim().min(7, 'Valid phone number is required').max(32),
    password: z.string().min(8, 'Password must be at least 8 characters').max(100),
    confirmPassword: z.string().min(8, 'Confirm password is required').max(100),
    role: z.enum(['PATIENT', 'CAREGIVER']),
    timezone: z.string().trim().optional(),
    relationship: z.string().trim().max(80).optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required'),
});

const patientUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(150),
  phoneNumber: z.string().trim().min(7).max(32),
  dateOfBirth: z.string().trim().nullable().optional(),
  emergencyContactName: z.string().trim().max(150).nullable().optional(),
  emergencyContactPhone: z.string().trim().max(32).nullable().optional(),
  timezone: z.string().trim().min(1).max(64),
  reminderLeadMinutes: z.number().int().min(0).max(120).optional(),
  preferredReminderChannel: z.enum(['IN_APP', 'EMAIL', 'SMS']).optional(),
});

const caregiverUpdateSchema = z.object({
  fullName: z.string().trim().min(2).max(150),
  phoneNumber: z.string().trim().min(7).max(32),
  relationship: z.string().trim().min(2).max(80),
  notes: z.string().trim().max(500).nullable().optional(),
});

const invitationCreateSchema = z.object({
  caregiverEmail: z.string().trim().email('Valid caregiver email is required'),
  relationshipLabel: z.string().trim().max(80).optional(),
});

const medicationSchema = z.object({
  medicationName: z.string().trim().min(2, 'Medication name is required').max(150),
  genericName: z.string().trim().max(150).nullable().optional(),
  strength: z.string().trim().min(1, 'Strength is required').max(64),
  dosageForm: z.string().trim().min(1, 'Dosage form is required').max(64),
  instructions: z.string().trim().max(1000).nullable().optional(),
});

const timeRegex = /^([01]\d|2[0-3]):([0-5]\d)$/;
const dateRegex = /^\d{4}-\d{2}-\d{2}$/;

const prescriptionSchema = z
  .object({
    medicationId: z.number().int().positive('Medication is required'),
    dosageAmount: z.number().positive('Dosage amount must be positive'),
    dosageUnit: z.string().trim().min(1, 'Dosage unit is required').max(40),
    frequency: z.enum(['ONCE_DAILY', 'TWICE_DAILY', 'THREE_TIMES_DAILY', 'CUSTOM']),
    startDate: z.string().regex(dateRegex, 'Start date must be YYYY-MM-DD'),
    endDate: z.string().regex(dateRegex, 'End date must be YYYY-MM-DD').nullable().optional(),
    instructions: z.string().trim().max(1000).nullable().optional(),
    customTimes: z.array(z.string().regex(timeRegex, 'Times must use HH:mm format')).optional(),
    daysOfWeek: z.array(z.enum(['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'])).min(1).optional(),
  })
  .refine((d) => !d.endDate || d.endDate >= d.startDate, {
    message: 'End date must be on or after start date',
    path: ['endDate'],
  });

const doseActionSchema = z.object({
  notes: z.string().trim().max(500).nullable().optional(),
});

const snoozeSchema = z.object({
  minutes: z.number().int().min(5).max(60).default(15),
  notes: z.string().trim().max(500).nullable().optional(),
});

const adminClaimSchema = z
  .object({
    fullName: z.string().trim().min(2, 'Full name is required').max(150),
    email: z.string().trim().email('Valid email is required').max(180),
    phoneNumber: z.string().trim().min(7, 'Valid phone number is required').max(32),
    password: z.string().min(8, 'Password must be at least 8 characters').max(100),
    confirmPassword: z.string().min(8, 'Confirm password is required').max(100),
    passcode: z.string().trim().optional(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });

const inventoryUpsertSchema = z.object({
  medicationId: z.number().int().positive(),
  quantityRemaining: z.number().min(0, 'Quantity cannot be negative').max(100000),
  unit: z.string().trim().min(1).max(40),
  dailyConsumption: z.number().min(0).max(1000),
  reorderThreshold: z.number().min(0).max(10000),
});

const inventoryUpdateSchema = z.object({
  quantityRemaining: z.number().min(0).max(100000),
  unit: z.string().trim().min(1).max(40),
  dailyConsumption: z.number().min(0).max(1000),
  reorderThreshold: z.number().min(0).max(10000),
});

const refillSchema = z.object({
  quantityAdded: z.number().positive('Refill quantity must be positive').max(100000),
  refillDate: z.string().regex(dateRegex, 'Refill date must use YYYY-MM-DD'),
  notes: z.string().trim().max(400).nullable().optional(),
});

const userStatusSchema = z.object({
  active: z.boolean(),
});

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function buildReportCsv(report: NonNullable<Awaited<ReturnType<typeof generatePatientReport>>>): string {
  const lines: string[] = [];
  lines.push(['Section', 'Field', 'Value', 'Details'].map(escapeCsvCell).join(','));
  lines.push(['Patient', 'Full Name', report.patient.fullName, report.patient.timezone].map(escapeCsvCell).join(','));
  lines.push(['Report', 'Period', report.period, `${report.startIso} to ${report.endIso}`].map(escapeCsvCell).join(','));
  lines.push(
    [
      'Adherence',
      'Adherence Percentage',
      report.adherence.adherencePercentage !== null ? `${report.adherence.adherencePercentage}%` : 'N/A',
      `Taken=${report.adherence.takenDoses}; Eligible=${report.adherence.eligibleDoses}; Late=${report.adherence.lateDoses}; Missed=${report.adherence.missedDoses}; Skipped=${report.adherence.skippedDoses}`,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  lines.push(
    [
      'Risk Assessment',
      report.riskAssessment.riskLevel,
      report.riskAssessment.score !== null ? String(report.riskAssessment.score) : 'N/A',
      report.riskAssessment.explanation,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  for (const m of report.adherence.byMedication) {
    lines.push(
      [
        'Medication Adherence',
        `${m.medicationName} ${m.strength}`,
        m.adherencePercentage !== null ? `${m.adherencePercentage}%` : 'N/A',
        `Taken=${m.takenDoses}; Eligible=${m.eligibleDoses}; Missed=${m.missedDoses}`,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  for (const inv of report.inventory) {
    lines.push(
      [
        'Inventory',
        `${inv.medicationName} ${inv.strength}`,
        `${inv.quantityRemaining} ${inv.unit}`,
        `Days Remaining=${inv.estimatedDaysRemaining ?? 'N/A'}; Low Stock=${inv.lowStock ? 'YES' : 'NO'}`,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }
  for (const al of report.alerts) {
    lines.push(
      ['Alert', `${al.severity} (${al.status})`, String(al.alertType), String(al.message)].map(escapeCsvCell).join(',')
    );
  }
  return lines.join('\n');
}

async function getPatientProfileForUser(userId: number) {
  const profile = await queryOne<{
    id: number;
    user_id: number;
    date_of_birth: string | null;
    emergency_contact_name: string | null;
    emergency_contact_phone: string | null;
    timezone: string;
    reminder_lead_minutes: number;
    preferred_reminder_channel: string;
    created_at: string;
    updated_at: string;
  }>(`SELECT * FROM patient_profiles WHERE user_id = ?`, [userId]);
  if (!profile) throw new HttpError(404, 'Patient profile not found');
  return profile;
}

async function getCaregiverProfileForUser(userId: number) {
  const profile = await queryOne<{
    id: number;
    user_id: number;
    relationship: string;
    notes: string | null;
    created_at: string;
    updated_at: string;
  }>(`SELECT * FROM caregiver_profiles WHERE user_id = ?`, [userId]);
  if (!profile) throw new HttpError(404, 'Caregiver profile not found');
  return profile;
}

async function ensureActiveCaregiverLink(caregiverProfileId: number, patientId: number) {
  const link = await queryOne<{ id: number; status: string }>(
    `SELECT id, status FROM caregiver_patients WHERE caregiver_id = ? AND patient_id = ? AND status = 'ACTIVE'`,
    [caregiverProfileId, patientId]
  );
  if (!link) {
    throw new HttpError(403, 'You are not authorized to access this patient record');
  }
  return link;
}

function mapPatientDto(user: Record<string, unknown>, profile: Record<string, unknown>) {
  return {
    patientId: profile.id,
    userId: user.id,
    fullName: user.full_name,
    email: user.email,
    phoneNumber: user.phone_number,
    dateOfBirth: profile.date_of_birth ?? null,
    emergencyContactName: profile.emergency_contact_name ?? null,
    emergencyContactPhone: profile.emergency_contact_phone ?? null,
    timezone: profile.timezone || 'UTC',
    reminderLeadMinutes: Number(profile.reminder_lead_minutes ?? 15),
    preferredReminderChannel: profile.preferred_reminder_channel || 'IN_APP',
    createdAt: profile.created_at,
    updatedAt: profile.updated_at,
  };
}

function mapDoseRow(row: Record<string, unknown>) {
  return {
    doseId: row.id,
    scheduleId: row.schedule_id,
    patientId: row.patient_id,
    prescriptionId: row.prescription_id,
    medicationId: row.medication_id,
    medicationName: row.medication_name,
    genericName: row.generic_name ?? null,
    strength: row.strength,
    dosageForm: row.dosage_form,
    dosageAmount: Number(row.dosage_amount),
    dosageUnit: row.dosage_unit,
    frequency: row.frequency,
    scheduledTime: row.scheduled_time,
    timezone: row.timezone,
    instructions: row.prescription_instructions || row.medication_instructions || null,
    scheduledTimestamp: row.scheduled_timestamp,
    effectiveDueTimestamp: row.effective_due_timestamp,
    actualTakenTimestamp: row.actual_taken_timestamp ?? null,
    status: row.status,
    notes: row.notes ?? null,
    snoozeCount: Number(row.snooze_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const DOSE_SELECT_SQL = `
  SELECT dl.*,
         ms.scheduled_time,
         ms.timezone,
         p.id AS prescription_id,
         p.dosage_amount,
         p.dosage_unit,
         p.frequency,
         p.instructions AS prescription_instructions,
         m.id AS medication_id,
         m.medication_name,
         m.generic_name,
         m.strength,
         m.dosage_form,
         m.instructions AS medication_instructions
  FROM dose_logs dl
  JOIN medication_schedules ms ON ms.id = dl.schedule_id
  JOIN prescriptions p ON p.id = ms.prescription_id
  JOIN medications m ON m.id = p.medication_id
`;

export function createApiRouter() {
  const router = express.Router();

  // Health check
  router.get(
    '/health',
    asyncHandler(async (_req, res) => {
      const db = await checkDbHealth();
      res.status(db.connected ? 200 : 503).json({
        status: db.connected ? 'UP' : 'DOWN',
        service: 'smartmed',
        version: '2.0.0',
        database: db,
        timestamp: new Date().toISOString(),
      });
    })
  );

  // ======================== AUTH ========================
  router.post(
    '/auth/register',
    asyncHandler(async (req, res) => {
      const rawRole = String(req.body?.role || '').toUpperCase();
      if (rawRole === 'ADMIN') {
        throw new HttpError(403, 'Public admin registration is disabled');
      }

      const parsed = registerSchema.parse(req.body);
      const email = parsed.email.toLowerCase();

      const existing = await queryOne<{ id: number }>(`SELECT id FROM users WHERE email = ?`, [email]);
      if (existing) {
        throw new HttpError(409, 'An account with this email already exists');
      }

      const passwordHash = await hashPassword(parsed.password);
      const tz = validateTimeZone(parsed.timezone || 'UTC');
      const now = new Date().toISOString();

      const created = await withTransaction(async () => {
        const userRes = await executeSql(
          `INSERT INTO users (full_name, email, phone_number, password_hash, role, active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
          [parsed.fullName, email, parsed.phoneNumber, passwordHash, parsed.role, now, now]
        );
        const userId = userRes.insertId;

        if (parsed.role === 'PATIENT') {
          await executeSql(
            `INSERT INTO patient_profiles (user_id, timezone, reminder_lead_minutes, preferred_reminder_channel, created_at, updated_at)
             VALUES (?, ?, 15, 'IN_APP', ?, ?)`,
            [userId, tz, now, now]
          );
        } else {
          await executeSql(
            `INSERT INTO caregiver_profiles (user_id, relationship, created_at, updated_at)
             VALUES (?, ?, ?, ?)`,
            [userId, parsed.relationship?.trim() || 'Family Caregiver', now, now]
          );
        }

        return { id: userId, fullName: parsed.fullName, email, phoneNumber: parsed.phoneNumber, role: parsed.role as UserRole };
      });

      const { token } = signAuthToken(created);
      await recordAuditLog({
        userId: created.id,
        action: 'USER_REGISTERED',
        entityType: 'USER',
        entityId: created.id,
        metadata: { role: created.role },
      });
      res.status(201).json({
        token,
        user: created,
      });
    })
  );

  router.get(
    '/auth/admin-bootstrap-status',
    asyncHandler(async (_req, res) => {
      const row = await queryOne<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'ADMIN'`);
      res.json({
        adminExists: Number(row?.cnt || 0) > 0,
        passcodeRequired: Boolean(process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim()),
      });
    })
  );

  router.post(
    '/auth/admin-claim',
    asyncHandler(async (req, res) => {
      const parsed = adminClaimSchema.parse(req.body);
      const requiredPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
      if (requiredPasscode) {
        const provided = parsed.passcode || '';
        const a = Buffer.from(provided, 'utf8');
        const b = Buffer.from(requiredPasscode, 'utf8');
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          throw new HttpError(403, 'Invalid admin setup passcode');
        }
      }

      const email = parsed.email.toLowerCase();
      const passwordHash = await hashPassword(parsed.password);
      const now = new Date().toISOString();

      const user = await withTransaction(async () => {
        const existingAdmin = await queryOne<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'ADMIN'`);
        if (Number(existingAdmin?.cnt || 0) > 0) {
          throw new HttpError(403, 'Admin account has already been initialized; public admin registration is disabled');
        }
        const dup = await queryOne<{ id: number }>(`SELECT id FROM users WHERE email = ?`, [email]);
        if (dup) {
          throw new HttpError(409, 'An account with this email already exists');
        }

        const ins = await executeSql(
          `INSERT INTO users (full_name, email, phone_number, password_hash, role, active, created_at, updated_at)
           VALUES (?, ?, ?, ?, 'ADMIN', 1, ?, ?)`,
          [parsed.fullName, email, parsed.phoneNumber, passwordHash, now, now]
        );

        return {
          id: ins.insertId,
          fullName: parsed.fullName,
          email,
          phoneNumber: parsed.phoneNumber,
          role: 'ADMIN' as UserRole,
        };
      });

      const { token } = signAuthToken(user);
      await recordAuditLog({
        userId: user.id,
        action: 'ADMIN_CLAIMED',
        entityType: 'USER',
        entityId: user.id,
        metadata: { email: user.email },
      });

      res.status(201).json({ token, user });
    })
  );

  router.post(
    '/auth/login',
    asyncHandler(async (req, res) => {
      const parsed = loginSchema.parse(req.body);
      const email = parsed.email.toLowerCase();

      const userRow = await queryOne<{
        id: number;
        full_name: string;
        email: string;
        phone_number: string;
        password_hash: string;
        role: UserRole;
        active: number;
      }>(`SELECT * FROM users WHERE email = ?`, [email]);

      if (!userRow || !(await verifyPassword(parsed.password, userRow.password_hash))) {
        throw new HttpError(401, 'Invalid email or password');
      }
      if (!userRow.active) {
        throw new HttpError(403, 'Account is deactivated');
      }

      const { token } = signAuthToken({ id: userRow.id, email: userRow.email, role: userRow.role });
      await recordAuditLog({
        userId: userRow.id,
        action: 'USER_LOGIN',
        entityType: 'USER',
        entityId: userRow.id,
        metadata: { role: userRow.role },
      });
      res.json({
        token,
        user: {
          id: userRow.id,
          fullName: userRow.full_name,
          email: userRow.email,
          phoneNumber: userRow.phone_number,
          role: userRow.role,
        },
      });
    })
  );

  router.get(
    '/auth/me',
    authenticateJwt,
    asyncHandler(async (req, res) => {
      const user = await queryOne<{
        id: number;
        full_name: string;
        email: string;
        phone_number: string;
        role: UserRole;
      }>(`SELECT id, full_name, email, phone_number, role FROM users WHERE id = ?`, [req.user!.id]);
      if (!user) throw new HttpError(404, 'User not found');

      let patientProfile: Record<string, unknown> | null = null;
      let caregiverProfile: Record<string, unknown> | null = null;
      if (user.role === 'PATIENT') {
        const p = await getPatientProfileForUser(user.id);
        patientProfile = mapPatientDto(user, p);
      } else if (user.role === 'CAREGIVER') {
        const c = await getCaregiverProfileForUser(user.id);
        caregiverProfile = {
          caregiverId: c.id,
          userId: c.user_id,
          relationship: c.relationship,
          notes: c.notes,
          createdAt: c.created_at,
          updatedAt: c.updated_at,
        };
      }

      res.json({
        id: user.id,
        fullName: user.full_name,
        email: user.email,
        phoneNumber: user.phone_number,
        role: user.role,
        patientProfile,
        caregiverProfile,
      });
    })
  );

  router.post(
    '/auth/logout',
    authenticateJwt,
    asyncHandler(async (req, res) => {
      await revokeToken(req.user!.jti, new Date(req.user!.exp * 1000).toISOString());
      res.json({ message: 'Logged out successfully' });
    })
  );

  // ======================== PATIENT PROFILE & DASHBOARD ========================
  router.get(
    '/patients/me',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const user = await queryOne<Record<string, unknown>>(`SELECT id, full_name, email, phone_number FROM users WHERE id = ?`, [
        req.user!.id,
      ]);
      const profile = await getPatientProfileForUser(req.user!.id);
      res.json(mapPatientDto(user!, profile));
    })
  );

  router.put(
    '/patients/me',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const parsed = patientUpdateSchema.parse(req.body);
      const tz = validateTimeZone(parsed.timezone);
      const now = new Date().toISOString();
      const profile = await getPatientProfileForUser(req.user!.id);

      await withTransaction(async () => {
        await executeSql(`UPDATE users SET full_name = ?, phone_number = ?, updated_at = ? WHERE id = ?`, [
          parsed.fullName,
          parsed.phoneNumber,
          now,
          req.user!.id,
        ]);
        await executeSql(
          `UPDATE patient_profiles
           SET date_of_birth = ?, emergency_contact_name = ?, emergency_contact_phone = ?, timezone = ?,
               reminder_lead_minutes = ?, preferred_reminder_channel = ?, updated_at = ?
           WHERE id = ?`,
          [
            parsed.dateOfBirth || null,
            parsed.emergencyContactName || null,
            parsed.emergencyContactPhone || null,
            tz,
            parsed.reminderLeadMinutes ?? profile.reminder_lead_minutes ?? 15,
            parsed.preferredReminderChannel ?? profile.preferred_reminder_channel ?? 'IN_APP',
            now,
            profile.id,
          ]
        );
      });

      const updatedUser = await queryOne<Record<string, unknown>>(`SELECT id, full_name, email, phone_number FROM users WHERE id = ?`, [
        req.user!.id,
      ]);
      const updatedProfile = await getPatientProfileForUser(req.user!.id);
      res.json(mapPatientDto(updatedUser!, updatedProfile));
    })
  );

  router.get(
    '/patients/me/dashboard',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const user = await queryOne<{ id: number; full_name: string }>(`SELECT id, full_name FROM users WHERE id = ?`, [req.user!.id]);
      const profile = await getPatientProfileForUser(req.user!.id);
      await generateUpcomingDosesForPatient(profile.id);
      await generateUpcomingRemindersForPatient(profile.id);
      await evaluateMissedDosesAndAlertsForPatient(profile.id);

      const { startIso, endIso, localDate } = getPatientLocalDayBoundsUtc(profile.timezone);
      const todayRows = await queryAll<Record<string, unknown>>(
        `${DOSE_SELECT_SQL}
         WHERE dl.patient_id = ?
           AND dl.scheduled_timestamp >= ?
           AND dl.scheduled_timestamp < ?
         ORDER BY dl.scheduled_timestamp ASC`,
        [profile.id, startIso, endIso]
      );

      const nowIso = new Date().toISOString();
      const upcomingRows = await queryAll<Record<string, unknown>>(
        `${DOSE_SELECT_SQL}
         WHERE dl.patient_id = ?
           AND dl.status IN ('PENDING', 'SNOOZED')
           AND dl.effective_due_timestamp >= ?
         ORDER BY dl.effective_due_timestamp ASC
         LIMIT 8`,
        [profile.id, nowIso]
      );

      const historyRows = await queryAll<Record<string, unknown>>(
        `${DOSE_SELECT_SQL}
         WHERE dl.patient_id = ?
           AND dl.status IN ('TAKEN', 'LATE', 'SKIPPED', 'MISSED')
         ORDER BY COALESCE(dl.actual_taken_timestamp, dl.scheduled_timestamp) DESC
         LIMIT 10`,
        [profile.id]
      );

      const todayDoses = todayRows.map(mapDoseRow);
      const upcomingDoses = upcomingRows.map(mapDoseRow);
      const recentHistory = historyRows.map(mapDoseRow);

      const totalScheduled = todayDoses.length;
      const takenCount = todayDoses.filter((d) => d.status === 'TAKEN' || d.status === 'LATE').length;
      const pendingCount = todayDoses.filter((d) => d.status === 'PENDING' || d.status === 'SNOOZED').length;
      const missedCount = todayDoses.filter((d) => d.status === 'MISSED').length;
      const skippedCount = todayDoses.filter((d) => d.status === 'SKIPPED').length;

      res.json({
        patientName: user?.full_name || 'Patient',
        timezone: profile.timezone,
        localDate,
        summary: {
          totalScheduled,
          takenCount,
          pendingCount,
          missedCount,
          skippedCount,
        },
        nextUpcomingDose: upcomingDoses.length > 0 ? upcomingDoses[0] : null,
        todayDoses,
        upcomingSchedule: upcomingDoses,
        recentHistory,
      });
    })
  );

  // ======================== CAREGIVER PROFILE & LINKING ========================
  router.get(
    '/caregivers/me',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const user = await queryOne<Record<string, unknown>>(`SELECT id, full_name, email, phone_number FROM users WHERE id = ?`, [
        req.user!.id,
      ]);
      const profile = await getCaregiverProfileForUser(req.user!.id);
      res.json({
        caregiverId: profile.id,
        userId: user!.id,
        fullName: user!.full_name,
        email: user!.email,
        phoneNumber: user!.phone_number,
        relationship: profile.relationship,
        notes: profile.notes,
        createdAt: profile.created_at,
        updatedAt: profile.updated_at,
      });
    })
  );

  router.put(
    '/caregivers/me',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const parsed = caregiverUpdateSchema.parse(req.body);
      const profile = await getCaregiverProfileForUser(req.user!.id);
      const now = new Date().toISOString();

      await withTransaction(async () => {
        await executeSql(`UPDATE users SET full_name = ?, phone_number = ?, updated_at = ? WHERE id = ?`, [
          parsed.fullName,
          parsed.phoneNumber,
          now,
          req.user!.id,
        ]);
        await executeSql(`UPDATE caregiver_profiles SET relationship = ?, notes = ?, updated_at = ? WHERE id = ?`, [
          parsed.relationship,
          parsed.notes || null,
          now,
          profile.id,
        ]);
      });

      const user = await queryOne<Record<string, unknown>>(`SELECT id, full_name, email, phone_number FROM users WHERE id = ?`, [
        req.user!.id,
      ]);
      const updated = await getCaregiverProfileForUser(req.user!.id);
      res.json({
        caregiverId: updated.id,
        userId: user!.id,
        fullName: user!.full_name,
        email: user!.email,
        phoneNumber: user!.phone_number,
        relationship: updated.relationship,
        notes: updated.notes,
        createdAt: updated.created_at,
        updatedAt: updated.updated_at,
      });
    })
  );

  // Patient invites caregiver
  router.post(
    '/caregivers/invitations',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const parsed = invitationCreateSchema.parse(req.body);
      const patient = await getPatientProfileForUser(req.user!.id);

      const caregiverUser = await queryOne<{ id: number; full_name: string; email: string; role: string }>(
        `SELECT id, full_name, email, role FROM users WHERE email = ?`,
        [parsed.caregiverEmail.toLowerCase()]
      );
      if (!caregiverUser || caregiverUser.role !== 'CAREGIVER') {
        throw new HttpError(404, 'No registered caregiver account found for that email address');
      }
      const caregiver = await getCaregiverProfileForUser(caregiverUser.id);

      const existing = await queryOne<{ id: number; status: string }>(
        `SELECT id, status FROM caregiver_patients WHERE patient_id = ? AND caregiver_id = ?`,
        [patient.id, caregiver.id]
      );

      const now = new Date().toISOString();
      let linkId: number;
      if (existing) {
        if (existing.status === 'ACTIVE') {
          throw new HttpError(409, 'This caregiver is already actively linked');
        }
        await executeSql(
          `UPDATE caregiver_patients SET status = 'PENDING', relationship_label = ?, invited_by_user_id = ?, responded_at = NULL, updated_at = ? WHERE id = ?`,
          [parsed.relationshipLabel || caregiver.relationship, req.user!.id, now, existing.id]
        );
        linkId = existing.id;
      } else {
        const ins = await executeSql(
          `INSERT INTO caregiver_patients (patient_id, caregiver_id, relationship_label, status, invited_by_user_id, created_at, updated_at)
           VALUES (?, ?, ?, 'PENDING', ?, ?, ?)`,
          [patient.id, caregiver.id, parsed.relationshipLabel || caregiver.relationship, req.user!.id, now, now]
        );
        linkId = ins.insertId;
      }

      await recordAuditLog({
        userId: req.user!.id,
        action: 'CAREGIVER_INVITED',
        entityType: 'CAREGIVER_LINK',
        entityId: linkId,
        metadata: { patientId: patient.id, caregiverId: caregiver.id },
      });

      res.status(201).json({
        relationshipId: linkId,
        patientId: patient.id,
        caregiverId: caregiver.id,
        caregiverName: caregiverUser.full_name,
        caregiverEmail: caregiverUser.email,
        relationshipLabel: parsed.relationshipLabel || caregiver.relationship,
        status: 'PENDING',
        createdAt: now,
      });
    })
  );

  router.get(
    '/patients/me/caregivers',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const rows = await queryAll<Record<string, unknown>>(
        `SELECT cp.id AS relationship_id, cp.patient_id, cp.caregiver_id, cp.relationship_label, cp.status, cp.created_at, cp.responded_at,
                u.full_name AS caregiver_name, u.email AS caregiver_email, u.phone_number AS caregiver_phone
         FROM caregiver_patients cp
         JOIN caregiver_profiles c ON c.id = cp.caregiver_id
         JOIN users u ON u.id = c.user_id
         WHERE cp.patient_id = ?
         ORDER BY cp.created_at DESC`,
        [patient.id]
      );
      res.json(
        rows.map((r) => ({
          relationshipId: r.relationship_id,
          patientId: r.patient_id,
          caregiverId: r.caregiver_id,
          caregiverName: r.caregiver_name,
          caregiverEmail: r.caregiver_email,
          caregiverPhone: r.caregiver_phone,
          relationshipLabel: r.relationship_label,
          status: r.status,
          respondedAt: r.responded_at ?? null,
          createdAt: r.created_at,
        }))
      );
    })
  );

  router.post(
    '/patients/me/caregivers/:linkId/revoke',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const linkId = parsePositiveId(req.params.linkId, 'caregiver link ID');
      const existing = await queryOne<{ id: number }>(
        `SELECT id FROM caregiver_patients WHERE id = ? AND patient_id = ?`,
        [linkId, patient.id]
      );
      if (!existing) throw new HttpError(404, 'Caregiver link not found');

      const now = new Date().toISOString();
      await executeSql(`UPDATE caregiver_patients SET status = 'REVOKED', responded_at = ?, updated_at = ? WHERE id = ?`, [
        now,
        now,
        linkId,
      ]);
      await recordAuditLog({
        userId: req.user!.id,
        action: 'CAREGIVER_LINK_REVOKED',
        entityType: 'CAREGIVER_LINK',
        entityId: linkId,
      });
      res.json({ relationshipId: linkId, status: 'REVOKED' });
    })
  );

  // Caregiver lists invitations
  router.get(
    '/caregivers/invitations',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const rows = await queryAll<Record<string, unknown>>(
        `SELECT cp.id AS relationship_id, cp.patient_id, cp.caregiver_id, cp.relationship_label, cp.status, cp.created_at,
                u.full_name AS patient_name, u.email AS patient_email, u.phone_number AS patient_phone, pp.timezone
         FROM caregiver_patients cp
         JOIN patient_profiles pp ON pp.id = cp.patient_id
         JOIN users u ON u.id = pp.user_id
         WHERE cp.caregiver_id = ? AND cp.status = 'PENDING'
         ORDER BY cp.created_at DESC`,
        [caregiver.id]
      );
      res.json(
        rows.map((r) => ({
          relationshipId: r.relationship_id,
          patientId: r.patient_id,
          patientName: r.patient_name,
          patientEmail: r.patient_email,
          patientPhone: r.patient_phone,
          timezone: r.timezone,
          relationshipLabel: r.relationship_label,
          status: r.status,
          createdAt: r.created_at,
        }))
      );
    })
  );

  router.post(
    '/caregivers/invitations/:linkId/accept',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const linkId = parsePositiveId(req.params.linkId, 'caregiver link ID');
      const link = await queryOne<{ id: number; status: string }>(
        `SELECT id, status FROM caregiver_patients WHERE id = ? AND caregiver_id = ?`,
        [linkId, caregiver.id]
      );
      if (!link) throw new HttpError(404, 'Invitation not found');
      if (link.status !== 'PENDING') throw new HttpError(400, 'Invitation is no longer pending');

      const now = new Date().toISOString();
      await executeSql(`UPDATE caregiver_patients SET status = 'ACTIVE', responded_at = ?, updated_at = ? WHERE id = ?`, [
        now,
        now,
        linkId,
      ]);
      await recordAuditLog({
        userId: req.user!.id,
        action: 'CAREGIVER_LINK_ACCEPTED',
        entityType: 'CAREGIVER_LINK',
        entityId: linkId,
      });
      res.json({ relationshipId: linkId, status: 'ACTIVE', respondedAt: now });
    })
  );

  router.post(
    '/caregivers/invitations/:linkId/decline',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const linkId = parsePositiveId(req.params.linkId, 'caregiver link ID');
      const link = await queryOne<{ id: number; status: string }>(
        `SELECT id, status FROM caregiver_patients WHERE id = ? AND caregiver_id = ?`,
        [linkId, caregiver.id]
      );
      if (!link) throw new HttpError(404, 'Invitation not found');

      const now = new Date().toISOString();
      await executeSql(`UPDATE caregiver_patients SET status = 'REVOKED', responded_at = ?, updated_at = ? WHERE id = ?`, [
        now,
        now,
        linkId,
      ]);
      await recordAuditLog({
        userId: req.user!.id,
        action: 'CAREGIVER_LINK_DECLINED',
        entityType: 'CAREGIVER_LINK',
        entityId: linkId,
      });
      res.json({ relationshipId: linkId, status: 'REVOKED', respondedAt: now });
    })
  );

  // Caregiver active linked patients
  router.get(
    '/caregivers/patients',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const rows = await queryAll<Record<string, unknown>>(
        `SELECT cp.id AS relationship_id, cp.relationship_label, cp.status, cp.responded_at,
                pp.id AS patient_id, pp.timezone, pp.emergency_contact_name, pp.emergency_contact_phone,
                u.full_name, u.email, u.phone_number
         FROM caregiver_patients cp
         JOIN patient_profiles pp ON pp.id = cp.patient_id
         JOIN users u ON u.id = pp.user_id
         WHERE cp.caregiver_id = ? AND cp.status = 'ACTIVE'
         ORDER BY u.full_name ASC`,
        [caregiver.id]
      );

      const enriched = await Promise.all(
        rows.map(async (r) => {
          const patientId = Number(r.patient_id);
          await generateUpcomingDosesForPatient(patientId);
          await evaluateMissedDosesAndAlertsForPatient(patientId);
          const today = await getTodayAdherence(patientId);
          const weekly = await getWeeklyAdherence(patientId);
          const monthly = await getMonthlyAdherence(patientId);
          const risk = await calculateAndSaveRiskAssessment(patientId);
          const alerts = await listAlertsForCaregiver(caregiver.id, patientId);
          const inventory = await listInventoryForPatient(patientId);

          return {
            relationshipId: r.relationship_id,
            patientId,
            fullName: r.full_name,
            email: r.email,
            phoneNumber: r.phone_number,
            timezone: r.timezone,
            relationshipLabel: r.relationship_label,
            emergencyContactName: r.emergency_contact_name ?? null,
            emergencyContactPhone: r.emergency_contact_phone ?? null,
            linkedSince: r.responded_at ?? null,
            todaySummary: {
              takenCount: today.takenDoses,
              missedCount: today.missedDoses,
              pendingCount: today.pendingDoses,
              adherencePercentage: today.adherencePercentage,
            },
            weeklyAdherencePercentage: weekly.adherencePercentage,
            monthlyAdherencePercentage: monthly.adherencePercentage,
            openAlertsCount: alerts.filter((a) => a.status === 'OPEN').length,
            riskLevel: risk.riskLevel,
            riskScore: risk.score,
            lowStockCount: inventory.filter((i) => i.lowStock).length,
          };
        })
      );

      res.json(enriched);
    })
  );

  router.get(
    '/caregivers/patients/:patientId/overview',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const patientId = parsePositiveId(req.params.patientId, 'patient ID');
      await ensureActiveCaregiverLink(caregiver.id, patientId);

      await generateUpcomingDosesForPatient(patientId);
      await evaluateMissedDosesForPatient(patientId);

      const patientRow = await queryOne<Record<string, unknown>>(
        `SELECT pp.*, u.full_name, u.email, u.phone_number
         FROM patient_profiles pp
         JOIN users u ON u.id = pp.user_id
         WHERE pp.id = ?`,
        [patientId]
      );
      if (!patientRow) throw new HttpError(404, 'Patient not found');

      const { startIso, endIso, localDate } = getPatientLocalDayBoundsUtc(String(patientRow.timezone || 'UTC'));
      const todayRows = await queryAll<Record<string, unknown>>(
        `${DOSE_SELECT_SQL}
         WHERE dl.patient_id = ? AND dl.scheduled_timestamp >= ? AND dl.scheduled_timestamp < ?
         ORDER BY dl.scheduled_timestamp ASC`,
        [patientId, startIso, endIso]
      );

      const todayDoses = todayRows.map(mapDoseRow);
      const medCountRow = await queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM medications WHERE patient_id = ? AND active = 1`,
        [patientId]
      );
      const rxCountRow = await queryOne<{ cnt: number }>(
        `SELECT COUNT(*) AS cnt FROM prescriptions WHERE patient_id = ? AND active = 1`,
        [patientId]
      );

      res.json({
        patient: {
          patientId: patientRow.id,
          fullName: patientRow.full_name,
          email: patientRow.email,
          phoneNumber: patientRow.phone_number,
          timezone: patientRow.timezone,
          emergencyContactName: patientRow.emergency_contact_name ?? null,
          emergencyContactPhone: patientRow.emergency_contact_phone ?? null,
        },
        localDate,
        activeMedicationsCount: Number(medCountRow?.cnt || 0),
        activePrescriptionsCount: Number(rxCountRow?.cnt || 0),
        summary: {
          totalScheduled: todayDoses.length,
          takenCount: todayDoses.filter((d) => d.status === 'TAKEN' || d.status === 'LATE').length,
          pendingCount: todayDoses.filter((d) => d.status === 'PENDING' || d.status === 'SNOOZED').length,
          missedCount: todayDoses.filter((d) => d.status === 'MISSED').length,
          skippedCount: todayDoses.filter((d) => d.status === 'SKIPPED').length,
        },
        todayDoses,
      });
    })
  );

  router.get(
    '/caregivers/patients/:patientId/medications',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const patientId = parsePositiveId(req.params.patientId, 'patient ID');
      await ensureActiveCaregiverLink(caregiver.id, patientId);

      const meds = await queryAll<Record<string, unknown>>(
        `SELECT * FROM medications WHERE patient_id = ? ORDER BY active DESC, medication_name ASC`,
        [patientId]
      );
      const rxs = await queryAll<Record<string, unknown>>(
        `SELECT p.*, m.medication_name, m.strength, m.dosage_form
         FROM prescriptions p
         JOIN medications m ON m.id = p.medication_id
         WHERE p.patient_id = ?
         ORDER BY p.active DESC, p.start_date DESC`,
        [patientId]
      );

      res.json({
        medications: meds.map((m) => ({
          medicationId: m.id,
          medicationName: m.medication_name,
          genericName: m.generic_name ?? null,
          strength: m.strength,
          dosageForm: m.dosage_form,
          instructions: m.instructions ?? null,
          active: Boolean(m.active),
        })),
        prescriptions: rxs.map((p) => ({
          prescriptionId: p.id,
          medicationId: p.medication_id,
          medicationName: p.medication_name,
          strength: p.strength,
          dosageForm: p.dosage_form,
          dosageAmount: Number(p.dosage_amount),
          dosageUnit: p.dosage_unit,
          frequency: p.frequency,
          startDate: p.start_date,
          endDate: p.end_date ?? null,
          instructions: p.instructions ?? null,
          active: Boolean(p.active),
        })),
      });
    })
  );

  router.get(
    '/caregivers/patients/:patientId/schedule',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const patientId = parsePositiveId(req.params.patientId, 'patient ID');
      await ensureActiveCaregiverLink(caregiver.id, patientId);

      await generateUpcomingDosesForPatient(patientId);
      await evaluateMissedDosesForPatient(patientId);

      const schedules = await queryAll<Record<string, unknown>>(
        `SELECT ms.*, p.dosage_amount, p.dosage_unit, p.frequency, m.medication_name, m.strength
         FROM medication_schedules ms
         JOIN prescriptions p ON p.id = ms.prescription_id
         JOIN medications m ON m.id = p.medication_id
         WHERE p.patient_id = ? AND ms.active = 1 AND p.active = 1
         ORDER BY ms.scheduled_time ASC`,
        [patientId]
      );

      const doses = await queryAll<Record<string, unknown>>(
        `${DOSE_SELECT_SQL}
         WHERE dl.patient_id = ?
         ORDER BY dl.scheduled_timestamp DESC
         LIMIT 40`,
        [patientId]
      );

      res.json({
        schedules: schedules.map((s) => ({
          scheduleId: s.id,
          prescriptionId: s.prescription_id,
          medicationName: s.medication_name,
          strength: s.strength,
          dosageAmount: Number(s.dosage_amount),
          dosageUnit: s.dosage_unit,
          frequency: s.frequency,
          scheduledTime: s.scheduled_time,
          daysOfWeek: String(s.days_of_week).split(','),
          timezone: s.timezone,
          active: Boolean(s.active),
        })),
        doses: doses.map(mapDoseRow),
      });
    })
  );

  // ======================== MEDICATIONS ========================
  router.get(
    '/medications',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const includeInactive = req.query.includeInactive === 'true';
      const rows = await queryAll<Record<string, unknown>>(
        `SELECT * FROM medications WHERE patient_id = ? ${includeInactive ? '' : 'AND active = 1'} ORDER BY active DESC, created_at DESC`,
        [patient.id]
      );
      res.json(
        rows.map((m) => ({
          medicationId: m.id,
          patientId: m.patient_id,
          medicationName: m.medication_name,
          genericName: m.generic_name ?? null,
          strength: m.strength,
          dosageForm: m.dosage_form,
          instructions: m.instructions ?? null,
          active: Boolean(m.active),
          createdAt: m.created_at,
          updatedAt: m.updated_at,
        }))
      );
    })
  );

  router.get(
    '/medications/:id',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const medId = parsePositiveId(req.params.id, 'ID');
      const m = await queryOne<Record<string, unknown>>(
        `SELECT * FROM medications WHERE id = ? AND patient_id = ?`,
        [medId, patient.id]
      );
      if (!m) throw new HttpError(404, 'Medication not found');

      const prescriptions = await queryAll<Record<string, unknown>>(
        `SELECT * FROM prescriptions WHERE medication_id = ? AND patient_id = ? ORDER BY active DESC, start_date DESC`,
        [medId, patient.id]
      );
      const recentHistory = await queryAll<Record<string, unknown>>(
        `${DOSE_SELECT_SQL}
         WHERE m.id = ? AND dl.patient_id = ?
         ORDER BY dl.scheduled_timestamp DESC
         LIMIT 25`,
        [medId, patient.id]
      );

      res.json({
        medicationId: m.id,
        patientId: m.patient_id,
        medicationName: m.medication_name,
        genericName: m.generic_name ?? null,
        strength: m.strength,
        dosageForm: m.dosage_form,
        instructions: m.instructions ?? null,
        active: Boolean(m.active),
        createdAt: m.created_at,
        updatedAt: m.updated_at,
        prescriptions: prescriptions.map((p) => ({
          prescriptionId: p.id,
          dosageAmount: Number(p.dosage_amount),
          dosageUnit: p.dosage_unit,
          frequency: p.frequency,
          startDate: p.start_date,
          endDate: p.end_date ?? null,
          instructions: p.instructions ?? null,
          active: Boolean(p.active),
        })),
        doseHistory: recentHistory.map(mapDoseRow),
      });
    })
  );

  router.post(
    '/medications',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const parsed = medicationSchema.parse(req.body);
      const patient = await getPatientProfileForUser(req.user!.id);
      const now = new Date().toISOString();

      const ins = await executeSql(
        `INSERT INTO medications (patient_id, medication_name, generic_name, strength, dosage_form, instructions, active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        [
          patient.id,
          parsed.medicationName,
          parsed.genericName || null,
          parsed.strength,
          parsed.dosageForm,
          parsed.instructions || null,
          now,
          now,
        ]
      );

      await recordAuditLog({
        userId: req.user!.id,
        action: 'MEDICATION_CREATED',
        entityType: 'MEDICATION',
        entityId: ins.insertId,
        metadata: { medicationName: parsed.medicationName, strength: parsed.strength },
      });

      res.status(201).json({
        medicationId: ins.insertId,
        patientId: patient.id,
        medicationName: parsed.medicationName,
        genericName: parsed.genericName || null,
        strength: parsed.strength,
        dosageForm: parsed.dosageForm,
        instructions: parsed.instructions || null,
        active: true,
        createdAt: now,
        updatedAt: now,
      });
    })
  );

  router.put(
    '/medications/:id',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const parsed = medicationSchema.parse(req.body);
      const patient = await getPatientProfileForUser(req.user!.id);
      const medId = parsePositiveId(req.params.id, 'ID');

      const existing = await queryOne<{ id: number }>(
        `SELECT id FROM medications WHERE id = ? AND patient_id = ?`,
        [medId, patient.id]
      );
      if (!existing) throw new HttpError(404, 'Medication not found');

      const now = new Date().toISOString();
      await executeSql(
        `UPDATE medications
         SET medication_name = ?, generic_name = ?, strength = ?, dosage_form = ?, instructions = ?, updated_at = ?
         WHERE id = ? AND patient_id = ?`,
        [
          parsed.medicationName,
          parsed.genericName || null,
          parsed.strength,
          parsed.dosageForm,
          parsed.instructions || null,
          now,
          medId,
          patient.id,
        ]
      );

      const updated = await queryOne<Record<string, unknown>>(`SELECT * FROM medications WHERE id = ?`, [medId]);
      res.json({
        medicationId: updated!.id,
        patientId: updated!.patient_id,
        medicationName: updated!.medication_name,
        genericName: updated!.generic_name ?? null,
        strength: updated!.strength,
        dosageForm: updated!.dosage_form,
        instructions: updated!.instructions ?? null,
        active: Boolean(updated!.active),
        createdAt: updated!.created_at,
        updatedAt: updated!.updated_at,
      });
    })
  );

  router.patch(
    '/medications/:id/deactivate',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const medId = parsePositiveId(req.params.id, 'ID');
      const existing = await queryOne<{ id: number }>(
        `SELECT id FROM medications WHERE id = ? AND patient_id = ?`,
        [medId, patient.id]
      );
      if (!existing) throw new HttpError(404, 'Medication not found');

      const now = new Date().toISOString();
      await withTransaction(async () => {
        await executeSql(`UPDATE medications SET active = 0, updated_at = ? WHERE id = ?`, [now, medId]);
        await executeSql(`UPDATE prescriptions SET active = 0, updated_at = ? WHERE medication_id = ?`, [now, medId]);
        await executeSql(
          `UPDATE medication_schedules SET active = 0, updated_at = ?
           WHERE prescription_id IN (SELECT id FROM prescriptions WHERE medication_id = ?)`,
          [now, medId]
        );
      });
      await recordAuditLog({
        userId: req.user!.id,
        action: 'MEDICATION_DEACTIVATED',
        entityType: 'MEDICATION',
        entityId: medId,
      });
      res.json({ medicationId: medId, active: false });
    })
  );

  // ======================== PRESCRIPTIONS & SCHEDULING ========================
  router.get(
    '/prescriptions',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const includeInactive = req.query.includeInactive === 'true';

      const rows = await queryAll<Record<string, unknown>>(
        `SELECT p.*, m.medication_name, m.generic_name, m.strength, m.dosage_form
         FROM prescriptions p
         JOIN medications m ON m.id = p.medication_id
         WHERE p.patient_id = ? ${includeInactive ? '' : 'AND p.active = 1'}
         ORDER BY p.active DESC, p.created_at DESC`,
        [patient.id]
      );

      const schedules = await queryAll<Record<string, unknown>>(
        `SELECT ms.* FROM medication_schedules ms
         JOIN prescriptions p ON p.id = ms.prescription_id
         WHERE p.patient_id = ?`,
        [patient.id]
      );

      res.json(
        rows.map((p) => ({
          prescriptionId: p.id,
          patientId: p.patient_id,
          medicationId: p.medication_id,
          medicationName: p.medication_name,
          genericName: p.generic_name ?? null,
          strength: p.strength,
          dosageForm: p.dosage_form,
          dosageAmount: Number(p.dosage_amount),
          dosageUnit: p.dosage_unit,
          frequency: p.frequency,
          startDate: p.start_date,
          endDate: p.end_date ?? null,
          instructions: p.instructions ?? null,
          active: Boolean(p.active),
          createdAt: p.created_at,
          updatedAt: p.updated_at,
          schedules: schedules
            .filter((s) => s.prescription_id === p.id)
            .map((s) => ({
              scheduleId: s.id,
              scheduledTime: s.scheduled_time,
              daysOfWeek: String(s.days_of_week).split(','),
              timezone: s.timezone,
              active: Boolean(s.active),
            })),
        }))
      );
    })
  );

  router.get(
    '/prescriptions/:id',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const rxId = parsePositiveId(req.params.id, 'ID');
      const p = await queryOne<Record<string, unknown>>(
        `SELECT p.*, m.medication_name, m.strength, m.dosage_form
         FROM prescriptions p
         JOIN medications m ON m.id = p.medication_id
         WHERE p.id = ? AND p.patient_id = ?`,
        [rxId, patient.id]
      );
      if (!p) throw new HttpError(404, 'Prescription not found');

      const schedules = await queryAll<Record<string, unknown>>(
        `SELECT * FROM medication_schedules WHERE prescription_id = ? ORDER BY scheduled_time ASC`,
        [rxId]
      );

      res.json({
        prescriptionId: p.id,
        patientId: p.patient_id,
        medicationId: p.medication_id,
        medicationName: p.medication_name,
        strength: p.strength,
        dosageForm: p.dosage_form,
        dosageAmount: Number(p.dosage_amount),
        dosageUnit: p.dosage_unit,
        frequency: p.frequency,
        startDate: p.start_date,
        endDate: p.end_date ?? null,
        instructions: p.instructions ?? null,
        active: Boolean(p.active),
        schedules: schedules.map((s) => ({
          scheduleId: s.id,
          scheduledTime: s.scheduled_time,
          daysOfWeek: String(s.days_of_week).split(','),
          timezone: s.timezone,
          active: Boolean(s.active),
        })),
      });
    })
  );

  router.post(
    '/prescriptions',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const parsed = prescriptionSchema.parse(req.body);
      const patient = await getPatientProfileForUser(req.user!.id);

      const med = await queryOne<{ id: number; medication_name: string; strength: string; dosage_form: string; active: number }>(
        `SELECT id, medication_name, strength, dosage_form, active FROM medications WHERE id = ? AND patient_id = ?`,
        [parsed.medicationId, patient.id]
      );
      if (!med) {
        throw new HttpError(403, 'Medication does not exist or does not belong to you');
      }
      if (!med.active) {
        throw new HttpError(400, 'Cannot create a prescription for a deactivated medication');
      }

      const times = getDefaultTimesForFrequency(parsed.frequency as FrequencyType, parsed.customTimes);
      const daysStr = (parsed.daysOfWeek || ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']).join(',');
      const now = new Date().toISOString();

      const rxId = await withTransaction(async () => {
        const ins = await executeSql(
          `INSERT INTO prescriptions (patient_id, medication_id, dosage_amount, dosage_unit, frequency, start_date, end_date, instructions, active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
          [
            patient.id,
            med.id,
            parsed.dosageAmount,
            parsed.dosageUnit,
            parsed.frequency,
            parsed.startDate,
            parsed.endDate || null,
            parsed.instructions || null,
            now,
            now,
          ]
        );

        for (const t of times) {
          await executeSql(
            `INSERT INTO medication_schedules (prescription_id, scheduled_time, days_of_week, timezone, active, created_at, updated_at)
             VALUES (?, ?, ?, ?, 1, ?, ?)`,
            [ins.insertId, t, daysStr, patient.timezone, now, now]
          );
        }

        return ins.insertId;
      });

      const generatedDoses = await generateUpcomingDosesForPatient(patient.id);
      const createdSchedules = await queryAll<Record<string, unknown>>(
        `SELECT * FROM medication_schedules WHERE prescription_id = ? ORDER BY scheduled_time ASC`,
        [rxId]
      );

      await recordAuditLog({
        userId: req.user!.id,
        action: 'PRESCRIPTION_CREATED',
        entityType: 'PRESCRIPTION',
        entityId: rxId,
        metadata: { medicationId: med.id, frequency: parsed.frequency },
      });

      res.status(201).json({
        prescriptionId: rxId,
        patientId: patient.id,
        medicationId: med.id,
        medicationName: med.medication_name,
        strength: med.strength,
        dosageForm: med.dosage_form,
        dosageAmount: parsed.dosageAmount,
        dosageUnit: parsed.dosageUnit,
        frequency: parsed.frequency,
        startDate: parsed.startDate,
        endDate: parsed.endDate || null,
        instructions: parsed.instructions || null,
        active: true,
        generatedDoses,
        schedules: createdSchedules.map((s) => ({
          scheduleId: s.id,
          scheduledTime: s.scheduled_time,
          daysOfWeek: String(s.days_of_week).split(','),
          timezone: s.timezone,
          active: Boolean(s.active),
        })),
      });
    })
  );

  router.put(
    '/prescriptions/:id',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const parsed = prescriptionSchema.parse(req.body);
      const patient = await getPatientProfileForUser(req.user!.id);
      const rxId = parsePositiveId(req.params.id, 'ID');

      const existing = await queryOne<{ id: number }>(
        `SELECT id FROM prescriptions WHERE id = ? AND patient_id = ?`,
        [rxId, patient.id]
      );
      if (!existing) throw new HttpError(404, 'Prescription not found');

      const med = await queryOne<{ id: number; medication_name: string }>(
        `SELECT id, medication_name FROM medications WHERE id = ? AND patient_id = ?`,
        [parsed.medicationId, patient.id]
      );
      if (!med) throw new HttpError(403, 'Medication does not belong to you');

      const times = getDefaultTimesForFrequency(parsed.frequency as FrequencyType, parsed.customTimes);
      const daysStr = (parsed.daysOfWeek || ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN']).join(',');
      const now = new Date().toISOString();

      await withTransaction(async () => {
        await executeSql(
          `UPDATE prescriptions
           SET medication_id = ?, dosage_amount = ?, dosage_unit = ?, frequency = ?, start_date = ?, end_date = ?, instructions = ?, updated_at = ?
           WHERE id = ? AND patient_id = ?`,
          [
            med.id,
            parsed.dosageAmount,
            parsed.dosageUnit,
            parsed.frequency,
            parsed.startDate,
            parsed.endDate || null,
            parsed.instructions || null,
            now,
            rxId,
            patient.id,
          ]
        );

        // Remove future unconfirmed PENDING doses for old schedule slots, then replace schedule slots
        await executeSql(
          `DELETE FROM dose_logs
           WHERE status = 'PENDING'
             AND scheduled_timestamp >= ?
             AND schedule_id IN (SELECT id FROM medication_schedules WHERE prescription_id = ?)`,
          [now, rxId]
        );
        await executeSql(`UPDATE medication_schedules SET active = 0, updated_at = ? WHERE prescription_id = ?`, [now, rxId]);

        for (const t of times) {
          const slot = await queryOne<{ id: number }>(
            `SELECT id FROM medication_schedules WHERE prescription_id = ? AND scheduled_time = ? AND days_of_week = ?`,
            [rxId, t, daysStr]
          );
          if (slot) {
            await executeSql(`UPDATE medication_schedules SET active = 1, timezone = ?, updated_at = ? WHERE id = ?`, [
              patient.timezone,
              now,
              slot.id,
            ]);
          } else {
            await executeSql(
              `INSERT INTO medication_schedules (prescription_id, scheduled_time, days_of_week, timezone, active, created_at, updated_at)
               VALUES (?, ?, ?, ?, 1, ?, ?)`,
              [rxId, t, daysStr, patient.timezone, now, now]
            );
          }
        }
      });

      await generateUpcomingDosesForPatient(patient.id);
      const schedules = await queryAll<Record<string, unknown>>(
        `SELECT * FROM medication_schedules WHERE prescription_id = ? AND active = 1 ORDER BY scheduled_time ASC`,
        [rxId]
      );
      res.json({
        prescriptionId: rxId,
        medicationId: med.id,
        medicationName: med.medication_name,
        dosageAmount: parsed.dosageAmount,
        dosageUnit: parsed.dosageUnit,
        frequency: parsed.frequency,
        startDate: parsed.startDate,
        endDate: parsed.endDate || null,
        instructions: parsed.instructions || null,
        active: true,
        schedules: schedules.map((s) => ({
          scheduleId: s.id,
          scheduledTime: s.scheduled_time,
          daysOfWeek: String(s.days_of_week).split(','),
          timezone: s.timezone,
          active: Boolean(s.active),
        })),
      });
    })
  );

  router.patch(
    '/prescriptions/:id/deactivate',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const rxId = parsePositiveId(req.params.id, 'ID');
      const existing = await queryOne<{ id: number }>(
        `SELECT id FROM prescriptions WHERE id = ? AND patient_id = ?`,
        [rxId, patient.id]
      );
      if (!existing) throw new HttpError(404, 'Prescription not found');

      const now = new Date().toISOString();
      await withTransaction(async () => {
        await executeSql(`UPDATE prescriptions SET active = 0, updated_at = ? WHERE id = ?`, [now, rxId]);
        await executeSql(`UPDATE medication_schedules SET active = 0, updated_at = ? WHERE prescription_id = ?`, [now, rxId]);
      });
      res.json({ prescriptionId: rxId, active: false });
    })
  );

  // ======================== SCHEDULES ========================
  router.get(
    '/schedules',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const rows = await queryAll<Record<string, unknown>>(
        `SELECT ms.*, p.dosage_amount, p.dosage_unit, p.frequency, p.start_date, p.end_date,
                m.medication_name, m.strength, m.dosage_form
         FROM medication_schedules ms
         JOIN prescriptions p ON p.id = ms.prescription_id
         JOIN medications m ON m.id = p.medication_id
         WHERE p.patient_id = ? AND ms.active = 1 AND p.active = 1
         ORDER BY ms.scheduled_time ASC`,
        [patient.id]
      );
      res.json(
        rows.map((s) => ({
          scheduleId: s.id,
          prescriptionId: s.prescription_id,
          medicationName: s.medication_name,
          strength: s.strength,
          dosageForm: s.dosage_form,
          dosageAmount: Number(s.dosage_amount),
          dosageUnit: s.dosage_unit,
          frequency: s.frequency,
          startDate: s.start_date,
          endDate: s.end_date ?? null,
          scheduledTime: s.scheduled_time,
          daysOfWeek: String(s.days_of_week).split(','),
          timezone: s.timezone,
          active: Boolean(s.active),
        }))
      );
    })
  );

  router.post(
    '/schedules/generate',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const windowDays = req.body?.windowDays ? Math.min(30, Math.max(1, Number(req.body.windowDays))) : undefined;
      const generatedCount = await generateUpcomingDosesForPatient(patient.id, windowDays);
      res.json({ generatedCount, windowDays: windowDays ?? getSchedulingConfig().windowDays });
    })
  );

  // ======================== DOSE TRACKING ========================
  router.get(
    '/doses/today',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      await generateUpcomingDosesForPatient(patient.id);
      await evaluateMissedDosesForPatient(patient.id);

      const { startIso, endIso } = getPatientLocalDayBoundsUtc(patient.timezone);
      const rows = await queryAll<Record<string, unknown>>(
        `${DOSE_SELECT_SQL}
         WHERE dl.patient_id = ?
           AND dl.scheduled_timestamp >= ?
           AND dl.scheduled_timestamp < ?
         ORDER BY dl.scheduled_timestamp ASC`,
        [patient.id, startIso, endIso]
      );
      res.json(rows.map(mapDoseRow));
    })
  );

  router.get(
    '/doses/upcoming',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      await generateUpcomingDosesForPatient(patient.id);
      await evaluateMissedDosesForPatient(patient.id);

      const fromIso = typeof req.query.from === 'string' && req.query.from ? req.query.from : new Date().toISOString();
      const toIso =
        typeof req.query.to === 'string' && req.query.to
          ? req.query.to
          : new Date(Date.now() + getSchedulingConfig().windowDays * 24 * 60 * 60 * 1000).toISOString();

      const rows = await queryAll<Record<string, unknown>>(
        `${DOSE_SELECT_SQL}
         WHERE dl.patient_id = ?
           AND dl.scheduled_timestamp >= ?
           AND dl.scheduled_timestamp <= ?
         ORDER BY dl.scheduled_timestamp ASC`,
        [patient.id, fromIso, toIso]
      );
      res.json(rows.map(mapDoseRow));
    })
  );

  router.get(
    '/doses/history',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      await evaluateMissedDosesForPatient(patient.id);

      const statusFilter = typeof req.query.status === 'string' && req.query.status ? req.query.status.toUpperCase() : null;
      const medIdFilter = req.query.medicationId ? Number(req.query.medicationId) : null;

      let sql = `${DOSE_SELECT_SQL} WHERE dl.patient_id = ?`;
      const params: unknown[] = [patient.id];

      if (statusFilter && statusFilter !== 'ALL') {
        sql += ` AND dl.status = ?`;
        params.push(statusFilter);
      }
      if (medIdFilter) {
        sql += ` AND m.id = ?`;
        params.push(medIdFilter);
      }

      sql += ` ORDER BY dl.scheduled_timestamp DESC LIMIT 200`;
      const rows = await queryAll<Record<string, unknown>>(sql, params);
      res.json(rows.map(mapDoseRow));
    })
  );

  router.post(
    '/doses/:id/taken',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const parsed = doseActionSchema.parse(req.body || {});
      const patient = await getPatientProfileForUser(req.user!.id);
      const doseId = parsePositiveId(req.params.id, 'ID');

      const dose = await queryOne<Record<string, unknown>>(
        `SELECT * FROM dose_logs WHERE id = ? AND patient_id = ?`,
        [doseId, patient.id]
      );
      if (!dose) throw new HttpError(404, 'Dose record not found');

      if (!['PENDING', 'SNOOZED'].includes(String(dose.status))) {
        throw new HttpError(409, `Dose has already been recorded as ${dose.status}`);
      }

      const { lateGraceMinutes } = getSchedulingConfig();
      const now = new Date();
      const scheduledAt = new Date(String(dose.scheduled_timestamp));
      const isLate = now.getTime() > scheduledAt.getTime() + lateGraceMinutes * 60 * 1000;
      const nextStatus = isLate ? 'LATE' : 'TAKEN';
      const nowIso = now.toISOString();

      await executeSql(
        `UPDATE dose_logs SET status = ?, actual_taken_timestamp = ?, notes = COALESCE(?, notes), updated_at = ? WHERE id = ?`,
        [nextStatus, nowIso, parsed.notes || null, nowIso, doseId]
      );

      // Deduct inventory ONLY when dose is confirmed as TAKEN/LATE (never for unconfirmed or missed doses)
      const rxInfo = await queryOne<{ medication_id: number; dosage_amount: number }>(
        `SELECT p.medication_id, p.dosage_amount
         FROM medication_schedules ms
         JOIN prescriptions p ON p.id = ms.prescription_id
         WHERE ms.id = ?`,
        [dose.schedule_id]
      );
      if (rxInfo) {
        const inv = await queryOne<{ id: number; quantity_remaining: number }>(
          `SELECT id, quantity_remaining FROM medication_inventory WHERE patient_id = ? AND medication_id = ?`,
          [patient.id, rxInfo.medication_id]
        );
        if (inv) {
          const nextQty = Math.max(0, Math.round((Number(inv.quantity_remaining) - Number(rxInfo.dosage_amount || 1)) * 100) / 100);
          await executeSql(`UPDATE medication_inventory SET quantity_remaining = ?, last_updated = ? WHERE id = ?`, [
            nextQty,
            nowIso,
            inv.id,
          ]);
          await checkRefillThresholdAndNotify(patient.id, inv.id);
        }
      }

      await recordAuditLog({
        userId: req.user!.id,
        action: `DOSE_${nextStatus}`,
        entityType: 'DOSE_LOG',
        entityId: doseId,
      });

      const updated = await queryOne<Record<string, unknown>>(`${DOSE_SELECT_SQL} WHERE dl.id = ?`, [doseId]);
      res.json(mapDoseRow(updated!));
    })
  );

  router.post(
    '/doses/:id/skipped',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const parsed = doseActionSchema.parse(req.body || {});
      const patient = await getPatientProfileForUser(req.user!.id);
      const doseId = parsePositiveId(req.params.id, 'ID');

      const dose = await queryOne<Record<string, unknown>>(
        `SELECT * FROM dose_logs WHERE id = ? AND patient_id = ?`,
        [doseId, patient.id]
      );
      if (!dose) throw new HttpError(404, 'Dose record not found');

      if (!['PENDING', 'SNOOZED'].includes(String(dose.status))) {
        throw new HttpError(409, `Dose has already been recorded as ${dose.status}`);
      }

      const nowIso = new Date().toISOString();
      await executeSql(
        `UPDATE dose_logs SET status = 'SKIPPED', notes = COALESCE(?, notes), updated_at = ? WHERE id = ?`,
        [parsed.notes || null, nowIso, doseId]
      );

      await recordAuditLog({
        userId: req.user!.id,
        action: 'DOSE_SKIPPED',
        entityType: 'DOSE_LOG',
        entityId: doseId,
      });

      const updated = await queryOne<Record<string, unknown>>(`${DOSE_SELECT_SQL} WHERE dl.id = ?`, [doseId]);
      res.json(mapDoseRow(updated!));
    })
  );

  router.post(
    '/doses/:id/snooze',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const parsed = snoozeSchema.parse(req.body || {});
      const patient = await getPatientProfileForUser(req.user!.id);
      const doseId = parsePositiveId(req.params.id, 'ID');

      const dose = await queryOne<Record<string, unknown>>(
        `SELECT * FROM dose_logs WHERE id = ? AND patient_id = ?`,
        [doseId, patient.id]
      );
      if (!dose) throw new HttpError(404, 'Dose record not found');

      if (!['PENDING', 'SNOOZED'].includes(String(dose.status))) {
        throw new HttpError(409, `Cannot snooze a dose already marked ${dose.status}`);
      }

      // Preserve original scheduled_timestamp; advance effective_due_timestamp
      const baseDue = Math.max(Date.now(), new Date(String(dose.effective_due_timestamp)).getTime());
      const newEffectiveDue = new Date(baseDue + parsed.minutes * 60 * 1000).toISOString();
      const nowIso = new Date().toISOString();

      await executeSql(
        `UPDATE dose_logs
         SET status = 'SNOOZED',
             effective_due_timestamp = ?,
             snooze_count = snooze_count + 1,
             notes = COALESCE(?, notes),
             updated_at = ?
         WHERE id = ?`,
        [newEffectiveDue, parsed.notes || null, nowIso, doseId]
      );

      await recordAuditLog({
        userId: req.user!.id,
        action: 'DOSE_SNOOZED',
        entityType: 'DOSE_LOG',
        entityId: doseId,
        metadata: { minutes: parsed.minutes },
      });

      const updated = await queryOne<Record<string, unknown>>(`${DOSE_SELECT_SQL} WHERE dl.id = ?`, [doseId]);
      res.json(mapDoseRow(updated!));
    })
  );

  // ======================== NOTIFICATIONS ========================
  router.get(
    '/notifications',
    authenticateJwt,
    asyncHandler(async (req, res) => {
      if (req.user!.role === 'PATIENT') {
        const patient = await getPatientProfileForUser(req.user!.id);
        await runSchedulerForPatient(patient.id);
      }
      const unreadOnly = req.query.unreadOnly === 'true';
      res.json(await listNotificationsForUser(req.user!.id, unreadOnly));
    })
  );

  router.get(
    '/notifications/unread-count',
    authenticateJwt,
    asyncHandler(async (req, res) => {
      const unreadCount = await getUnreadNotificationCount(req.user!.id);
      res.json({ unreadCount });
    })
  );

  router.post(
    '/notifications/:id/read',
    authenticateJwt,
    asyncHandler(async (req, res) => {
      const id = parsePositiveId(req.params.id, 'ID');
      const ok = await markNotificationRead(req.user!.id, id);
      if (!ok) throw new HttpError(404, 'Notification not found');
      res.json({ id, isRead: true });
    })
  );

  router.post(
    '/notifications/read-all',
    authenticateJwt,
    asyncHandler(async (req, res) => {
      const updatedCount = await markAllNotificationsRead(req.user!.id);
      res.json({ updatedCount });
    })
  );

  router.post(
    '/notifications/run-scheduler',
    authenticateJwt,
    asyncHandler(async (req, res) => {
      if (req.user!.role === 'PATIENT') {
        const patient = await getPatientProfileForUser(req.user!.id);
        res.json(await runSchedulerForPatient(patient.id));
        return;
      }
      if (req.user!.role === 'ADMIN') {
        res.json(await runAllSchedulers());
        return;
      }
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const links = await queryAll<{ patient_id: number }>(
        `SELECT patient_id FROM caregiver_patients WHERE caregiver_id = ? AND status = 'ACTIVE'`,
        [caregiver.id]
      );
      let alertsCreated = 0;
      for (const l of links) {
        const r = await runSchedulerForPatient(l.patient_id);
        alertsCreated += r.alertsCreated;
      }
      res.json({ patientsProcessed: links.length, alertsCreated });
    })
  );

  // ======================== ALERTS ========================
  router.get(
    '/alerts',
    authenticateJwt,
    requireRoles('PATIENT', 'CAREGIVER'),
    asyncHandler(async (req, res) => {
      if (req.user!.role === 'PATIENT') {
        const patient = await getPatientProfileForUser(req.user!.id);
        await evaluateMissedDosesAndAlertsForPatient(patient.id);
        res.json(await listAlertsForPatient(patient.id));
        return;
      }
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const patientId = req.query.patientId ? Number(req.query.patientId) : undefined;
      if (patientId) {
        await ensureActiveCaregiverLink(caregiver.id, patientId);
        await evaluateMissedDosesAndAlertsForPatient(patientId);
      } else {
        const links = await queryAll<{ patient_id: number }>(
          `SELECT patient_id FROM caregiver_patients WHERE caregiver_id = ? AND status = 'ACTIVE'`,
          [caregiver.id]
        );
        for (const l of links) {
          await evaluateMissedDosesAndAlertsForPatient(l.patient_id);
        }
      }
      res.json(await listAlertsForCaregiver(caregiver.id, patientId));
    })
  );

  router.post(
    '/alerts/:id/acknowledge',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const alertId = parsePositiveId(req.params.id, 'ID');
      const updated = await acknowledgeAlert(caregiver.id, alertId);
      if (!updated) throw new HttpError(404, 'Alert not found or you are not actively linked to this patient');
      await recordAuditLog({
        userId: req.user!.id,
        action: 'ALERT_ACKNOWLEDGED',
        entityType: 'ALERT',
        entityId: alertId,
      });
      res.json(updated);
    })
  );

  router.post(
    '/alerts/:id/resolve',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const alertId = parsePositiveId(req.params.id, 'ID');
      const updated = await resolveAlert(caregiver.id, alertId);
      if (!updated) throw new HttpError(404, 'Alert not found or you are not actively linked to this patient');
      await recordAuditLog({
        userId: req.user!.id,
        action: 'ALERT_RESOLVED',
        entityType: 'ALERT',
        entityId: alertId,
      });
      res.json(updated);
    })
  );

  // ======================== ADHERENCE ANALYTICS ========================
  router.get(
    '/adherence/today',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      res.json(await getTodayAdherence(patient.id));
    })
  );

  router.get(
    '/adherence/weekly',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      res.json(await getWeeklyAdherence(patient.id));
    })
  );

  router.get(
    '/adherence/monthly',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      res.json(await getMonthlyAdherence(patient.id));
    })
  );

  router.get(
    '/adherence/custom',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const from = typeof req.query.from === 'string' && dateRegex.test(req.query.from) ? req.query.from : undefined;
      const to = typeof req.query.to === 'string' && dateRegex.test(req.query.to) ? req.query.to : undefined;
      const medicationId = req.query.medicationId ? Number(req.query.medicationId) : undefined;
      const endIso = to ? new Date(`${to}T23:59:59.999Z`).toISOString() : new Date().toISOString();
      const startIso = from
        ? new Date(`${from}T00:00:00.000Z`).toISOString()
        : new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString();
      res.json(await computeAdherenceMetrics(patient.id, 'CUSTOM', startIso, endIso, medicationId));
    })
  );

  router.get(
    '/adherence/medication/:id',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const medId = parsePositiveId(req.params.id, 'ID');
      const med = await queryOne<{ id: number }>(
        `SELECT id FROM medications WHERE id = ? AND patient_id = ?`,
        [medId, patient.id]
      );
      if (!med) throw new HttpError(404, 'Medication not found');
      const days = req.query.days ? Math.min(90, Math.max(1, Number(req.query.days))) : 30;
      res.json(await getMedicationAdherence(patient.id, medId, days));
    })
  );

  // ======================== INVENTORY & REFILL PREDICTION ========================
  router.get(
    '/inventory',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      res.json(await listInventoryForPatient(patient.id));
    })
  );

  router.post(
    '/inventory',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const parsed = inventoryUpsertSchema.parse(req.body);
      const patient = await getPatientProfileForUser(req.user!.id);
      const item = await upsertInventory(patient.id, parsed);
      if (!item) throw new HttpError(404, 'Medication not found');
      await recordAuditLog({
        userId: req.user!.id,
        action: 'INVENTORY_UPDATED',
        entityType: 'INVENTORY',
        entityId: Number(item.id),
        metadata: { medicationId: parsed.medicationId, quantityRemaining: parsed.quantityRemaining },
      });
      res.status(201).json(item);
    })
  );

  router.put(
    '/inventory/:id',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const parsed = inventoryUpdateSchema.parse(req.body);
      const patient = await getPatientProfileForUser(req.user!.id);
      const invId = parsePositiveId(req.params.id, 'ID');
      const existing = await queryOne<{ medication_id: number }>(
        `SELECT medication_id FROM medication_inventory WHERE id = ? AND patient_id = ?`,
        [invId, patient.id]
      );
      if (!existing) throw new HttpError(404, 'Inventory item not found');
      const item = await upsertInventory(patient.id, { medicationId: existing.medication_id, ...parsed });
      await recordAuditLog({
        userId: req.user!.id,
        action: 'INVENTORY_UPDATED',
        entityType: 'INVENTORY',
        entityId: invId,
      });
      res.json(item);
    })
  );

  router.post(
    '/inventory/:id/refill',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const parsed = refillSchema.parse(req.body);
      const patient = await getPatientProfileForUser(req.user!.id);
      const invId = parsePositiveId(req.params.id, 'ID');
      const updated = await recordRefill(patient.id, invId, parsed);
      if (!updated) throw new HttpError(404, 'Inventory item not found');
      await recordAuditLog({
        userId: req.user!.id,
        action: 'REFILL_RECORDED',
        entityType: 'INVENTORY',
        entityId: invId,
        metadata: { quantityAdded: parsed.quantityAdded, refillDate: parsed.refillDate },
      });
      res.json(updated);
    })
  );

  router.get(
    '/inventory/:id/history',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const invId = parsePositiveId(req.params.id, 'ID');
      const history = await getRefillHistory(patient.id, invId);
      if (!history) throw new HttpError(404, 'Inventory item not found');
      res.json(history);
    })
  );

  // ======================== RISK ASSESSMENT & RECOMMENDATIONS ========================
  router.get(
    '/risk/current',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      await evaluateMissedDosesAndAlertsForPatient(patient.id);
      res.json(await calculateAndSaveRiskAssessment(patient.id));
    })
  );

  router.get(
    '/risk/history',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      res.json(await getRiskHistory(patient.id));
    })
  );

  router.get(
    '/recommendations',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      res.json(await generateRecommendationsForPatient(patient.id));
    })
  );

  router.post(
    '/recommendations/:id/dismiss',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const id = parsePositiveId(req.params.id, 'ID');
      const result = await executeSql(
        `UPDATE reminder_recommendations SET dismissed = 1 WHERE id = ? AND patient_id = ?`,
        [id, patient.id]
      );
      if (result.changes === 0) throw new HttpError(404, 'Recommendation not found');
      res.json({ id, dismissed: true });
    })
  );

  // ======================== REPORTS ========================
  router.get(
    '/reports/summary',
    authenticateJwt,
    requireRoles('PATIENT'),
    asyncHandler(async (req, res) => {
      const patient = await getPatientProfileForUser(req.user!.id);
      const period = (['daily', 'weekly', 'monthly', 'custom'].includes(String(req.query.period))
        ? String(req.query.period)
        : 'weekly') as 'daily' | 'weekly' | 'monthly' | 'custom';
      const from = typeof req.query.from === 'string' && dateRegex.test(req.query.from) ? req.query.from : undefined;
      const to = typeof req.query.to === 'string' && dateRegex.test(req.query.to) ? req.query.to : undefined;
      const report = await generatePatientReport(patient.id, { period, from, to });
      if (!report) throw new HttpError(404, 'Patient not found');

      if (req.query.format === 'csv') {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="smartmed-report-${period}.csv"`);
        res.send(buildReportCsv(report));
        return;
      }
      res.json(report);
    })
  );

  // ======================== CAREGIVER EXTENDED PATIENT ENDPOINTS ========================
  router.get(
    '/caregivers/patients/:patientId/adherence',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const patientId = parsePositiveId(req.params.patientId, 'patient ID');
      await ensureActiveCaregiverLink(caregiver.id, patientId);

      const [today, weekly, monthly] = await Promise.all([
        getTodayAdherence(patientId),
        getWeeklyAdherence(patientId),
        getMonthlyAdherence(patientId),
      ]);
      res.json({ today, weekly, monthly });
    })
  );

  router.get(
    '/caregivers/patients/:patientId/risk',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const patientId = parsePositiveId(req.params.patientId, 'patient ID');
      await ensureActiveCaregiverLink(caregiver.id, patientId);

      const current = await calculateAndSaveRiskAssessment(patientId);
      const history = await getRiskHistory(patientId);
      const recommendations = await generateRecommendationsForPatient(patientId);
      res.json({ current, history, recommendations });
    })
  );

  router.get(
    '/caregivers/patients/:patientId/alerts',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const patientId = parsePositiveId(req.params.patientId, 'patient ID');
      await ensureActiveCaregiverLink(caregiver.id, patientId);
      await evaluateMissedDosesAndAlertsForPatient(patientId);
      res.json(await listAlertsForCaregiver(caregiver.id, patientId));
    })
  );

  router.get(
    '/caregivers/patients/:patientId/inventory',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const patientId = parsePositiveId(req.params.patientId, 'patient ID');
      await ensureActiveCaregiverLink(caregiver.id, patientId);
      res.json(await listInventoryForPatient(patientId));
    })
  );

  router.get(
    '/caregivers/patients/:patientId/report',
    authenticateJwt,
    requireRoles('CAREGIVER'),
    asyncHandler(async (req, res) => {
      const caregiver = await getCaregiverProfileForUser(req.user!.id);
      const patientId = parsePositiveId(req.params.patientId, 'patient ID');
      await ensureActiveCaregiverLink(caregiver.id, patientId);

      const period = (['daily', 'weekly', 'monthly', 'custom'].includes(String(req.query.period))
        ? String(req.query.period)
        : 'weekly') as 'daily' | 'weekly' | 'monthly' | 'custom';
      const from = typeof req.query.from === 'string' && dateRegex.test(req.query.from) ? req.query.from : undefined;
      const to = typeof req.query.to === 'string' && dateRegex.test(req.query.to) ? req.query.to : undefined;
      const report = await generatePatientReport(patientId, { period, from, to });
      if (!report) throw new HttpError(404, 'Patient not found');

      if (req.query.format === 'csv') {
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="smartmed-patient-${patientId}-${period}.csv"`);
        res.send(buildReportCsv(report));
        return;
      }
      res.json(report);
    })
  );

  // ======================== ADMIN SYSTEM MANAGEMENT ========================
  router.get(
    '/admin/status',
    authenticateJwt,
    requireRoles('ADMIN'),
    asyncHandler(async (_req, res) => {
      res.json({ part: 2, implemented: true, message: 'Admin monitoring, user management, and audit logs active.' });
    })
  );

  router.get(
    '/admin/dashboard',
    authenticateJwt,
    requireRoles('ADMIN'),
    asyncHandler(async (_req, res) => {
      const [usersStats, medsRow, rxRow, doseStats, notifStats, alertStats, recentLogs] = await Promise.all([
        queryOne<Record<string, unknown>>(`
          SELECT COUNT(*) AS total_users,
                 SUM(CASE WHEN active = 1 THEN 1 ELSE 0 END) AS active_users,
                 SUM(CASE WHEN role = 'PATIENT' THEN 1 ELSE 0 END) AS patients_count,
                 SUM(CASE WHEN role = 'CAREGIVER' THEN 1 ELSE 0 END) AS caregivers_count,
                 SUM(CASE WHEN role = 'ADMIN' THEN 1 ELSE 0 END) AS admins_count
          FROM users
        `),
        queryOne<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM medications WHERE active = 1`),
        queryOne<{ cnt: number }>(`SELECT COUNT(*) AS cnt FROM prescriptions WHERE active = 1`),
        queryOne<Record<string, unknown>>(`
          SELECT COUNT(*) AS total_doses,
                 SUM(CASE WHEN status IN ('TAKEN', 'LATE') THEN 1 ELSE 0 END) AS taken_doses,
                 SUM(CASE WHEN status = 'MISSED' THEN 1 ELSE 0 END) AS missed_doses
          FROM dose_logs
        `),
        queryOne<Record<string, unknown>>(`
          SELECT COUNT(*) AS total_notifications,
                 SUM(CASE WHEN status = 'SENT' THEN 1 ELSE 0 END) AS sent_notifications,
                 SUM(CASE WHEN status = 'MOCK_DELIVERY' THEN 1 ELSE 0 END) AS mock_notifications,
                 SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS failed_notifications
          FROM notifications
        `),
        queryOne<Record<string, unknown>>(`
          SELECT COUNT(*) AS total_alerts,
                 SUM(CASE WHEN status = 'OPEN' THEN 1 ELSE 0 END) AS open_alerts,
                 SUM(CASE WHEN status = 'ACKNOWLEDGED' THEN 1 ELSE 0 END) AS acknowledged_alerts,
                 SUM(CASE WHEN status = 'RESOLVED' THEN 1 ELSE 0 END) AS resolved_alerts
          FROM alerts
        `),
        listAuditLogs(15),
      ]);

      res.json({
        users: {
          total: Number(usersStats?.total_users || 0),
          active: Number(usersStats?.active_users || 0),
          patients: Number(usersStats?.patients_count || 0),
          caregivers: Number(usersStats?.caregivers_count || 0),
          admins: Number(usersStats?.admins_count || 0),
        },
        clinical: {
          activeMedications: Number(medsRow?.cnt || 0),
          activePrescriptions: Number(rxRow?.cnt || 0),
          totalDosesTracked: Number(doseStats?.total_doses || 0),
          takenDoses: Number(doseStats?.taken_doses || 0),
          missedDoses: Number(doseStats?.missed_doses || 0),
        },
        notifications: {
          total: Number(notifStats?.total_notifications || 0),
          sent: Number(notifStats?.sent_notifications || 0),
          mockDelivery: Number(notifStats?.mock_notifications || 0),
          failed: Number(notifStats?.failed_notifications || 0),
        },
        alerts: {
          total: Number(alertStats?.total_alerts || 0),
          open: Number(alertStats?.open_alerts || 0),
          acknowledged: Number(alertStats?.acknowledged_alerts || 0),
          resolved: Number(alertStats?.resolved_alerts || 0),
        },
        recentAuditLogs: recentLogs,
      });
    })
  );

  router.get(
    '/admin/users',
    authenticateJwt,
    requireRoles('ADMIN'),
    asyncHandler(async (req, res) => {
      const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
      const roleFilter = typeof req.query.role === 'string' && req.query.role !== 'ALL' ? req.query.role.toUpperCase() : null;

      let sql = `SELECT id, full_name, email, phone_number, role, active, created_at, updated_at FROM users WHERE 1=1`;
      const params: unknown[] = [];

      if (roleFilter && ['PATIENT', 'CAREGIVER', 'ADMIN'].includes(roleFilter)) {
        sql += ` AND role = ?`;
        params.push(roleFilter);
      }
      if (search) {
        sql += ` AND (LOWER(full_name) LIKE ? OR LOWER(email) LIKE ?)`;
        params.push(`%${search}%`, `%${search}%`);
      }
      sql += ` ORDER BY created_at DESC LIMIT 200`;

      const rows = await queryAll<Record<string, unknown>>(sql, params);
      res.json(
        rows.map((u) => ({
          id: u.id,
          fullName: u.full_name,
          email: u.email,
          phoneNumber: u.phone_number,
          role: u.role,
          active: Boolean(u.active),
          createdAt: u.created_at,
          updatedAt: u.updated_at,
        }))
      );
    })
  );

  router.patch(
    '/admin/users/:id/status',
    authenticateJwt,
    requireRoles('ADMIN'),
    asyncHandler(async (req, res) => {
      const targetId = parsePositiveId(req.params.id, 'ID');
      if (targetId === req.user!.id) {
        throw new HttpError(400, 'Administrators cannot deactivate their own active session account');
      }
      const parsed = userStatusSchema.parse(req.body);
      const existing = await queryOne<{ id: number; email: string }>(`SELECT id, email FROM users WHERE id = ?`, [targetId]);
      if (!existing) throw new HttpError(404, 'User not found');

      const now = new Date().toISOString();
      await executeSql(`UPDATE users SET active = ?, updated_at = ? WHERE id = ?`, [parsed.active ? 1 : 0, now, targetId]);

      await recordAuditLog({
        userId: req.user!.id,
        action: 'ADMIN_USER_STATUS_CHANGED',
        entityType: 'USER',
        entityId: targetId,
        metadata: { active: parsed.active },
      });

      res.json({ id: targetId, active: parsed.active });
    })
  );

  router.get(
    '/admin/notifications',
    authenticateJwt,
    requireRoles('ADMIN'),
    asyncHandler(async (_req, res) => {
      const rows = await queryAll<Record<string, unknown>>(
        `SELECT n.*, u.email AS user_email, u.full_name AS user_name
         FROM notifications n
         JOIN users u ON u.id = n.user_id
         ORDER BY n.created_at DESC, n.id DESC
         LIMIT 150`
      );
      res.json(
        rows.map((n) => ({
          id: n.id,
          userId: n.user_id,
          userName: n.user_name,
          userEmail: n.user_email,
          notificationType: n.notification_type,
          title: n.title,
          channel: n.channel,
          status: n.status,
          providerResponse: n.provider_response ?? null,
          isRead: Boolean(n.is_read),
          createdAt: n.created_at,
        }))
      );
    })
  );

  router.get(
    '/admin/audit-logs',
    authenticateJwt,
    requireRoles('ADMIN'),
    asyncHandler(async (req, res) => {
      const limit = req.query.limit ? Number(req.query.limit) : 100;
      res.json(await listAuditLogs(limit));
    })
  );

  // Global error handler
  router.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof z.ZodError) {
      res.status(400).json({
        error: 'Validation failed',
        message: err.issues[0]?.message || 'Invalid request payload',
        details: err.issues.map((i) => ({ field: i.path.join('.'), message: i.message })),
      });
      return;
    }
    if (err instanceof HttpError) {
      res.status(err.status).json({
        error: err.name,
        message: err.message,
      });
      return;
    }
    console.error('Unhandled API error:', err);
    res.status(500).json({
      error: 'Internal Server Error',
      message: 'An unexpected error occurred while processing your request.',
    });
  });

  return router;
}
