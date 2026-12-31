import { NextRequest, NextResponse } from 'next/server';
import { getEnvAdmin, verifyRequestSession } from '@/lib/serverAuth';

export async function GET(req: NextRequest) {
  const session = await verifyRequestSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }
  return NextResponse.json({
    username: session.username,
    expiresAt: session.expiresAt,
    source: getEnvAdmin() ? 'env' : 'setup',
  });
}
