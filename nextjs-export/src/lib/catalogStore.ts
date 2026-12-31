import { createSeedCatalog } from '@/data/seedCatalog';
import { ensureDatabaseSchema } from '@/lib/db';
import type {
  CatalogSnapshot,
  Category,
  Collection,
  Product,
  ProductImage,
  ProductSpec,
  ProductVariant,
  StoreSettings,
} from '@/types/catalog';

const SETTINGS_ROW_ID = 'default';

const g = globalThis as unknown as { __llShopCatalog?: CatalogSnapshot };

function getMemoryCatalog(): CatalogSnapshot {
  if (!g.__llShopCatalog) {
    g.__llShopCatalog = createSeedCatalog();
  }
  return g.__llShopCatalog;
}

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && value.length > 0) return value;
  return new Date().toISOString();
}

function toIsoTimestamp(value: string | undefined): string {
  const parsed = value ? new Date(value) : new Date();
  return Number.isNaN(parsed.getTime()) ? new Date().toISOString() : parsed.toISOString();
}

export async function saveCatalogSnapshot(snapshot: CatalogSnapshot): Promise<void> {
  try {
    const pool = await ensureDatabaseSchema();
    if (!pool) {
      g.__llShopCatalog = snapshot;
      return;
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM products');
      await client.query('DELETE FROM collections');
      await client.query('DELETE FROM categories');
      await client.query('DELETE FROM store_settings');

      const s = snapshot.settings;
      await client.query(
        `INSERT INTO store_settings (
          id, store_name, tagline, contact_email, contact_phone,
          currency_code, currency_symbol, address, announcement_text,
          free_shipping_threshold, flat_shipping_fee, cod_max_amount,
          social_links, updated_at
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,$14)`,
        [
          SETTINGS_ROW_ID,
          s.storeName,
          s.tagline,
          s.contactEmail,
          s.contactPhone,
          s.currencyCode,
          s.currencySymbol,
          s.address,
          s.announcementText,
          Number(s.freeShippingThreshold) || 0,
          Number(s.flatShippingFee) || 0,
          Number(s.codMaxAmount) || 0,
          JSON.stringify(s.socialLinks ?? { instagram: '', facebook: '', twitter: '', website: '' }),
          toIsoTimestamp(s.updatedAt),
        ]
      );

      for (const c of snapshot.categories) {
        await client.query(
          `INSERT INTO categories (id, name, slug, description, image_url, display_order, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7)`,
          [
            c.id,
            c.name,
            c.slug,
            c.description,
            c.imageUrl,
            Math.floor(Number(c.displayOrder) || 1),
            toIsoTimestamp(c.updatedAt),
          ]
        );
      }

      for (const col of snapshot.collections) {
        await client.query(
          `INSERT INTO collections (id, name, slug, description, cover_image_url, is_visible, product_ids, updated_at)
           VALUES ($1,$2,$3,$4,$5,$6,$7::jsonb,$8)`,
          [
            col.id,
            col.name,
            col.slug,
            col.description,
            col.coverImageUrl,
            Boolean(col.isVisible),
            JSON.stringify(col.productIds ?? []),
            toIsoTimestamp(col.updatedAt),
          ]
        );
      }

      for (const p of snapshot.products) {
        await client.query(
          `INSERT INTO products (
            id, title, slug, sku, brand, description,
            price, compare_at_price, cost_per_item, stock, low_stock_threshold,
            status, category_id, collection_ids, images, variants, specs, tags,
            seo_title, seo_description, created_at, updated_at
          ) VALUES (
            $1,$2,$3,$4,$5,$6,
            $7,$8,$9,$10,$11,
            $12,$13,$14::jsonb,$15::jsonb,$16::jsonb,$17::jsonb,$18::jsonb,
            $19,$20,$21,$22
          )`,
          [
            p.id,
            p.title,
            p.slug,
            p.sku,
            p.brand,
            p.description,
            Number(p.price) || 0,
            p.compareAtPrice ?? null,
            p.costPerItem ?? null,
            Math.max(0, Math.floor(Number(p.stock) || 0)),
            Math.max(0, Math.floor(Number(p.lowStockThreshold) || 0)),
            p.status,
            p.categoryId ?? null,
            JSON.stringify(p.collectionIds ?? []),
            JSON.stringify(p.images ?? []),
            JSON.stringify(p.variants ?? []),
            JSON.stringify(p.specs ?? []),
            JSON.stringify(p.tags ?? []),
            p.seoTitle ?? '',
            p.seoDescription ?? '',
            toIsoTimestamp(p.createdAt),
            toIsoTimestamp(p.updatedAt),
          ]
        );
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      throw err;
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('Failed to save catalog snapshot:', error);
    throw new Error('Failed to save catalog to database.', { cause: error });
  }
}

export async function loadCatalogSnapshot(): Promise<CatalogSnapshot> {
  try {
    const pool = await ensureDatabaseSchema();
    if (!pool) {
      return getMemoryCatalog();
    }

    const [settingsRes, categoriesRes, collectionsRes, productsRes] = await Promise.all([
      pool.query('SELECT * FROM store_settings LIMIT 1'),
      pool.query('SELECT * FROM categories ORDER BY display_order ASC'),
      pool.query('SELECT * FROM collections'),
      pool.query('SELECT * FROM products ORDER BY updated_at DESC'),
    ]);

    if (
      settingsRes.rows.length === 0 &&
      categoriesRes.rows.length === 0 &&
      collectionsRes.rows.length === 0 &&
      productsRes.rows.length === 0
    ) {
      const seed = createSeedCatalog();
      await saveCatalogSnapshot(seed);
      return seed;
    }

    const fallbackSettings = createSeedCatalog().settings;
    const rawSettings = settingsRes.rows[0] as Record<string, unknown> | undefined;
    const settings: StoreSettings = rawSettings
      ? {
          storeName: String(rawSettings.store_name ?? fallbackSettings.storeName),
          tagline: String(rawSettings.tagline ?? ''),
          contactEmail: String(rawSettings.contact_email ?? ''),
          contactPhone: String(rawSettings.contact_phone ?? ''),
          currencyCode: String(rawSettings.currency_code ?? 'LKR'),
          currencySymbol: String(rawSettings.currency_symbol ?? 'LKR '),
          address: String(rawSettings.address ?? ''),
          announcementText: String(rawSettings.announcement_text ?? ''),
          freeShippingThreshold: Number(rawSettings.free_shipping_threshold ?? 15000),
          flatShippingFee: Number(rawSettings.flat_shipping_fee ?? 450),
          codMaxAmount: Number(rawSettings.cod_max_amount ?? 100000),
          socialLinks: (rawSettings.social_links as StoreSettings['socialLinks']) ?? fallbackSettings.socialLinks,
          updatedAt: toIso(rawSettings.updated_at),
        }
      : fallbackSettings;

    const mappedCategories: Category[] = categoriesRes.rows.map((c: Record<string, unknown>) => ({
      id: String(c.id),
      name: String(c.name),
      slug: String(c.slug),
      description: String(c.description ?? ''),
      imageUrl: String(c.image_url ?? ''),
      displayOrder: Number(c.display_order ?? 1),
      updatedAt: toIso(c.updated_at),
    }));

    const mappedCollections: Collection[] = collectionsRes.rows.map((col: Record<string, unknown>) => ({
      id: String(col.id),
      name: String(col.name),
      slug: String(col.slug),
      description: String(col.description ?? ''),
      coverImageUrl: String(col.cover_image_url ?? ''),
      isVisible: Boolean(col.is_visible),
      productIds: Array.isArray(col.product_ids) ? (col.product_ids as string[]) : [],
      updatedAt: toIso(col.updated_at),
    }));

    const mappedProducts: Product[] = productsRes.rows.map((p: Record<string, unknown>) => {
      const statusRaw = String(p.status ?? 'draft');
      const status: Product['status'] =
        statusRaw === 'active' || statusRaw === 'draft' || statusRaw === 'archived'
          ? statusRaw
          : 'draft';

      return {
        id: String(p.id),
        title: String(p.title),
        slug: String(p.slug),
        sku: String(p.sku),
        brand: String(p.brand ?? ''),
        description: String(p.description ?? ''),
        price: Number(p.price ?? 0),
        ...(p.compare_at_price !== null && p.compare_at_price !== undefined
          ? { compareAtPrice: Number(p.compare_at_price) }
          : {}),
        ...(p.cost_per_item !== null && p.cost_per_item !== undefined
          ? { costPerItem: Number(p.cost_per_item) }
          : {}),
        stock: Number(p.stock ?? 0),
        lowStockThreshold: Number(p.low_stock_threshold ?? 5),
        status,
        categoryId: p.category_id ? String(p.category_id) : null,
        collectionIds: Array.isArray(p.collection_ids) ? (p.collection_ids as string[]) : [],
        images: Array.isArray(p.images) ? (p.images as ProductImage[]) : [],
        variants: Array.isArray(p.variants) ? (p.variants as ProductVariant[]) : [],
        specs: Array.isArray(p.specs) ? (p.specs as ProductSpec[]) : [],
        tags: Array.isArray(p.tags) ? (p.tags as string[]) : [],
        seoTitle: String(p.seo_title ?? ''),
        seoDescription: String(p.seo_description ?? ''),
        createdAt: toIso(p.created_at),
        updatedAt: toIso(p.updated_at),
      };
    });

    return {
      version: 2,
      products: mappedProducts,
      categories: mappedCategories,
      collections: mappedCollections,
      settings,
    };
  } catch (error) {
    console.error('Failed to load catalog snapshot:', error);
    throw new Error('Failed to load catalog from database.', { cause: error });
  }
}

export async function getPublicCatalog() {
  const catalog = await loadCatalogSnapshot();
  return {
    products: catalog.products
      .filter((p) => p.status === 'active')
      .map(({ costPerItem: _cost, ...publicProduct }) => publicProduct),
    categories: catalog.categories.slice().sort((a, b) => a.displayOrder - b.displayOrder),
    collections: catalog.collections.filter((c) => c.isVisible),
    settings: catalog.settings,
  };
}
