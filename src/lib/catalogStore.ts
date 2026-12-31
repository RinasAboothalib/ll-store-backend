import type { PoolClient } from 'pg';
import { createSeedCatalog } from '@/data/seedCatalog';
import { ensureDatabaseSchema, getPgPool, hasDatabaseConfig, withTransaction } from '@/lib/db';
import type {
  CatalogState,
  Category,
  Collection,
  Product,
  ProductStatus,
  PublicCatalogState,
  StoreSettings,
} from '@/types/catalog';

declare global {
  var __llShopMemoryCatalog: CatalogState | undefined;
}

function getMemoryCatalog(): CatalogState {
  if (!globalThis.__llShopMemoryCatalog) {
    globalThis.__llShopMemoryCatalog = createSeedCatalog();
  }
  return globalThis.__llShopMemoryCatalog;
}

function normalizeJsonArray<T>(value: unknown, fallback: T[] = []): T[] {
  if (Array.isArray(value)) return value as T[];
  if (typeof value === 'string') {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? (parsed as T[]) : fallback;
    } catch {
      return fallback;
    }
  }
  return fallback;
}

function normalizeProductStatus(status: unknown): ProductStatus {
  if (status === 'active' || status === 'draft' || status === 'archived') {
    return status;
  }
  return 'draft';
}

function toIsoString(val: unknown): string {
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'string' && val.trim()) return val;
  return new Date().toISOString();
}

