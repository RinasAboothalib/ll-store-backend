import { NextResponse } from 'next/server';
import { getAuthStatus } from '@/lib/serverAuth';

export async function GET() {
  return NextResponse.json(getAuthStatus());
}
