import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutes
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

// In-memory claimed admin credential hash (used ONLY when env vars are unset)
let claimedAdmin: StoredAdminCredential | null = null;
const sessions = new Map<string, SessionRecord>();
const loginAttempts = new Map<string, AttemptRecord>();

function hashPassword(password: string, saltHex?: string): { saltHex: string; hashHex: string } {
  const salt = saltHex ? Buffer.from(saltHex, 'hex') : crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return { saltHex: salt.toString('hex'), hashHex: derived.toString('hex') };
}

function safeEqualText(a: string, b: string): boolean {
  const aBuf = Buffer.from(a, 'utf8');
  const bBuf = Buffer.from(b, 'utf8');
  if (aBuf.length !== bBuf.length) {
    // Still perform a fixed-size dummy compare to avoid early-return skew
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

function getEnvAdmin(): { username: string; password: string } | null {
  const username = (process.env.ADMIN_USERNAME || '').trim();
  const password = process.env.ADMIN_PASSWORD || '';
  if (username.length > 0 && password.length > 0) {
    return { username, password };
  }
  return null;
}

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

function checkRateLimit(ip: string): { allowed: boolean; retryAfterSec?: number } {
  const now = Date.now();
  const record = loginAttempts.get(ip);
  if (!record || now > record.resetAt) {
    loginAttempts.set(ip, { count: 0, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return { allowed: true };
  }
  if (record.count >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSec: Math.ceil((record.resetAt - now) / 1000) };
  }
  return { allowed: true };
}

function recordFailedAttempt(ip: string): void {
  const now = Date.now();
  const record = loginAttempts.get(ip);
  if (!record || now > record.resetAt) {
    loginAttempts.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return;
  }
  record.count += 1;
}

function clearAttempts(ip: string): void {
  loginAttempts.delete(ip);
}

function issueSession(username: string): { token: string; expiresAt: number } {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + SESSION_TTL_MS;
  sessions.set(token, { username, expiresAt });
  return { token, expiresAt };
}

function readBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || typeof header !== 'string' || !header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  return token.length > 0 ? token : null;
}

function verifySessionToken(token: string | null): SessionRecord | null {
  if (!token) return null;
  const session = sessions.get(token);
  if (!session) return null;
  if (Date.now() > session.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return session;
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/auth/status', (_req: Request, res: Response) => {
    const envAdmin = getEnvAdmin();
    if (envAdmin) {
      res.json({ configured: true, source: 'env' });
      return;
    }
    if (claimedAdmin) {
      res.json({ configured: true, source: 'setup' });
      return;
    }
    res.json({ configured: false, source: 'none' });
  });

  app.post('/api/auth/setup', (req: Request, res: Response) => {
    if (getEnvAdmin() || claimedAdmin) {
      res.status(409).json({ error: 'Admin account is already configured.' });
      return;
    }
    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (username.length < 3 || username.length > 64) {
      res.status(400).json({ error: 'Username must be between 3 and 64 characters.' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Password must be between 8 and 128 characters.' });
      return;
    }

    const { saltHex, hashHex } = hashPassword(password);
    claimedAdmin = { username, saltHex, hashHex };
    const { token, expiresAt } = issueSession(username);
    res.status(201).json({ token, username, expiresAt, source: 'setup' });
  });

  app.post('/api/auth/login', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const rate = checkRateLimit(ip);
    if (!rate.allowed) {
      res.status(429).json({
        error: `Too many failed attempts. Try again in ${rate.retryAfterSec ?? 60}s.`,
      });
      return;
    }

    const username = typeof req.body?.username === 'string' ? req.body.username.trim() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Enter both username and password.' });
      return;
    }

    const envAdmin = getEnvAdmin();
    let valid = false;
    let resolvedUsername = username;

    if (envAdmin) {
      const userOk = safeEqualText(username, envAdmin.username);
      const passOk = safeEqualText(password, envAdmin.password);
      valid = userOk && passOk;
      resolvedUsername = envAdmin.username;
    } else if (claimedAdmin) {
      const userOk = safeEqualText(username, claimedAdmin.username);
      const passOk = safeEqualHash(password, claimedAdmin.saltHex, claimedAdmin.hashHex);
      valid = userOk && passOk;
      resolvedUsername = claimedAdmin.username;
    } else {
      res.status(409).json({
        error: 'Admin credentials are not set up yet. Complete first-time setup first.',
      });
      return;
    }

    if (!valid) {
      recordFailedAttempt(ip);
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }

    clearAttempts(ip);
    const { token, expiresAt } = issueSession(resolvedUsername);
    res.json({
      token,
      username: resolvedUsername,
      expiresAt,
      source: envAdmin ? 'env' : 'setup',
    });
  });

  app.get('/api/auth/me', (req: Request, res: Response) => {
    const token = readBearerToken(req);
    const session = verifySessionToken(token);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }
    res.json({
      username: session.username,
      expiresAt: session.expiresAt,
      source: getEnvAdmin() ? 'env' : 'setup',
    });
  });

  app.post('/api/auth/change-password', (req: Request, res: Response) => {
    const token = readBearerToken(req);
    const session = verifySessionToken(token);
    if (!session) {
      res.status(401).json({ error: 'Unauthorized' });
      return;
    }

    if (getEnvAdmin()) {
      res.status(409).json({
        error:
          'Password is managed via Settings -> Secrets (ADMIN_PASSWORD). Update it in Secrets and restart.',
      });
      return;
    }

    if (!claimedAdmin) {
      res.status(409).json({ error: 'No in-app admin account is active.' });
      return;
    }

    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Enter your current password and a new password.' });
      return;
    }

    if (newPassword.length < 8 || newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 8 and 128 characters.' });
      return;
    }

    if (!safeEqualHash(currentPassword, claimedAdmin.saltHex, claimedAdmin.hashHex)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }

    const { saltHex, hashHex } = hashPassword(newPassword);
    claimedAdmin = { username: claimedAdmin.username, saltHex, hashHex };
    sessions.clear();
    const nextSession = issueSession(claimedAdmin.username);
    res.json({
      token: nextSession.token,
      username: claimedAdmin.username,
      expiresAt: nextSession.expiresAt,
      source: 'setup',
    });
  });

  app.post('/api/auth/logout', (req: Request, res: Response) => {
    const token = readBearerToken(req);
    if (token) {
      sessions.delete(token);
    }
    res.json({ ok: true });
  });

  // Periodic cleanup of expired sessions & stale rate limits
  setInterval(() => {
    const now = Date.now();
    for (const [token, session] of sessions.entries()) {
      if (now > session.expiresAt) sessions.delete(token);
    }
    for (const [ip, attempt] of loginAttempts.entries()) {
      if (now > attempt.resetAt) loginAttempts.delete(ip);
    }
  }, 5 * 60 * 1000).unref();

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: process.env.DISABLE_HMR !== 'true' },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LL Shop Admin listening on http://localhost:${PORT}`);
  });
}

void startServer();
