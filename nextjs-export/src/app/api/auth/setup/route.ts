import { NextRequest, NextResponse } from 'next/server';
import { claimInitialAdmin, getAuthStatus, issueSession } from '@/lib/serverAuth';

export async function POST(req: NextRequest) {
  const status = await getAuthStatus();
  if (status.configured) {
    return NextResponse.json({ error: 'Admin account is already configured.' }, { status: 409 });
  }
  const body = await req.json().catch(() => ({}));
  const username = typeof body?.username === 'string' ? body.username.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';

  if (username.length < 3 || username.length > 64) {
    return NextResponse.json(
      { error: 'Username must be between 3 and 64 characters.' },
      { status: 400 }
    );
  }
  if (password.length < 8 || password.length > 128) {
    return NextResponse.json(
      { error: 'Password must be between 8 and 128 characters.' },
      { status: 400 }
    );
  }

  const ok = await claimInitialAdmin(username, password);
  if (!ok) {
    return NextResponse.json({ error: 'Admin account is already configured.' }, { status: 409 });
  }
  const { token, expiresAt } = await issueSession(username);
  return NextResponse.json({ token, username, expiresAt, source: 'setup' }, { status: 201 });
}