async function writeCatalogInsideTransaction(client: PoolClient, catalog: CatalogState): Promise<void> {
  await client.query('DELETE FROM products');
  await client.query('DELETE FROM collections');
  await client.query('DELETE FROM categories');

  for (const cat of catalog.categories) {
    await client.query(
      `INSERT INTO categories (id, name, slug, description, image_url, sort_order, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        cat.id,
        cat.name,
        cat.slug,
        cat.description || '',
        cat.imageUrl ?? null,
        Number.isFinite(cat.sortOrder) ? cat.sortOrder : 0,
        cat.createdAt || new Date().toISOString(),
        cat.updatedAt || new Date().toISOString(),
      ]
    );
  }

  for (const col of catalog.collections) {
    await client.query(
      `INSERT INTO collections (id, title, slug, description, banner_url, is_visible, product_ids, sort_order, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10)`,
      [
        col.id,
        col.title,
        col.slug,
        col.description || '',
        col.bannerUrl ?? null,
        Boolean(col.isVisible),
        JSON.stringify(col.productIds || []),
        Number.isFinite(col.sortOrder) ? col.sortOrder : 0,
        col.createdAt || new Date().toISOString(),
        col.updatedAt || new Date().toISOString(),
      ]
    );
  }

  for (const prod of catalog.products) {
    await client.query(
      `INSERT INTO products (
        id, title, slug, sku, barcode, description, short_description,
        category_id, collection_ids, brand, status, featured,
        price, compare_at_price, cost_per_item, stock, low_stock_threshold,
        track_inventory, weight_grams, images, tags, specifications, variants,
        seo_title, seo_description, created_at, updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7,
        $8, $9::jsonb, $10, $11, $12,
        $13, $14, $15, $16, $17,
        $18, $19, $20::jsonb, $21::jsonb, $22::jsonb, $23::jsonb,
        $24, $25, $26, $27
      )`,
      [
        prod.id,
        prod.title,
        prod.slug,
        prod.sku || '',
        prod.barcode ?? null,
        prod.description || '',
        prod.shortDescription ?? null,
        prod.categoryId || '',
        JSON.stringify(prod.collectionIds || []),
        prod.brand ?? null,
        normalizeProductStatus(prod.status),
        Boolean(prod.featured),
        Number(prod.price || 0),
        prod.compareAtPrice !== undefined && prod.compareAtPrice !== null ? Number(prod.compareAtPrice) : null,
        prod.costPerItem !== undefined && prod.costPerItem !== null ? Number(prod.costPerItem) : null,
        Math.max(0, Math.round(Number(prod.stock || 0))),
        Math.max(0, Math.round(Number(prod.lowStockThreshold ?? 5))),
        Boolean(prod.trackInventory ?? true),
        prod.weightGrams !== undefined && prod.weightGrams !== null ? Math.round(Number(prod.weightGrams)) : null,
        JSON.stringify(prod.images || []),
        JSON.stringify(prod.tags || []),
        JSON.stringify(prod.specifications || []),
        JSON.stringify(prod.variants || []),
        prod.seoTitle ?? null,
        prod.seoDescription ?? null,
        prod.createdAt || new Date().toISOString(),
        prod.updatedAt || new Date().toISOString(),
      ]
    );
  }

  const s = catalog.store;
  await client.query(
    `INSERT INTO store_settings (
      id, store_name, tagline, storefront_url, logo_url,
      support_email, support_phone, whatsapp_number, address, city, country,
      currency, currency_symbol, tax_rate_percent,
      free_shipping_threshold, flat_shipping_fee, cod_max_limit,
      announcement_text, updated_at
    ) VALUES (
      'default', $1, $2, $3, $4,
      $5, $6, $7, $8, $9, $10,
      $11, $12, $13,
      $14, $15, $16,
      $17, $18
    )
    ON CONFLICT (id) DO UPDATE SET
      store_name = EXCLUDED.store_name,
      tagline = EXCLUDED.tagline,
      storefront_url = EXCLUDED.storefront_url,
      logo_url = EXCLUDED.logo_url,
      support_email = EXCLUDED.support_email,
      support_phone = EXCLUDED.support_phone,
      whatsapp_number = EXCLUDED.whatsapp_number,
      address = EXCLUDED.address,
      city = EXCLUDED.city,
      country = EXCLUDED.country,
      currency = EXCLUDED.currency,
      currency_symbol = EXCLUDED.currency_symbol,
      tax_rate_percent = EXCLUDED.tax_rate_percent,
      free_shipping_threshold = EXCLUDED.free_shipping_threshold,
      flat_shipping_fee = EXCLUDED.flat_shipping_fee,
      cod_max_limit = EXCLUDED.cod_max_limit,
      announcement_text = EXCLUDED.announcement_text,
      updated_at = EXCLUDED.updated_at`,
    [
      s.storeName,
      s.tagline,
      s.storefrontUrl,
      s.logoUrl,
      s.supportEmail,
      s.supportPhone,
      s.whatsappNumber,
      s.address,
      s.city,
      s.country,
      s.currency,
      s.currencySymbol,
      Number(s.taxRatePercent || 0),
      Number(s.freeShippingThreshold || 0),
      Number(s.flatShippingFee || 0),
      Number(s.codMaxLimit || 0),
      s.announcementText,
      s.updatedAt || new Date().toISOString(),
    ]
  );
}

export async function getAdminCatalog(): Promise<CatalogState> {
  if (!hasDatabaseConfig()) {
    return getMemoryCatalog();
  }

  try {
    await ensureDatabaseSchema();
    const pool = getPgPool();

    const storeCheck = await pool.query('SELECT COUNT(*)::int AS count FROM store_settings');
    const prodCheck = await pool.query('SELECT COUNT(*)::int AS count FROM products');
    const catCheck = await pool.query('SELECT COUNT(*)::int AS count FROM categories');

    if (
      Number(storeCheck.rows[0]?.count || 0) === 0 &&
      Number(prodCheck.rows[0]?.count || 0) === 0 &&
      Number(catCheck.rows[0]?.count || 0) === 0
    ) {
      const seed = createSeedCatalog();
      await withTransaction(async (client) => {
        await writeCatalogInsideTransaction(client, seed);
      });
      return seed;
    }

    const [catRes, colRes, prodRes, storeRes] = await Promise.all([
      pool.query('SELECT * FROM categories ORDER BY sort_order ASC, created_at ASC'),
      pool.query('SELECT * FROM collections ORDER BY sort_order ASC, created_at ASC'),
      pool.query('SELECT * FROM products ORDER BY created_at DESC'),
      pool.query("SELECT * FROM store_settings WHERE id = 'default' LIMIT 1"),
    ]);

    const seed = createSeedCatalog();

    const categories: Category[] = catRes.rows.map((r) => ({
      id: String(r.id),
      name: String(r.name),
      slug: String(r.slug),
      description: String(r.description ?? ''),
      imageUrl: r.image_url ? String(r.image_url) : undefined,
      sortOrder: Number(r.sort_order ?? 0),
      createdAt: toIsoString(r.created_at),
      updatedAt: toIsoString(r.updated_at),
    }));

    const collections: Collection[] = colRes.rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      slug: String(r.slug),
      description: String(r.description ?? ''),
      bannerUrl: r.banner_url ? String(r.banner_url) : undefined,
      isVisible: Boolean(r.is_visible),
      productIds: normalizeJsonArray<string>(r.product_ids),
      sortOrder: Number(r.sort_order ?? 0),
      createdAt: toIsoString(r.created_at),
      updatedAt: toIsoString(r.updated_at),
    }));

    const products: Product[] = prodRes.rows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      slug: String(r.slug),
      sku: String(r.sku ?? ''),
      barcode: r.barcode ? String(r.barcode) : undefined,
      description: String(r.description ?? ''),
      shortDescription: r.short_description ? String(r.short_description) : undefined,
      categoryId: String(r.category_id ?? ''),
      collectionIds: normalizeJsonArray<string>(r.collection_ids),
      brand: r.brand ? String(r.brand) : undefined,
      status: normalizeProductStatus(r.status),
      featured: Boolean(r.featured),
      price: Number(r.price ?? 0),
      compareAtPrice: r.compare_at_price !== null && r.compare_at_price !== undefined ? Number(r.compare_at_price) : undefined,
      costPerItem: r.cost_per_item !== null && r.cost_per_item !== undefined ? Number(r.cost_per_item) : undefined,
      stock: Number(r.stock ?? 0),
      lowStockThreshold: Number(r.low_stock_threshold ?? 5),
      trackInventory: Boolean(r.track_inventory ?? true),
      weightGrams: r.weight_grams !== null && r.weight_grams !== undefined ? Number(r.weight_grams) : undefined,
      images: normalizeJsonArray(r.images),
      tags: normalizeJsonArray<string>(r.tags),
      specifications: normalizeJsonArray(r.specifications),
      variants: normalizeJsonArray(r.variants),
      seoTitle: r.seo_title ? String(r.seo_title) : undefined,
      seoDescription: r.seo_description ? String(r.seo_description) : undefined,
      createdAt: toIsoString(r.created_at),
      updatedAt: toIsoString(r.updated_at),
    }));

    const row = storeRes.rows[0];
    const store: StoreSettings = row
      ? {
          storeName: String(row.store_name),
          tagline: String(row.tagline ?? ''),
          storefrontUrl: String(row.storefront_url ?? ''),
          logoUrl: String(row.logo_url ?? '/images/ll_shop_logo.jpg'),
          supportEmail: String(row.support_email ?? ''),
          supportPhone: String(row.support_phone ?? ''),
          whatsappNumber: String(row.whatsapp_number ?? ''),
          address: String(row.address ?? ''),
          city: String(row.city ?? ''),
          country: String(row.country ?? 'Sri Lanka'),
          currency: String(row.currency ?? 'LKR'),
          currencySymbol: String(row.currency_symbol ?? 'LKR '),
          taxRatePercent: Number(row.tax_rate_percent ?? 0),
          freeShippingThreshold: Number(row.free_shipping_threshold ?? 15000),
          flatShippingFee: Number(row.flat_shipping_fee ?? 450),
          codMaxLimit: Number(row.cod_max_limit ?? 100000),
          announcementText: String(row.announcement_text ?? ''),
          updatedAt: toIsoString(row.updated_at),
        }
      : seed.store;

    return {
      version: 1,
      products,
      categories,
      collections,
      store,
      lastSyncedAt: store.updatedAt,
    };
  } catch (error) {
    console.error('[catalogStore] Failed to load catalog from DB:', error);
    throw new Error('Unable to load catalog from database.');
  }
}

export function normalizeIncomingCatalog(raw: Record<string, unknown>): CatalogState | null {
  if (!raw || !Array.isArray(raw.products) || !Array.isArray(raw.categories) || !Array.isArray(raw.collections)) {
    return null;
  }

  const rawStore = (raw.store || raw.settings) as Record<string, unknown> | undefined;
  if (!rawStore || typeof rawStore !== 'object') {
    return null;
  }

  const seed = createSeedCatalog();
  const now = new Date().toISOString();

  const categories: Category[] = raw.categories.map((c: Record<string, unknown>, idx: number) => ({
    id: String(c.id || `cat_${idx}`),
    name: String(c.name || c.title || `Category ${idx + 1}`),
    slug: String(c.slug || `category-${idx + 1}`),
    description: String(c.description ?? ''),
    imageUrl: c.imageUrl ? String(c.imageUrl) : undefined,
    sortOrder: Number(c.sortOrder ?? c.displayOrder ?? idx + 1),
    createdAt: toIsoString(c.createdAt),
    updatedAt: toIsoString(c.updatedAt || now),
  }));

  const collections: Collection[] = raw.collections.map((c: Record<string, unknown>, idx: number) => ({
    id: String(c.id || `col_${idx}`),
    title: String(c.title || c.name || `Collection ${idx + 1}`),
    slug: String(c.slug || `collection-${idx + 1}`),
    description: String(c.description ?? ''),
    bannerUrl: c.bannerUrl ? String(c.bannerUrl) : c.coverImageUrl ? String(c.coverImageUrl) : undefined,
    isVisible: c.isVisible === undefined ? true : Boolean(c.isVisible),
    productIds: Array.isArray(c.productIds) ? c.productIds.map(String) : [],
    sortOrder: Number(c.sortOrder ?? idx + 1),
    createdAt: toIsoString(c.createdAt),
    updatedAt: toIsoString(c.updatedAt || now),
  }));

  const products: Product[] = raw.products.map((p: Record<string, unknown>, idx: number) => {
    const rawSpecs = Array.isArray(p.specifications)
      ? p.specifications
      : Array.isArray(p.specs)
        ? p.specs
        : [];
    const specifications = rawSpecs
      .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
      .map((s) => ({
        key: String(s.key || s.label || s.name || '').trim(),
        value: String(s.value ?? '').trim(),
      }))
      .filter((s) => s.key || s.value);

    const rawVariants = Array.isArray(p.variants) ? p.variants : [];
    const variants = rawVariants
      .filter((v): v is Record<string, unknown> => Boolean(v && typeof v === 'object'))
      .map((v, vIdx) => ({
        id: String(v.id || `var_${idx}_${vIdx}`),
        name: String(v.name || v.value || `Option ${vIdx + 1}`),
        sku: String(v.sku || ''),
        price: Number(v.price ?? v.priceOverride ?? p.price ?? 0),
        compareAtPrice: v.compareAtPrice !== undefined && v.compareAtPrice !== null ? Number(v.compareAtPrice) : undefined,
        stock: Math.max(0, Math.round(Number(v.stock ?? 0))),
        option1Label: v.option1Label ? String(v.option1Label) : v.name ? String(v.name) : undefined,
        option1Value: v.option1Value ? String(v.option1Value) : v.value ? String(v.value) : undefined,
      }));

    return {
      id: String(p.id || `prod_${idx}`),
      title: String(p.title || p.name || `Product ${idx + 1}`),
      slug: String(p.slug || `product-${idx + 1}`),
      sku: String(p.sku || ''),
      barcode: p.barcode ? String(p.barcode) : undefined,
      description: String(p.description ?? ''),
      shortDescription: p.shortDescription ? String(p.shortDescription) : undefined,
      categoryId: String(p.categoryId || ''),
      collectionIds: Array.isArray(p.collectionIds) ? p.collectionIds.map(String) : [],
      brand: p.brand ? String(p.brand) : undefined,
      status: normalizeProductStatus(p.status),
      featured: Boolean(p.featured),
      price: Number(p.price ?? 0),
      compareAtPrice: p.compareAtPrice !== undefined && p.compareAtPrice !== null ? Number(p.compareAtPrice) : undefined,
      costPerItem: p.costPerItem !== undefined && p.costPerItem !== null ? Number(p.costPerItem) : undefined,
      stock: Math.max(0, Math.round(Number(p.stock ?? 0))),
      lowStockThreshold: Math.max(0, Math.round(Number(p.lowStockThreshold ?? 5))),
      trackInventory: p.trackInventory === undefined ? true : Boolean(p.trackInventory),
      weightGrams: p.weightGrams !== undefined && p.weightGrams !== null ? Math.round(Number(p.weightGrams)) : undefined,
      images: Array.isArray(p.images) ? p.images : [],
      tags: Array.isArray(p.tags) ? p.tags.map(String) : [],
      specifications,
      variants,
      seoTitle: p.seoTitle ? String(p.seoTitle) : undefined,
      seoDescription: p.seoDescription ? String(p.seoDescription) : undefined,
      createdAt: toIsoString(p.createdAt),
      updatedAt: toIsoString(p.updatedAt || now),
    };
  });

  const store: StoreSettings = {
    ...seed.store,
    storeName: String(rawStore.storeName || rawStore.siteName || seed.store.storeName),
    tagline: String(rawStore.tagline ?? seed.store.tagline),
    storefrontUrl: String(rawStore.storefrontUrl ?? seed.store.storefrontUrl),
    logoUrl: String(rawStore.logoUrl ?? seed.store.logoUrl),
    supportEmail: String(rawStore.supportEmail ?? rawStore.contactEmail ?? seed.store.supportEmail),
    supportPhone: String(rawStore.supportPhone ?? rawStore.contactPhone ?? seed.store.supportPhone),
    whatsappNumber: String(rawStore.whatsappNumber ?? rawStore.supportPhone ?? rawStore.contactPhone ?? seed.store.whatsappNumber),
    address: String(rawStore.address ?? seed.store.address),
    city: String(rawStore.city ?? seed.store.city),
    country: String(rawStore.country ?? seed.store.country),
    currency: String(rawStore.currency ?? rawStore.currencyCode ?? seed.store.currency),
    currencySymbol: String(rawStore.currencySymbol ?? seed.store.currencySymbol),
    taxRatePercent: Number(rawStore.taxRatePercent ?? seed.store.taxRatePercent),
    freeShippingThreshold: Number(rawStore.freeShippingThreshold ?? seed.store.freeShippingThreshold),
    flatShippingFee: Number(rawStore.flatShippingFee ?? seed.store.flatShippingFee),
    codMaxLimit: Number(rawStore.codMaxLimit ?? rawStore.codMaxAmount ?? seed.store.codMaxLimit),
    announcementText: String(rawStore.announcementText ?? seed.store.announcementText),
    updatedAt: now,
  };

  return {
    version: 1,
    products,
    categories,
    collections,
    store,
    lastSyncedAt: now,
  };
}

export function serializeCatalogForStorefront(catalog: CatalogState | PublicCatalogState) {
  const storePayload = {
    ...catalog.store,
    siteName: catalog.store.storeName,
    contactEmail: catalog.store.supportEmail,
    contactPhone: catalog.store.supportPhone,
    currencyCode: catalog.store.currency,
    codMaxAmount: catalog.store.codMaxLimit,
  };

  return {
    ...catalog,
    store: storePayload,
    settings: storePayload,
    categories: catalog.categories.map((c) => ({
      ...c,
      displayOrder: c.sortOrder,
    })),
    collections: catalog.collections.map((c) => ({
      ...c,
      name: c.title,
      coverImageUrl: c.bannerUrl || '',
    })),
    products: catalog.products.map((p) => ({
      ...p,
      specs: (p.specifications || []).map((s, idx) => ({
        id: `spec_${idx}`,
        label: s.key,
        key: s.key,
        value: s.value,
      })),
      variants: (p.variants || []).map((v) => ({
        ...v,
        value: v.option1Value || v.name,
        priceOverride: v.price,
      })),
    })),
  };
}

export async function saveAdminCatalog(input: CatalogState): Promise<CatalogState> {
  const now = new Date().toISOString();
  const normalized: CatalogState = {
    version: 1,
    products: Array.isArray(input.products) ? input.products : [],
    categories: Array.isArray(input.categories) ? input.categories : [],
    collections: Array.isArray(input.collections) ? input.collections : [],
    store: {
      ...createSeedCatalog().store,
      ...input.store,
      updatedAt: now,
    },
    lastSyncedAt: now,
  };

  if (!hasDatabaseConfig()) {
    globalThis.__llShopMemoryCatalog = normalized;
    return normalized;
  }

  try {
    await withTransaction(async (client) => {
      await writeCatalogInsideTransaction(client, normalized);
    });
    return normalized;
  } catch (error) {
    console.error('[catalogStore] Failed to save catalog to DB:', error);
    throw new Error('Unable to persist catalog changes to database.');
  }
}

export async function getPublicCatalog(): Promise<PublicCatalogState> {
  const full = await getAdminCatalog();
  const publicProducts = full.products
    .filter((product) => product.status === 'active')
    .map(({ costPerItem: _cost, ...publicFields }) => publicFields);

  const visibleCollections = full.collections.filter((col) => col.isVisible);

  return {
    version: full.version,
    products: publicProducts,
    categories: full.categories,
    collections: visibleCollections,
    store: full.store,
    lastSyncedAt: full.lastSyncedAt,
  };
}
