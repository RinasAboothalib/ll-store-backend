import { asc, desc } from 'drizzle-orm';
import { createSeedCatalog } from '../data/seedCatalog.ts';
import type { CatalogSnapshot, Category, Collection, Product, StoreSettings } from '../types/catalog.ts';
import { db } from './index.ts';
import { categories, collections, products, storeSettings, users } from './schema.ts';

const SETTINGS_ROW_ID = 'default';

function toIso(value: Date | string | null | undefined): string {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string' && value.length > 0) return value;
  return new Date().toISOString();
}

function toDate(value: string | undefined): Date {
  const parsed = value ? new Date(value) : new Date();
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export async function getOrCreateUser(uid: string, email: string) {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database operation failed. Please try again later.', { cause: error });
  }
}

export async function saveCatalogSnapshotToDb(snapshot: CatalogSnapshot): Promise<void> {
  try {
    await db.transaction(async (tx) => {
      await tx.delete(products);
      await tx.delete(collections);
      await tx.delete(categories);
      await tx.delete(storeSettings);

      const s = snapshot.settings;
      await tx.insert(storeSettings).values({
        id: SETTINGS_ROW_ID,
        storeName: s.storeName,
        tagline: s.tagline,
        contactEmail: s.contactEmail,
        contactPhone: s.contactPhone,
        currencyCode: s.currencyCode,
        currencySymbol: s.currencySymbol,
        address: s.address,
        announcementText: s.announcementText,
        freeShippingThreshold: Number(s.freeShippingThreshold) || 0,
        flatShippingFee: Number(s.flatShippingFee) || 0,
        codMaxAmount: Number(s.codMaxAmount) || 0,
        socialLinks: s.socialLinks,
        updatedAt: toDate(s.updatedAt),
      });

      if (snapshot.categories.length > 0) {
        await tx.insert(categories).values(
          snapshot.categories.map((c) => ({
            id: c.id,
            name: c.name,
            slug: c.slug,
            description: c.description,
            imageUrl: c.imageUrl,
            displayOrder: c.displayOrder,
            updatedAt: toDate(c.updatedAt),
          }))
        );
      }

      if (snapshot.collections.length > 0) {
        await tx.insert(collections).values(
          snapshot.collections.map((col) => ({
            id: col.id,
            name: col.name,
            slug: col.slug,
            description: col.description,
            coverImageUrl: col.coverImageUrl,
            isVisible: Boolean(col.isVisible),
            productIds: col.productIds ?? [],
            updatedAt: toDate(col.updatedAt),
          }))
        );
      }

      if (snapshot.products.length > 0) {
        await tx.insert(products).values(
          snapshot.products.map((p) => ({
            id: p.id,
            title: p.title,
            slug: p.slug,
            sku: p.sku,
            brand: p.brand,
            description: p.description,
            price: Number(p.price) || 0,
            compareAtPrice: p.compareAtPrice ?? null,
            costPerItem: p.costPerItem ?? null,
            stock: Math.max(0, Math.floor(Number(p.stock) || 0)),
            lowStockThreshold: Math.max(0, Math.floor(Number(p.lowStockThreshold) || 0)),
            status: p.status,
            categoryId: p.categoryId ?? null,
            collectionIds: p.collectionIds ?? [],
            images: p.images ?? [],
            variants: p.variants ?? [],
            specs: p.specs ?? [],
            tags: p.tags ?? [],
            seoTitle: p.seoTitle ?? '',
            seoDescription: p.seoDescription ?? '',
            createdAt: toDate(p.createdAt),
            updatedAt: toDate(p.updatedAt),
          }))
        );
      }
    });
  } catch (error) {
    console.error('Failed to save catalog snapshot to PostgreSQL:', error);
    throw new Error('Failed to save catalog to database.', { cause: error });
  }
}

