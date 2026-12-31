import type {
  BulkImportRow,
  CatalogState,
  Product,
  ProductStatus,
  StoreSettings,
} from '@/types/catalog';
import { createSeedCatalog } from '@/data/seedCatalog';

const STORAGE_KEY = 'll_shop_admin_catalog_v1';

export function generateId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'item';
}

export function formatMoney(amount: number, currencySymbol = 'LKR '): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${currencySymbol}${new Intl.NumberFormat('en-LK', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(safe)}`;
}

export function formatRelativeDate(iso: string): string {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ts).toLocaleDateString('en-LK', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function normalizeStoreSettings(partial?: Partial<StoreSettings>): StoreSettings {
  const seedStore = createSeedCatalog().store;
  return {
    ...seedStore,
    ...partial,
    updatedAt: partial?.updatedAt || new Date().toISOString(),
  };
}

export function loadLocalCatalog(): CatalogState {
  if (typeof window === 'undefined') return createSeedCatalog();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createSeedCatalog();
    const parsed = JSON.parse(raw) as CatalogState;
    if (!parsed || !Array.isArray(parsed.products)) {
      return createSeedCatalog();
    }
    return {
      ...parsed,
      store: normalizeStoreSettings(parsed.store),
    };
  } catch {
    return createSeedCatalog();
  }
}

export function saveLocalCatalog(catalog: CatalogState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(catalog));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export async function compressImageFile(file: File, maxDimension = 960, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file'));
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
}

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export function parseProductImportText(rawText: string): { rows: BulkImportRow[]; error?: string } {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { rows: [], error: 'Paste JSON array or CSV rows to preview import.' };
  }

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.products) ? parsed.products : [parsed];
      const rows: BulkImportRow[] = list
        .filter((item: Record<string, unknown>) => item && typeof item.title === 'string' && item.title.trim())
        .map((item: Record<string, unknown>) => ({
          title: String(item.title).trim(),
          sku: item.sku ? String(item.sku) : undefined,
          price: Number(item.price || 0),
          compareAtPrice: item.compareAtPrice ? Number(item.compareAtPrice) : undefined,
          costPerItem: item.costPerItem ? Number(item.costPerItem) : undefined,
          stock: Math.max(0, Math.round(Number(item.stock ?? 0))),
          category: item.category ? String(item.category) : undefined,
          brand: item.brand ? String(item.brand) : undefined,
          status:
            item.status === 'active' || item.status === 'draft' || item.status === 'archived'
              ? (item.status as ProductStatus)
              : 'active',
          description: item.description ? String(item.description) : undefined,
          imageUrl: item.imageUrl ? String(item.imageUrl) : undefined,
          tags: Array.isArray(item.tags) ? item.tags.map(String) : undefined,
        }));
      return rows.length
        ? { rows }
        : { rows: [], error: 'JSON parsed but no valid product entries with "title" were found.' };
    } catch {
      return { rows: [], error: 'Invalid JSON syntax.' };
    }
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    return { rows: [], error: 'CSV requires a header row and at least one product row.' };
  }

  const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
  const rows: BulkImportRow[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    const record: Record<string, string> = {};
    headers.forEach((h, idx) => {
      record[h] = cols[idx] ?? '';
    });
    const title = record.title || record.name || '';
    if (!title.trim()) continue;
    const statusRaw = (record.status || 'active').toLowerCase();
    const status: ProductStatus =
      statusRaw === 'active' || statusRaw === 'draft' || statusRaw === 'archived'
        ? statusRaw
        : 'active';

    rows.push({
      title: title.trim(),
      sku: record.sku || undefined,
      price: Number(record.price || 0),
      compareAtPrice: record.compareatprice ? Number(record.compareatprice) : undefined,
      costPerItem: record.costperitem || record.cost ? Number(record.costperitem || record.cost) : undefined,
      stock: Math.max(0, Math.round(Number(record.stock || 0))),
      category: record.category || undefined,
      brand: record.brand || undefined,
      status,
      description: record.description || undefined,
      imageUrl: record.imageurl || record.image || undefined,
      tags: record.tags
        ? record.tags
            .split(/[;|]/)
            .map((t) => t.trim())
            .filter(Boolean)
        : undefined,
    });
  }

  return rows.length
    ? { rows }
    : { rows: [], error: 'No valid product rows found in CSV.' };
}

export function exportProductsToCsv(products: Product[], categoryNamesById: Record<string, string>): string {
  const escape = (val: unknown) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const headers = [
    'id',
    'title',
    'sku',
    'category',
    'brand',
    'status',
    'price',
    'compareAtPrice',
    'costPerItem',
    'stock',
    'featured',
    'tags',
    'imageUrl',
  ];

  const lines = [headers.join(',')];
  for (const p of products) {
    lines.push(
      [
        escape(p.id),
        escape(p.title),
        escape(p.sku),
        escape(categoryNamesById[p.categoryId] || p.categoryId),
        escape(p.brand || ''),
        escape(p.status),
        escape(p.price),
        escape(p.compareAtPrice ?? ''),
        escape(p.costPerItem ?? ''),
        escape(p.stock),
        escape(p.featured ? 'true' : 'false'),
        escape(p.tags.join(';')),
        escape(p.images[0]?.url || ''),
      ].join(',')
    );
  }
  return lines.join('\n');
}

export function triggerFileDownload(filename: string, content: string, mimeType = 'text/plain;charset=utf-8'): void {
  if (typeof window === 'undefined') return;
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
