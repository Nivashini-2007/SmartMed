import { executeSql, queryAll } from './db';

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'confirmpassword',
  'token',
  'jwt',
  'secret',
  'authorization',
  'apikey',
]);

function sanitizeMetadata(meta?: Record<string, unknown>): string | null {
  if (!meta) return null;
  const safe: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(meta)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) continue;
    safe[key] = val;
  }
  return JSON.stringify(safe);
}

export async function recordAuditLog(params: {
  userId?: number | null;
  action: string;
  entityType: string;
  entityId?: string | number | null;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  const now = new Date().toISOString();
  await executeSql(
    `INSERT INTO audit_logs (user_id, action, entity_type, entity_id, metadata, timestamp)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [
      params.userId ?? null,
      params.action,
      params.entityType,
      params.entityId != null ? String(params.entityId) : null,
      sanitizeMetadata(params.metadata),
      now,
    ]
  );
}

export async function listAuditLogs(limit = 100) {
  const rows = await queryAll<Record<string, unknown>>(
    `SELECT al.*, u.email AS user_email, u.full_name AS user_name, u.role AS user_role
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     ORDER BY al.timestamp DESC
     LIMIT ?`,
    [Math.min(500, Math.max(1, limit))]
  );
  return rows.map((r) => ({
    id: r.id,
    userId: r.user_id ?? null,
    userEmail: r.user_email ?? null,
    userName: r.user_name ?? null,
    userRole: r.user_role ?? null,
    action: r.action,
    entityType: r.entity_type,
    entityId: r.entity_id ?? null,
    metadata: r.metadata ? safeJsonParse(String(r.metadata)) : null,
    timestamp: r.timestamp,
  }));
}

function safeJsonParse(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}
