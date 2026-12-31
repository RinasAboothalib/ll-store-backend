import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;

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

export function getAuthStatus(): { configured: boolean; source: 'env' | 'setup' | 'none' } {
  if (getEnvAdmin()) return { configured: true, source: 'env' };
  if (g.__llShopClaimedAdmin) return { configured: true, source: 'setup' };
  return { configured: false, source: 'none' };
}

export function claimInitialAdmin(username: string, password: string): boolean {
  if (getEnvAdmin() || g.__llShopClaimedAdmin) return false;
  const { saltHex, hashHex } = hashPassword(password);
  g.__llShopClaimedAdmin = { username, saltHex, hashHex };
  return true;
}

export function changeClaimedPassword(
  currentPassword: string,
  newPassword: string
): { ok: true; username: string } | { ok: false; status: number; error: string } {
  if (getEnvAdmin()) {
    return {
      ok: false,
      status: 409,
      error:
        'Password is managed via Settings -> Secrets (ADMIN_PASSWORD). Update it in Secrets and restart.',
    };
  }
  const saved = g.__llShopClaimedAdmin;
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
  g.__llShopClaimedAdmin = { username: saved.username, saltHex, hashHex };
  sessions.clear();
  return { ok: true, username: saved.username };
}

export function verifyCredentials(username: string, password: string): string | null {
  const envAdmin = getEnvAdmin();
  if (envAdmin) {
    const ok = safeEqualText(username, envAdmin.username) && safeEqualText(password, envAdmin.password);
    return ok ? envAdmin.username : null;
  }
  if (g.__llShopClaimedAdmin) {
    const saved = g.__llShopClaimedAdmin;
    const ok =
      safeEqualText(username, saved.username) &&
      safeEqualHash(password, saved.saltHex, saved.hashHex);
    return ok ? saved.username : null;
  }
  return null;
}

export function issueSession(username: string): { token: string; expiresAt: number } {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  sessions.set(token, { username, expiresAt });
  return { token, expiresAt };
}

export function readBearerToken(req: NextRequest): string | null {
  const header = req.headers.get('authorization');
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

export function verifyRequestSession(req: NextRequest): SessionRecord | null {
  const token = readBearerToken(req);
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return session;
}

export function revokeSession(req: NextRequest): void {
  const token = readBearerToken(req);
  if (token) sessions.delete(token);
}

export function revokeAllSessions(): void {
  sessions.clear();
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
