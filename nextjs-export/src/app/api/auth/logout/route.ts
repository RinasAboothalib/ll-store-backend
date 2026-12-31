import { NextRequest, NextResponse } from 'next/server';
import { revokeSession } from '@/lib/serverAuth';

export async function POST(req: NextRequest) {
  revokeSession(req);
  return NextResponse.json({ ok: true });
}
