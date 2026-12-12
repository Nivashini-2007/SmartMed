import nodemailer from 'nodemailer';
import { executeSql, queryAll, queryOne } from './db';

export type NotificationType =
  | 'MEDICATION_REMINDER'
  | 'MISSED_DOSE'
  | 'CAREGIVER_ALERT'
  | 'REFILL_REMINDER'
  | 'SYSTEM_NOTIFICATION';

export type NotificationChannel = 'IN_APP' | 'EMAIL' | 'SMS';

interface DispatchResult {
  status: 'SENT' | 'MOCK_DELIVERY' | 'FAILED';
  providerResponse: string;
}

class InAppNotificationService {
  async send(): Promise<DispatchResult> {
    return {
      status: 'SENT',
      providerResponse: 'Delivered to in-app notification center',
    };
  }
}

class EmailNotificationService {
  async send(toEmail: string, subject: string, text: string): Promise<DispatchResult> {
    const host = process.env.MAIL_HOST?.trim();
    const user = process.env.MAIL_USERNAME?.trim();
    const pass = process.env.MAIL_PASSWORD?.trim();
    const port = Number(process.env.MAIL_PORT || 587);
    const from = process.env.MAIL_FROM?.trim() || 'noreply@smartmed.local';

    if (!host || !user || !pass) {
      return {
        status: 'MOCK_DELIVERY',
        providerResponse: `[MOCK_EMAIL] SMTP credentials not configured; email to ${toEmail} simulated only.`,
      };
    }

    try {
      const transporter = nodemailer.createTransport({
        host,
        port,
        secure: port === 465,
        auth: { user, pass },
      });
      const info = await transporter.sendMail({ from, to: toEmail, subject, text });
      return {
        status: 'SENT',
        providerResponse: `SMTP accepted (${info.messageId})`,
      };
    } catch (err) {
      return {
        status: 'FAILED',
        providerResponse: `SMTP error: ${(err as Error).message}`,
      };
    }
  }
}

class SmsNotificationService {
  async send(toPhone: string, body: string): Promise<DispatchResult> {
    const sid = process.env.TWILIO_ACCOUNT_SID?.trim();
    const token = process.env.TWILIO_AUTH_TOKEN?.trim();
    const from = process.env.TWILIO_FROM_NUMBER?.trim();

    if (!sid || !token || !from) {
      return {
        status: 'MOCK_DELIVERY',
        providerResponse: `[MOCK_SMS] Twilio credentials unavailable; SMS to ${toPhone} was NOT sent externally.`,
      };
    }

    try {
      const form = new URLSearchParams({ To: toPhone, From: from, Body: body });
      const authHeader = Buffer.from(`${sid}:${token}`).toString('base64');
      const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${authHeader}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
      });
      if (!resp.ok) {
        const errText = await resp.text();
        return { status: 'FAILED', providerResponse: `Twilio error (${resp.status}): ${errText.slice(0, 140)}` };
      }
      const data = (await resp.json()) as { sid?: string };
      return {
        status: 'SENT',
        providerResponse: `Twilio SID ${data.sid || 'accepted'}`,
      };
    } catch (err) {
      return {
        status: 'FAILED',
        providerResponse: `Twilio request failed: ${(err as Error).message}`,
      };
    }
  }
}

const inAppService = new InAppNotificationService();
const emailService = new EmailNotificationService();
const smsService = new SmsNotificationService();

export async function createAndDispatchNotification(params: {
  userId: number;
  doseId?: number | null;
  type: NotificationType;
  title: string;
  message: string;
  channel: NotificationChannel;
  scheduledTimestamp?: string;
  idempotencyKey?: string;
}): Promise<{ created: boolean; notificationId?: number }> {
  if (params.idempotencyKey) {
    const existing = await queryOne<{ id: number }>(
      `SELECT id FROM notifications WHERE idempotency_key = ?`,
      [params.idempotencyKey]
    );
    if (existing) {
      return { created: false, notificationId: existing.id };
    }
  }

  const user = await queryOne<{ id: number; email: string; phone_number: string }>(
    `SELECT id, email, phone_number FROM users WHERE id = ?`,
    [params.userId]
  );
  if (!user) return { created: false };

  let dispatch: DispatchResult;
  if (params.channel === 'EMAIL') {
    dispatch = await emailService.send(user.email, params.title, params.message);
  } else if (params.channel === 'SMS') {
    dispatch = await smsService.send(user.phone_number, `${params.title}: ${params.message}`);
  } else {
    dispatch = await inAppService.send();
  }

  const now = new Date().toISOString();
  const scheduled = params.scheduledTimestamp || now;
  const sentAt = dispatch.status === 'FAILED' ? null : now;

  const ins = await executeSql(
    `INSERT INTO notifications (user_id, dose_id, notification_type, title, message, channel, status, is_read, idempotency_key, provider_response, scheduled_timestamp, sent_timestamp, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)`,
    [
      params.userId,
      params.doseId ?? null,
      params.type,
      params.title,
      params.message,
      params.channel,
      dispatch.status,
      params.idempotencyKey ?? null,
      dispatch.providerResponse,
      scheduled,
      sentAt,
      now,
    ]
  );

  return { created: true, notificationId: ins.insertId };
}

