import { NextRequest, NextResponse } from 'next/server';
import { getAuthStatus } from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const status = await getAuthStatus(request);
    return NextResponse.json(status, { status: 200 });
  } catch (error) {
    console.error('[api/auth/status] Error:', error);
    return NextResponse.json(
      { error: 'Unable to check authentication status.' },
      { status: 500 }
    );
  }
}
