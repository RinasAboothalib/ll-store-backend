import { createSeedCatalog } from '../data/seedCatalog';
import {
  CatalogSnapshot,
  Category,
  Collection,
  Product,
  ProductStatus,
  StoreSettings,
} from '../types/catalog';

const STORAGE_KEY = 'll_store_catalog_v2';

/**
 * Isolated repository boundary.
 * Replace these methods with Firebase Firestore / Storage or a REST API
 * adapter once backend persistence and authentication are configured.
 */
export const catalogRepository = {
  load(): CatalogSnapshot {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        const seed = createSeedCatalog();
        this.save(seed);
        return seed;
      }
      const parsed = JSON.parse(raw) as Partial<CatalogSnapshot>;
      if (
        !Array.isArray(parsed.products) ||
        !Array.isArray(parsed.categories) ||
        !Array.isArray(parsed.collections) ||
        !parsed.settings
      ) {
        const seed = createSeedCatalog();
        this.save(seed);
        return seed;
      }
      const defaults = createSeedCatalog().settings;
      return {
        version: parsed.version ?? 2,
        products: parsed.products,
        categories: parsed.categories,
        collections: parsed.collections,
        settings: {
          ...defaults,
          ...parsed.settings,
          flatShippingFee: parsed.settings.flatShippingFee ?? defaults.flatShippingFee,
          codMaxAmount: parsed.settings.codMaxAmount ?? defaults.codMaxAmount,
        },
      };
    } catch {
      return createSeedCatalog();
    }
  },

  save(snapshot: CatalogSnapshot): { ok: true } | { ok: false; error: string } {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
      return { ok: true };
    } catch (error) {
      const isQuota =
        error instanceof DOMException &&
        (error.name === 'QuotaExceededError' || error.code === 22);
      return {
        ok: false,
        error: isQuota
          ? 'Browser storage is full. Try removing large uploaded images or exporting a backup.'
          : 'Could not save changes to browser storage.',
      };
    }
  },

  reset(): CatalogSnapshot {
    const seed = createSeedCatalog();
    this.save(seed);
    return seed;
  },
};

