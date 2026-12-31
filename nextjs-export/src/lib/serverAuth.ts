import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { ensureDatabaseSchema } from '@/lib/db';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;
const ADMIN_CREDENTIAL_ROW_ID = 'default';

interface StoredAdminCredential {
  username: string;
  saltHex: string;
  hashHex: string;
}

interface SessionRecord {
  username: string;
  expiresAt: number;
}

interface AttemptRecord {
  count: number;
  resetAt: number;
}

const g = globalThis as unknown as {
  __llShopClaimedAdmin?: StoredAdminCredential | null;
  __llShopSessions?: Map<string, SessionRecord>;
  __llShopAttempts?: Map<string, AttemptRecord>;
};

const sessions = (g.__llShopSessions ??= new Map<string, SessionRecord>());
const attempts = (g.__llShopAttempts ??= new Map<string, AttemptRecord>());

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function hashPassword(password: string, saltHex?: string): { saltHex: string; hashHex: string } {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return { saltHex: salt.toString('hex'), hashHex: derived.toString('hex') };
}

function safeEqualText(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) {
    crypto.timingSafeEqual(aBuf, Buffer.alloc(aBuf.length));
    return false;
  }
  return crypto.timingSafeEqual(aBuf, bBuf);
}

function safeEqualHash(password: string, saltHex: string, expectedHex: string): boolean {
  const { hashHex } = hashPassword(password, saltHex);
  const aBuf = Buffer.from(hashHex, 'hex');
  const bBuf = Buffer.from(expectedHex, 'hex');
  if (aBuf.length !== bBuf.length) return false;
  return crypto.timingSafeEqual(aBuf, bBuf);
}

export function getEnvAdmin(): { username: string; password: string } | null {
  const username = (process.env.ADMIN_USERNAME || '').trim();
  const password = process.env.ADMIN_PASSWORD || '';
  return username && password ? { username, password } : null;
}

async function getClaimedAdmin(): Promise<StoredAdminCredential | null> {
  const pool = await ensureDatabaseSchema().catch(() => null);
  if (pool) {
    const res = await pool.query(
      'SELECT username, salt_hex, hash_hex FROM admin_credentials WHERE id = $1 LIMIT 1',
      [ADMIN_CREDENTIAL_ROW_ID]
    );
    const row = res.rows[0] as Record<string, unknown> | undefined;
    if (row) {
      return {
        username: String(row.username),
        saltHex: String(row.salt_hex),
        hashHex: String(row.hash_hex),
      };
    }
    return null;
  }
  return g.__llShopClaimedAdmin ?? null;
}

export async function getAuthStatus(): Promise<{
  configured: boolean;
  source: 'env' | 'setup' | 'none';
}> {
  if (getEnvAdmin()) return { configured: true, source: 'env' };
  const claimed = await getClaimedAdmin();
  if (claimed) return { configured: true, source: 'setup' };
  return { configured: false, source: 'none' };
}

