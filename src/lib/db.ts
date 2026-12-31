import { Pool, type PoolClient } from 'pg';

declare global {
  var __llShopPgPool: Pool | undefined;
  var __llShopSchemaReady: Promise<void> | undefined;
}

export function hasDatabaseConfig(): boolean {
  if (process.env.DATABASE_URL && process.env.DATABASE_URL.trim().length > 0) {
    return true;
  }
  return Boolean(
    process.env.SQL_HOST &&
      process.env.SQL_USER &&
      process.env.SQL_PASSWORD &&
      process.env.SQL_DB_NAME
  );
}

function createPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (connectionString) {
    const isLocal =
      connectionString.includes('localhost') ||
      connectionString.includes('127.0.0.1');
    return new Pool({
      connectionString,
      max: 5,
      idleTimeoutMillis: 20000,
      connectionTimeoutMillis: 10000,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
    });
  }

  return new Pool({
    host: process.env.SQL_HOST,
    port: Number(process.env.SQL_PORT || 5432),
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    max: 5,
    idleTimeoutMillis: 20000,
    connectionTimeoutMillis: 10000,
    ssl:
      process.env.SQL_SSL === 'false'
        ? undefined
        : { rejectUnauthorized: false },
  });
}

export function getPgPool(): Pool {
  if (!hasDatabaseConfig()) {
    throw new Error('DATABASE_NOT_CONFIGURED');
  }
  if (!globalThis.__llShopPgPool) {
    globalThis.__llShopPgPool = createPool();
  }
  return globalThis.__llShopPgPool;
}

export async function ensureDatabaseSchema(): Promise<void> {
  if (!hasDatabaseConfig()) return;
  if (!globalThis.__llShopSchemaReady) {
    globalThis.__llShopSchemaReady = (async () => {
      const pool = getPgPool();
      await pool.query(`
        CREATE TABLE IF NOT EXISTS categories (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          slug TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          image_url TEXT,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS collections (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          slug TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          banner_url TEXT,
          is_visible BOOLEAN NOT NULL DEFAULT TRUE,
          product_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          sort_order INTEGER NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS products (
          id TEXT PRIMARY KEY,
          title TEXT NOT NULL,
          slug TEXT NOT NULL,
          sku TEXT NOT NULL DEFAULT '',
          barcode TEXT,
          description TEXT NOT NULL DEFAULT '',
          short_description TEXT,
          category_id TEXT NOT NULL DEFAULT '',
          collection_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
          brand TEXT,
          status TEXT NOT NULL DEFAULT 'active',
          featured BOOLEAN NOT NULL DEFAULT FALSE,
          price NUMERIC(12, 2) NOT NULL DEFAULT 0,
          compare_at_price NUMERIC(12, 2),
          cost_per_item NUMERIC(12, 2),
          stock INTEGER NOT NULL DEFAULT 0,
          low_stock_threshold INTEGER NOT NULL DEFAULT 5,
          track_inventory BOOLEAN NOT NULL DEFAULT TRUE,
          weight_grams INTEGER,
          images JSONB NOT NULL DEFAULT '[]'::jsonb,
          tags JSONB NOT NULL DEFAULT '[]'::jsonb,
          specifications JSONB NOT NULL DEFAULT '[]'::jsonb,
          variants JSONB NOT NULL DEFAULT '[]'::jsonb,
          seo_title TEXT,
          seo_description TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS store_settings (
          id TEXT PRIMARY KEY DEFAULT 'default',
          store_name TEXT NOT NULL,
          tagline TEXT NOT NULL DEFAULT '',
          storefront_url TEXT NOT NULL DEFAULT '',
          logo_url TEXT NOT NULL DEFAULT '',
          support_email TEXT NOT NULL DEFAULT '',
          support_phone TEXT NOT NULL DEFAULT '',
          whatsapp_number TEXT NOT NULL DEFAULT '',
          address TEXT NOT NULL DEFAULT '',
          city TEXT NOT NULL DEFAULT '',
          country TEXT NOT NULL DEFAULT 'Sri Lanka',
          currency TEXT NOT NULL DEFAULT 'LKR',
          currency_symbol TEXT NOT NULL DEFAULT 'LKR ',
          tax_rate_percent NUMERIC(6, 2) NOT NULL DEFAULT 0,
          free_shipping_threshold NUMERIC(12, 2) NOT NULL DEFAULT 15000,
          flat_shipping_fee NUMERIC(12, 2) NOT NULL DEFAULT 450,
          cod_max_limit NUMERIC(12, 2) NOT NULL DEFAULT 100000,
          announcement_text TEXT NOT NULL DEFAULT '',
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS admin_credentials (
          id TEXT PRIMARY KEY DEFAULT 'primary',
          username TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS admin_sessions (
          token_hash TEXT PRIMARY KEY,
          username TEXT NOT NULL,
          expires_at TIMESTAMPTZ NOT NULL,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
      `);
    })().catch((error) => {
      globalThis.__llShopSchemaReady = undefined;
      console.error('[db] Failed to ensure PostgreSQL schema:', error);
      throw new Error('Database initialization failed.');
    });
  }
  await globalThis.__llShopSchemaReady;
}

export async function withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  await ensureDatabaseSchema();
  const client = await getPgPool().connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback errors after failure
    }
    throw error;
  } finally {
    client.release();
  }
}