export function generateId(prefix: string): string {
  const random = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${random}`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
}

export function formatMoney(value: number, symbol = '$'): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `${symbol}${safe.toLocaleString('en-US', {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatRelativeDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHrs = Math.floor(diffMin / 60);
  if (diffHrs < 24) return `${diffHrs}h ago`;
  const diffDays = Math.floor(diffHrs / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function getPrimaryImage(product: Product): { url: string; alt: string } | null {
  if (!product.images.length) return null;
  const primary = product.images.find((img) => img.isPrimary) ?? product.images[0];
  return primary ? { url: primary.url, alt: primary.alt || product.title } : null;
}

export function isLowStock(product: Product): boolean {
  return product.status !== 'archived' && product.stock > 0 && product.stock <= product.lowStockThreshold;
}

export function isOutOfStock(product: Product): boolean {
  return product.status !== 'archived' && product.stock === 0;
}

/**
 * Resizes and compresses an uploaded image file client-side so it fits
 * comfortably inside browser localStorage while staying crisp on screen.
 */
export async function compressImageFile(
  file: File,
  maxWidth = 1000,
  quality = 0.78
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (PNG, JPG, or WebP).');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image file.'));
    el.src = dataUrl;
  });

  const scale = Math.min(1, maxWidth / Math.max(img.width, 1));
  const width = Math.max(1, Math.round(img.width * scale));
  const height = Math.max(1, Math.round(img.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  return canvas.toDataURL('image/jpeg', quality);
}

export interface ParsedImportRow {
  rowIndex: number;
  title: string;
  sku: string;
  brand: string;
  categoryName: string;
  price: number;
  compareAtPrice?: number;
  stock: number;
  status: ProductStatus;
  description: string;
  tags: string[];
  error?: string;
  warning?: string;
}

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseProductImportText(
  text: string,
  fileName: string,
  existingSkus: Set<string>
): ParsedImportRow[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const seenSkus = new Set<string>(Array.from(existingSkus, (s) => s.toLowerCase()));
  const rows: Record<string, unknown>[] = [];

  if (fileName.toLowerCase().endsWith('.json') || trimmed.startsWith('[') || trimmed.startsWith('{')) {
    const parsed = JSON.parse(trimmed);
    const list = Array.isArray(parsed)
      ? parsed
      : Array.isArray(parsed.products)
      ? parsed.products
      : [parsed];
    for (const item of list) {
      if (item && typeof item === 'object') {
        rows.push(item as Record<string, unknown>);
      }
    }
  } else {
    const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return [];
    const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, ''));
    for (let i = 1; i < lines.length; i++) {
      const cells = parseCsvLine(lines[i]);
      const obj: Record<string, unknown> = {};
      headers.forEach((header, idx) => {
        obj[header] = cells[idx] ?? '';
      });
      rows.push(obj);
    }
  }

  return rows.map((raw, idx) => {
    const pick = (...keys: string[]) => {
      for (const k of keys) {
        const val = raw[k];
        if (val !== undefined && val !== null && String(val).trim() !== '') {
          return val;
        }
      }
      return '';
    };

    const title = String(pick('title', 'name', 'product')).trim();
    const sku = String(pick('sku', 'code')).trim() || `LL-IMP-${String(idx + 1).padStart(3, '0')}`;
    const brand = String(pick('brand', 'vendor')).trim() || 'LL-Store';
    const categoryName = String(pick('category', 'categoryname', 'categoryName')).trim();
    const priceRaw = Number(pick('price'));
    const compareRaw = pick('compareatprice', 'compareAtPrice', 'msrp');
    const compareNum = compareRaw !== '' ? Number(compareRaw) : undefined;
    const stockRaw = Number(pick('stock', 'quantity', 'inventory') || 0);
    const statusRaw = String(pick('status')).toLowerCase().trim();
    const status: ProductStatus =
      statusRaw === 'active' || statusRaw === 'draft' || statusRaw === 'archived'
        ? statusRaw
        : 'draft';
    const description = String(pick('description', 'details')).trim();
    const tagsRaw = pick('tags');
    const tags = Array.isArray(tagsRaw)
      ? tagsRaw.map((t) => String(t).trim()).filter(Boolean)
      : String(tagsRaw)
          .split(/[;|,]/)
          .map((t) => t.trim())
          .filter(Boolean);

    let error: string | undefined;
    let warning: string | undefined;

    if (!title) {
      error = 'Missing product title';
    } else if (!Number.isFinite(priceRaw) || priceRaw < 0) {
      error = 'Invalid price';
    } else if (!Number.isFinite(stockRaw) || stockRaw < 0) {
      error = 'Invalid stock quantity';
    }

    if (!error && seenSkus.has(sku.toLowerCase())) {
      warning = 'SKU already exists';
    } else {
      seenSkus.add(sku.toLowerCase());
    }

    return {
      rowIndex: idx + 1,
      title,
      sku,
      brand,
      categoryName,
      price: Number.isFinite(priceRaw) ? priceRaw : 0,
      compareAtPrice: compareNum && Number.isFinite(compareNum) ? compareNum : undefined,
      stock: Number.isFinite(stockRaw) ? Math.floor(stockRaw) : 0,
      status,
      description,
      tags,
      error,
      warning,
    };
  });
}

export function triggerFileDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportProductsToCsv(
  products: Product[],
  categories: Category[],
  collections: Collection[]
): string {
  const catMap = new Map(categories.map((c) => [c.id, c.name]));
  const colMap = new Map(collections.map((c) => [c.id, c.name]));

  const escape = (val: unknown) => {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    'title',
    'sku',
    'brand',
    'category',
    'collections',
    'price',
    'compareAtPrice',
    'stock',
    'status',
    'tags',
    'description',
  ];

  const lines = [headers.join(',')];
  for (const p of products) {
    lines.push(
      [
        p.title,
        p.sku,
        p.brand,
        p.categoryId ? catMap.get(p.categoryId) ?? '' : '',
        p.collectionIds.map((id) => colMap.get(id) ?? '').filter(Boolean).join('; '),
        p.price,
        p.compareAtPrice ?? '',
        p.stock,
        p.status,
        p.tags.join('; '),
        p.description,
      ]
        .map(escape)
        .join(',')
    );
  }
  return lines.join('\n');
}

export function normalizeStoreSettings(input: StoreSettings): StoreSettings {
  return {
    ...input,
    storeName: input.storeName.trim() || 'LL-Store',
    tagline: input.tagline.trim(),
    contactEmail: input.contactEmail.trim(),
    contactPhone: input.contactPhone.trim(),
    currencyCode: input.currencyCode.trim().toUpperCase() || 'USD',
    currencySymbol: input.currencySymbol.trim() || '$',
    address: input.address.trim(),
    announcementText: input.announcementText.trim(),
    freeShippingThreshold: Math.max(0, Number(input.freeShippingThreshold) || 0),
    flatShippingFee: Math.max(0, Number(input.flatShippingFee) || 0),
    codMaxAmount: Math.max(0, Number(input.codMaxAmount) || 0),
    updatedAt: new Date().toISOString(),
  };
}
