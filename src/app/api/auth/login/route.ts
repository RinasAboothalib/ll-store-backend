import { NextRequest, NextResponse } from 'next/server';
import {
  buildSessionCookieOptions,
  checkLoginRateLimit,
  clearFailedLogins,
  createSessionWithExpiry,
  getClientIp,
  getEnvCredentials,
  recordFailedLogin,
  SESSION_COOKIE_NAME,
  verifyAdminLogin,
} from '@/lib/serverAuth';
import { hasDatabaseConfig } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const ip = getClientIp(request);
    const rate = checkLoginRateLimit(ip);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many failed sign-in attempts. Please wait ${rate.retryAfterSec ?? 60} seconds.`,
        },
        { status: 429 }
      );
    }

    const body = (await request.json().catch(() => null)) as {
      username?: string;
      password?: string;
    } | null;

    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!username || !password) {
      return NextResponse.json(
        { error: 'Username and password are required.' },
        { status: 400 }
      );
    }

    const valid = await verifyAdminLogin(username, password);
    if (!valid) {
      recordFailedLogin(ip);
      return NextResponse.json(
        { error: 'Invalid username or password.' },
        { status: 401 }
      );
    }

    clearFailedLogins(ip);
    const { token, expiresAt } = await createSessionWithExpiry(username);
    const source = getEnvCredentials() ? 'env' : hasDatabaseConfig() ? 'database' : 'memory';

    const response = NextResponse.json(
      {
        authenticated: true,
        token,
        expiresAt,
        username,
        source,
        user: { username, role: 'admin', source },
      },
      { status: 200 }
    );

    response.cookies.set(SESSION_COOKIE_NAME, token, buildSessionCookieOptions(request));
    return response;
  } catch (error) {
    console.error('[api/auth/login] Error:', error);
    return NextResponse.json({ error: 'Unable to sign in.' }, { status: 500 });
  }
}
