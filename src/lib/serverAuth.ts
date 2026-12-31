import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { NextRequest } from 'next/server';
import { ensureDatabaseSchema, getPgPool, hasDatabaseConfig } from '@/lib/db';
import type { AuthStatus, AuthUser } from '@/types/catalog';

export const SESSION_COOKIE_NAME = 'll_admin_session';
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
const RATE_LIMIT_MAX_ATTEMPTS = 10;

interface StoredCredential {
  username: string;
  passwordHash: string;
}

interface StoredSession {
  username: string;
  expiresAt: number;
}

interface RateLimitEntry {
  attempts: number;
  resetAt: number;
}

declare global {
  var __llShopMemoryCredential: StoredCredential | undefined;
  var __llShopMemorySessions: Map<string, StoredSession> | undefined;
  var __llShopRateLimits: Map<string, RateLimitEntry> | undefined;
}

function getMemorySessions(): Map<string, StoredSession> {
  if (!globalThis.__llShopMemorySessions) {
    globalThis.__llShopMemorySessions = new Map();
  }
  return globalThis.__llShopMemorySessions;
}

function getRateLimits(): Map<string, RateLimitEntry> {
  if (!globalThis.__llShopRateLimits) {
    globalThis.__llShopRateLimits = new Map();
  }
  return globalThis.__llShopRateLimits;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = scryptSync(password, salt, 64);
  const stored = Buffer.from(keyHex, 'hex');
  if (derived.length !== stored.length) return false;
  return timingSafeEqual(derived, stored);
}

function safeCompareStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export function getEnvCredentials(): { username: string; password: string } | null {
  const username = process.env.ADMIN_USERNAME?.trim();
  const password = process.env.ADMIN_PASSWORD;
  if (username && password && password.length > 0) {
    return { username, password };
  }
  return null;
}

async function getPersistedCredential(): Promise<StoredCredential | null> {
  if (hasDatabaseConfig()) {
    await ensureDatabaseSchema();
    const res = await getPgPool().query(
      "SELECT username, password_hash FROM admin_credentials WHERE id = 'primary' LIMIT 1"
    );
    const row = res.rows[0];
    if (row) {
      return {
        username: String(row.username),
        passwordHash: String(row.password_hash),
      };
    }
    return null;
  }
  return globalThis.__llShopMemoryCredential ?? null;
}

async function savePersistedCredential(username: string, passwordHash: string): Promise<void> {
  if (hasDatabaseConfig()) {
    await ensureDatabaseSchema();
    await getPgPool().query(
      `INSERT INTO admin_credentials (id, username, password_hash, updated_at)
       VALUES ('primary', $1, $2, NOW())
       ON CONFLICT (id) DO UPDATE SET
         username = EXCLUDED.username,
         password_hash = EXCLUDED.password_hash,
         updated_at = NOW()`,
      [username, passwordHash]
    );
    return;
  }
  globalThis.__llShopMemoryCredential = { username, passwordHash };
}

export async function createSessionWithExpiry(
  username: string
): Promise<{ token: string; expiresAt: number }> {
  const rawToken = randomBytes(32).toString('hex');
  const tokenHash = hashToken(rawToken);
  const expiresAt = Date.now() + SESSION_TTL_MS;

  getMemorySessions().set(tokenHash, { username, expiresAt });

  if (hasDatabaseConfig()) {
    await ensureDatabaseSchema();
    await getPgPool().query(
      `INSERT INTO admin_sessions (token_hash, username, expires_at)
       VALUES ($1, $2, $3)`,
      [tokenHash, username, new Date(expiresAt).toISOString()]
    );
  }

  return { token: rawToken, expiresAt };
}

export async function createSession(username: string): Promise<string> {
  const { token } = await createSessionWithExpiry(username);
  return token;
}

export async function deleteSession(rawToken: string | undefined): Promise<void> {
  if (!rawToken) return;
  const tokenHash = hashToken(rawToken);
  getMemorySessions().delete(tokenHash);

  if (hasDatabaseConfig()) {
    await ensureDatabaseSchema();
    await getPgPool().query('DELETE FROM admin_sessions WHERE token_hash = $1', [tokenHash]);
  }
}

export async function verifySessionToken(rawToken: string | undefined): Promise<AuthUser | null> {
  if (!rawToken) return null;

  const tokenHash = hashToken(rawToken);
  const cached = getMemorySessions().get(tokenHash);
  if (cached) {
    if (cached.expiresAt > Date.now()) {
      return {
        username: cached.username,
        role: 'admin',
        source: getEnvCredentials() ? 'env' : hasDatabaseConfig() ? 'database' : 'memory',
      };
    }
    getMemorySessions().delete(tokenHash);
  }

  if (hasDatabaseConfig()) {
    await ensureDatabaseSchema();
    const res = await getPgPool().query(
      'SELECT username, expires_at FROM admin_sessions WHERE token_hash = $1 LIMIT 1',
      [tokenHash]
    );
    const row = res.rows[0];
    if (row) {
      const expiresAt = new Date(row.expires_at).getTime();
      if (expiresAt > Date.now()) {
        getMemorySessions().set(tokenHash, {
          username: String(row.username),
          expiresAt,
        });
        return {
          username: String(row.username),
          role: 'admin',
          source: getEnvCredentials() ? 'env' : 'database',
        };
      }
      await getPgPool().query('DELETE FROM admin_sessions WHERE token_hash = $1', [tokenHash]);
    }
  }

  return null;
}

