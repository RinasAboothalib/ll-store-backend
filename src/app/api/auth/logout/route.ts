import { NextRequest, NextResponse } from 'next/server';
import {
  buildSessionCookieOptions,
  deleteSession,
  SESSION_COOKIE_NAME,
  verifySameOriginMutation,
} from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    if (!verifySameOriginMutation(request)) {
      return NextResponse.json({ error: 'Cross-site request blocked.' }, { status: 403 });
    }

    const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
    await deleteSession(token);

    const response = NextResponse.json({ ok: true }, { status: 200 });
    response.cookies.set(SESSION_COOKIE_NAME, '', buildSessionCookieOptions(request, 0));
    return response;
  } catch (error) {
    console.error('[api/auth/logout] Error:', error);
    return NextResponse.json({ error: 'Unable to log out cleanly.' }, { status: 500 });
  }
}
