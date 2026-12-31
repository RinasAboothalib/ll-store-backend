import { NextRequest, NextResponse } from 'next/server';
import {
  getPublicCatalog,
  normalizeIncomingCatalog,
  saveAdminCatalog,
  serializeCatalogForStorefront,
} from '@/lib/catalogStore';
import { getAuthenticatedUser, verifySameOriginMutation } from '@/lib/serverAuth';

export const dynamic = 'force-dynamic';

const PUBLIC_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Cache-Control': 'no-store, max-age=0',
};

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: PUBLIC_CORS_HEADERS,
  });
}

export async function GET() {
  try {
    const catalog = await getPublicCatalog();
    return NextResponse.json(serializeCatalogForStorefront(catalog), {
      status: 200,
      headers: PUBLIC_CORS_HEADERS,
    });
  } catch (error) {
    console.error('[api/catalog GET] Error:', error);
    return NextResponse.json(
      { error: 'Unable to load storefront catalog.' },
      { status: 500, headers: PUBLIC_CORS_HEADERS }
    );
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
    return NextResponse.json(serializeCatalogForStorefront(saved), { status: 200 });
  } catch (error) {
    console.error('[api/catalog PUT] Error:', error);
    return NextResponse.json({ error: 'Unable to update catalog.' }, { status: 500 });
  }
}
