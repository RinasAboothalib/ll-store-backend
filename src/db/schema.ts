import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';
import type {
  ProductImage,
  ProductSpec,
  ProductVariant,
  StoreSettings,
} from '../types/catalog.ts';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const categories = pgTable('categories', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  description: text('description').notNull().default(''),
  imageUrl: text('image_url').notNull().default(''),
  displayOrder: integer('display_order').notNull().default(1),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const collections = pgTable('collections', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull(),
  description: text('description').notNull().default(''),
  coverImageUrl: text('cover_image_url').notNull().default(''),
  isVisible: boolean('is_visible').notNull().default(true),
  productIds: jsonb('product_ids').$type<string[]>().notNull().default([]),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const products = pgTable('products', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull(),
  sku: text('sku').notNull(),
  brand: text('brand').notNull().default(''),
  description: text('description').notNull().default(''),
  price: doublePrecision('price').notNull().default(0),
  compareAtPrice: doublePrecision('compare_at_price'),
  costPerItem: doublePrecision('cost_per_item'),
  stock: integer('stock').notNull().default(0),
  lowStockThreshold: integer('low_stock_threshold').notNull().default(5),
  status: text('status').notNull().default('draft'),
  categoryId: text('category_id'),
  collectionIds: jsonb('collection_ids').$type<string[]>().notNull().default([]),
  images: jsonb('images').$type<ProductImage[]>().notNull().default([]),
  variants: jsonb('variants').$type<ProductVariant[]>().notNull().default([]),
  specs: jsonb('specs').$type<ProductSpec[]>().notNull().default([]),
  tags: jsonb('tags').$type<string[]>().notNull().default([]),
  seoTitle: text('seo_title').notNull().default(''),
  seoDescription: text('seo_description').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const storeSettings = pgTable('store_settings', {
  id: text('id').primaryKey(),
  storeName: text('store_name').notNull(),
  tagline: text('tagline').notNull().default(''),
  contactEmail: text('contact_email').notNull().default(''),
  contactPhone: text('contact_phone').notNull().default(''),
  currencyCode: text('currency_code').notNull().default('LKR'),
  currencySymbol: text('currency_symbol').notNull().default('LKR '),
  address: text('address').notNull().default(''),
  announcementText: text('announcement_text').notNull().default(''),
  freeShippingThreshold: doublePrecision('free_shipping_threshold').notNull().default(15000),
  flatShippingFee: doublePrecision('flat_shipping_fee').notNull().default(450),
  codMaxAmount: doublePrecision('cod_max_amount').notNull().default(100000),
  socialLinks: jsonb('social_links').$type<StoreSettings['socialLinks']>().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});