export async function getAuthenticatedUser(request: NextRequest): Promise<AuthUser | null> {
  const cookieToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const authHeader = request.headers.get('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  return verifySessionToken(cookieToken || bearerToken);
}

export async function getAuthStatusForToken(
  rawToken: string | undefined
): Promise<AuthStatus & { configured: boolean; source: 'env' | 'database' | 'memory' }> {
  const user = await verifySessionToken(rawToken);
  const envCreds = getEnvCredentials();
  const persisted = await getPersistedCredential();
  const configured = Boolean(envCreds || persisted);
  const source: 'env' | 'database' | 'memory' = envCreds
    ? 'env'
    : hasDatabaseConfig()
      ? 'database'
      : 'memory';

  return {
    authenticated: Boolean(user),
    needsSetup: !configured,
    configured,
    source,
    user,
    hasEnvCredentials: Boolean(envCreds),
  };
}

export async function getAuthStatus(
  request: NextRequest
): Promise<AuthStatus & { configured: boolean; source: 'env' | 'database' | 'memory' }> {
  const cookieToken = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const authHeader = request.headers.get('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : undefined;
  return getAuthStatusForToken(cookieToken || bearerToken);
}

export async function verifyAdminLogin(username: string, password: string): Promise<boolean> {
  const cleanUser = username.trim();
  const envCreds = getEnvCredentials();
  const persisted = await getPersistedCredential();

  if (envCreds) {
    const userMatches = safeCompareStrings(cleanUser, envCreds.username);
    const passMatches = safeCompareStrings(password, envCreds.password);
    if (userMatches && passMatches) return true;
  }

  if (persisted) {
    return safeCompareStrings(cleanUser, persisted.username) && verifyPasswordHash(password, persisted.passwordHash);
  }

  return false;
}

export async function setupInitialAdmin(username: string, password: string): Promise<{ ok: boolean; error?: string }> {
  const cleanUser = username.trim();
  if (cleanUser.length < 3) {
    return { ok: false, error: 'Username must be at least 3 characters.' };
  }
  if (password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters.' };
  }

  const envCreds = getEnvCredentials();
  const existing = await getPersistedCredential();
  if (envCreds || existing) {
    return { ok: false, error: 'Admin account is already configured.' };
  }

  await savePersistedCredential(cleanUser, hashPassword(password));
  return { ok: true };
}

export async function changeAdminPassword(
  currentUsername: string,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean; error?: string }> {
  if (newPassword.length < 8) {
    return { ok: false, error: 'New password must be at least 8 characters.' };
  }
  const validCurrent = await verifyAdminLogin(currentUsername, currentPassword);
  if (!validCurrent) {
    return { ok: false, error: 'Current password is incorrect.' };
  }

  await savePersistedCredential(currentUsername, hashPassword(newPassword));
  return { ok: true };
}

export function getClientIp(request: NextRequest): string {
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return request.headers.get('x-real-ip') || 'unknown';
}

export function checkLoginRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const limits = getRateLimits();
  const now = Date.now();
  const entry = limits.get(ip);
  if (!entry || entry.resetAt <= now) {
    return { allowed: true };
  }
  if (entry.attempts >= RATE_LIMIT_MAX_ATTEMPTS) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((entry.resetAt - now) / 1000),
    };
  }
  return { allowed: true };
}

export function recordFailedLogin(ip: string): void {
  const limits = getRateLimits();
  const now = Date.now();
  const entry = limits.get(ip);
  if (!entry || entry.resetAt <= now) {
    limits.set(ip, { attempts: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
  } else {
    entry.attempts += 1;
  }
}

export function clearFailedLogins(ip: string): void {
  getRateLimits().delete(ip);
}

export function verifySameOriginMutation(request: NextRequest): boolean {
  const authHeader = request.headers.get('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    return true;
  }

  const origin = request.headers.get('origin');
  if (!origin) {
    return true;
  }

  const expectedHost =
    request.headers.get('x-forwarded-host')?.split(',')[0].trim() ||
    request.headers.get('host');
  if (!expectedHost) {
    return false;
  }

  try {
    return new URL(origin).host === expectedHost;
  } catch {
    return false;
  }
}

export function buildSessionCookieOptions(request: NextRequest, maxAgeSec?: number) {
  const isHttps =
    request.nextUrl.protocol === 'https:' ||
    request.headers.get('x-forwarded-proto') === 'https';

  return {
    httpOnly: true,
    sameSite: isHttps ? ('none' as const) : ('lax' as const),
    path: '/',
    maxAge: maxAgeSec ?? Math.floor(SESSION_TTL_MS / 1000),
    secure: isHttps,
    ...(isHttps ? { partitioned: true } : {}),
  };
}