export async function claimInitialAdmin(username: string, password: string): Promise<boolean> {
  if (getEnvAdmin()) return false;
  const existing = await getClaimedAdmin();
  if (existing) return false;

  const { saltHex, hashHex } = hashPassword(password);
  const pool = await ensureDatabaseSchema().catch(() => null);
  if (pool) {
    const res = await pool.query(
      `INSERT INTO admin_credentials (id, username, salt_hex, hash_hex)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [ADMIN_CREDENTIAL_ROW_ID, username, saltHex, hashHex]
    );
    return (res.rowCount ?? 0) > 0;
  }

  g.__llShopClaimedAdmin = { username, saltHex, hashHex };
  return true;
}

export async function changeClaimedPassword(
  currentPassword: string,
  newPassword: string
): Promise<{ ok: true; username: string } | { ok: false; status: number; error: string }> {
  if (getEnvAdmin()) {
    return {
      ok: false,
      status: 409,
      error:
        'Password is managed via environment variables (ADMIN_PASSWORD). Update it in Project Settings and redeploy.',
    };
  }

  const saved = await getClaimedAdmin();
  if (!saved) {
    return {
      ok: false,
      status: 409,
      error: 'No in-app admin account is active.',
    };
  }

  if (!safeEqualHash(currentPassword, saved.saltHex, saved.hashHex)) {
    return {
      ok: false,
      status: 401,
      error: 'Current password is incorrect.',
    };
  }

  const { saltHex, hashHex } = hashPassword(newPassword);
  const pool = await ensureDatabaseSchema().catch(() => null);
  if (pool) {
    await pool.query(
      `UPDATE admin_credentials SET salt_hex = $1, hash_hex = $2, updated_at = NOW() WHERE id = $3`,
      [saltHex, hashHex, ADMIN_CREDENTIAL_ROW_ID]
    );
    await pool.query('DELETE FROM admin_sessions');
  } else {
    g.__llShopClaimedAdmin = { username: saved.username, saltHex, hashHex };
    sessions.clear();
  }

  return { ok: true, username: saved.username };
}

export async function verifyCredentials(username: string, password: string): Promise<string | null> {
  const envAdmin = getEnvAdmin();
  if (envAdmin) {
    const ok =
      safeEqualText(username, envAdmin.username) && safeEqualText(password, envAdmin.password);
    return ok ? envAdmin.username : null;
  }

  const saved = await getClaimedAdmin();
  if (saved) {
    const ok =
      safeEqualText(username, saved.username) &&
      safeEqualHash(password, saved.saltHex, saved.hashHex);
    return ok ? saved.username : null;
  }
  return null;
}

export async function issueSession(
  username: string
): Promise<{ token: string; expiresAt: number }> {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;

  const pool = await ensureDatabaseSchema().catch(() => null);
  if (pool) {
    const tokenHash = hashToken(token);
    await pool.query(
      `INSERT INTO admin_sessions (token_hash, username, expires_at) VALUES ($1, $2, $3)`,
      [tokenHash, username, expiresAt]
    );
    await pool.query('DELETE FROM admin_sessions WHERE expires_at < $1', [Date.now()]);
  } else {
    sessions.set(token, { username, expiresAt });
  }

  return { token, expiresAt };
}

export function readBearerToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization');
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export async function verifyRequestSession(req: NextRequest): Promise<SessionRecord | null> {
  const token = readBearerToken(req);
  if (!token) return null;

  const pool = await ensureDatabaseSchema().catch(() => null);
  if (pool) {
    const tokenHash = hashToken(token);
    const res = await pool.query(
      'SELECT username, expires_at FROM admin_sessions WHERE token_hash = $1 LIMIT 1',
      [tokenHash]
    );
    const row = res.rows[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    const expiresAt = Number(row.expires_at);
    if (Date.now() > expiresAt) {
      await pool.query('DELETE FROM admin_sessions WHERE token_hash = $1', [tokenHash]);
      return null;
    }
    return { username: String(row.username), expiresAt };
  }

  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return session;
}

export async function revokeSession(req: NextRequest): Promise<void> {
  const token = readBearerToken(req);
  if (!token) return;
  const pool = await ensureDatabaseSchema().catch(() => null);
  if (pool) {
    await pool.query('DELETE FROM admin_sessions WHERE token_hash = $1', [hashToken(token)]);
  } else {
    sessions.delete(token);
  }
}

export async function revokeAllSessions(): Promise<void> {
  const pool = await ensureDatabaseSchema().catch(() => null);
  if (pool) {
    await pool.query('DELETE FROM admin_sessions');
  } else {
    sessions.clear();
  }
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return req.headers.get('x-real-ip') || 'unknown';
}

export function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const record = attempts.get(ip);
  if (!record || now > record.resetAt) {
    attempts.set(ip, { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true };
  }
  if (record.count >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((record.resetAt - now) / 1000) };
  }
  return { allowed: true };
}

export function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const record = attempts.get(ip);
  if (!record || now > record.resetAt) {
    attempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return;
  }
  record.count += 1;
}

export function clearAttempts(ip: string): void {
  attempts.delete(ip);
}
