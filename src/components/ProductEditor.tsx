'use client';

import React, { useState } from 'react';
import {
  ArrowLeft,
  ImagePlus,
  Link2,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import {
  Button,
  FieldLabel,
  SelectInput,
  SurfaceCard,
  TextArea,
  TextInput,
} from '@/components/ui/Primitives';
import {
  compressImageFile,
  formatMoney,
  generateId,
  slugify,
} from '@/lib/catalogRepository';
import type {
  Category,
  Collection,
  Product,
  ProductImage,
  ProductSpecification,
  ProductStatus,
  ProductVariant,
} from '@/types/catalog';

interface ProductEditorProps {
  initialProduct: Product | null;
  categories: Category[];
  collections: Collection[];
  currencySymbol: string;
  onSave: (product: Product) => void;
  onDelete?: (id: string) => void;
  onCancel: () => void;
}

export function ProductEditor({
  initialProduct,
  categories,
  collections,
  currencySymbol,
  onSave,
  onDelete,
  onCancel,
}: ProductEditorProps) {
  const isNew = !initialProduct;
  const now = new Date().toISOString();

  const [title, setTitle] = useState(initialProduct?.title || '');
  const [slug, setSlug] = useState(initialProduct?.slug || '');
  const [sku, setSku] = useState(
    initialProduct?.sku || `LLS-${Math.random().toString(36).slice(2, 6).toUpperCase()}`
  );
  const [barcode, setBarcode] = useState(initialProduct?.barcode || '');
  const [brand, setBrand] = useState(initialProduct?.brand || '');
  const [categoryId, setCategoryId] = useState(
    initialProduct?.categoryId || categories[0]?.id || ''
  );
  const [collectionIds, setCollectionIds] = useState<string[]>(
    initialProduct?.collectionIds || []
  );
  const [status, setStatus] = useState<ProductStatus>(initialProduct?.status || 'active');
  const [featured, setFeatured] = useState(Boolean(initialProduct?.featured));
  const [shortDescription, setShortDescription] = useState(
    initialProduct?.shortDescription || ''
  );
  const [description, setDescription] = useState(initialProduct?.description || '');

  const [price, setPrice] = useState(String(initialProduct?.price ?? 0));
  const [compareAtPrice, setCompareAtPrice] = useState(
    initialProduct?.compareAtPrice !== undefined ? String(initialProduct.compareAtPrice) : ''
  );
  const [costPerItem, setCostPerItem] = useState(
    initialProduct?.costPerItem !== undefined ? String(initialProduct.costPerItem) : ''
  );

  const [stock, setStock] = useState(String(initialProduct?.stock ?? 10));
  const [lowStockThreshold, setLowStockThreshold] = useState(
    String(initialProduct?.lowStockThreshold ?? 5)
  );
  const [trackInventory, setTrackInventory] = useState(
    initialProduct?.trackInventory ?? true
  );
  const [weightGrams, setWeightGrams] = useState(
    initialProduct?.weightGrams !== undefined ? String(initialProduct.weightGrams) : ''
  );

  const [images, setImages] = useState<ProductImage[]>(initialProduct?.images || []);
  const [imageUrlInput, setImageUrlInput] = useState('');

  const [tags, setTags] = useState<string[]>(initialProduct?.tags || []);
  const [tagInput, setTagInput] = useState('');

  const [specifications, setSpecifications] = useState<ProductSpecification[]>(
    initialProduct?.specifications || []
  );
  const [variants, setVariants] = useState<ProductVariant[]>(
    initialProduct?.variants || []
  );

  const [seoTitle, setSeoTitle] = useState(initialProduct?.seoTitle || '');
  const [seoDescription, setSeoDescription] = useState(
    initialProduct?.seoDescription || ''
  );

  const numPrice = Number(price || 0);
  const numCost = costPerItem.trim() ? Number(costPerItem) : undefined;
  const profit = numCost !== undefined ? numPrice - numCost : undefined;
  const marginPct =
    profit !== undefined && numPrice > 0 ? Math.round((profit / numPrice) * 1000) / 10 : undefined;

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const uploaded: ProductImage[] = [];
    for (const file of files) {
      const dataUrl = await compressImageFile(file, 960, 0.82);
      uploaded.push({
        id: generateId('img'),
        url: dataUrl,
        alt: title || file.name,
        isPrimary: images.length === 0 && uploaded.length === 0,
      });
    }
    setImages((prev) => [...prev, ...uploaded]);
    e.target.value = '';
  }

  function handleAddImageUrl() {
    const clean = imageUrlInput.trim();
    if (!clean) return;
    setImages((prev) => [
      ...prev,
      {
        id: generateId('img'),
        url: clean,
        alt: title || 'Product image',
        isPrimary: prev.length === 0,
      },
    ]);
    setImageUrlInput('');
  }

  function setPrimaryImage(id: string) {
    setImages((prev) => {
      const selected = prev.find((img) => img.id === id);
      if (!selected) return prev;
      const others = prev.filter((img) => img.id !== id).map((i) => ({ ...i, isPrimary: false }));
      return [{ ...selected, isPrimary: true }, ...others];
    });
  }

  function removeImage(id: string) {
    setImages((prev) => {
      const filtered = prev.filter((img) => img.id !== id);
      if (filtered.length > 0 && !filtered.some((i) => i.isPrimary)) {
        filtered[0] = { ...filtered[0], isPrimary: true };
      }
      return filtered;
    });
  }

  function addTag() {
    const clean = tagInput.trim().toLowerCase();
    if (!clean || tags.includes(clean)) return;
    setTags((prev) => [...prev, clean]);
    setTagInput('');
  }

  function addSpecRow() {
    setSpecifications((prev) => [...prev, { key: '', value: '' }]);
  }

  function addVariantRow() {
    setVariants((prev) => [
      ...prev,
      {
        id: generateId('var'),
        name: `Option ${prev.length + 1}`,
        sku: `${sku || 'LLS'}-V${prev.length + 1}`,
        price: numPrice,
        stock: Math.max(0, Number(stock || 0)),
        option1Label: 'Variant',
        option1Value: '',
      },
    ]);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle) return;

    const product: Product = {
      id: initialProduct?.id || generateId('prod'),
      title: cleanTitle,
      slug: slugify(slug || cleanTitle),
      sku: sku.trim(),
      barcode: barcode.trim() || undefined,
      description: description.trim(),
      shortDescription: shortDescription.trim() || undefined,
      categoryId,
      collectionIds,
      brand: brand.trim() || undefined,
      status,
      featured,
      price: Math.max(0, Number(price || 0)),
      compareAtPrice: compareAtPrice.trim() ? Math.max(0, Number(compareAtPrice)) : undefined,
      costPerItem: costPerItem.trim() ? Math.max(0, Number(costPerItem)) : undefined,
      stock: Math.max(0, Math.round(Number(stock || 0))),
      lowStockThreshold: Math.max(0, Math.round(Number(lowStockThreshold || 5))),
      trackInventory,
      weightGrams: weightGrams.trim() ? Math.max(0, Math.round(Number(weightGrams))) : undefined,
      images,
      tags,
      specifications: specifications.filter((s) => s.key.trim() || s.value.trim()),
      variants,
      seoTitle: seoTitle.trim() || undefined,
      seoDescription: seoDescription.trim() || undefined,
      createdAt: initialProduct?.createdAt || now,
      updatedAt: now,
    };

    onSave(product);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-16 sm:pb-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
            <ArrowLeft className="w-4 h-4" />
            Back
          </Button>
          <div className="min-w-0">
            <h1 className="font-[family-name:var(--font-display)] text-lg sm:text-xl font-bold text-slate-900 truncate">
              {isNew ? 'Add New Product' : title || 'Edit Product'}
            </h1>
            <p className="text-xs text-slate-500 font-mono truncate">
              {isNew ? 'Drafting new catalog item' : `ID: ${initialProduct.id}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {!isNew && onDelete ? (
            <Button
              type="button"
              variant="danger"
              size="md"
              onClick={() => onDelete(initialProduct.id)}
            >
              <Trash2 className="w-4 h-4" />
              Delete
            </Button>
          ) : null}
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit">{isNew ? 'Create Product' : 'Save Changes'}</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Main Column */}
        <div className="lg:col-span-2 space-y-5">
          <SurfaceCard className="p-5 space-y-4">
            <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
              Product Information
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <FieldLabel htmlFor="prod-title">Title</FieldLabel>
                <TextInput
                  id="prod-title"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (isNew) setSlug(slugify(e.target.value));
                  }}
                  placeholder="e.g. Studio ANC Over-Ear Headphones"
                  required
                />
              </div>
              <div>
                <FieldLabel htmlFor="prod-slug">URL Slug</FieldLabel>
                <TextInput
                  id="prod-slug"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div>
                <FieldLabel htmlFor="prod-brand">Brand</FieldLabel>
                <TextInput
                  id="prod-brand"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="e.g. LL Acoustic"
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="prod-short-desc">Short Highlight</FieldLabel>
              <TextInput
                id="prod-short-desc"
                value={shortDescription}
                onChange={(e) => setShortDescription(e.target.value)}
                placeholder="One-line spec summary shown on product cards"
              />
            </div>
            <div>
              <FieldLabel htmlFor="prod-desc">Full Description</FieldLabel>
              <TextArea
                id="prod-desc"
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Materials, warranty coverage, box contents, and islandwide shipping notes..."
              />
            </div>
          </SurfaceCard>

          {/* Media Gallery */}
          <SurfaceCard className="p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
                  Product Media
                </h2>
                <p className="text-xs text-slate-500">
                  Upload studio photos (auto-compressed) or add direct image URLs.
                </p>
              </div>
              <label className="min-h-[40px] px-3.5 inline-flex items-center gap-2 rounded-lg bg-slate-900 text-white text-xs font-medium hover:bg-orange-700 cursor-pointer">
                <ImagePlus className="w-4 h-4" />
                Upload Photos
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  className="sr-only"
                  onChange={handleFileSelect}
                />
              </label>
            </div>

            <div className="flex gap-2">
              <TextInput
                value={imageUrlInput}
                onChange={(e) => setImageUrlInput(e.target.value)}
                placeholder="Paste image URL (https://... or /images/...)"
              />
              <Button type="button" variant="secondary" onClick={handleAddImageUrl}>
                <Link2 className="w-4 h-4" />
                Add URL
              </Button>
            </div>

            {images.length === 0 ? (
              <div className="border border-dashed border-slate-300 rounded-xl p-8 text-center text-xs text-slate-500">
                No images uploaded yet.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {images.map((img, idx) => (
                  <div
                    key={img.id}
                    className={`group relative rounded-xl border overflow-hidden bg-slate-50 ${
                      idx === 0 || img.isPrimary ? 'border-slate-900 ring-1 ring-slate-900' : 'border-slate-200'
                    }`}
                  >
                    <img
                      src={img.url}
                      alt={img.alt || title}
                      className="w-full aspect-square object-cover"
                    />
                    <div className="p-2 flex items-center justify-between gap-1 bg-white border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setPrimaryImage(img.id)}
                        className="text-[11px] font-medium text-slate-700 hover:text-orange-700 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Star
                          className={`w-3 h-3 ${
                            idx === 0 || img.isPrimary ? 'fill-amber-500 text-amber-500' : 'text-slate-400'
                          }`}
                        />
                        {idx === 0 || img.isPrimary ? 'Primary' : 'Make Primary'}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeImage(img.id)}
                        aria-label="Remove image"
                        className="p-1 text-slate-400 hover:text-[#E40014] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          {/* Pricing & Profit */}
          <SurfaceCard className="p-5 space-y-4">
            <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
              Pricing &amp; Unit Economics
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <FieldLabel htmlFor="prod-price">Selling Price ({currencySymbol.trim()})</FieldLabel>
                <TextInput
                  id="prod-price"
                  type="number"
                  min={0}
                  step="any"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="font-mono tabular-nums"
                  required
                />
              </div>
              <div>
                <FieldLabel htmlFor="prod-compare">Compare-At Price</FieldLabel>
                <TextInput
                  id="prod-compare"
                  type="number"
                  min={0}
                  step="any"
                  value={compareAtPrice}
                  onChange={(e) => setCompareAtPrice(e.target.value)}
                  placeholder="Optional MSRP"
                  className="font-mono tabular-nums"
                />
              </div>
              <div>
                <FieldLabel htmlFor="prod-cost" hint="Hidden from public API">
                  Cost per Item
                </FieldLabel>
                <TextInput
                  id="prod-cost"
                  type="number"
                  min={0}
                  step="any"
                  value={costPerItem}
                  onChange={(e) => setCostPerItem(e.target.value)}
                  placeholder="Admin only"
                  className="font-mono tabular-nums"
                />
              </div>
            </div>
            {profit !== undefined ? (
              <div className="flex flex-wrap items-center gap-6 px-4 py-3 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                <div>
                  <span className="text-slate-500">Gross Profit: </span>
                  <span className="font-mono font-bold text-slate-900 tabular-nums">
                    {formatMoney(profit, currencySymbol)}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">Margin: </span>
                  <span
                    className={`font-mono font-bold tabular-nums ${
                      (marginPct ?? 0) >= 25 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {marginPct ?? 0}%
                  </span>
                </div>
              </div>
            ) : null}
          </SurfaceCard>

          {/* Variants */}
          <SurfaceCard className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
                  Product Variants
                </h2>
                <p className="text-xs text-slate-500">Sizes, finishes, or edition SKUs.</p>
              </div>
              <Button type="button" variant="secondary" size="sm" onClick={addVariantRow}>
                <Plus className="w-3.5 h-3.5" />
                Add Variant
              </Button>
            </div>
            {variants.length === 0 ? (
              <p className="text-xs text-slate-500">No variants configured. Single SKU pricing applies.</p>
            ) : (
              <div className="space-y-2.5">
                {variants.map((v, idx) => (
                  <div
                    key={v.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-lg border border-slate-200 bg-slate-50/70"
                  >
                    <div className="sm:col-span-4">
                      <TextInput
                        value={v.name}
                        placeholder="Variant name (e.g. Matte Black)"
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, name: e.target.value } : item))
                          )
                        }
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <TextInput
                        value={v.sku}
                        placeholder="Variant SKU"
                        className="font-mono text-xs"
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((item, i) => (i === idx ? { ...item, sku: e.target.value } : item))
                          )
                        }
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <TextInput
                        type="number"
                        value={v.price}
                        placeholder="Price"
                        className="font-mono tabular-nums"
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, price: Number(e.target.value) } : item
                            )
                          )
                        }
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <TextInput
                        type="number"
                        value={v.stock}
                        placeholder="Stock"
                        className="font-mono tabular-nums"
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, stock: Number(e.target.value) } : item
                            )
                          )
                        }
                      />
                    </div>
                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-[#E40014] cursor-pointer"
                        aria-label="Remove variant"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>

          {/* Specifications & SEO */}
          <SurfaceCard className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
                Technical Specifications
              </h2>
              <Button type="button" variant="secondary" size="sm" onClick={addSpecRow}>
                <Plus className="w-3.5 h-3.5" />
                Add Spec
              </Button>
            </div>
            {specifications.length === 0 ? (
              <p className="text-xs text-slate-500">Add dimensions, battery life, material, or warranty specs.</p>
            ) : (
              <div className="space-y-2">
                {specifications.map((spec, idx) => (
                  <div key={idx} className="flex gap-2">
                    <TextInput
                      placeholder="Label (e.g. Battery)"
                      value={spec.key}
                      onChange={(e) =>
                        setSpecifications((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, key: e.target.value } : row))
                        )
                      }
                    />
                    <TextInput
                      placeholder="Value (e.g. 42 Hours)"
                      value={spec.value}
                      onChange={(e) =>
                        setSpecifications((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, value: e.target.value } : row))
                        )
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setSpecifications((prev) => prev.filter((_, i) => i !== idx))}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-[#E40014] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </SurfaceCard>
        </div>

        {/* Sidebar Column */}
        <div className="space-y-5">
          <SurfaceCard className="p-5 space-y-4">
            <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
              Publishing &amp; Status
            </h2>
            <div>
              <FieldLabel htmlFor="prod-status">Status</FieldLabel>
              <SelectInput
                id="prod-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProductStatus)}
              >
                <option value="active">Active (Live on Storefront)</option>
                <option value="draft">Draft (Admin Only)</option>
                <option value="archived">Archived</option>
              </SelectInput>
            </div>
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={featured}
                onChange={(e) => setFeatured(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300"
              />
              Featured on Storefront Hero
            </label>
          </SurfaceCard>

          <SurfaceCard className="p-5 space-y-4">
            <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
              Inventory &amp; Codes
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="prod-sku">SKU</FieldLabel>
                <TextInput
                  id="prod-sku"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
              <div>
                <FieldLabel htmlFor="prod-barcode">Barcode</FieldLabel>
                <TextInput
                  id="prod-barcode"
                  value={barcode}
                  onChange={(e) => setBarcode(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <FieldLabel htmlFor="prod-stock">Stock Qty</FieldLabel>
                <TextInput
                  id="prod-stock"
                  type="number"
                  min={0}
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
              <div>
                <FieldLabel htmlFor="prod-low">Alert At</FieldLabel>
                <TextInput
                  id="prod-low"
                  type="number"
                  min={0}
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="prod-weight">Weight (grams)</FieldLabel>
              <TextInput
                id="prod-weight"
                type="number"
                min={0}
                value={weightGrams}
                onChange={(e) => setWeightGrams(e.target.value)}
                placeholder="e.g. 450"
                className="font-mono tabular-nums"
              />
            </div>
            <label className="flex items-center gap-2.5 text-sm font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={trackInventory}
                onChange={(e) => setTrackInventory(e.target.checked)}
                className="w-4 h-4 rounded border-slate-300"
              />
              Track inventory stock count
            </label>
          </SurfaceCard>

          <SurfaceCard className="p-5 space-y-4">
            <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
              Organization
            </h2>
            <div>
              <FieldLabel htmlFor="prod-category">Category</FieldLabel>
              <SelectInput
                id="prod-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                <option value="">Uncategorized</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </SelectInput>
            </div>
            <div>
              <FieldLabel>Collections</FieldLabel>
              <div className="space-y-1.5 max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-2.5">
                {collections.map((col) => {
                  const checked = collectionIds.includes(col.id);
                  return (
                    <label key={col.id} className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setCollectionIds((prev) =>
                            checked ? prev.filter((id) => id !== col.id) : [...prev, col.id]
                          )
                        }
                      />
                      <span>{col.title}</span>
                    </label>
                  );
                })}
              </div>
            </div>
            <div>
              <FieldLabel htmlFor="prod-tags">Tags</FieldLabel>
              <div className="flex gap-2">
                <TextInput
                  id="prod-tags"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addTag();
                    }
                  }}
                  placeholder="Add tag & Enter"
                />
                <Button type="button" variant="secondary" onClick={addTag}>
                  Add
                </Button>
              </div>
              {tags.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 mt-2.5">
                  {tags.map((t) => (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 text-xs text-slate-700 font-mono"
                    >
                      {t}
                      <button
                        type="button"
                        onClick={() => setTags((prev) => prev.filter((item) => item !== t))}
                        className="text-slate-400 hover:text-[#E40014] cursor-pointer"
                        aria-label={`Remove ${t}`}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </SurfaceCard>

          <SurfaceCard className="p-5 space-y-3">
            <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-slate-900">
              Search Engine Preview
            </h2>
            <div>
              <FieldLabel htmlFor="prod-seo-title">SEO Title</FieldLabel>
              <TextInput
                id="prod-seo-title"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                placeholder={title || 'Product Title | LL Shop'}
              />
            </div>
            <div>
              <FieldLabel htmlFor="prod-seo-desc">Meta Description</FieldLabel>
              <TextArea
                id="prod-seo-desc"
                rows={2}
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                placeholder="Search engine snippet..."
              />
            </div>
          </SurfaceCard>
        </div>
      </div>
    </form>
  );
}
