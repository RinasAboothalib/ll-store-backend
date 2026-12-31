import { NextRequest, NextResponse } from 'next/server';
import { getPublicCatalog, saveCatalogSnapshot } from '@/lib/catalogStore';
import { verifyRequestSession } from '@/lib/serverAuth';
import type { CatalogSnapshot } from '@/types/catalog';

const PUBLIC_CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

export async function OPTIONS() {
  return new NextResponse(null, {
    status: 204,
    headers: PUBLIC_CORS_HEADERS,
  });
}

/**
 * Public GET returns active storefront products, categories, visible collections,
 * and public store settings—stripping internal fields like costPerItem.
 */
export async function GET() {
  try {
    const publicCatalog = await getPublicCatalog();
    return NextResponse.json(publicCatalog, { headers: PUBLIC_CORS_HEADERS });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load catalog.';
    return NextResponse.json(
      { error: message },
      { status: 500, headers: PUBLIC_CORS_HEADERS }
    );
  }
}

/**
 * Admin PUT updates the shared catalog. Requires a valid Bearer admin token.
 */
export async function PUT(req: NextRequest) {
  const session = await verifyRequestSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const body = (await req.json().catch(() => null)) as Partial<CatalogSnapshot> | null;
  if (
    !body ||
    !Array.isArray(body.products) ||
    !Array.isArray(body.categories) ||
    !Array.isArray(body.collections) ||
    !body.settings
  ) {
    return NextResponse.json({ error: 'Invalid catalog payload.' }, { status: 400 });
  }

  try {
    await saveCatalogSnapshot({
      version: body.version ?? 2,
      products: body.products,
      categories: body.categories,
      collections: body.collections,
      settings: body.settings,
    });
    return NextResponse.json({ ok: true, updatedAt: new Date().toISOString() });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to save catalog.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
