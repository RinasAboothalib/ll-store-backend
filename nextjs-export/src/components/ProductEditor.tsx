'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  Copy,
  ImagePlus,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import {
  compressImageFile,
  formatMoney,
  generateId,
  slugify,
} from '../lib/catalogRepository';
import {
  Category,
  Collection,
  Product,
  ProductImage,
  ProductSpec,
  ProductStatus,
  ProductVariant,
  StoreSettings,
} from '../types/catalog';
import { MediaThumbnail } from './ui/Primitives';

interface ProductEditorProps {
  initialProduct: Product | null;
  allProducts: Product[];
  categories: Category[];
  collections: Collection[];
  settings: StoreSettings;
  onSave: (product: Product, isNew: boolean) => void;
  onDuplicate?: (id: string) => void;
  onDelete?: (id: string) => void;
  onBack: () => void;
  onDirtyChange: (dirty: boolean) => void;
  onNotifyError: (title: string, description?: string) => void;
}

function buildInitialDraft(product: Product | null, categories: Category[]): Product {
  const now = new Date().toISOString();
  if (product) {
    return {
      ...product,
      images: product.images.map((i) => ({ ...i })),
      variants: product.variants.map((v) => ({ ...v })),
      specs: product.specs.map((s) => ({ ...s })),
      collectionIds: [...product.collectionIds],
      tags: [...product.tags],
    };
  }
  return {
    id: generateId('prod'),
    title: '',
    slug: '',
    sku: '',
    brand: '',
    description: '',
    price: 0,
    compareAtPrice: undefined,
    costPerItem: undefined,
    stock: 0,
    lowStockThreshold: 5,
    status: 'draft',
    categoryId: categories[0]?.id ?? null,
    collectionIds: [],
    images: [],
    variants: [],
    specs: [],
    tags: [],
    seoTitle: '',
    seoDescription: '',
    createdAt: now,
    updatedAt: now,
  };
}

