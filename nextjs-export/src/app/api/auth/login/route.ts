import { NextRequest, NextResponse } from 'next/server';
import {
  checkRateLimit,
  clearAttempts,
  getAuthStatus,
  getClientIp,
  issueSession,
  recordFailedAttempt,
  verifyCredentials,
} from '@/lib/serverAuth';

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  const rate = checkRateLimit(ip);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: `Too many failed attempts. Try again in ${rate.retryAfterSec ?? 60}s.` },
      { status: 429 }
    );
  }

  const status = await getAuthStatus();
  if (!status.configured) {
    return NextResponse.json(
      { error: 'Admin credentials are not set up yet. Complete first-time setup first.' },
      { status: 409 }
    );
  }

  const body = await req.json().catch(() => ({}));
  const username = typeof body?.username === 'string' ? body.username.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  if (!username || !password) {
    return NextResponse.json({ error: 'Enter both username and password.' }, { status: 400 });
  }

  const resolvedUsername = await verifyCredentials(username, password);
  if (!resolvedUsername) {
    recordFailedAttempt(ip);
    return NextResponse.json({ error: 'Invalid username or password.' }, { status: 401 });
  }

  clearAttempts(ip);
  const { token, expiresAt } = await issueSession(resolvedUsername);
  return NextResponse.json({
    token,
    username: resolvedUsername,
    expiresAt,
    source: status.source === 'env' ? 'env' : 'setup',
  });
}