export async function loadCatalogSnapshotFromDb(): Promise<CatalogSnapshot> {
  try {
    const [settingsRows, categoryRows, collectionRows, productRows] = await Promise.all([
      db.select().from(storeSettings).limit(1),
      db.select().from(categories).orderBy(asc(categories.displayOrder)),
      db.select().from(collections),
      db.select().from(products).orderBy(desc(products.updatedAt)),
    ]);

    if (
      settingsRows.length === 0 &&
      categoryRows.length === 0 &&
      collectionRows.length === 0 &&
      productRows.length === 0
    ) {
      const seed = createSeedCatalog();
      await saveCatalogSnapshotToDb(seed);
      return seed;
    }

    const fallbackSettings = createSeedCatalog().settings;
    const rawSettings = settingsRows[0];
    const mappedSettings: StoreSettings = rawSettings
      ? {
          storeName: rawSettings.storeName,
          tagline: rawSettings.tagline,
          contactEmail: rawSettings.contactEmail,
          contactPhone: rawSettings.contactPhone,
          currencyCode: rawSettings.currencyCode,
          currencySymbol: rawSettings.currencySymbol,
          address: rawSettings.address,
          announcementText: rawSettings.announcementText,
          freeShippingThreshold: rawSettings.freeShippingThreshold,
          flatShippingFee: rawSettings.flatShippingFee,
          codMaxAmount: rawSettings.codMaxAmount,
          socialLinks: rawSettings.socialLinks,
          updatedAt: toIso(rawSettings.updatedAt),
        }
      : fallbackSettings;

    const mappedCategories: Category[] = categoryRows.map((c) => ({
      id: c.id,
      name: c.name,
      slug: c.slug,
      description: c.description,
      imageUrl: c.imageUrl,
      displayOrder: c.displayOrder,
      updatedAt: toIso(c.updatedAt),
    }));

    const mappedCollections: Collection[] = collectionRows.map((col) => ({
      id: col.id,
      name: col.name,
      slug: col.slug,
      description: col.description,
      coverImageUrl: col.coverImageUrl,
      isVisible: col.isVisible,
      productIds: col.productIds ?? [],
      updatedAt: toIso(col.updatedAt),
    }));

    const mappedProducts: Product[] = productRows.map((p) => ({
      id: p.id,
      title: p.title,
      slug: p.slug,
      sku: p.sku,
      brand: p.brand,
      description: p.description,
      price: p.price,
      ...(p.compareAtPrice !== null ? { compareAtPrice: p.compareAtPrice } : {}),
      ...(p.costPerItem !== null ? { costPerItem: p.costPerItem } : {}),
      stock: p.stock,
      lowStockThreshold: p.lowStockThreshold,
      status:
        p.status === 'active' || p.status === 'draft' || p.status === 'archived'
          ? p.status
          : 'draft',
      categoryId: p.categoryId,
      collectionIds: p.collectionIds ?? [],
      images: p.images ?? [],
      variants: p.variants ?? [],
      specs: p.specs ?? [],
      tags: p.tags ?? [],
      seoTitle: p.seoTitle,
      seoDescription: p.seoDescription,
      createdAt: toIso(p.createdAt),
      updatedAt: toIso(p.updatedAt),
    }));

    return {
      version: 2,
      products: mappedProducts,
      categories: mappedCategories,
      collections: mappedCollections,
      settings: mappedSettings,
    };
  } catch (error) {
    console.error('Failed to load catalog snapshot from PostgreSQL:', error);
    throw new Error('Failed to load catalog from database.', { cause: error });
  }
}

export async function getPublicCatalogFromDb() {
  const snapshot = await loadCatalogSnapshotFromDb();
  return {
    products: snapshot.products
      .filter((p) => p.status === 'active')
      .map(({ costPerItem: _cost, ...publicProduct }) => publicProduct),
    categories: snapshot.categories.slice().sort((a, b) => a.displayOrder - b.displayOrder),
    collections: snapshot.collections.filter((c) => c.isVisible),
    settings: snapshot.settings,
  };
}