export function ProductEditor({
  initialProduct,
  allProducts,
  categories,
  collections,
  settings,
  onSave,
  onDuplicate,
  onDelete,
  onBack,
  onDirtyChange,
  onNotifyError,
}: ProductEditorProps) {
  const isNew = !initialProduct;
  const [draft, setDraft] = useState<Product>(() => buildInitialDraft(initialProduct, categories));
  const [slugLocked, setSlugLocked] = useState<boolean>(Boolean(initialProduct));
  const [baselineJson, setBaselineJson] = useState<string>(() =>
    JSON.stringify(buildInitialDraft(initialProduct, categories))
  );
  const [tagInput, setTagInput] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const next = buildInitialDraft(initialProduct, categories);
    setDraft(next);
    setBaselineJson(JSON.stringify(next));
    setSlugLocked(Boolean(initialProduct));
    setErrors({});
    setTagInput('');
  }, [initialProduct?.id]);

  const isDirty = useMemo(() => JSON.stringify(draft) !== baselineJson, [draft, baselineJson]);

  useEffect(() => {
    onDirtyChange(isDirty);
  }, [isDirty, onDirtyChange]);

  const update = <K extends keyof Product>(key: K, value: Product[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    if (errors[key as string]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key as string];
        return next;
      });
    }
  };

  const handleTitleChange = (title: string) => {
    setDraft((prev) => ({
      ...prev,
      title,
      slug: slugLocked ? prev.slug : slugify(title),
    }));
    if (errors.title) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.title;
        return next;
      });
    }
  };

  const handleImageFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploading(true);
    try {
      const uploaded: ProductImage[] = [];
      for (const file of Array.from(fileList)) {
        const compressed = await compressImageFile(file, 1000, 0.78);
        uploaded.push({
          id: generateId('img'),
          url: compressed,
          alt: draft.title || file.name.replace(/\.[^.]+$/, ''),
          isPrimary: false,
        });
      }
      setDraft((prev) => {
        const combined = [...prev.images, ...uploaded];
        if (!combined.some((i) => i.isPrimary) && combined.length > 0) {
          combined[0] = { ...combined[0], isPrimary: true };
        }
        return { ...prev, images: combined };
      });
    } catch (err) {
      onNotifyError(
        'Image upload failed',
        err instanceof Error ? err.message : 'Please select a valid image file.'
      );
    } finally {
      setUploading(false);
    }
  };

  const setPrimaryImage = (imageId: string) => {
    setDraft((prev) => ({
      ...prev,
      images: prev.images.map((img) => ({ ...img, isPrimary: img.id === imageId })),
    }));
  };

  const removeImage = (imageId: string) => {
    setDraft((prev) => {
      const filtered = prev.images.filter((img) => img.id !== imageId);
      if (filtered.length > 0 && !filtered.some((i) => i.isPrimary)) {
        filtered[0] = { ...filtered[0], isPrimary: true };
      }
      return { ...prev, images: filtered };
    });
  };

  const moveImage = (index: number, direction: -1 | 1) => {
    setDraft((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.images.length) return prev;
      const next = [...prev.images];
      [next[index], next[target]] = [next[target], next[index]];
      return { ...prev, images: next };
    });
  };

  const updateImageAlt = (imageId: string, alt: string) => {
    setDraft((prev) => ({
      ...prev,
      images: prev.images.map((img) => (img.id === imageId ? { ...img, alt } : img)),
    }));
  };

  const toggleCollection = (collectionId: string) => {
    setDraft((prev) => {
      const exists = prev.collectionIds.includes(collectionId);
      return {
        ...prev,
        collectionIds: exists
          ? prev.collectionIds.filter((id) => id !== collectionId)
          : [...prev.collectionIds, collectionId],
      };
    });
  };

  const addVariant = () => {
    const newVariant: ProductVariant = {
      id: generateId('var'),
      name: 'Option',
      value: '',
      sku: draft.sku ? `${draft.sku}-${draft.variants.length + 1}` : '',
      stock: 0,
    };
    setDraft((prev) => ({ ...prev, variants: [...prev.variants, newVariant] }));
  };

  const updateVariant = (id: string, patch: Partial<ProductVariant>) => {
    setDraft((prev) => ({
      ...prev,
      variants: prev.variants.map((v) => (v.id === id ? { ...v, ...patch } : v)),
    }));
  };

  const removeVariant = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      variants: prev.variants.filter((v) => v.id !== id),
    }));
  };

  const addSpec = () => {
    const newSpec: ProductSpec = {
      id: generateId('spec'),
      label: '',
      value: '',
    };
    setDraft((prev) => ({ ...prev, specs: [...prev.specs, newSpec] }));
  };

  const updateSpec = (id: string, patch: Partial<ProductSpec>) => {
    setDraft((prev) => ({
      ...prev,
      specs: prev.specs.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    }));
  };

  const removeSpec = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      specs: prev.specs.filter((s) => s.id !== id),
    }));
  };

  const commitTags = (raw: string) => {
    const additions = raw
      .split(',')
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);
    if (!additions.length) return;
    setDraft((prev) => {
      const merged = new Set([...prev.tags, ...additions]);
      return { ...prev, tags: Array.from(merged) };
    });
    setTagInput('');
  };

  const removeTag = (tag: string) => {
    setDraft((prev) => ({ ...prev, tags: prev.tags.filter((t) => t !== tag) }));
  };

  const marginStats = useMemo(() => {
    if (
      draft.costPerItem === undefined ||
      draft.costPerItem <= 0 ||
      draft.price <= 0
    ) {
      return null;
    }
    const profit = draft.price - draft.costPerItem;
    const margin = (profit / draft.price) * 100;
    return { profit, margin };
  }, [draft.price, draft.costPerItem]);

  const validateAndSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    const title = draft.title.trim();
    const sku = draft.sku.trim();

    if (!title) nextErrors.title = 'Product title is required.';
    if (!sku) {
      nextErrors.sku = 'SKU is required.';
    } else {
      const duplicate = allProducts.find(
        (p) => p.id !== draft.id && p.sku.toLowerCase() === sku.toLowerCase()
      );
      if (duplicate) {
        nextErrors.sku = `SKU is already assigned to "${duplicate.title}".`;
      }
    }
    if (!Number.isFinite(draft.price) || draft.price < 0) {
      nextErrors.price = 'Price must be 0 or higher.';
    }
    if (!Number.isFinite(draft.stock) || draft.stock < 0) {
      nextErrors.stock = 'Stock must be 0 or higher.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      onNotifyError('Please fix highlighted fields', 'Check title, SKU, price, and stock.');
      return;
    }

    const cleaned: Product = {
      ...draft,
      title,
      sku,
      brand: draft.brand.trim(),
      slug: slugify(draft.slug || title) || draft.id,
      description: draft.description.trim(),
      price: Number(draft.price) || 0,
      compareAtPrice:
        draft.compareAtPrice !== undefined && draft.compareAtPrice > 0
          ? Number(draft.compareAtPrice)
          : undefined,
      costPerItem:
        draft.costPerItem !== undefined && draft.costPerItem >= 0
          ? Number(draft.costPerItem)
          : undefined,
      stock: Math.max(0, Math.floor(Number(draft.stock) || 0)),
      lowStockThreshold: Math.max(0, Math.floor(Number(draft.lowStockThreshold) || 0)),
      variants: draft.variants.filter((v) => v.value.trim() || v.sku.trim()),
      specs: draft.specs.filter((s) => s.label.trim() && s.value.trim()),
      seoTitle: draft.seoTitle.trim(),
      seoDescription: draft.seoDescription.trim(),
      updatedAt: new Date().toISOString(),
    };

    onDirtyChange(false);
    setBaselineJson(JSON.stringify(cleaned));
    onSave(cleaned, isNew);
  };

  return (
    <form onSubmit={validateAndSubmit} className="space-y-6 pb-10">
      {/* Editor Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to products"
            className="min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 p-2 flex items-center justify-center bg-white border border-slate-200 rounded-md text-slate-600 hover:text-orange-700 hover:bg-slate-50 transition-colors shrink-0 cursor-pointer"
          >
            <ChevronLeft size={16} />
          </button>
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 truncate">
              {isNew ? 'Add Product' : draft.title || 'Edit Product'}
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              {isNew
                ? 'Upload photography and complete product details'
                : isDirty
                ? 'Unsaved changes'
                : 'All changes saved locally'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isNew && onDuplicate && (
            <button
              type="button"
              onClick={() => onDuplicate(draft.id)}
              className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy size={14} />
              Duplicate
            </button>
          )}
          {!isNew && onDelete && (
            <button
              type="button"
              onClick={() => onDelete(draft.id)}
              className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 text-sm font-medium text-[#E40014] bg-white border border-red-200 rounded-md hover:bg-red-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trash2 size={14} />
              Delete
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="hidden sm:inline-flex px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="hidden sm:inline-flex px-4 py-2 text-sm font-medium text-white bg-slate-900 rounded-md hover:bg-orange-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isNew ? 'Create Product' : 'Save Changes'}
          </button>
        </div>
      </div>

      {/* Main 2-Column Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        {/* Left Primary Column */}
        <div className="lg:col-span-2 space-y-6">
          {/* Core Details */}
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Product Details</h2>

            <div>
              <label htmlFor="prod-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                Title <span className="text-[#E40014]">*</span>
              </label>
              <input
                id="prod-title"
                type="text"
                value={draft.title}
                onChange={(e) => handleTitleChange(e.target.value)}
                placeholder="e.g. Travertine Ceramic Table Lamp"
                className={`w-full px-3 py-2 text-sm bg-white border rounded-md text-slate-900 placeholder:text-slate-400 ${
                  errors.title ? 'border-[#E40014]' : 'border-slate-200'
                }`}
              />
              {errors.title && (
                <p className="mt-1 text-xs text-[#E40014]">{errors.title}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="prod-slug" className="text-xs font-medium text-slate-700">
                    URL Slug
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      if (slugLocked) {
                        setSlugLocked(false);
                        update('slug', slugify(draft.title));
                      } else {
                        setSlugLocked(true);
                      }
                    }}
                    className="text-[11px] text-slate-500 hover:text-orange-700 underline underline-offset-2 cursor-pointer"
                  >
                    {slugLocked ? 'Auto-sync' : 'Lock custom'}
                  </button>
                </div>
                <input
                  id="prod-slug"
                  type="text"
                  value={draft.slug}
                  onChange={(e) => {
                    setSlugLocked(true);
                    update('slug', slugify(e.target.value));
                  }}
                  placeholder="product-url-slug"
                  className="w-full px-3 py-2 text-sm font-mono bg-slate-50 border border-slate-200 rounded-md text-slate-800 placeholder:text-slate-400 focus:bg-white"
                />
              </div>

              <div>
                <label htmlFor="prod-brand" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Brand / Vendor
                </label>
                <input
                  id="prod-brand"
                  type="text"
                  value={draft.brand}
                  onChange={(e) => update('brand', e.target.value)}
                  placeholder="e.g. LL-Store Studio"
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400"
                />
              </div>
            </div>

            <div>
              <label htmlFor="prod-desc" className="block text-xs font-medium text-slate-700 mb-1.5">
                Description
              </label>
              <textarea
                id="prod-desc"
                rows={4}
                value={draft.description}
                onChange={(e) => update('description', e.target.value)}
                placeholder="Describe materials, dimensions, care instructions, and key selling points..."
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 leading-relaxed resize-y"
              />
            </div>
          </section>

          {/* Media Uploader */}
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Product Photography</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Upload JPG, PNG, or WebP images. Images are automatically optimized for fast loading.
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ImagePlus size={14} />
                {uploading ? 'Processing...' : 'Upload'}
              </button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                void handleImageFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`border border-dashed rounded-lg px-5 py-6 text-center cursor-pointer transition-colors ${
                dragging ? 'border-slate-900 bg-slate-50' : 'border-slate-300 bg-slate-50/40 hover:bg-slate-50'
              }`}
            >
              <p className="text-sm font-medium text-slate-900">
                Drop product images here or click to browse
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Recommended 4:3 or 1:1 ratio on neutral studio backgrounds
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                onChange={(e) => {
                  void handleImageFiles(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            {draft.images.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                {draft.images.map((image, idx) => (
                  <div
                    key={image.id}
                    className="border border-slate-200 rounded-md p-3 space-y-2.5 bg-slate-50/40"
                  >
                    <div className="relative aspect-[4/3] w-full overflow-hidden rounded bg-slate-100">
                      <MediaThumbnail
                        src={image.url}
                        alt={image.alt || draft.title}
                        className="w-full h-full border-0 rounded-none"
                        iconSize={22}
                      />
                    </div>
                    <input
                      type="text"
                      value={image.alt}
                      onChange={(e) => updateImageAlt(image.id, e.target.value)}
                      placeholder="Image alt text"
                      aria-label={`Alt text for image ${idx + 1}`}
                      className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded text-slate-800 placeholder:text-slate-400"
                    />
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setPrimaryImage(image.id)}
                        className={`inline-flex items-center gap-1 font-medium cursor-pointer ${
                          image.isPrimary
                            ? 'text-slate-900'
                            : 'text-slate-500 hover:text-orange-700'
                        }`}
                      >
                        <Star
                          size={12}
                          className={image.isPrimary ? 'fill-slate-900 text-slate-900' : ''}
                        />
                        {image.isPrimary ? 'Primary' : 'Set primary'}
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveImage(idx, -1)}
                          disabled={idx === 0}
                          aria-label="Move image earlier"
                          className="p-1 text-slate-500 hover:text-orange-700 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowLeft size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveImage(idx, 1)}
                          disabled={idx === draft.images.length - 1}
                          aria-label="Move image later"
                          className="p-1 text-slate-500 hover:text-orange-700 disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowRight size={13} />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeImage(image.id)}
                          aria-label="Remove image"
                          className="p-1 text-slate-500 hover:text-[#E40014] cursor-pointer"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Pricing & Inventory */}
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
            <h2 className="text-sm font-semibold text-slate-900">Pricing & Inventory</h2>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label htmlFor="prod-price" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Price ({settings.currencySymbol}) <span className="text-[#E40014]">*</span>
                </label>
                <input
                  id="prod-price"
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.price}
                  onChange={(e) => update('price', parseFloat(e.target.value) || 0)}
                  className={`w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border rounded-md text-slate-900 ${
                    errors.price ? 'border-[#E40014]' : 'border-slate-200'
                  }`}
                />
                {errors.price && (
                  <p className="mt-1 text-xs text-[#E40014]">{errors.price}</p>
                )}
              </div>

              <div>
                <label htmlFor="prod-compare" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Compare-at Price ({settings.currencySymbol})
                </label>
                <input
                  id="prod-compare"
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.compareAtPrice ?? ''}
                  onChange={(e) =>
                    update(
                      'compareAtPrice',
                      e.target.value === '' ? undefined : parseFloat(e.target.value) || 0
                    )
                  }
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400"
                />
              </div>

              <div>
                <label htmlFor="prod-cost" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Cost per Item ({settings.currencySymbol})
                </label>
                <input
                  id="prod-cost"
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.costPerItem ?? ''}
                  onChange={(e) =>
                    update(
                      'costPerItem',
                      e.target.value === '' ? undefined : parseFloat(e.target.value) || 0
                    )
                  }
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400"
                />
              </div>
            </div>

            {marginStats && (
              <p className="text-xs text-slate-500 tabular-nums">
                Estimated gross profit:{' '}
                <span className="font-mono text-slate-900 font-medium">
                  {formatMoney(marginStats.profit, settings.currencySymbol)}
                </span>{' '}
                · Margin:{' '}
                <span className="font-mono text-slate-900 font-medium">
                  {marginStats.margin.toFixed(1)}%
                </span>
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-100">
              <div>
                <label htmlFor="prod-sku" className="block text-xs font-medium text-slate-700 mb-1.5">
                  SKU <span className="text-[#E40014]">*</span>
                </label>
                <input
                  id="prod-sku"
                  type="text"
                  value={draft.sku}
                  onChange={(e) => update('sku', e.target.value)}
                  placeholder="e.g. LL-HM-101"
                  className={`w-full px-3 py-2 text-sm font-mono bg-white border rounded-md text-slate-900 placeholder:text-slate-400 ${
                    errors.sku ? 'border-[#E40014]' : 'border-slate-200'
                  }`}
                />
                {errors.sku && <p className="mt-1 text-xs text-[#E40014]">{errors.sku}</p>}
              </div>

              <div>
                <label htmlFor="prod-stock" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Stock Quantity
                </label>
                <input
                  id="prod-stock"
                  type="number"
                  min={0}
                  value={draft.stock}
                  onChange={(e) => update('stock', Math.max(0, parseInt(e.target.value, 10) || 0))}
                  className={`w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border rounded-md text-slate-900 ${
                    errors.stock ? 'border-[#E40014]' : 'border-slate-200'
                  }`}
                />
              </div>

              <div>
                <label htmlFor="prod-threshold" className="block text-xs font-medium text-slate-700 mb-1.5">
                  Low-stock Alert At
                </label>
                <input
                  id="prod-threshold"
                  type="number"
                  min={0}
                  value={draft.lowStockThreshold}
                  onChange={(e) =>
                    update('lowStockThreshold', Math.max(0, parseInt(e.target.value, 10) || 0))
                  }
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-200 rounded-md text-slate-900"
                />
              </div>
            </div>
          </section>

          {/* Variants */}
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Variants</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Add size, color, finish, or pack-size options with individual SKU and stock
                </p>
              </div>
              <button
                type="button"
                onClick={addVariant}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus size={13} />
                Add Variant
              </button>
            </div>

            {draft.variants.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                No variants added. Single-SKU product inventory applies.
              </p>
            ) : (
              <div className="space-y-2.5">
                {draft.variants.map((variant) => (
                  <div
                    key={variant.id}
                    className="grid grid-cols-12 gap-2 items-center"
                  >
                    <input
                      type="text"
                      value={variant.name}
                      onChange={(e) => updateVariant(variant.id, { name: e.target.value })}
                      placeholder="Option (Size)"
                      aria-label="Variant option name"
                      className="col-span-6 sm:col-span-2 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    />
                    <input
                      type="text"
                      value={variant.value}
                      onChange={(e) => updateVariant(variant.id, { value: e.target.value })}
                      placeholder="Value (Medium)"
                      aria-label="Variant value"
                      className="col-span-6 sm:col-span-3 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    />
                    <input
                      type="text"
                      value={variant.sku}
                      onChange={(e) => updateVariant(variant.id, { sku: e.target.value })}
                      placeholder="SKU"
                      aria-label="Variant SKU"
                      className="col-span-6 sm:col-span-3 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-md"
                    />
                    <input
                      type="number"
                      min={0}
                      step="0.01"
                      value={variant.priceOverride ?? ''}
                      onChange={(e) =>
                        updateVariant(variant.id, {
                          priceOverride:
                            e.target.value === '' ? undefined : parseFloat(e.target.value) || 0,
                        })
                      }
                      placeholder="Price"
                      aria-label="Variant price override"
                      className="col-span-3 sm:col-span-2 px-2.5 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                    />
                    <div className="col-span-3 sm:col-span-2 flex items-center gap-1.5">
                      <input
                        type="number"
                        min={0}
                        value={variant.stock}
                        onChange={(e) =>
                          updateVariant(variant.id, {
                            stock: Math.max(0, parseInt(e.target.value, 10) || 0),
                          })
                        }
                        placeholder="Qty"
                        aria-label="Variant stock"
                        className="w-full px-2 py-1.5 text-xs font-mono tabular-nums bg-white border border-slate-200 rounded-md"
                      />
                      <button
                        type="button"
                        onClick={() => removeVariant(variant.id)}
                        aria-label="Remove variant"
                        className="p-1.5 text-slate-400 hover:text-[#E40014] shrink-0 cursor-pointer"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Specifications */}
          <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Specifications</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Structured details such as dimensions, materials, weight, or warranty
                </p>
              </div>
              <button
                type="button"
                onClick={addSpec}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus size={13} />
                Add Spec
              </button>
            </div>

            {draft.specs.length === 0 ? (
              <p className="text-xs text-slate-500 py-1">No specifications added yet.</p>
            ) : (
              <div className="space-y-2.5">
                {draft.specs.map((spec) => (
                  <div key={spec.id} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={spec.label}
                      onChange={(e) => updateSpec(spec.id, { label: e.target.value })}
                      placeholder="Label (e.g. Material)"
                      className="w-1/3 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    />
                    <input
                      type="text"
                      value={spec.value}
                      onChange={(e) => updateSpec(spec.id, { value: e.target.value })}
                      placeholder="Value (e.g. Full-grain leather)"
                      className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                    />
                    <button
                      type="button"
                      onClick={() => removeSpec(spec.id)}
                      aria-label="Remove specification"
                      className="p-1.5 text-slate-400 hover:text-[#E40014] cursor-pointer"
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Right Sidebar Column */}
        <div className="space-y-6">
          {/* Status */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Listing Status</h2>
            <select
              value={draft.status}
              onChange={(e) => update('status', e.target.value as ProductStatus)}
              aria-label="Listing status"
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 cursor-pointer"
            >
              <option value="active">Active — visible in catalog</option>
              <option value="draft">Draft — hidden while editing</option>
              <option value="archived">Archived — retired item</option>
            </select>
          </section>

          {/* Organization */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
            <h2 className="text-sm font-semibold text-slate-900">Organization</h2>

            <div>
              <label htmlFor="prod-category" className="block text-xs font-medium text-slate-700 mb-1.5">
                Category
              </label>
              <select
                id="prod-category"
                value={draft.categoryId ?? ''}
                onChange={(e) => update('categoryId', e.target.value || null)}
                className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-slate-900 cursor-pointer"
              >
                <option value="">Uncategorized</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-700 mb-2">Collections</p>
              {collections.length === 0 ? (
                <p className="text-xs text-slate-500">No collections created yet.</p>
              ) : (
                <div className="space-y-2">
                  {collections.map((col) => {
                    const checked = draft.collectionIds.includes(col.id);
                    return (
                      <label
                        key={col.id}
                        className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCollection(col.id)}
                          className="rounded border-slate-300 accent-slate-900 cursor-pointer"
                        />
                        <span className="truncate">{col.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100">
              <label htmlFor="prod-tags" className="block text-xs font-medium text-slate-700 mb-1.5">
                Tags
              </label>
              <div className="flex gap-2">
                <input
                  id="prod-tags"
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      commitTags(tagInput);
                    }
                  }}
                  placeholder="Type tag & press Enter"
                  className="flex-1 min-w-0 px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
                />
                <button
                  type="button"
                  onClick={() => commitTags(tagInput)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 shrink-0 cursor-pointer"
                >
                  Add
                </button>
              </div>
              {draft.tags.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-x-2.5 gap-y-1 text-xs text-slate-600">
                  {draft.tags.map((tag) => (
                    <span key={tag} className="inline-flex items-center gap-1">
                      <span>{tag}</span>
                      <button
                        type="button"
                        onClick={() => removeTag(tag)}
                        aria-label={`Remove tag ${tag}`}
                        className="text-slate-400 hover:text-orange-700 cursor-pointer"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Search Listing (SEO) */}
          <section className="bg-white border border-slate-200 rounded-lg p-5 space-y-3.5">
            <h2 className="text-sm font-semibold text-slate-900">Search Preview</h2>

            <div>
              <label htmlFor="seo-title" className="block text-xs font-medium text-slate-700 mb-1.5">
                SEO Title
              </label>
              <input
                id="seo-title"
                type="text"
                value={draft.seoTitle}
                onChange={(e) => update('seoTitle', e.target.value)}
                placeholder={draft.title ? `${draft.title} | ${settings.storeName}` : 'Page title'}
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md"
              />
            </div>

            <div>
              <label htmlFor="seo-desc" className="block text-xs font-medium text-slate-700 mb-1.5">
                Meta Description
              </label>
              <textarea
                id="seo-desc"
                rows={2}
                value={draft.seoDescription}
                onChange={(e) => update('seoDescription', e.target.value)}
                placeholder="Brief summary shown in search results"
                className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-md resize-none"
              />
            </div>

            <div className="pt-2 border-t border-slate-100 text-xs">
              <p className="font-medium text-slate-900 truncate">
                {draft.seoTitle || (draft.title ? `${draft.title} | ${settings.storeName}` : 'Product Title')}
              </p>
              <p className="text-[#009767] truncate mt-0.5 font-mono text-[11px]">
                ll-store-shoping.vercel.app/product/{draft.slug || 'product-slug'}
              </p>
              <p className="text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                {draft.seoDescription ||
                  draft.description ||
                  'Add a description to preview how this product appears in search listings.'}
              </p>
            </div>
          </section>
        </div>
      </div>

      {/* Mobile Sticky Bottom Save Bar */}
      <div className="sm:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-3.5 py-3 pb-safe flex items-center gap-2.5">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[46px] px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-md active:bg-slate-50 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="submit"
          className="flex-1 min-h-[46px] px-4 text-sm font-semibold text-white bg-slate-900 rounded-md active:bg-orange-700 cursor-pointer"
        >
          {isNew ? 'Create Product' : 'Save Changes'}
        </button>
      </div>
    </form>
  );
}
