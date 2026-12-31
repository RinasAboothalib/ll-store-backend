import { NextRequest, NextResponse } from 'next/server';
import { loadCatalogSnapshot, saveCatalogSnapshot } from '@/lib/catalogStore';
import { verifyRequestSession } from '@/lib/serverAuth';
import type { CatalogSnapshot } from '@/types/catalog';

export async function GET(req: NextRequest) {
  const session = await verifyRequestSession(req);
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const snapshot = await loadCatalogSnapshot();
    return NextResponse.json(snapshot);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Failed to load catalog.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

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
