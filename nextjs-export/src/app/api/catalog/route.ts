import { NextRequest, NextResponse } from 'next/server';
import { createSeedCatalog } from '@/data/seedCatalog';
import { verifyRequestSession } from '@/lib/serverAuth';
import type { CatalogSnapshot } from '@/types/catalog';

const g = globalThis as unknown as { __llShopCatalog?: CatalogSnapshot };

function getCatalog(): CatalogSnapshot {
  if (!g.__llShopCatalog) {
    g.__llShopCatalog = createSeedCatalog();
  }
  return g.__llShopCatalog;
}

/**
 * Public GET returns active storefront products, categories, visible collections,
 * and public store settings—stripping internal fields like costPerItem.
 * Replace the in-memory store with Firestore / Postgres for persistent production storage.
 */
export async function GET() {
  const catalog = getCatalog();
  return NextResponse.json({
    products: catalog.products
      .filter((p) => p.status === 'active')
      .map(({ costPerItem: _cost, ...publicProduct }) => publicProduct),
    categories: catalog.categories.slice().sort((a, b) => a.displayOrder - b.displayOrder),
    collections: catalog.collections.filter((c) => c.isVisible),
    settings: catalog.settings,
  });
}

/**
 * Admin PUT updates the shared catalog. Requires a valid Bearer admin token.
 */
export async function PUT(req: NextRequest) {
  const session = verifyRequestSession(req);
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

  g.__llShopCatalog = {
    version: body.version ?? 2,
    products: body.products,
    categories: body.categories,
    collections: body.collections,
    settings: body.settings,
  };

  return NextResponse.json({ ok: true, updatedAt: new Date().toISOString() });
}
