import { NextRequest, NextResponse } from 'next/server';
import {
  buildSessionCookieOptions,
  createSessionWithExpiry,
  SESSION_COOKIE_NAME,
  setupInitialAdmin,
} from '@/lib/serverAuth';
import { hasDatabaseConfig } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json().catch(() => null)) as {
      username?: string;
      password?: string;
    } | null;

    const username = typeof body?.username === 'string' ? body.username.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    const result = await setupInitialAdmin(username, password);
    if (!result.ok) {
      return NextResponse.json({ error: result.error || 'Setup failed.' }, { status: 400 });
    }

    const { token, expiresAt } = await createSessionWithExpiry(username);
    const source = hasDatabaseConfig() ? 'database' : 'memory';

    const response = NextResponse.json(
      {
        authenticated: true,
        token,
        expiresAt,
        username,
        source,
        user: { username, role: 'admin', source },
      },
      { status: 201 }
    );

    response.cookies.set(SESSION_COOKIE_NAME, token, buildSessionCookieOptions(request));
    return response;
  } catch (error) {
    console.error('[api/auth/setup] Error:', error);
    return NextResponse.json({ error: 'Unable to set up admin account.' }, { status: 500 });
  }
}
