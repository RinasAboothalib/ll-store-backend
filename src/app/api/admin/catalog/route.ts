import { NextRequest, NextResponse } from 'next/server';
import {
  getAdminCatalog,
  normalizeIncomingCatalog,
  saveAdminCatalog,
  serializeCatalogForStorefront,
} from '@/lib/catalogStore';
import { getAuthenticatedUser, verifySameOriginMutation } from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const catalog = await getAdminCatalog();
    return NextResponse.json(serializeCatalogForStorefront(catalog), {
      status: 200,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error) {
    console.error('[api/admin/catalog GET] Error:', error);
    return NextResponse.json({ error: 'Unable to load admin catalog.' }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  try {
    if (!verifySameOriginMutation(request)) {
      return NextResponse.json({ error: 'Cross-site request blocked.' }, { status: 403 });
    }

    const user = await getAuthenticatedUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }

    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const normalized = body ? normalizeIncomingCatalog(body) : null;
    if (!normalized) {
      return NextResponse.json({ error: 'Invalid catalog payload.' }, { status: 400 });
    }

    const saved = await saveAdminCatalog(normalized);
    return NextResponse.json(serializeCatalogForStorefront(saved), {
      status: 200,
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error) {
    console.error('[api/admin/catalog PUT] Error:', error);
    return NextResponse.json({ error: 'Unable to save admin catalog.' }, { status: 500 });
  }
}
