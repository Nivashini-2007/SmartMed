import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { queryOne, executeSql } from './db';

export type UserRole = 'PATIENT' | 'CAREGIVER' | 'ADMIN';

export interface AuthTokenPayload {
  sub: string;
  userId: number;
  email: string;
  role: UserRole;
  jti: string;
  exp?: number;
}

export interface AuthenticatedRequest extends Request {
  user?: {
    id: number;
    email: string;
    role: UserRole;
    fullName: string;
    jti: string;
    exp: number;
  };
}

const runtimeFallbackSecret = crypto.randomBytes(32).toString('hex');

function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return configured;
  }
  return runtimeFallbackSecret;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, 10);
}

export async function verifyPassword(plain: string, hash: string): Promise<boolean> {
  return bcrypt.compare(plain, hash);
}

export function signAuthToken(user: { id: number; email: string; role: UserRole }): { token: string; jti: string; expiresAt: string } {
  const jti = crypto.randomUUID();
  const payload: AuthTokenPayload = {
    sub: String(user.id),
    userId: user.id,
    email: user.email,
    role: user.role,
    jti,
  };
  const token = jwt.sign(payload, getJwtSecret(), { expiresIn: '24h' });
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  return { token, jti, expiresAt };
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  return jwt.verify(token, getJwtSecret()) as AuthTokenPayload;
}

export async function revokeToken(jti: string, expiresAtIso: string): Promise<void> {
  await executeSql(
    `INSERT OR IGNORE INTO revoked_tokens (token_jti, expires_at) VALUES (?, ?)`,
    [jti, expiresAtIso]
  ).catch(async () => {
    await executeSql(
      `INSERT IGNORE INTO revoked_tokens (token_jti, expires_at) VALUES (?, ?)`,
      [jti, expiresAtIso]
    );
  });
}

export async function isTokenRevoked(jti: string): Promise<boolean> {
  const row = await queryOne<{ id: number }>(
    `SELECT id FROM revoked_tokens WHERE token_jti = ?`,
    [jti]
  );
  return Boolean(row);
}

export async function authenticateJwt(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required', message: 'Missing or invalid Authorization Bearer token' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  try {
    const decoded = verifyAuthToken(token);
    if (!decoded.jti || (await isTokenRevoked(decoded.jti))) {
      res.status(401).json({ error: 'Token revoked', message: 'Your session has been signed out. Please sign in again.' });
      return;
    }
    const userRow = await queryOne<{ id: number; email: string; role: UserRole; full_name: string; active: number }>(
      `SELECT id, email, role, full_name, active FROM users WHERE id = ?`,
      [decoded.userId]
    );
    if (!userRow || !userRow.active) {
      res.status(401).json({ error: 'Unauthorized', message: 'Account not found or inactive' });
      return;
    }
    req.user = {
      id: userRow.id,
      email: userRow.email,
      role: userRow.role,
      fullName: userRow.full_name,
      jti: decoded.jti,
      exp: decoded.exp || Math.floor(Date.now() / 1000) + 3600,
    };
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token', message: 'Session token is invalid or expired' });
  }
}

export function requireRoles(...roles: UserRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Unauthorized', message: 'Authentication required' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: 'Forbidden', message: `Access denied for role ${req.user.role}` });
      return;
    }
    next();
  };
}
