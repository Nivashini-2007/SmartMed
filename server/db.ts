import path from 'node:path';
import fs from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import mysql from 'mysql2/promise';

export type DbEngine = 'mysql' | 'sqlite';

export interface DbHealth {
  engine: DbEngine;
  connected: boolean;
  databaseName: string;
  note?: string;
}

let mysqlPool: mysql.Pool | null = null;
let sqliteDb: DatabaseSync | null = null;
let activeEngine: DbEngine = 'sqlite';
let dbName = process.env.DB_NAME || 'smartmed';

function convertMysqlPlaceholdersToSqlite(sql: string): string {
  return sql;
}

const SQLITE_SCHEMA = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone_number TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS patient_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  date_of_birth TEXT NULL,
  emergency_contact_name TEXT NULL,
  emergency_contact_phone TEXT NULL,
  timezone TEXT NOT NULL DEFAULT 'UTC',
  reminder_lead_minutes INTEGER NOT NULL DEFAULT 15,
  preferred_reminder_channel TEXT NOT NULL DEFAULT 'IN_APP',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS caregiver_profiles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL UNIQUE,
  relationship TEXT NOT NULL DEFAULT 'Family Caregiver',
  notes TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS caregiver_patients (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  caregiver_id INTEGER NOT NULL,
  relationship_label TEXT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  invited_by_user_id INTEGER NOT NULL,
  responded_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (patient_id, caregiver_id),
  FOREIGN KEY (patient_id) REFERENCES patient_profiles (id) ON DELETE CASCADE,
  FOREIGN KEY (caregiver_id) REFERENCES caregiver_profiles (id) ON DELETE CASCADE,
  FOREIGN KEY (invited_by_user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS medications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  medication_name TEXT NOT NULL,
  generic_name TEXT NULL,
  strength TEXT NOT NULL,
  dosage_form TEXT NOT NULL,
  instructions TEXT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES patient_profiles (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS prescriptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  medication_id INTEGER NOT NULL,
  dosage_amount REAL NOT NULL,
  dosage_unit TEXT NOT NULL,
  frequency TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NULL,
  instructions TEXT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES patient_profiles (id) ON DELETE CASCADE,
  FOREIGN KEY (medication_id) REFERENCES medications (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS medication_schedules (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  prescription_id INTEGER NOT NULL,
  scheduled_time TEXT NOT NULL,
  days_of_week TEXT NOT NULL DEFAULT 'MON,TUE,WED,THU,FRI,SAT,SUN',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (prescription_id, scheduled_time, days_of_week),
  FOREIGN KEY (prescription_id) REFERENCES prescriptions (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS dose_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  schedule_id INTEGER NOT NULL,
  patient_id INTEGER NOT NULL,
  scheduled_timestamp TEXT NOT NULL,
  effective_due_timestamp TEXT NOT NULL,
  actual_taken_timestamp TEXT NULL,
  status TEXT NOT NULL DEFAULT 'PENDING',
  notes TEXT NULL,
  snooze_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (schedule_id, scheduled_timestamp),
  FOREIGN KEY (schedule_id) REFERENCES medication_schedules (id) ON DELETE CASCADE,
  FOREIGN KEY (patient_id) REFERENCES patient_profiles (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS revoked_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_jti TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NOT NULL,
  dose_id INTEGER NULL,
  notification_type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  channel TEXT NOT NULL DEFAULT 'IN_APP',
  status TEXT NOT NULL DEFAULT 'PENDING',
  is_read INTEGER NOT NULL DEFAULT 0,
  read_at TEXT NULL,
  idempotency_key TEXT NULL UNIQUE,
  provider_response TEXT NULL,
  scheduled_timestamp TEXT NOT NULL,
  sent_timestamp TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  FOREIGN KEY (dose_id) REFERENCES dose_logs (id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS alerts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  caregiver_id INTEGER NULL,
  dose_id INTEGER NULL,
  alert_type TEXT NOT NULL,
  severity TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'OPEN',
  idempotency_key TEXT NULL UNIQUE,
  acknowledged_at TEXT NULL,
  resolved_at TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES patient_profiles (id) ON DELETE CASCADE,
  FOREIGN KEY (caregiver_id) REFERENCES caregiver_profiles (id) ON DELETE CASCADE,
  FOREIGN KEY (dose_id) REFERENCES dose_logs (id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS medication_inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  medication_id INTEGER NOT NULL,
  quantity_remaining REAL NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'tablets',
  daily_consumption REAL NOT NULL DEFAULT 1,
  reorder_threshold REAL NOT NULL DEFAULT 7,
  last_updated TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (patient_id, medication_id),
  FOREIGN KEY (patient_id) REFERENCES patient_profiles (id) ON DELETE CASCADE,
  FOREIGN KEY (medication_id) REFERENCES medications (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS refill_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  inventory_id INTEGER NOT NULL,
  quantity_added REAL NOT NULL,
  previous_quantity REAL NOT NULL,
  new_quantity REAL NOT NULL,
  refill_date TEXT NOT NULL,
  notes TEXT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (inventory_id) REFERENCES medication_inventory (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS risk_assessments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  score REAL NULL,
  risk_level TEXT NOT NULL,
  explanation TEXT NOT NULL,
  assessment_period TEXT NOT NULL DEFAULT 'LAST_14_DAYS',
  calculated_timestamp TEXT NOT NULL,
  FOREIGN KEY (patient_id) REFERENCES patient_profiles (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS reminder_recommendations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  patient_id INTEGER NOT NULL,
  recommendation_type TEXT NOT NULL,
  title TEXT NOT NULL,
  reason TEXT NOT NULL,
  suggested_action TEXT NOT NULL,
  supporting_metric TEXT NULL,
  dismissed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (patient_id) REFERENCES patient_profiles (id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NULL,
  metadata TEXT NULL,
  timestamp TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE SET NULL
);
`;

export async function initDatabase(customSqlitePath?: string): Promise<void> {
  const host = process.env.DB_HOST;
  const user = process.env.DB_USERNAME;
  const password = process.env.DB_PASSWORD;
  const port = Number(process.env.DB_PORT || 3306);
  dbName = process.env.DB_NAME || 'smartmed';

  if (host && user && !customSqlitePath) {
    try {
      mysqlPool = mysql.createPool({
        host,
        port,
        user,
        password: password || '',
        database: dbName,
        waitForConnections: true,
        connectionLimit: 10,
        timezone: 'Z',
      });
      await mysqlPool.query('SELECT 1');
      activeEngine = 'mysql';
      return;
    } catch (err) {
      console.warn('MySQL connection unavailable in runtime; falling back to local SQLite store:', (err as Error).message);
      mysqlPool = null;
    }
  }

  const dbFilePath = customSqlitePath || path.resolve(process.cwd(), 'data', 'smartmed.db');
  if (dbFilePath !== ':memory:') {
    fs.mkdirSync(path.dirname(dbFilePath), { recursive: true });
  }
  sqliteDb = new DatabaseSync(dbFilePath);
  sqliteDb.exec(SQLITE_SCHEMA);
  activeEngine = 'sqlite';
}

export function getDbEngine(): DbEngine {
  return activeEngine;
}

export async function checkDbHealth(): Promise<DbHealth> {
  if (activeEngine === 'mysql' && mysqlPool) {
    try {
      await mysqlPool.query('SELECT 1');
      return { engine: 'mysql', connected: true, databaseName: dbName };
    } catch (err) {
      return {
        engine: 'mysql',
        connected: false,
        databaseName: dbName,
        note: (err as Error).message,
      };
    }
  }
  if (sqliteDb) {
    try {
      sqliteDb.prepare('SELECT 1').get();
      return {
        engine: 'sqlite',
        connected: true,
        databaseName: dbName,
        note: 'Using local relational SQLite fallback in sandbox (MySQL 8.x Flyway schema included in backend/)',
      };
    } catch (err) {
      return {
        engine: 'sqlite',
        connected: false,
        databaseName: dbName,
        note: (err as Error).message,
      };
    }
  }
  return { engine: activeEngine, connected: false, databaseName: dbName };
}

export async function queryAll<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (activeEngine === 'mysql' && mysqlPool) {
    const [rows] = await mysqlPool.execute(sql, params as (string | number | boolean | null)[]);
    return rows as T[];
  }
  if (!sqliteDb) throw new Error('Database not initialized');
  const stmt = sqliteDb.prepare(convertMysqlPlaceholdersToSqlite(sql));
  return stmt.all(...(params as (string | number | null)[])) as T[];
}

export async function queryOne<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | null> {
  const rows = await queryAll<T>(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

export async function executeSql(
  sql: string,
  params: unknown[] = []
): Promise<{ insertId: number; changes: number }> {
  if (activeEngine === 'mysql' && mysqlPool) {
    const [result] = await mysqlPool.execute(sql, params as (string | number | boolean | null)[]);
    const header = result as mysql.ResultSetHeader;
    return { insertId: Number(header.insertId || 0), changes: Number(header.affectedRows || 0) };
  }
  if (!sqliteDb) throw new Error('Database not initialized');
  const stmt = sqliteDb.prepare(convertMysqlPlaceholdersToSqlite(sql));
  const res = stmt.run(...(params as (string | number | null)[]));
  return { insertId: Number(res.lastInsertRowid || 0), changes: Number(res.changes || 0) };
}

export async function withTransaction<T>(fn: () => Promise<T>): Promise<T> {
  if (activeEngine === 'mysql' && mysqlPool) {
    const conn = await mysqlPool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await fn();
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }
  if (!sqliteDb) throw new Error('Database not initialized');
  sqliteDb.exec('BEGIN');
  try {
    const result = await fn();
    sqliteDb.exec('COMMIT');
    return result;
  } catch (err) {
    sqliteDb.exec('ROLLBACK');
    throw err;
  }
}

export function closeDatabase(): void {
  if (sqliteDb) {
    sqliteDb.close();
    sqliteDb = null;
  }
  if (mysqlPool) {
    void mysqlPool.end();
    mysqlPool = null;
  }
}
