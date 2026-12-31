import { Pool, neonConfig } from '@neondatabase/serverless';
import ws from 'ws';

neonConfig.webSocketConstructor = ws;

const g = globalThis as unknown as {
  __llShopPgPool?: Pool;
  __llShopSchemaPromise?: Promise<void>;
};

export function hasDatabaseConfigured(): boolean {
  return typeof process.env.DATABASE_URL === 'string' && process.env.DATABASE_URL.trim().length > 0;
}

export function getPool(): Pool | null {
  if (!hasDatabaseConfigured()) return null;
  if (!g.__llShopPgPool) {
    g.__llShopPgPool = new Pool({
      connectionString: process.env.DATABASE_URL!.trim(),
      max: 5,
      connectionTimeoutMillis: 10000,
    });
    g.__llShopPgPool.on('error', (err) => {
      console.error('Unexpected idle PostgreSQL client error:', err);
    });
  }
  return g.__llShopPgPool;
}

export async function ensureDatabaseSchema(): Promise<Pool | null> {
  const pool = getPool();
  if (!pool) return null;

  if (!g.__llShopSchemaPromise) {
    g.__llShopSchemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS categories (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          slug TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          image_url TEXT NOT NULL DEFAULT '',
          display_order INTEGER NOT NULL DEFAULT 1,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS collections (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          slug TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          cover_image_url TEXT NOT NULL DEFAULT '',
          is_visible BOOLEAN NOT NULL DEFAULT TRUE,
          product_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          slug TEXT NOT NULL,
          sku TEXT NOT NULL,
          brand TEXT NOT NULL DEFAULT '',
          description TEXT NOT NULL DEFAULT '',
          price DOUBLE PRECISION NOT NULL DEFAULT 0,
          compare_at_price DOUBLE PRECISION,
          cost_per_item DOUBLE PRECISION,
          stock INTEGER NOT NULL DEFAULT 0,
          low_stock_threshold INTEGER NOT NULL DEFAULT 5,
          status TEXT NOT NULL DEFAULT 'draft',
          category_id TEXT,
          collection_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          images JSONB NOT NULL DEFAULT '[]'::jsonb,
          variants JSONB NOT NULL DEFAULT '[]'::jsonb,
          specs JSONB NOT NULL DEFAULT '[]'::jsonb,
          tags JSONB NOT NULL DEFAULT '[]'::jsonb,
          seo_title TEXT NOT NULL DEFAULT '',
          seo_description TEXT NOT NULL DEFAULT '',
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS store_settings (
          id TEXT PRIMARY KEY,
          store_name TEXT NOT NULL,
          tagline TEXT NOT NULL DEFAULT '',
          contact_email TEXT NOT NULL DEFAULT '',
          contact_phone TEXT NOT NULL DEFAULT '',
          currency_code TEXT NOT NULL DEFAULT 'LKR',
          currency_symbol TEXT NOT NULL DEFAULT 'LKR ',
          address TEXT NOT NULL DEFAULT '',
          announcement_text TEXT NOT NULL DEFAULT '',
          free_shipping_threshold DOUBLE PRECISION NOT NULL DEFAULT 15000,
          flat_shipping_fee DOUBLE PRECISION NOT NULL DEFAULT 450,
          cod_max_amount DOUBLE PRECISION NOT NULL DEFAULT 100000,
          social_links JSONB NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS admin_credentials (
          id TEXT PRIMARY KEY,
          username TEXT NOT NULL,
          salt_hex TEXT NOT NULL,
          hash_hex TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS admin_sessions (
          token_hash TEXT PRIMARY KEY,
          username TEXT NOT NULL,
          expires_at BIGINT NOT NULL
        );
      `);
    })().catch((err) => {
      g.__llShopSchemaPromise = undefined;
      throw err;
    });
  }

  await g.__llShopSchemaPromise;
  return pool;
}
