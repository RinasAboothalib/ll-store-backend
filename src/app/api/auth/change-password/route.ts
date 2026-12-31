import { NextRequest, NextResponse } from 'next/server';
import {
  changeAdminPassword,
  getAuthenticatedUser,
  verifySameOriginMutation,
} from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    if (!verifySameOriginMutation(request)) {
      return NextResponse.json({ error: 'Cross-site request blocked.' }, { status: 403 });
    }

    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as {
      currentPassword?: string;
      newPassword?: string;
    } | null;

    const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : '';
    const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : '';

    if (!currentPassword || !newPassword) {
      return NextResponse.json(
        { error: 'Current password and new password are required.' },
        { status: 400 }
      );
    }

    const result = await changeAdminPassword(user.username, currentPassword, newPassword);
    if (!result.ok) {
      return NextResponse.json(
        { error: result.error || 'Failed to update password.' },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true }, { status: 200 });
  } catch (error) {
    console.error('[api/auth/change-password] Error:', error);
    return NextResponse.json({ error: 'Unable to change password.' }, { status: 500 });
  }
}
