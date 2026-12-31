import { NextRequest, NextResponse } from 'next/server';
import {
  changeClaimedPassword,
  issueSession,
  verifyRequestSession,
} from '@/lib/serverAuth';

export async function POST(req: NextRequest) {
  const session = await verifyRequestSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = await req.json().catch(() => ({}));
  const currentPassword =
    typeof body?.currentPassword === 'string' ? body.currentPassword : '';
  const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

  if (!currentPassword || !newPassword) {
    return NextResponse.json(
      { error: 'Enter your current password and a new password.' },
      { status: 400 }
    );
  }

  if (newPassword.length < 8 || newPassword.length > 128) {
    return NextResponse.json(
      { error: 'New password must be between 8 and 128 characters.' },
      { status: 400 }
    );
  }

  const result = await changeClaimedPassword(currentPassword, newPassword);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const nextSession = await issueSession(result.username);
  return NextResponse.json({
    token: nextSession.token,
    username: result.username,
    expiresAt: nextSession.expiresAt,
    source: 'setup',
  });
}