/**
 * Identifies upcoming PENDING/SNOOZED doses within the patient's reminder lead window
 * and generates idempotent notifications without duplicates.
 */
export async function generateUpcomingRemindersForPatient(patientId: number): Promise<number> {
  const patient = await queryOne<{
    id: number;
    user_id: number;
    reminder_lead_minutes: number;
    preferred_reminder_channel: NotificationChannel;
  }>(
    `SELECT id, user_id, reminder_lead_minutes, preferred_reminder_channel FROM patient_profiles WHERE id = ?`,
    [patientId]
  );
  if (!patient) return 0;

  const leadMin = Math.max(0, Number(patient.reminder_lead_minutes ?? 15));
  const nowMs = Date.now();
  const windowEndIso = new Date(nowMs + leadMin * 60 * 1000).toISOString();
  // Also catch doses that are currently due (within last 2 hours) and still pending
  const windowStartIso = new Date(nowMs - 120 * 60 * 1000).toISOString();

  const dueDoses = await queryAll<{
    dose_id: number;
    effective_due_timestamp: string;
    medication_name: string;
    strength: string;
    dosage_amount: number;
    dosage_unit: string;
  }>(
    `SELECT dl.id AS dose_id,
            dl.effective_due_timestamp,
            m.medication_name,
            m.strength,
            p.dosage_amount,
            p.dosage_unit
     FROM dose_logs dl
     JOIN medication_schedules ms ON ms.id = dl.schedule_id
     JOIN prescriptions p ON p.id = ms.prescription_id
     JOIN medications m ON m.id = p.medication_id
     WHERE dl.patient_id = ?
       AND dl.status IN ('PENDING', 'SNOOZED')
       AND dl.effective_due_timestamp >= ?
       AND dl.effective_due_timestamp <= ?`,
    [patientId, windowStartIso, windowEndIso]
  );

  let created = 0;
  const preferredChannel: NotificationChannel = (['IN_APP', 'EMAIL', 'SMS'].includes(patient.preferred_reminder_channel)
    ? patient.preferred_reminder_channel
    : 'IN_APP') as NotificationChannel;

  for (const d of dueDoses) {
    // Always deliver IN_APP reminder + preferred external channel if selected
    const inAppKey = `MED_REMINDER:${d.dose_id}:IN_APP`;
    const r1 = await createAndDispatchNotification({
      userId: patient.user_id,
      doseId: d.dose_id,
      type: 'MEDICATION_REMINDER',
      title: `Medication reminder: ${d.medication_name} ${d.strength}`,
      message: `Scheduled dose of ${d.dosage_amount} ${d.dosage_unit} is due.`,
      channel: 'IN_APP',
      scheduledTimestamp: d.effective_due_timestamp,
      idempotencyKey: inAppKey,
    });
    if (r1.created) created++;

    if (preferredChannel !== 'IN_APP') {
      const extKey = `MED_REMINDER:${d.dose_id}:${preferredChannel}`;
      const r2 = await createAndDispatchNotification({
        userId: patient.user_id,
        doseId: d.dose_id,
        type: 'MEDICATION_REMINDER',
        title: `Medication reminder: ${d.medication_name} ${d.strength}`,
        message: `Scheduled dose of ${d.dosage_amount} ${d.dosage_unit} is due.`,
        channel: preferredChannel,
        scheduledTimestamp: d.effective_due_timestamp,
        idempotencyKey: extKey,
      });
      if (r2.created) created++;
    }
  }

  return created;
}

export async function listNotificationsForUser(userId: number, unreadOnly = false) {
  const rows = await queryAll<Record<string, unknown>>(
    `SELECT * FROM notifications WHERE user_id = ? ${unreadOnly ? 'AND is_read = 0' : ''} ORDER BY created_at DESC, id DESC LIMIT 100`,
    [userId]
  );
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id,
    doseId: r.dose_id ?? null,
    notificationType: r.notification_type,
    title: r.title,
    message: r.message,
    channel: r.channel,
    status: r.status,
    isRead: Boolean(r.is_read),
    readAt: r.read_at ?? null,
    providerResponse: r.provider_response ?? null,
    scheduledTimestamp: r.scheduled_timestamp,
    sentTimestamp: r.sent_timestamp ?? null,
    createdAt: r.created_at,
  }));
}

export async function getUnreadNotificationCount(userId: number): Promise<number> {
  const row = await queryOne<{ cnt: number }>(
    `SELECT COUNT(*) AS cnt FROM notifications WHERE user_id = ? AND is_read = 0`,
    [userId]
  );
  return Number(row?.cnt || 0);
}

export async function markNotificationRead(userId: number, notificationId: number): Promise<boolean> {
  const now = new Date().toISOString();
  const res = await executeSql(
    `UPDATE notifications SET is_read = 1, read_at = ? WHERE id = ? AND user_id = ?`,
    [now, notificationId, userId]
  );
  return res.changes > 0;
}

export async function markAllNotificationsRead(userId: number): Promise<number> {
  const now = new Date().toISOString();
  const res = await executeSql(
    `UPDATE notifications SET is_read = 1, read_at = ? WHERE user_id = ? AND is_read = 0`,
    [now, userId]
  );
  return res.changes;
}
